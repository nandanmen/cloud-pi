import { env } from 'cloudflare:workers';
import type { CodexAuth } from './auth-object';

const CODEX_AUTH_NAME = 'cloud-pi';

type CodexEnv = {
  CODEX_AUTH: DurableObjectNamespace<CodexAuth>;
};

export function getCodexAuthStub(): DurableObjectStub<CodexAuth> {
  const namespace = (env as unknown as CodexEnv).CODEX_AUTH;
  if (!namespace) {
    throw new Error('CODEX_AUTH Durable Object binding is missing');
  }
  return namespace.getByName(CODEX_AUTH_NAME);
}
