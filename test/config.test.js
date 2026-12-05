import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAT_MODELS,
  DEFAULT_CONFIG,
  IMAGE_MODEL_IDS,
  IMAGE_MODELS,
  IMAGE_READER,
  IMAGE_SIZES,
  MODELS,
  normalizeConfig,
  outputBudget,
  presetName,
  reasoningFor,
  resolveModel,
  ROUTER_MODELS,
} from '../src/config.js';

test('defaults fill an empty or broken configuration', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
  assert.deepEqual(normalizeConfig(null), DEFAULT_CONFIG);
  const config = normalizeConfig({
    api_key: '  tgp_v1_abc  ',
    model: 'gpt-5',
    fast_model: 'custom',
    custom_model: 'bad id with spaces',
    reasoning: 'max',
    max_tokens: '999999',
    image_model: 'dall-e',
    custom_image_model: ' black-forest-labs/FLUX.2-max ',
  });
  assert.equal(config.api_key, 'tgp_v1_abc');
  assert.equal(config.model, 'zai-org/GLM-5.3-Flash', 'an unknown model falls back');
  assert.equal(config.fast_model, 'custom');
  assert.equal(config.custom_model, '', 'an id that cannot be a model id is ignored');
  assert.equal(config.reasoning, 'none');
  assert.equal(config.max_tokens, 32000);
  assert.equal(config.image_model, 'black-forest-labs/FLUX.2-dev');
  assert.equal(config.custom_image_model, 'black-forest-labs/FLUX.2-max');
  assert.equal(normalizeConfig({ max_tokens: 'x' }).max_tokens, 8192);
  assert.equal(normalizeConfig({ max_tokens: 10 }).max_tokens, 1024);
  assert.equal(Object.hasOwn(normalizeConfig({ stream: true }), 'stream'), false);
});

test('each select keeps only its values, every preset is described', () => {
  assert.equal(normalizeConfig({ model: 'zai-org/GLM-5.3' }).model, 'zai-org/GLM-5.3');
  assert.equal(
    normalizeConfig({ fast_model: 'moonshotai/Kimi-K3.1-Pro' }).fast_model,
    'Qwen/Qwen3.5-9B',
    'a slow, costly model is not offered to the router',
  );
  for (const id of [...CHAT_MODELS, ...ROUTER_MODELS]) {
    assert.ok(MODELS[id], id);
    assert.ok(MODELS[id].price.input > 0 && MODELS[id].price.output > 0, id);
  }
  assert.equal(MODELS[IMAGE_READER].images, true);
  assert.ok(CHAT_MODELS.includes(IMAGE_READER));
  // Passthrough chat models need streaming: never a preset (docs).
  for (const id of [...CHAT_MODELS, ...ROUTER_MODELS]) {
    assert.ok(!/Qwen3\.[678]-|Qwen4-Max/.test(id), `${id} is a passthrough model`);
  }
  for (const id of IMAGE_MODEL_IDS) {
    assert.ok(IMAGE_MODELS[id].price > 0, id);
  }
  for (const { width, height } of Object.values(IMAGE_SIZES)) {
    assert.equal(width % 8, 0);
    assert.equal(height % 8, 0);
  }
});

test('a select set to "custom" calls the custom id, null when it is empty', () => {
  for (const id of ['openai/gpt-oss-120b', 'meta-llama/Llama-3.3-70B-Instruct-Turbo', 'a/b:fp8']) {
    const config = normalizeConfig({ model: 'custom', custom_model: ` ${id} ` });
    assert.equal(resolveModel(config, 'model'), id);
    assert.equal(resolveModel(config, 'fast_model'), 'Qwen/Qwen3.5-9B');
  }
  assert.equal(resolveModel(normalizeConfig({ model: 'custom' }), 'model'), null);
  const images = normalizeConfig({ image_model: 'custom', custom_image_model: 'x/y' });
  assert.equal(resolveModel(images, 'image_model'), 'x/y');
  assert.equal(resolveModel(normalizeConfig({ image_model: 'custom' }), 'image_model'), null);
  assert.equal(presetName('deepseek-ai/DeepSeek-V4.1-Flash-1017'), 'DeepSeek V4.1 Flash');
  assert.equal(presetName('black-forest-labs/FLUX.2-dev'), 'FLUX.2 [dev]');
  assert.equal(presetName('x-y'), 'x-y');
});

test('the reasoning parameters follow the kind of model', () => {
  assert.deepEqual(reasoningFor('toggle', 'none'), { reasoning: { enabled: false } });
  assert.deepEqual(reasoningFor('toggle', 'medium'), { reasoning: { enabled: true } });
  assert.deepEqual(reasoningFor('effort', 'none'), { reasoning_effort: 'low' });
  assert.deepEqual(reasoningFor('effort', 'high'), { reasoning_effort: 'high' });
  assert.deepEqual(reasoningFor(null, 'high'), {});
});

test('the output budget follows the configuration and the caller', () => {
  assert.equal(outputBudget(8192), 8192);
  assert.equal(outputBudget(4096, 9000), 9000);
  assert.equal(outputBudget(4096, 99999), 32000);
  assert.equal(outputBudget(2048, 'x'), 2048);
});
