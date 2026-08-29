import { createProvider } from '@earendil-works/pi-ai';
import { openaiCodexProvider } from '@earendil-works/pi-ai/providers/openai-codex';
import { setProvider } from '@flue/runtime';
import { CODEX_BACKEND_BASE_URL, codexResponsesApi } from './api';
import { getCodexAuthStub } from './stub';

export function registerCodexProvider(): void {
  const builtin = openaiCodexProvider();
  setProvider(
    createProvider({
      id: 'openai-codex',
      name: builtin.name,
      // Pi’s adapter turns this into https://chatgpt.com/backend-api/codex/responses.
      // The legacy /backend-api/responses alias currently returns Cloudflare HTML.
      baseUrl: CODEX_BACKEND_BASE_URL,
      auth: {
        apiKey: {
          name: 'OpenAI Codex (ChatGPT Plus/Pro)',
          async resolve() {
            const access = await getCodexAuthStub().getAccessToken();
            if (!access) {
              throw new Error(
                'No ChatGPT Codex subscription is connected. Sign in with ChatGPT in Cloud Pi, then try again.',
              );
            }
            return { auth: { apiKey: access }, source: 'Codex OAuth' };
          },
        },
      },
      models: [...builtin.getModels()],
      api: codexResponsesApi(),
    }),
  );
}
