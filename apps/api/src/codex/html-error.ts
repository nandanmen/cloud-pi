export class CodexOAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CodexOAuthError';
  }
}

const HTML_HINT = /<!doctype html|<html[\s>]|cf-error-details|just a moment|enable javascript and cookies/i;

export function isHtmlContentType(contentType: string | null | undefined): boolean {
  return (contentType ?? '').toLowerCase().includes('text/html');
}

export function isCloudflareChallenge(response: Response): boolean {
  return response.headers.get('cf-mitigated')?.toLowerCase() === 'challenge';
}

export function isHtmlChallengeResponse(response: Response): boolean {
  return isCloudflareChallenge(response) || isHtmlContentType(response.headers.get('content-type'));
}

export function bodyLooksLikeHtml(body: string): boolean {
  const head = body.slice(0, 800);
  return HTML_HINT.test(head);
}

export function formatChatGptHtmlError(response: Response, body: string, url: string): string {
  const status = `${response.status}${response.statusText ? ` ${response.statusText}` : ''}`;
  const challenge = isCloudflareChallenge(response) ? ' Cloudflare flagged the request (`cf-mitigated: challenge`).' : '';
  const snippet = body.replace(/\s+/g, ' ').trim().slice(0, 180);
  return [
    `ChatGPT returned HTML (${status}) from ${url} instead of the Codex API.${challenge}`,
    'Cloud Pi uses Pi’s ChatGPT Plus/Pro OAuth flow and must call https://chatgpt.com/backend-api/codex/responses over SSE.',
    'The legacy https://chatgpt.com/backend-api/responses path and WebSocket upgrades are often answered with a Cloudflare browser-challenge page.',
    'Datacenter IPs (including deployed Cloudflare Workers) are frequently blocked even with a valid login; try local `pnpm dev` if production fails.',
    snippet ? `Response starts with: ${snippet}` : undefined,
  ]
    .filter(Boolean)
    .join(' ');
}
