import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CodexAuthStore, type CodexAuthStorage } from './auth-object';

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

function memoryStorage(): CodexAuthStorage {
  const map = new Map<string, unknown>();
  return {
    async get<T = unknown>(key: string) {
      return map.get(key) as T | undefined;
    },
    async put(key: string, value: unknown) {
      map.set(key, value);
    },
    async delete(key: string) {
      map.delete(key);
    },
  };
}

test('CodexAuthStore completes device-code login and refreshes under the same keys', async () => {
  const access = jwtWithAccount();
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    if (url.endsWith('/usercode')) {
      return jsonResponse(200, {
        device_auth_id: 'dev-1',
        user_code: 'WXYZ-7890',
        interval: '5',
      });
    }
    if (url.includes('/deviceauth/token')) {
      return jsonResponse(200, {
        authorization_code: 'auth-code',
        code_verifier: 'verifier',
      });
    }
    if (url.endsWith('/oauth/token')) {
      return jsonResponse(200, {
        access_token: access,
        refresh_token: 'refresh-1',
        expires_in: 3600,
      });
    }
    throw new Error(`unexpected url ${url}`);
  };

  const store = new CodexAuthStore(memoryStorage(), fetchImpl);
  const started = await store.startLogin();
  assert.equal(started.userCode, 'WXYZ-7890');

  const pending = await store.pollLogin('missing');
  assert.equal(pending.status, 'expired');

  const complete = await store.pollLogin(started.loginId);
  assert.equal(complete.status, 'complete');

  const status = await store.status();
  assert.deepEqual(status, {
    connected: true,
    accountId: ACCOUNT_ID,
    expiresAt: status.connected ? status.expiresAt : 0,
  });
  assert.equal(status.connected, true);

  const token = await store.getAccessToken();
  assert.equal(token, access);

  await store.logout();
  assert.deepEqual(await store.status(), { connected: false });
  assert.equal(await store.getAccessToken(), null);
});
