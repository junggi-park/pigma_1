# Pigma Project Brief

## One-line Summary

Pigma는 GUI 가이드 규칙 JSON을 입력받아 LLM 응답을 생성하고, 그 결과를 피그마 플러그인 화면과 필요 시 캔버스에 표시하는 프로토타입이다.

## Goal

초기 목표는 개발사와 논의 가능한 수준의 샘플과 문서 초안을 만드는 것이다. 이후 규칙 JSON 스키마, LLM 연동 방식, 보안 구조, 피그마 캔버스 반영 범위를 확정한다.

## Primary Users

- 기획자: GUI 가이드와 요구사항을 정리한다.
- 디자이너: 피그마 안에서 결과를 확인한다.
- 개발사: 플러그인 구조, LLM 연동 방식, 운영 요구사항을 검토한다.

## Prototype Scope

- GUI rule JSON 입력
- JSON 검증
- LLM 프롬프트 생성
- Mock LLM 응답 표시
- 선택적으로 OpenAI Responses API 호출 시도
- 생성 결과를 피그마 캔버스에 텍스트로 삽입

## Out of Scope for Prototype

- 사용자 로그인
- 결제 및 사용량 관리
- 서버 기반 API 프록시
- 고급 디자인 시스템 동기화
- 피그마 노드 자동 생성

## Success Criteria

- 피그마 개발 플러그인으로 로드할 수 있다.
- 샘플 JSON으로 응답을 생성할 수 있다.
- 개발사에 전달할 기본 요구사항과 질문 목록이 준비된다.
