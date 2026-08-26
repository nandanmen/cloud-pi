import { createProvider } from '@earendil-works/pi-ai';
import { openAICodexResponsesApi } from '@earendil-works/pi-ai/api/openai-codex-responses.lazy';
import { OPENAI_CODEX_MODELS } from '@earendil-works/pi-ai/providers/openai-codex.models';
import { setProvider } from '@flue/runtime';
import { modelsFromCatalog } from './catalog';
import { getCodexAuthStub } from './stub';

export function registerCodexProvider(): void {
  setProvider(
    createProvider({
      id: 'openai-codex',
      name: 'OpenAI Codex',
      baseUrl: 'https://chatgpt.com/backend-api',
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
      models: modelsFromCatalog(OPENAI_CODEX_MODELS),
      api: openAICodexResponsesApi(),
    }),
  );
}
