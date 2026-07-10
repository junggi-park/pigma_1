# Design Draft

## Screen Structure

1. Header
   - Product name: Pigma
   - Context badge: GUI Guide to LLM

2. GUI Guide Input
   - JSON textarea
   - Sample loading action
   - Validation feedback

3. LLM Settings
   - Mode select: Mock response, OpenAI API draft
   - Model input
   - API key input for local prototype only

4. Actions
   - Generate
   - Insert response to canvas

5. Response Output
   - Markdown-like plain text preview
   - Error and loading states

## Interaction Notes

- The first prototype keeps the interaction explicit and inspectable.
- The plugin does not auto-send data while the user is editing JSON.
- The generated result remains visible until a new request succeeds or fails.
- Canvas insertion is opt-in.

## Future Design Direction

- JSON upload button
- Schema validation summary
- Prompt preview panel
- Response template selector
- History list
- Canvas generation options
