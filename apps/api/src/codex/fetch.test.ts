import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CodexOAuthError } from './html-error';
import { CODEX_USER_AGENT, withCodexUserAgent, wrapCodexFetch } from './fetch';

test('replaces Pi’s Workers User-Agent with the CLI fingerprint', () => {
  const headers = withCodexUserAgent({ 'User-Agent': 'pi (browser)', Authorization: 'Bearer tok' });
  assert.equal(headers.get('User-Agent'), CODEX_USER_AGENT);
  assert.equal(headers.get('Authorization'), 'Bearer tok');
});

test('wrapCodexFetch rejects HTML challenge pages before JSON parsing', async () => {
  const fetchImpl: typeof fetch = async () =>
    new Response('<!DOCTYPE html><html>Just a moment</html>', {
      status: 403,
      headers: {
        'content-type': 'text/html',
        'cf-mitigated': 'challenge',
      },
    });

  await assert.rejects(
    () => wrapCodexFetch(fetchImpl)('https://chatgpt.com/backend-api/codex/responses'),
    (error: unknown) => {
      assert.equal(error instanceof CodexOAuthError, true);
      assert.match((error as Error).message, /codex\/responses/);
      assert.match((error as Error).message, /HTML \(403\)/);
      return true;
    },
  );
});
