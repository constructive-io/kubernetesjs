# Dashboard AI chat

The dashboard uses `@agentic-kit/chat` for Ollama. Use `stream(model, context)`
for incremental replies and `complete(model, context)` when only the final
assistant message is needed.

```ts
import { complete, getMessageText, OllamaAdapter, stream } from '@agentic-kit/chat';

const model = new OllamaAdapter('http://localhost:11434').createModel('mistral');
const context = {
  messages: [{ role: 'user' as const, content: 'Hello', timestamp: Date.now() }],
};

for await (const event of stream(model, context)) {
  if (event.type === 'error') throw new Error(event.error.errorMessage);
  if (event.type === 'text_delta') console.log(event.delta);
}

const reply = await complete(model, context);
if (reply.stopReason === 'error' || reply.stopReason === 'aborted') {
  throw new Error(reply.errorMessage);
}
console.log(getMessageText(reply));
```

`OllamaClient` from the same package is used for model listing, pulling and
deletion. Bradie is not an Agentic Kit chat adapter: the dashboard uses
`Bradie` from `@agentic-kit/bradie` directly. Bradie requires an initialized
project; the dashboard's project creation control is not implemented.
