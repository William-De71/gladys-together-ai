import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AI_CHAT_PURPOSES, validateAiCompletion } from '@gladysassistant/integration-sdk';
import { buildBody, createChatHandler, reasoningKind, useOf } from '../src/chat.js';
import { normalizeConfig } from '../src/config.js';
import { createCatalog } from '../src/catalog.js';
import { createReasoningStore } from '../src/reasoning.js';
import { createTogetherClient, ERROR_KINDS } from '../src/together-api.js';
import {
  API_KEY,
  CATALOG,
  CATALOG_MODELS,
  CHAT,
  completion,
  startFakeTogether,
} from './helpers/fake-together.js';

const TOOLS = [
  {
    type: 'function',
    function: { name: 'device_set_value', parameters: { type: 'object', properties: {} } },
  },
];
const IMAGE = {
  role: 'user',
  content: [
    { type: 'text', text: 'Que vois-tu ?' },
    { type: 'image_url', image_url: { url: 'data:image/png;base64,AA' } },
  ],
};

const setup = async (t, raw = {}) => {
  const api = await startFakeTogether();
  t.after(api.close);
  const config = normalizeConfig({ api_key: API_KEY, ...raw });
  const client = createTogetherClient({
    getApiKey: () => config.api_key,
    baseUrl: api.url,
    sleep: async () => {},
  });
  const catalog = createCatalog({ fetchModels: () => client.supportedModels() });
  const reasoning = createReasoningStore();
  const recorded = { success: [], error: [], failures: [], successes: 0 };
  const usage = {
    recordSuccess: (entry) => recorded.success.push(entry),
    recordError: (entry) => recorded.error.push(entry),
  };
  const handler = createChatHandler({
    client,
    getConfig: () => config,
    catalog,
    usage,
    reasoning,
    onFailure: (err, context) => recorded.failures.push({ kind: err.kind, ...context }),
    onSuccess: () => {
      recorded.successes += 1;
    },
  });
  const chats = () => api.requests.filter((request) => request.route === CHAT);
  return { api, handler, recorded, config, catalog, chats, reasoning };
};

/** A catalog already filled with the served list. */
const filledCatalog = async () => {
  const catalog = createCatalog({ fetchModels: async () => CATALOG_MODELS });
  await catalog.ensure();
  return catalog;
};

test('the router gets the fast model without reasoning; the chat the main model with tools', async (t) => {
  const { handler, recorded, chats, catalog } = await setup(t);
  await catalog.ensure();
  await handler({
    messages: [
      { role: 'system', content: 'Classify' },
      { role: 'user', content: 'Allume' },
    ],
    purpose: AI_CHAT_PURPOSES.INTENT_CLASSIFICATION,
  });
  const router = chats()[0].body;
  assert.equal(router.model, 'Qwen/Qwen3.5-9B');
  assert.deepEqual(router.reasoning, { enabled: false }, 'hybrid: on by default, turned off');
  assert.equal(router.reasoning_effort, undefined);
  assert.equal(router.tools, undefined);
  assert.equal(router.stream, undefined);

  const answer = await handler({
    messages: [{ role: 'user', content: 'Allume le salon' }],
    tools: TOOLS,
    tool_choice: 'required',
    max_tokens: 2000,
    purpose: AI_CHAT_PURPOSES.CHAT,
    categories: ['devices'],
  });
  const chat = chats()[1].body;
  assert.equal(chat.model, 'zai-org/GLM-5.3-Flash');
  assert.deepEqual(chat.reasoning, { enabled: false }, 'Off by default');
  assert.equal(chat.tool_choice, 'required');
  assert.equal(chat.max_tokens, 8192, 'the configured budget when the caller asks less');
  assert.equal(chat.purpose, undefined);
  assert.equal(chat.categories, undefined);
  assert.deepEqual(validateAiCompletion(answer), []);
  assert.equal(answer.choices[0].message.reasoning_content, undefined, 'the reasoning stays here');
  assert.deepEqual(
    recorded.success.map((entry) => entry.use),
    ['router', 'chat'],
  );
  // GLM-5.3 Flash: 800 tokens at 0.15 $/M, 1,000 cached at 0.03, 60 written at 0.50.
  const expected = (800 * 0.15 + 1000 * 0.03 + 60 * 0.5) / 1e6;
  assert.ok(Math.abs(recorded.success[1].cost - expected) < 1e-12);
  assert.equal(recorded.successes, 2);
});

test('without the catalog a preset is priced from the docs, a typed model costs nothing', async (t) => {
  const { api, handler, recorded } = await setup(t);
  api.reply(CATALOG, { status: 503, body: { error: { message: 'down' } } });
  await handler({ messages: [{ role: 'user', content: 'Bonjour' }], purpose: 'chat' });
  const expected = (800 * 0.15 + 1000 * 0.03 + 60 * 0.5) / 1e6;
  assert.ok(Math.abs(recorded.success[0].cost - expected) < 1e-12);
  const custom = await setup(t, { model: 'custom', custom_model: 'acme/unknown-model' });
  custom.api.reply(CATALOG, { status: 503, body: { error: { message: 'down' } } });
  await custom.handler({ messages: [{ role: 'user', content: 'Bonjour' }], purpose: 'chat' });
  assert.equal(custom.recorded.success[0].cost, null);
});

test('the reasoning parameters follow how each model reasons', async () => {
  const body = (raw, purpose = 'chat', options = {}) =>
    buildBody({ messages: [], purpose }, normalizeConfig({ api_key: 'k', ...raw }), options);
  const router = AI_CHAT_PURPOSES.INTENT_CLASSIFICATION;
  assert.deepEqual(body({ reasoning: 'high' }, router).reasoning, { enabled: false });
  assert.deepEqual(body({ reasoning: 'low' }).reasoning, { enabled: true });
  assert.deepEqual(body({ reasoning: 'none' }).reasoning, { enabled: false });
  // Nemotron has no reasoning parameter.
  const nemotron = body({ model: 'nvidia/NVIDIA-Nemotron-3.5-Super-VL', reasoning: 'high' });
  assert.equal(nemotron.reasoning, undefined);
  assert.equal(nemotron.reasoning_effort, undefined);
  // GPT-OSS typed by hand: adjustable effort, never off.
  const gptOss = { model: 'custom', custom_model: 'openai/gpt-oss-120b' };
  assert.equal(body({ ...gptOss, reasoning: 'none' }).reasoning_effort, 'low');
  assert.equal(body({ ...gptOss, reasoning: 'high' }).reasoning_effort, 'high');
  assert.equal(body({ ...gptOss, reasoning: 'high' }).reasoning, undefined);
  // A model typed by hand reasons when the catalog says so.
  const catalog = await filledCatalog();
  assert.equal(
    reasoningKind('meta-models/Muse-Glimmer-30B', catalog.info('meta-models/Muse-Glimmer-30B')),
    null,
  );
  assert.equal(reasoningKind('acme/thinker', { reasoning: true }), 'toggle');
  assert.equal(reasoningKind('acme/unknown', undefined), null);
});

test('the output budget follows the configuration and the caller', () => {
  const config = normalizeConfig({ api_key: 'k' });
  assert.equal(
    buildBody({ messages: [], max_tokens: 30000, purpose: 'chat' }, config).max_tokens,
    30000,
  );
  assert.equal(buildBody({ messages: [], max_tokens: 99999 }, config).max_tokens, 32000);
});

test('the purposes are counted as router, digest or chat', () => {
  assert.equal(useOf(AI_CHAT_PURPOSES.INTENT_CLASSIFICATION), 'router');
  assert.equal(useOf(AI_CHAT_PURPOSES.WEEKLY_DIGEST), 'digest');
  assert.equal(useOf(AI_CHAT_PURPOSES.CHAT), 'chat');
  assert.equal(useOf(undefined), 'chat');
});

test('no tools: neither tools nor tool_choice is sent', () => {
  const body = buildBody(
    { messages: [], tools: [], tool_choice: 'auto' },
    normalizeConfig({ api_key: 'k' }),
  );
  assert.equal(body.tools, undefined);
  assert.equal(body.tool_choice, undefined);
});

test('a model that refuses the reasoning parameters is asked again without them, then never', async (t) => {
  const { api, handler, chats } = await setup(t, { reasoning: 'low' });
  api.reply(CHAT, {
    status: 400,
    body: { error: { message: 'reasoning is not supported for this model', type: 'invalid' } },
  });
  const answer = await handler({
    messages: [{ role: 'user', content: 'Bonjour' }],
    purpose: 'chat',
  });
  assert.equal(answer.choices[0].message.content, 'Bonjour !');
  assert.deepEqual(chats()[0].body.reasoning, { enabled: true });
  assert.equal(chats()[1].body.reasoning, undefined);
  await handler({ messages: [{ role: 'user', content: 'Encore' }], purpose: 'chat' });
  assert.equal(chats()[2].body.reasoning, undefined);
  // Nor the kept reasoning of an earlier answer.
  await handler({
    messages: [
      { role: 'user', content: 'Bonjour' },
      { role: 'assistant', content: 'Bonjour !' },
      { role: 'user', content: 'Et maintenant ?' },
    ],
    purpose: 'chat',
  });
  assert.equal(chats()[3].body.messages[1].reasoning_content, undefined);
});

test('the reasoning of a tool call goes back under its field with the next request', async (t) => {
  const { api, handler, chats } = await setup(t, { reasoning: 'low' });
  const call = {
    id: 'call_kw66f9b0c2',
    type: 'function',
    function: { name: 'device_set_value', arguments: '{"room": "kitchen"}' },
  };
  api.reply(CHAT, {
    status: 200,
    body: completion(
      {
        content: '',
        reasoning_content: undefined,
        reasoning: 'We need to call device_set_value for the kitchen.',
        tool_calls: [call],
      },
      { finish_reason: 'tool_calls' },
    ),
  });
  const answer = await handler({
    messages: [{ role: 'user', content: 'Allume' }],
    tools: TOOLS,
    purpose: 'chat',
  });
  assert.equal(answer.choices[0].finish_reason, 'tool_calls');
  assert.equal(answer.choices[0].message.content, null);
  assert.equal(answer.choices[0].message.reasoning, undefined);
  assert.equal(answer.choices[0].message.tool_calls[0].id, 'call_kw66f9b0c2');
  assert.deepEqual(validateAiCompletion(answer), []);
  await handler({
    messages: [
      { role: 'user', content: 'Allume' },
      answer.choices[0].message,
      { role: 'tool', tool_call_id: 'call_kw66f9b0c2', content: '{"ok":true}' },
    ],
    tools: TOOLS,
    purpose: 'chat',
  });
  const turn = chats()[1].body.messages[1];
  assert.equal(turn.reasoning, 'We need to call device_set_value for the kitchen.');
  assert.equal(turn.reasoning_content, undefined);
  // Another 400 goes to the core, never asked again.
  api.reply(CHAT, { status: 400, body: { error: { message: 'Invalid tool definition' } } });
  await assert.rejects(
    handler({ messages: [{ role: 'user', content: 'Allume' }], tools: TOOLS, purpose: 'chat' }),
    (err) => err.kind === ERROR_KINDS.REQUEST,
  );
  assert.equal(chats().length, 3);
});

test('failures are thrown (the core names them), counted and reported', async (t) => {
  const { api, handler, recorded, chats } = await setup(t);
  api.reply(CHAT, { status: 402, body: { error: { message: 'Credit limit exceeded' } } });
  await assert.rejects(
    handler({ messages: [], purpose: 'chat' }),
    (err) => err.kind === ERROR_KINDS.BILLING,
  );
  assert.deepEqual(recorded.failures, [
    { kind: 'billing', use: 'chat', model: 'zai-org/GLM-5.3-Flash' },
  ]);
  assert.equal(recorded.error[0].kind, 'billing');

  // GLM-5.3 Flash reads no image: refused before any call.
  await assert.rejects(
    handler({ messages: [IMAGE], purpose: 'chat' }),
    /cannot read images: choose Nemotron 3\.5 Super VL/,
  );
  assert.equal(chats().length, 1);
});

test('images go to a model that reads them', async (t) => {
  const { handler, chats } = await setup(t, { model: 'nvidia/NVIDIA-Nemotron-3.5-Super-VL' });
  await handler({ messages: [IMAGE], purpose: 'chat' });
  const sent = chats()[0].body.messages[0].content;
  assert.equal(sent[1].type, 'image_url');
});

test('an answer cut before any text fails clearly; a cut text is still returned', async (t) => {
  const { api, handler } = await setup(t);
  api.reply(CHAT, {
    status: 200,
    body: completion({ content: '' }, { finish_reason: 'length' }),
  });
  await assert.rejects(handler({ messages: [], purpose: 'chat' }), /cut at max_tokens/);
  api.reply(CHAT, {
    status: 200,
    body: completion({ content: 'Le début' }, { finish_reason: 'length' }),
  });
  const answer = await handler({ messages: [], purpose: 'chat' });
  assert.equal(answer.choices[0].message.content, 'Le début');
});

test('a custom model without id fails without asking for a completion', async (t) => {
  const { handler, chats } = await setup(t, { fast_model: 'custom' });
  await assert.rejects(
    handler({ messages: [], purpose: AI_CHAT_PURPOSES.INTENT_CLASSIFICATION }),
    (err) => err.kind === ERROR_KINDS.MODEL,
  );
  assert.equal(chats().length, 0);
});
