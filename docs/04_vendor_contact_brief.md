# Vendor Contact Brief

## Project Summary

We want to build a Figma plugin that accepts GUI guideline rule JSON files, sends the interpreted request to an LLM, and displays the generated response inside the plugin UI. The first milestone is a working prototype, followed by a production-ready plugin with secure API integration.

## Materials to Share

- `README.md`
- `manifest.json`
- `code.js`
- `ui.html`
- `samples/gui-rule.sample.json`
- `docs/json/`
- `schemas/gui-guide.schema.json`
- `schemas/gui-rule.schema.json`
- `scripts/validate-guide.js`
- `docs/00_project_brief.md`
- `docs/01_requirements.md`
- `docs/02_design_draft.md`
- `docs/03_development_plan.md`

## Questions for Vendor

1. Can you build and maintain a Figma plugin using the official Figma Plugin API?
2. What backend structure do you recommend for secure LLM API calls?
3. How would you validate and version the GUI guide JSON schema?
4. Can you support structured LLM output that later maps to Figma nodes?
5. What is your estimated timeline for prototype, beta, and production release?
6. What testing process do you recommend for Figma plugin UI and API behavior?

## Initial Deliverables Expected from Vendor

- Technical architecture proposal
- Development estimate
- Security approach for API keys
- Prototype implementation plan
- Maintenance and deployment plan
