# Development Plan Draft

## Phase 1: Prototype

- Create Figma plugin shell
- Add GUI guide JSON input
- Add mock LLM response generation
- Add optional direct LLM API draft mode
- Insert generated text into canvas

## Phase 2: Production Architecture

- Add TypeScript build setup
- Define JSON schema and validation
- Build backend proxy for LLM calls
- Add secure environment variable handling
- Add logging, retry, and rate limit strategy

## Phase 3: Product Features

- Save guide and response history
- Add prompt templates
- Support multiple output formats
- Generate Figma frames or components from structured LLM output
- Add collaboration and review workflow

## Recommended Technical Stack

- Figma Plugin API
- TypeScript
- Vite or esbuild
- Backend proxy: Node.js, Python, or serverless runtime
- LLM provider: OpenAI Responses API first, with provider abstraction later

## Risks

- Direct client-side API key handling is not suitable for production.
- LLM output may be inconsistent without strict output schemas.
- Figma plugin permissions and network access need review before release.
- Canvas generation can become complex if the scope expands beyond text insertion.
