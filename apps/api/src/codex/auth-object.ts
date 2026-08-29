import { DurableObject } from 'cloudflare:workers';
import { wrapCodexFetch } from './fetch';
import {
  DEVICE_CODE_TIMEOUT_SECONDS,
  DEVICE_VERIFICATION_URI,
  type CodexCredential,
  type DeviceAuthStart,
  exchangeDeviceAuthorization,
  pollDeviceAuth,
  refreshCodexCredential,
  startDeviceAuth,
  credentialNeedsRefresh,
} from './oauth';

export type CodexSessionStatus =
  | { connected: false }
  | { connected: true; accountId: string; expiresAt: number };

export type CodexLoginStart = {
  loginId: string;
  userCode: string;
  verificationUri: string;
  intervalSeconds: number;
  expiresInSeconds: number;
};

export type CodexLoginPoll =
  | { status: 'pending'; intervalSeconds: number }
  | { status: 'complete' }
  | { status: 'expired' }
  | { status: 'error'; message: string };

type PendingLogin = DeviceAuthStart & {
  loginId: string;
  expiresAt: number;
};

const CREDENTIAL_KEY = 'credential';
const LOGIN_KEY = 'login';
const codexFetch = wrapCodexFetch();

export class CodexAuth extends DurableObject {
  async startLogin(): Promise<CodexLoginStart> {
    const device = await startDeviceAuth(undefined, codexFetch);
    const login: PendingLogin = {
      loginId: crypto.randomUUID(),
      expiresAt: Date.now() + DEVICE_CODE_TIMEOUT_SECONDS * 1000,
      ...device,
    };
    await this.ctx.storage.put(LOGIN_KEY, login);
    return {
      loginId: login.loginId,
      userCode: login.userCode,
      verificationUri: DEVICE_VERIFICATION_URI,
      intervalSeconds: login.intervalSeconds,
      expiresInSeconds: DEVICE_CODE_TIMEOUT_SECONDS,
    };
  }

  async pollLogin(loginId: string): Promise<CodexLoginPoll> {
    const login = await this.ctx.storage.get<PendingLogin>(LOGIN_KEY);
    if (!login || login.loginId !== loginId) {
      return { status: 'expired' };
    }
    if (login.expiresAt <= Date.now()) {
      await this.ctx.storage.delete(LOGIN_KEY);
      return { status: 'expired' };
    }

    const poll = await pollDeviceAuth(login, undefined, codexFetch);
    switch (poll.status) {
      case 'pending':
        return { status: 'pending', intervalSeconds: login.intervalSeconds };
      case 'slow_down':
        return {
          status: 'pending',
          intervalSeconds: Math.max(login.intervalSeconds, 1) * 2,
        };
      case 'failed':
        await this.ctx.storage.delete(LOGIN_KEY);
        return { status: 'error', message: poll.message };
      case 'complete': {
        const credential = await exchangeDeviceAuthorization(
          poll.authorizationCode,
          poll.codeVerifier,
          undefined,
          codexFetch,
        );
        await this.ctx.storage.put(CREDENTIAL_KEY, credential);
        await this.ctx.storage.delete(LOGIN_KEY);
        return { status: 'complete' };
      }
      default: {
        const exhaustive: never = poll;
        return exhaustive;
      }
    }
  }

  async status(): Promise<CodexSessionStatus> {
    const credential = await this.ctx.storage.get<CodexCredential>(CREDENTIAL_KEY);
    if (!credential) return { connected: false };
    return {
      connected: true,
      accountId: credential.accountId,
      expiresAt: credential.expires,
    };
  }

  async logout(): Promise<void> {
    await this.ctx.storage.delete(CREDENTIAL_KEY);
    await this.ctx.storage.delete(LOGIN_KEY);
  }

  async getAccessToken(): Promise<string | null> {
    const credential = await this.ctx.storage.get<CodexCredential>(CREDENTIAL_KEY);
    if (!credential) return null;
    if (!credentialNeedsRefresh(credential)) return credential.access;

    try {
      const refreshed = await refreshCodexCredential(credential.refresh, undefined, codexFetch);
      await this.ctx.storage.put(CREDENTIAL_KEY, refreshed);
      return refreshed.access;
    } catch (error) {
      await this.ctx.storage.delete(CREDENTIAL_KEY);
      throw error;
    }
  }
}
