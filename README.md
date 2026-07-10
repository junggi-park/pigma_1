# Pigma

Vue + TypeScript 기반 Figma 플러그인 테스트 프로젝트입니다.

## 기능

- 선택된 프레임 검사
- 현재 페이지의 전체 프레임 검사
- 고객사 rule JSON 형태의 GUI 가이드 기반 판별
  - `layout.json`
  - `spacing.json`
  - `typography.json`
  - `color.json`
  - `accessibility.json`
- 프레임 정보 요약
- 통과, 경고, 실패 항목 분류
- 프레임별 점수 표시

## 개발

```bash
npm install
npm run build
```

빌드 결과는 `dist/`에 생성됩니다.

## Figma에서 테스트

Figma desktop 앱에서:

```txt
Plugins > Development > Import plugin from manifest...
```

그 다음 아래 파일을 선택하세요.

```txt
dist/manifest.json
```

## GUI 가이드 JSON

임시 GUI 가이드는 `src/guides/*.json`에 있습니다. 각 파일은 고객사 샘플과 같은 rule 문서 형태입니다.

```json
{
  "ruleId": "R-TMP-LAYOUT-001",
  "version": "1.0.0",
  "category": "layout",
  "component": {
    "name": "Frame",
    "scope": "Structure & Auto Layout"
  },
  "title": "프레임은 최소 크기와 구조 기준을 만족해야 한다",
  "description": "검사 설명",
  "status": "candidate",
  "audit_mode": "auto",
  "measurability": "static",
  "condition": [
    {
      "type": "frame_min_size",
      "target": "Frame",
      "minWidth": 320,
      "minHeight": 240
    }
  ],
  "logic": "AND",
  "result": {
    "pass": "통과 기준 설명",
    "fail": "실패 기준 설명"
  },
  "source": {
    "doc": "TMP_GUI_Guideline",
    "version": "1.0",
    "page": 1,
    "section": "1.1 Layout"
  },
  "related_rules": []
}
```

현재 플러그인에서 자동 검사로 지원하는 `condition.type`은 다음과 같습니다.

```txt
frame_min_size
auto_layout_required
max_layer_depth
allowed_corner_radius
grid_alignment
auto_layout_gap
text_font_size
text_font_family
text_line_height_ratio
fill_palette_distance
fill_min_opacity
background_opacity
effect_usage
text_not_empty
text_contrast
touch_target
```

고객사 rule JSON을 추가할 때는 `src/guides/*.json`에 같은 형태로 넣고, 새로운 `condition.type`이 생기면 `src/plugin/main.ts`의 `auditCondition`에 검사 로직을 추가하면 됩니다. JSON을 수정한 뒤 `npm run build`를 다시 실행하면 플러그인에 반영됩니다.

## AI 서버

Python 서버는 `server/`에 있습니다.

```bash
cd server
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

`.env`에 Gemini 키를 넣습니다.

```txt
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-2.5-pro
MOCK_AI=false
```

서버 실행:

```bash
uvicorn main:app --host localhost --port 8787 --reload
```

키 없이 연결만 테스트하려면 `.env`에서 `MOCK_AI=true`로 바꾸면 됩니다.

## 테스트 순서

1. AI 서버 실행

```bash
cd server
source .venv/bin/activate
uvicorn main:app --host 127.0.0.1 --port 8787 --reload
```

2. 플러그인 빌드

```bash
npm run build
```

3. Figma Desktop에서 `Plugins > Development > Import plugin from manifest...` 실행

4. `dist/manifest.json` 선택

5. Figma에서 테스트 프레임 선택 후 `Plugins > Development > Pigma` 실행

6. `선택 검사`, `전체 검사`, `선택 AI 검사`, `전체 AI 검사` 버튼으로 결과 확인
