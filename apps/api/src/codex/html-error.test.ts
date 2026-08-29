import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  bodyLooksLikeHtml,
  formatChatGptHtmlError,
  isHtmlChallengeResponse,
} from './html-error';

test('detects Cloudflare HTML challenges from headers', () => {
  const html = new Response('<!DOCTYPE html><html><body>Just a moment...</body></html>', {
    status: 403,
    headers: { 'content-type': 'text/html; charset=UTF-8', 'cf-mitigated': 'challenge' },
  });
  assert.equal(isHtmlChallengeResponse(html), true);
  assert.equal(bodyLooksLikeHtml('<!DOCTYPE html><html>challenge</html>'), true);

  const json = new Response('{"error":"deviceauth_authorization_pending"}', {
    status: 403,
    headers: { 'content-type': 'application/json' },
  });
  assert.equal(isHtmlChallengeResponse(json), false);
});

test('explains the Codex HTML failure instead of echoing markup', () => {
  const response = new Response('<html>blocked</html>', {
    status: 403,
    statusText: 'Forbidden',
    headers: { 'content-type': 'text/html', 'cf-mitigated': 'challenge' },
  });
  const message = formatChatGptHtmlError(
    response,
    '<html>Just a moment...</html>',
    'https://chatgpt.com/backend-api/responses',
  );
  assert.match(message, /HTML \(403 Forbidden\)/);
  assert.match(message, /codex\/responses/);
  assert.match(message, /cf-mitigated: challenge/);
  assert.doesNotMatch(message, /<!DOCTYPE/);
});
