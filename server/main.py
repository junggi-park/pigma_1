from __future__ import annotations

import json
import os
from typing import Any, Literal

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

load_dotenv()

app = FastAPI(title="Frame Guide Auditor AI Server")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


class AuditPayload(BaseModel):
    documentName: str
    pageName: str
    scope: Literal["selection", "page"]
    guides: list[dict[str, Any]]
    frames: list[dict[str, Any]]


class AiFinding(BaseModel):
    frameId: str
    frameName: str
    nodeId: str | None = None
    severity: Literal["critical", "major", "minor", "positive"]
    guide: str
    title: str
    evidence: str
    recommendation: str
    relatedRuleIds: list[str] = Field(default_factory=list)


class AiFrameChecklistItem(BaseModel):
    nodeId: str | None = None
    nodeName: str | None = None
    ruleId: str
    guide: str
    title: str
    evidence: str
    impact: str
    recommendation: str


class AiFrameReview(BaseModel):
    frameId: str
    frameName: str
    complianceScore: int = Field(ge=0, le=100)
    summary: str
    keyProblems: list[str] = Field(default_factory=list)
    strengths: list[str] = Field(default_factory=list)
    matchedItems: list[AiFrameChecklistItem] = Field(default_factory=list)
    violatedItems: list[AiFrameChecklistItem] = Field(default_factory=list)


class AiAuditResult(BaseModel):
    overallCompliance: int = Field(ge=0, le=100)
    summary: str
    frames: list[AiFrameReview]
    findings: list[AiFinding]


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "ok": True,
        "model": os.getenv("GEMINI_MODEL", "gemini-2.5-pro"),
        "mock": is_mock_enabled(),
        "hasGeminiKey": bool(os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")),
    }


@app.post("/audit", response_model=AiAuditResult)
def audit(payload: AuditPayload) -> AiAuditResult:
    if is_mock_enabled():
        return build_mock_result(payload)

    api_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if not api_key:
        raise HTTPException(
            status_code=503,
            detail="GEMINI_API_KEY 또는 GOOGLE_API_KEY가 설정되지 않았습니다. 테스트만 하려면 MOCK_AI=true로 실행하세요.",
        )

    model = os.getenv("GEMINI_MODEL", "gemini-2.5-pro")
    client = genai.Client(api_key=api_key)
    prompt = build_prompt(payload)

    try:
        response = client.models.generate_content(
            model=model,
            contents=prompt,
            config=types.GenerateContentConfig(
                temperature=0.2,
                response_mime_type="application/json",
                response_schema=AiAuditResult,
            ),
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Gemini 호출 실패: {exc}") from exc

    try:
        parsed = response.parsed
        if isinstance(parsed, AiAuditResult):
            return parsed
        if isinstance(parsed, dict):
            return AiAuditResult.model_validate(parsed)
        return AiAuditResult.model_validate_json(response.text or "{}")
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Gemini 응답 파싱 실패: {exc}") from exc


def is_mock_enabled() -> bool:
    return os.getenv("MOCK_AI", "false").lower() in {"1", "true", "yes", "on"}


def build_prompt(payload: AuditPayload) -> str:
    compact_payload = payload.model_dump()
    compact_payload["frames"] = [compact_frame(frame) for frame in compact_payload.get("frames", [])]

    return f"""
너는 숙련된 Product Design QA 리뷰어다.
아래 Figma 프레임/레이어 데이터와 고객사 rule JSON 형태의 GUI 가이드를 보고 정합률과 문제점을 판단한다.

판단 원칙:
- 반드시 제공된 guides의 ruleId, title, description, condition, result, source와 frames/nodes 데이터에 근거한다.
- 플러그인의 자동 룰 검사 결과가 아니라, 네가 직접 GUI 가이드와 현재 프레임 내용을 대조해 판단한다.
- frame별 complianceScore는 0~100 정수로 산정한다.
- overallCompliance는 모든 프레임의 종합 정합률이다.
- findings에는 문제와 잘 적용된 항목을 모두 포함한다.
- severity는 critical, major, minor, positive 중 하나만 사용한다.
- 한국어로 간결하게 작성한다.
- 존재하지 않는 노드명이나 ruleId를 만들지 않는다.
- relatedRuleIds에는 가능한 한 고객사 ruleId를 그대로 넣는다.
- 특정 레이어 이슈라면 frames.nodes의 id를 nodeId에 넣고, 프레임 전체 이슈라면 frame id를 nodeId에 넣는다.
- 각 frame의 matchedItems에는 GUI 가이드에 부합하는 구체 항목을 최소 2개 이상 작성한다.
- 각 frame의 violatedItems에는 GUI 가이드와 맞지 않는 구체 항목을 가능한 한 상세히 작성한다.
- matchedItems/violatedItems는 "어느 프레임의 어느 노드가 어떤 ruleId와 맞거나 맞지 않는지"를 nodeId, nodeName, ruleId, guide, evidence, impact, recommendation으로 설명한다.
- evidence는 실제 관찰값을 포함한다. 예: "fontSize 11.84px, allowed [12,14,16]", "node width 32px < min 44px", "layoutMode NONE".
- recommendation은 디자이너가 바로 수정할 수 있는 액션으로 작성한다.
- findings는 전체 상세 리뷰 목록이고, frame의 violatedItems/matchedItems와 일관되게 작성한다.

입력 데이터:
{json.dumps(compact_payload, ensure_ascii=False)}
""".strip()


def compact_frame(frame: dict[str, Any]) -> dict[str, Any]:
    compact = dict(frame)
    compact["nodes"] = frame.get("nodes", [])[:100]
    return compact


def build_mock_result(payload: AuditPayload) -> AiAuditResult:
    frames: list[AiFrameReview] = []
    findings: list[AiFinding] = []
    rule_ids = [str(guide.get("ruleId", "")) for guide in payload.guides]

    for frame in payload.frames:
        frame_id = str(frame.get("id", "unknown"))
        frame_name = str(frame.get("name", "Unnamed frame"))
        nodes = frame.get("nodes", [])
        text_nodes = [node for node in nodes if node.get("type") == "TEXT"]
        non_auto_layout = frame.get("childrenCount", 0) and frame.get("layoutMode") == "NONE"
        small_interactive = [
            node for node in nodes
            if any(keyword in str(node.get("name", "")).lower() for keyword in ["button", "btn", "tab", "link"])
            and ((node.get("width") or 0) < 44 or (node.get("height") or 0) < 44)
        ]
        ai_score = max(45, 88 - (12 if non_auto_layout else 0) - len(small_interactive) * 5)
        problems = []
        if non_auto_layout:
            problems.append("자식 요소가 있는 프레임이지만 오토레이아웃이 적용되어 있지 않습니다.")
        if small_interactive:
            problems.append("일부 인터랙션 요소의 터치 영역이 44px보다 작을 가능성이 있습니다.")
        if not text_nodes:
            problems.append("텍스트 레이어가 없어 타이포그래피 가이드 적용 여부를 판단하기 어렵습니다.")
        strengths = ["프레임 구조와 레이어 정보를 정상적으로 수집했습니다."]
        matched_items = [
            AiFrameChecklistItem(
                nodeId=frame_id,
                nodeName=frame_name,
                ruleId=rule_ids[0] if rule_ids else "overall",
                guide="overall",
                title="프레임 데이터 수집 성공",
                evidence=f"{len(nodes)}개 노드와 프레임 크기 {frame.get('width')}x{frame.get('height')}를 확인했습니다.",
                impact="AI가 GUI 가이드와 비교할 수 있는 기본 정보가 확보되었습니다.",
                recommendation="현재 수집 범위를 유지하고 고객사 rule을 추가해 판정 정확도를 높이세요.",
            )
        ]
        violated_items = []
        if non_auto_layout:
            violated_items.append(
                AiFrameChecklistItem(
                    nodeId=frame_id,
                    nodeName=frame_name,
                    ruleId=rule_ids[0] if rule_ids else "layout",
                    guide="layout",
                    title="오토레이아웃 미적용",
                    evidence=f"{frame_name} layoutMode가 NONE이고 childrenCount가 {frame.get('childrenCount')}입니다.",
                    impact="레이어 정렬과 반응형 유지보수가 어려울 수 있습니다.",
                    recommendation="자식 요소가 있는 주요 프레임에는 HORIZONTAL 또는 VERTICAL 오토레이아웃을 적용하세요.",
                )
            )
        for node in small_interactive[:3]:
            violated_items.append(
                AiFrameChecklistItem(
                    nodeId=str(node.get("id") or frame_id),
                    nodeName=str(node.get("name") or "interactive node"),
                    ruleId=rule_ids[-1] if rule_ids else "accessibility",
                    guide="accessibility",
                    title="터치 타깃 크기 부족",
                    evidence=f"{node.get('name')} 크기 {node.get('width')}x{node.get('height')}px가 권장 44x44px보다 작습니다.",
                    impact="모바일/터치 환경에서 조작성이 떨어질 수 있습니다.",
                    recommendation="터치 가능한 버튼/링크/탭은 최소 44x44px 이상으로 조정하세요.",
                )
            )

        frames.append(
            AiFrameReview(
                frameId=frame_id,
                frameName=frame_name,
                complianceScore=ai_score,
                summary=f"Mock 판정: {frame_name}의 정합률은 {ai_score}%입니다.",
                keyProblems=problems,
                strengths=strengths,
                matchedItems=matched_items,
                violatedItems=violated_items,
            )
        )

        if problems:
            findings.append(
                AiFinding(
                    frameId=frame_id,
                    frameName=frame_name,
                    nodeId=frame_id,
                    severity="minor",
                    guide="layout",
                    title=problems[0],
                    evidence=f"{frame_name} frame data",
                    recommendation="GUI 가이드 기준에 맞게 구조, spacing, 접근성 요소를 점검하세요.",
                    relatedRuleIds=rule_ids[:2],
                )
            )
        else:
            findings.append(
                AiFinding(
                    frameId=frame_id,
                    frameName=frame_name,
                    nodeId=frame_id,
                    severity="positive",
                    guide="overall",
                    title="프레임 데이터 기준 주요 위반 가능성이 낮습니다.",
                    evidence=f"{len(nodes)}개 노드 수집",
                    recommendation="현재 구조를 유지하되 실제 고객사 상세 가이드 기준으로 추가 검토하세요.",
                    relatedRuleIds=rule_ids[:2],
                )
            )

    overall = round(sum(frame.complianceScore for frame in frames) / max(1, len(frames)))
    return AiAuditResult(
        overallCompliance=overall,
        summary=f"Mock AI 검사 결과: 총 {len(frames)}개 프레임의 평균 정합률은 {overall}%입니다.",
        frames=frames,
        findings=findings[:60],
    )
