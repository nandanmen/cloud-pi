import { CodexOAuthError, formatChatGptHtmlError, isHtmlChallengeResponse } from './html-error';

const CLIENT_ID = 'app_EMoamEEZ73f0CkXaXp7hrann';
const AUTH_BASE_URL = 'https://auth.openai.com';
const TOKEN_URL = `${AUTH_BASE_URL}/oauth/token`;
const DEVICE_USER_CODE_URL = `${AUTH_BASE_URL}/api/accounts/deviceauth/usercode`;
const DEVICE_TOKEN_URL = `${AUTH_BASE_URL}/api/accounts/deviceauth/token`;
const DEVICE_REDIRECT_URI = `${AUTH_BASE_URL}/deviceauth/callback`;
const JWT_CLAIM_PATH = 'https://api.openai.com/auth';

export const DEVICE_VERIFICATION_URI = `${AUTH_BASE_URL}/codex/device`;
export const DEVICE_CODE_TIMEOUT_SECONDS = 15 * 60;
export const ACCESS_TOKEN_REFRESH_SKEW_MS = 60_000;

export type CodexCredential = {
  type: 'oauth';
  access: string;
  refresh: string;
  expires: number;
  accountId: string;
};

export type DeviceAuthStart = {
  deviceAuthId: string;
  userCode: string;
  intervalSeconds: number;
};

export type DeviceAuthPoll =
  | { status: 'pending' }
  | { status: 'slow_down' }
  | { status: 'complete'; authorizationCode: string; codeVerifier: string }
  | { status: 'failed'; message: string };

type TokenOperation = 'exchange' | 'refresh';

type JwtPayload = {
  [JWT_CLAIM_PATH]?: {
    chatgpt_account_id?: string;
  };
};

export { CodexOAuthError } from './html-error';

export async function startDeviceAuth(
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<DeviceAuthStart> {
  const response = await fetchImpl(DEVICE_USER_CODE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: CLIENT_ID }),
    signal,
  });
  await throwIfHtmlChallenge(response, DEVICE_USER_CODE_URL);

  if (!response.ok) {
    if (response.status === 404) {
      throw new CodexOAuthError(
        'ChatGPT device-code login is not enabled for this account. Enable it in ChatGPT security settings and try again.',
      );
    }
    const body = await response.text().catch(() => '');
    throw new CodexOAuthError(
      `Codex device-code request failed (${response.status})${body ? `: ${body}` : ''}`,
    );
  }

  const json: unknown = await response.json();
  if (!isRecord(json)) {
    throw new CodexOAuthError('Invalid Codex device-code response');
  }

  const intervalSeconds =
    typeof json.interval === 'string' ? Number(json.interval.trim()) : json.interval;
  if (
    typeof json.device_auth_id !== 'string' ||
    json.device_auth_id.length === 0 ||
    typeof json.user_code !== 'string' ||
    json.user_code.length === 0 ||
    typeof intervalSeconds !== 'number' ||
    !Number.isFinite(intervalSeconds) ||
    intervalSeconds < 0
  ) {
    throw new CodexOAuthError(`Invalid Codex device-code response: ${JSON.stringify(json)}`);
  }

  return {
    deviceAuthId: json.device_auth_id,
    userCode: json.user_code,
    intervalSeconds,
  };
}

export async function pollDeviceAuth(
  device: DeviceAuthStart,
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<DeviceAuthPoll> {
  const response = await fetchImpl(DEVICE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      device_auth_id: device.deviceAuthId,
      user_code: device.userCode,
    }),
    signal,
  });
  if (isHtmlChallengeResponse(response)) {
    const body = await response.text().catch(() => '');
    return {
      status: 'failed',
      message: formatChatGptHtmlError(response, body, DEVICE_TOKEN_URL),
    };
  }

  if (response.ok) {
    const json: unknown = await response.json();
    if (
      !isRecord(json) ||
      typeof json.authorization_code !== 'string' ||
      json.authorization_code.length === 0 ||
      typeof json.code_verifier !== 'string' ||
      json.code_verifier.length === 0
    ) {
      return {
        status: 'failed',
        message: `Invalid Codex device-auth token response: ${JSON.stringify(json)}`,
      };
    }
    return {
      status: 'complete',
      authorizationCode: json.authorization_code,
      codeVerifier: json.code_verifier,
    };
  }

  if (response.status === 403 || response.status === 404) {
    return { status: 'pending' };
  }

  const responseBody = await response.text().catch(() => '');
  const errorCode = readOAuthErrorCode(responseBody);
  if (errorCode === 'deviceauth_authorization_pending') {
    return { status: 'pending' };
  }
  if (errorCode === 'slow_down') {
    return { status: 'slow_down' };
  }

  return {
    status: 'failed',
    message: `Codex device auth failed (${response.status})${responseBody ? `: ${responseBody}` : ''}`,
  };
}

export async function exchangeDeviceAuthorization(
  authorizationCode: string,
  codeVerifier: string,
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<CodexCredential> {
  return readTokenResponse(
    await fetchImpl(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: CLIENT_ID,
        code: authorizationCode,
        code_verifier: codeVerifier,
        redirect_uri: DEVICE_REDIRECT_URI,
      }),
      signal,
    }),
    'exchange',
  );
}

export async function refreshCodexCredential(
  refreshToken: string,
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<CodexCredential> {
  return readTokenResponse(
    await fetchImpl(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: CLIENT_ID,
      }),
      signal,
    }),
    'refresh',
  );
}

export function credentialNeedsRefresh(
  credential: CodexCredential,
  now = Date.now(),
  skewMs = ACCESS_TOKEN_REFRESH_SKEW_MS,
): boolean {
  return credential.expires - skewMs <= now;
}

export function accountIdFromAccessToken(accessToken: string): string {
  const payload = decodeJwtPayload(accessToken);
  const accountId = payload?.[JWT_CLAIM_PATH]?.chatgpt_account_id;
  if (typeof accountId !== 'string' || accountId.length === 0) {
    throw new CodexOAuthError('Failed to extract ChatGPT account id from Codex access token');
  }
  return accountId;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readOAuthErrorCode(body: string): string | undefined {
  try {
    const json: unknown = JSON.parse(body);
    if (!isRecord(json)) return undefined;
    const error = json.error;
    if (typeof error === 'string') return error;
    if (isRecord(error) && typeof error.code === 'string') return error.code;
    return undefined;
  } catch {
    return undefined;
  }
}

async function throwIfHtmlChallenge(response: Response, url: string): Promise<void> {
  if (!isHtmlChallengeResponse(response)) return;
  const body = await response.text().catch(() => '');
  throw new CodexOAuthError(formatChatGptHtmlError(response, body, url));
}

async function readTokenResponse(
  response: Response,
  operation: TokenOperation,
): Promise<CodexCredential> {
  await throwIfHtmlChallenge(response, TOKEN_URL);
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new CodexOAuthError(
      `Codex token ${operation} failed (${response.status}): ${text || response.statusText}`,
    );
  }

  const json: unknown = await response.json();
  if (
    !isRecord(json) ||
    typeof json.access_token !== 'string' ||
    typeof json.refresh_token !== 'string' ||
    typeof json.expires_in !== 'number'
  ) {
    throw new CodexOAuthError(`Codex token ${operation} response missing fields: ${JSON.stringify(json)}`);
  }

  return {
    type: 'oauth',
    access: json.access_token,
    refresh: json.refresh_token,
    expires: Date.now() + json.expires_in * 1000,
    accountId: accountIdFromAccessToken(json.access_token),
  };
}

function decodeJwtPayload(token: string): JwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = parts[1] ?? '';
    const padded = payload.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (payload.length % 4)) % 4);
    return JSON.parse(atob(padded)) as JwtPayload;
  } catch {
    return null;
  }
}
