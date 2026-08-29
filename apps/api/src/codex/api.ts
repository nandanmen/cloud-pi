import type { ProviderStreams, StreamOptions } from '@earendil-works/pi-ai';
import { openAICodexResponsesApi } from '@earendil-works/pi-ai/api/openai-codex-responses.lazy';
import { wrapCodexFetch } from './fetch';

/** Same origin Pi uses. The Codex adapter appends `/codex/responses`. */
export const CODEX_BACKEND_BASE_URL = 'https://chatgpt.com/backend-api';

function withCodexTransport(options?: StreamOptions): StreamOptions {
  return {
    ...options,
    // `auto` tries chatgpt.com WebSockets first. Workers and many servers get an
    // HTML challenge on the upgrade, which Flue then reports as a generic API error.
    transport: 'sse',
    fetch: wrapCodexFetch(options?.fetch ?? globalThis.fetch),
  };
}

export function codexResponsesApi(): ProviderStreams {
  const inner = openAICodexResponsesApi();
  return {
    stream: (model, context, options) => inner.stream(model, context, withCodexTransport(options)),
    streamSimple: (model, context, options) =>
      inner.streamSimple(model, context, withCodexTransport(options)),
  };
}
