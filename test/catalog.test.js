import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG_TTL_MS, createCatalog, summarizeModels } from '../src/catalog.js';
import { CATALOG_MODELS, supported } from './helpers/fake-together.js';

test('the catalog gives each model its capabilities, features, price and status', () => {
  const models = summarizeModels(CATALOG_MODELS);
  assert.deepEqual(models.get('zai-org/GLM-5.3-Flash'), {
    id: 'zai-org/GLM-5.3-Flash',
    name: 'GLM-5.3-Flash',
    chat: true,
    images: false,
    tools: true,
    reasoning: true,
    deprecated: false,
    price: { input: 0.15, output: 0.5, cached: 0.03 },
  });
  assert.equal(models.get('nvidia/NVIDIA-Nemotron-3.5-Super-VL').images, true);
  assert.deepEqual(models.get('Qwen/Qwen3.5-9B').price, {
    input: 0.17,
    output: 0.25,
    cached: null,
  });
  assert.equal(models.get('meta-models/Muse-Glimmer-30B').deprecated, true);
  assert.equal(models.get('Prism-ML/Ternary-Bonsai-27B').tools, false);
  assert.deepEqual(models.get('Prism-ML/Ternary-Bonsai-27B').price, {
    input: 0,
    output: 0,
    cached: null,
  });
  assert.equal(
    models.get('black-forest-labs/FLUX.2-dev').chat,
    false,
    'an image model cannot chat',
  );
  assert.equal(models.get('black-forest-labs/FLUX.2-dev').price, null, 'no price: unknown');
});

test('odd entries are read safely; both the name and the serverless endpoint are keys', () => {
  const odd = summarizeModels([
    null,
    { id: 'x' },
    { ...supported('acme/model-a'), serverlessEndpoint: 'acme/model-a-serverless' },
    { ...supported('acme/model-b'), pricing: { input: 'free', output: -1 } },
  ]);
  assert.deepEqual([...odd.keys()], ['acme/model-a', 'acme/model-a-serverless', 'acme/model-b']);
  assert.equal(odd.get('acme/model-b').price, null);
  assert.equal(summarizeModels(undefined).size, 0);
});

test('the list is read once, again after 12 hours, and kept on failure', async () => {
  let now = 1_000_000;
  let calls = 0;
  let fail = false;
  const errors = [];
  const catalog = createCatalog({
    fetchModels: async () => {
      calls += 1;
      if (fail) {
        throw new Error('down');
      }
      return CATALOG_MODELS;
    },
    now: () => now,
    onError: (err) => errors.push(err.message),
  });
  assert.equal(catalog.loaded(), false);
  assert.equal(catalog.name('zai-org/GLM-5.3-Flash'), 'GLM-5.3 Flash');
  assert.deepEqual(
    catalog.price('zai-org/GLM-5.3-Flash'),
    { input: 0.15, cached: 0.03, output: 0.5 },
    'the docs price of a preset before the list',
  );
  assert.equal(catalog.price('openai/gpt-oss-120b'), null);
  await catalog.ensure();
  await catalog.ensure();
  assert.equal(calls, 1);
  assert.deepEqual(catalog.price('openai/gpt-oss-120b'), {
    input: 0.15,
    output: 0.6,
    cached: null,
  });
  assert.equal(catalog.name('openai/gpt-oss-120b'), 'gpt-oss-120b', 'the display name of the list');
  assert.equal(catalog.info('nope'), undefined);
  assert.equal(catalog.info(null), undefined);
  now += CATALOG_TTL_MS + 1;
  fail = true;
  await catalog.ensure();
  assert.equal(calls, 2);
  assert.deepEqual(errors, ['down']);
  assert.ok(catalog.info('openai/gpt-oss-120b'), 'the old list stays');
  await catalog.ensure();
  assert.equal(calls, 2, 'no new try within 10 minutes of a failure');
  assert.equal(catalog.name(null), '–');
  assert.equal(catalog.name('acme/unknown'), 'acme/unknown');
  assert.equal(catalog.price(null), null);
});

test('a list read by the key check is kept; an empty one is ignored', () => {
  const catalog = createCatalog({ fetchModels: async () => [] });
  catalog.accept([]);
  assert.equal(catalog.loaded(), false);
  catalog.accept(CATALOG_MODELS);
  assert.equal(catalog.loaded(), true);
});
