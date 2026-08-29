import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  accountIdFromAccessToken,
  credentialNeedsRefresh,
  exchangeDeviceAuthorization,
  pollDeviceAuth,
  refreshCodexCredential,
  startDeviceAuth,
} from './oauth';

const ACCOUNT_ID = 'acct_123';

function jwtWithAccount(accountId = ACCOUNT_ID): string {
  const header = btoa(JSON.stringify({ alg: 'none', typ: 'JWT' }));
  const payload = btoa(
    JSON.stringify({
      'https://api.openai.com/auth': { chatgpt_account_id: accountId },
    }),
  );
  return `${header}.${payload}.sig`;
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('startDeviceAuth reads the user code and poll interval', async () => {
  const fetchImpl: typeof fetch = async () =>
    jsonResponse(200, {
      device_auth_id: 'dev-1',
      user_code: 'WXYZ-7890',
      interval: '5',
    });

  await assert.doesNotReject(async () => {
    const started = await startDeviceAuth(undefined, fetchImpl);
    assert.deepEqual(started, {
      deviceAuthId: 'dev-1',
      userCode: 'WXYZ-7890',
      intervalSeconds: 5,
    });
  });
});

test('pollDeviceAuth maps pending, slow-down, and complete states', async () => {
  const device = { deviceAuthId: 'dev-1', userCode: 'WXYZ-7890', intervalSeconds: 5 };

  const pending = await pollDeviceAuth(device, undefined, async () => new Response('', { status: 403 }));
  assert.equal(pending.status, 'pending');

  const slow = await pollDeviceAuth(device, undefined, async () =>
    jsonResponse(400, { error: 'slow_down' }),
  );
  assert.equal(slow.status, 'slow_down');

  const complete = await pollDeviceAuth(device, undefined, async () =>
    jsonResponse(200, { authorization_code: 'auth-code', code_verifier: 'verifier' }),
  );
  assert.deepEqual(complete, {
    status: 'complete',
    authorizationCode: 'auth-code',
    codeVerifier: 'verifier',
  });

  const html = await pollDeviceAuth(device, undefined, async () =>
    new Response('<!DOCTYPE html><html>Just a moment</html>', {
      status: 403,
      headers: { 'content-type': 'text/html', 'cf-mitigated': 'challenge' },
    }),
  );
  assert.equal(html.status, 'failed');
  if (html.status === 'failed') {
    assert.match(html.message, /HTML \(403\)/);
    assert.match(html.message, /backend-api\/codex\/responses/);
  }
});

test('token exchange and refresh persist the ChatGPT account id', async () => {
  const access = jwtWithAccount();
  const fetchImpl: typeof fetch = async (_input, init) => {
    const body = String(init?.body);
    assert.match(body, /client_id=app_EMoamEEZ73f0CkXaXp7hrann/);
    return jsonResponse(200, {
      access_token: access,
      refresh_token: 'refresh-token',
      expires_in: 3600,
    });
  };

  const exchanged = await exchangeDeviceAuthorization('code', 'verifier', undefined, fetchImpl);
  assert.equal(exchanged.accountId, ACCOUNT_ID);
  assert.equal(exchanged.access, access);
  assert.equal(exchanged.refresh, 'refresh-token');
  assert.equal(accountIdFromAccessToken(access), ACCOUNT_ID);

  const refreshed = await refreshCodexCredential('refresh-token', undefined, fetchImpl);
  assert.equal(refreshed.accountId, ACCOUNT_ID);
  assert.equal(credentialNeedsRefresh(refreshed, refreshed.expires - 120_000), false);
  assert.equal(credentialNeedsRefresh(refreshed, refreshed.expires - 1_000), true);
  assert.equal(credentialNeedsRefresh(refreshed, refreshed.expires), true);
});
