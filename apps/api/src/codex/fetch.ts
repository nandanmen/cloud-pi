import { CodexOAuthError, formatChatGptHtmlError, isHtmlChallengeResponse } from './html-error';

/**
 * Pi’s Codex adapter sets `User-Agent: pi (browser)` when `node:os` is missing
 * (Cloudflare Workers). ChatGPT’s CDN often answers that fingerprint with HTML
 * instead of SSE. Use the same Node-shaped UA Pi sends from the CLI.
 */
export const CODEX_USER_AGENT = 'pi (linux 6.12.0; x64)';

export function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

export function withCodexUserAgent(headersInit?: HeadersInit): Headers {
  const headers = new Headers(headersInit);
  const userAgent = headers.get('User-Agent');
  if (!userAgent || userAgent === 'pi (browser)') {
    headers.set('User-Agent', CODEX_USER_AGENT);
  }
  return headers;
}

export function wrapCodexFetch(fetchImpl: typeof fetch = fetch): typeof fetch {
  return async (input, init) => {
    const response = await fetchImpl(input, {
      ...init,
      headers: withCodexUserAgent(init?.headers),
    });
    if (isHtmlChallengeResponse(response)) {
      const body = await response.clone().text();
      throw new CodexOAuthError(formatChatGptHtmlError(response, body, requestUrl(input)));
    }
    return response;
  };
}
