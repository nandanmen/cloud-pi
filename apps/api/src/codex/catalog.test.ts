import assert from 'node:assert/strict';
import { test } from 'node:test';
import { modelsFromCatalog } from './catalog';

test('modelsFromCatalog flattens nested Pi catalogs and passes through flat maps', () => {
  const nested = {
    'openai-codex-responses': {
      'gpt-5.5': {
        id: 'gpt-5.5',
        name: 'GPT-5.5',
        api: 'openai-codex-responses',
        provider: 'openai-codex',
      },
    },
  };
  assert.deepEqual(
    modelsFromCatalog(nested).map((model) => model.id),
    ['gpt-5.5'],
  );

  const flat = {
    'gpt-5.5': {
      id: 'gpt-5.5',
      name: 'GPT-5.5',
      api: 'openai-codex-responses',
      provider: 'openai-codex',
    },
  };
  assert.deepEqual(
    modelsFromCatalog(flat).map((model) => model.id),
    ['gpt-5.5'],
  );
});
