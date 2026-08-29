import { env } from 'cloudflare:workers';
import type { DurableObject } from 'cloudflare:workers';
import type { CodexLoginPoll, CodexLoginStart, CodexSessionStatus } from './auth-object';

/** Reserved FlueCloudPiAgent instance — not a user-facing conversation id. */
export const CODEX_AUTH_INSTANCE_NAME = '__cloud_pi_codex_oauth__';

/** RPC surface implemented on FlueCloudPiAgent via `withCodexAuth`. */
declare class CodexAuth extends DurableObject {
  startLogin(): Promise<CodexLoginStart>;
  pollLogin(loginId: string): Promise<CodexLoginPoll>;
  status(): Promise<CodexSessionStatus>;
  logout(): Promise<void>;
  getAccessToken(): Promise<string | null>;
}

type FlueEnv = {
  FLUE_CLOUD_PI_AGENT: DurableObjectNamespace<CodexAuth>;
};

export function getCodexAuthStub(): DurableObjectStub<CodexAuth> {
  const namespace = (env as unknown as FlueEnv).FLUE_CLOUD_PI_AGENT;
  if (!namespace) {
    throw new Error('FLUE_CLOUD_PI_AGENT Durable Object binding is missing');
  }
  return namespace.getByName(CODEX_AUTH_INSTANCE_NAME);
}
