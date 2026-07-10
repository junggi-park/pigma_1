# Existing Source Analysis: Frame Guide Auditor

## Source

- Zip: `C:/Users/spirit/Downloads/frame-guide-auditor-source.zip`
- Local folder: `C:/Users/spirit/Documents/GitHub/frame-guide-auditor-source`

## Summary

The existing source is a more advanced version of the current Pigma prototype. It already implements a Figma plugin that reads bundled GUI rule JSON files, audits selected or page-level Figma frames, displays pass/warning/fail results, and optionally sends frame summaries to a local AI server.

## Project Structure

- `manifest.json`: Figma plugin manifest. Uses `dist/code.js` and `dist/index.html` after build.
- `src/guides/*.json`: GUI guideline rule JSON files.
- `src/plugin/main.ts`: Figma plugin main runtime and rule audit engine.
- `src/plugin/types.ts`: Shared request/response and audit result types.
- `src/ui/App.vue`: Vue UI for rule audit, AI audit, guide JSON viewing, filtering, and node focus.
- `server/main.py`: FastAPI AI review server using Gemini or mock mode.
- `vite.config.ts`: Vue single-file build into `dist`.

## Core Capabilities

1. Selected-frame audit
2. Current-page audit
3. Bundled rule JSON inspection
4. Condition-based static checks
5. Pass/warning/fail issue grouping
6. Per-frame score calculation
7. Figma node focusing from UI results
8. AI review through local backend server
9. Mock AI mode for keyless testing

## Supported Condition Types

The source already supports these `condition.type` values:

- `frame_min_size`
- `auto_layout_required`
- `max_layer_depth`
- `allowed_corner_radius`
- `grid_alignment`
- `auto_layout_gap`
- `text_font_size`
- `text_font_family`
- `text_line_height_ratio`
- `fill_palette_distance`
- `fill_min_opacity`
- `background_opacity`
- `effect_usage`
- `text_not_empty`
- `text_contrast`
- `touch_target`

These match the provided rule JSON files well and should become the first production audit scope for Pigma.

## Architecture Notes

The plugin keeps deterministic rule checks in the Figma plugin runtime and uses AI for review interpretation. This is the right product direction:

- Code should decide measurable pass/fail conditions.
- AI should explain findings, summarize impact, and propose fixes.
- Rule JSON should stay versioned and schema-validated.

## AI Server Contract

The FastAPI server exposes:

- `GET /health`
- `POST /audit`

The audit payload includes:

- `documentName`
- `pageName`
- `scope`
- `guides`
- `frames`

The AI response includes:

- `overallCompliance`
- `summary`
- `frames`
- `findings`

This is a useful contract for Pigma because it separates Figma data extraction from LLM reasoning.

## What Pigma Should Reuse

1. TypeScript + Vue + Vite build structure
2. `src/guides/*.json` bundled rule catalog pattern
3. `PluginRequest` / `AuditResponse` message contract
4. `auditCondition` dispatcher model
5. Figma node summarization for AI payloads
6. AI backend proxy pattern
7. Mock AI mode
8. Result UI with score, filters, and node focus

## What Needs Productization

1. Replace Gemini-only backend with provider abstraction or OpenAI-first backend if desired.
2. Add schema validation for rule JSON during build.
3. Split `src/plugin/main.ts` into smaller modules as the audit engine grows.
4. Add tests for each `condition.type`.
5. Define how new customer rule JSON files are added, reviewed, versioned, and released.
6. Decide whether AI results become comments, canvas annotations, or only plugin UI output.

## Recommended Next Step

Use the existing source as the base implementation rather than continuing with the plain HTML prototype. The current Pigma prototype is useful for explaining the concept, but the existing Frame Guide Auditor source is closer to the real product direction.

Recommended migration path:

1. Copy or merge the existing source structure into the Pigma repository.
2. Keep `docs/json` as the source reference folder.
3. Move production rule files into `src/guides`.
4. Add build-time JSON validation.
5. Rebrand UI/manifest from `Frame Guide Auditor` to `Pigma`.
6. Decide backend provider: mock, Gemini, OpenAI, or provider-agnostic.
