// The whole integration against the fake Gladys of the SDK
// (`@gladysassistant/integration-sdk/testing`) and a fake Together AI
// (test/helpers/fake-together.js), a real HTTP server on 127.0.0.1. No test
// touches the network.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate as tick } from 'node:timers/promises';
import {
  AI_CHAT_PURPOSES,
  validateAiCompletion,
  validateWidgetContent,
  validateWidgetImage,
} from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { ACTIONS, createApp, SCENE_ACTIONS } from '../src/app.js';
import { TRIGGERS } from '../src/events.js';
import { WIDGET_ACTIONS, WIDGETS } from '../src/widgets.js';
import {
  API_KEY,
  CATALOG,
  CHAT,
  IMAGES,
  JPEG,
  PASSTHROUGH_BODY,
  RATE_LIMIT_BODY,
  startFakeTogether,
} from './helpers/fake-together.js';

const LIMITED = { status: 429, body: RATE_LIMIT_BODY, headers: { 'Retry-After': '60' } };

const start = async (t, config = { api_key: API_KEY }) => {
  const api = await startFakeTogether();
  const dir = await mkdtemp(join(tmpdir(), 'together-app-'));
  const gladys = createFakeGladys({ config });
  const app = createApp(gladys, {
    baseUrl: api.url,
    sleep: async () => {},
    usageFile: join(dir, 'usage.json'),
    imageFile: join(dir, 'last-image.jpg'),
    timeZone: 'Europe/Paris',
  });
  await gladys.connect();
  await app.whenReady();
  t.after(async () => {
    app.usage.stop();
    await gladys.disconnect?.();
    await api.close();
    await rm(dir, { recursive: true, force: true });
  });
  return { api, gladys, app, dir };
};

test('connects: checks the key and the models without spending a token, status OK', async (t) => {
  const { api, gladys } = await start(t);
  assert.deepEqual(
    api.requests.map((r) => r.route),
    [CATALOG],
  );
  assert.equal(gladys.fake.connectionStatuses.at(-1).connected, true);
});

test('without a key: status explains it, nothing is called', async (t) => {
  const { api, gladys } = await start(t, {});
  assert.equal(api.requests.length, 0);
  const status = gladys.fake.connectionStatuses.at(-1);
  assert.equal(status.connected, false);
  assert.match(JSON.stringify(status), /Settings, API keys/);
});

test('answers the AI requests of the core with valid completions', async (t) => {
  const { api, gladys } = await start(t);
  const ack = await gladys.fake.aiChat({
    messages: [{ role: 'user', content: 'Bonjour' }],
    tools: [
      { type: 'function', function: { name: 'x', parameters: { type: 'object', properties: {} } } },
    ],
    tool_choice: 'auto',
    purpose: AI_CHAT_PURPOSES.CHAT,
  });
  assert.equal(ack.success, true, JSON.stringify(ack));
  assert.deepEqual(validateAiCompletion(ack.data), []);
  assert.equal(ack.data.choices[0].message.content, 'Bonjour !');
  const body = api.requests.at(-1).body;
  assert.equal(body.tool_choice, 'auto');
  assert.deepEqual(body.reasoning, { enabled: false });
});

test('a rate limit: the ack fails, one error event, status explains, then recovery', async (t) => {
  const { api, gladys } = await start(t);
  for (let i = 0; i < 3; i += 1) {
    api.reply(CHAT, LIMITED);
  }
  for (let i = 0; i < 3; i += 1) {
    const ack = await gladys.fake.aiChat({
      messages: [{ role: 'user', content: 'x' }],
      purpose: 'chat',
    });
    assert.equal(ack.success, false);
  }
  assert.equal(
    api.requests.filter((r) => r.route === CHAT).length,
    3,
    'a wait of a minute is never retried',
  );
  await tick();
  const errors = gladys.fake.sceneEvents.filter(
    (event) => (event.key ?? event.event_key) === TRIGGERS.ERROR,
  );
  assert.equal(errors.length, 1, JSON.stringify(gladys.fake.sceneEvents));
  assert.equal(JSON.stringify(errors[0]).includes('rate_limit'), true);
  const status = gladys.fake.connectionStatuses.at(-1);
  assert.equal(status.connected, false);
  assert.match(JSON.stringify(status), /Together AI limite les requêtes/);
  const ack = await gladys.fake.aiChat({
    messages: [{ role: 'user', content: 'x' }],
    purpose: 'chat',
  });
  assert.equal(ack.success, true);
  await tick();
  assert.ok(
    gladys.fake.sceneEvents.some((event) => (event.key ?? event.event_key) === TRIGGERS.RECOVERED),
  );
  assert.equal(gladys.fake.connectionStatuses.at(-1).connected, true);
});

test('the test button answers with each model and its time', async (t) => {
  const { gladys, api } = await start(t, {
    api_key: API_KEY,
    fast_model: 'nvidia/NVIDIA-Nemotron-3.5-Super-VL',
  });
  const ack = await gladys.fake.action(ACTIONS.TEST_CONNECTION, {});
  assert.equal(ack.success, true);
  const text = ack.data.message.fr;
  assert.match(text, /Discussion — GLM-5\.3 Flash a répondu en/);
  assert.match(text, /Routeur — Nemotron 3\.5 Super VL a répondu en/);
  const tests = api.requests.filter((r) => r.route === CHAT).map((r) => r.body);
  assert.deepEqual(
    tests.map((body) => [body.model, body.reasoning, body.max_tokens]),
    [
      ['zai-org/GLM-5.3-Flash', { enabled: false }, 1024],
      ['nvidia/NVIDIA-Nemotron-3.5-Super-VL', undefined, 1024],
    ],
  );
});

test('the usage widget counts what was asked, with the estimated cost, valid in every language', async (t) => {
  const { gladys } = await start(t);
  await gladys.fake.aiChat({
    messages: [{ role: 'user', content: 'x' }],
    purpose: AI_CHAT_PURPOSES.INTENT_CLASSIFICATION,
  });
  await gladys.fake.aiChat({ messages: [{ role: 'user', content: 'x' }], purpose: 'chat' });
  for (const language of ['en', 'fr', 'de', 'es']) {
    const ack = await gladys.fake.widgetGet(WIDGETS.USAGE, { language });
    assert.equal(ack.success, true);
    assert.deepEqual(validateWidgetContent(ack.data.content), [], language);
    const tiles = ack.data.content.components.filter((c) => c.type === 'value');
    assert.equal(tiles[0].value, 2);
    assert.equal(tiles.length, 5);
    // Two answers of 800 + 1,000 cached + 60 tokens: well under a cent.
    assert.match(tiles[2].value, /^< /);
  }
});

test('the scene action generates an image, the widget shows it, the file keeps it', async (t) => {
  const { gladys, api, app, dir } = await start(t);
  const ack = await gladys.fake.sceneAction(SCENE_ACTIONS.GENERATE_IMAGE, {
    prompt: '  A watercolor of a snowy village  ',
    size: 'portrait',
  });
  assert.equal(ack.success, true, JSON.stringify(ack));
  assert.deepEqual(ack.data.outputs, { model: 'FLUX.2 [dev]' });
  const sent = api.requests.find((r) => r.route === IMAGES).body;
  assert.deepEqual(sent, {
    model: 'black-forest-labs/FLUX.2-dev',
    prompt: 'A watercolor of a snowy village',
    width: 512,
    height: 768,
    n: 1,
    response_format: 'base64',
    output_format: 'jpeg',
  });
  const widget = await gladys.fake.widgetGet(WIDGETS.IMAGE, { language: 'fr' });
  assert.deepEqual(validateWidgetContent(widget.data.content), []);
  const image = widget.data.content.components.find((c) => c.type === 'image');
  assert.match(image.key, /^img-[0-9a-f]{16}$/);
  const bytes = await gladys.fake.widgetGetImage(image.key);
  assert.equal(bytes.data.image, JPEG.toString('base64'));
  assert.deepEqual(validateWidgetImage(bytes.data.image), []);
  assert.deepEqual(await readFile(join(dir, 'last-image.jpg')), JPEG);
  assert.equal(app.usage.snapshot().today.images, 1);
  assert.ok(Math.abs(app.usage.snapshot().today.cost - 0.0154) < 1e-12);
  // Reloaded after a restart.
  const reloaded = createApp(createFakeGladys({ config: {} }), {
    baseUrl: api.url,
    usageFile: join(dir, 'usage.json'),
    imageFile: join(dir, 'last-image.jpg'),
  });
  await reloaded.images.load();
  assert.equal(reloaded.images.last().key, image.key);
  assert.equal(reloaded.images.last().prompt, 'A watercolor of a snowy village');
});

test('the widget button generates from its form; a blocked passthrough model explains what to turn on', async (t) => {
  const { gladys, api } = await start(t);
  const empty = await gladys.fake.widgetGet(WIDGETS.IMAGE, { language: 'en' });
  assert.deepEqual(validateWidgetContent(empty.data.content), []);
  assert.ok(empty.data.content.components.some((c) => c.type === 'text'));
  const ok = await gladys.fake.widgetAction(
    WIDGETS.IMAGE,
    WIDGET_ACTIONS.GENERATE,
    {},
    {
      values: { prompt: 'A red fox', size: 'square' },
    },
  );
  assert.match(ok.data.message.fr, /Image générée par FLUX\.2 \[dev\] en/);
  assert.equal(api.requests.at(-1).body.width, 640);
  const none = await gladys.fake.widgetAction(
    WIDGETS.IMAGE,
    WIDGET_ACTIONS.GENERATE,
    {},
    {
      values: { prompt: '   ' },
    },
  );
  assert.match(none.data.message.en, /Describe the image/);
  api.reply(IMAGES, { status: 403, body: PASSTHROUGH_BODY });
  const blocked = await gladys.fake.widgetAction(
    WIDGETS.IMAGE,
    WIDGET_ACTIONS.GENERATE,
    {},
    {
      values: { prompt: 'A red fox' },
    },
  );
  assert.match(blocked.data.message.en, /Prompt storage, then Passthrough models/);
  assert.ok(Object.values(blocked.data.message).every((text) => text.length <= 200));
  api.reply(IMAGES, { status: 422, body: { error: { message: 'NSFW content detected' } } });
  const scene = await gladys.fake.sceneAction(SCENE_ACTIONS.GENERATE_IMAGE, { prompt: 'x' });
  assert.equal(scene.success, false);
  assert.match(JSON.stringify(scene), /safety checker/);
  // An image failure is not an assistant failure.
  await tick();
  assert.equal(gladys.fake.sceneEvents.length, 0);
  assert.equal(gladys.fake.connectionStatuses.at(-1).connected, true);
});

test('an image too big for the dashboard is refused', async (t) => {
  const { gladys, api } = await start(t);
  const big = Buffer.concat([JPEG.subarray(0, 12), Buffer.alloc(320 * 1024)]);
  api.reply(IMAGES, {
    status: 200,
    body: { id: 'x', model: 'm', object: 'list', data: [{ b64_json: big.toString('base64') }] },
  });
  const ack = await gladys.fake.sceneAction(SCENE_ACTIONS.GENERATE_IMAGE, { prompt: 'x' });
  assert.equal(ack.success, false);
  assert.match(JSON.stringify(ack), /300 KB/);
});

test('an image model typed by hand without id fails before any request', async (t) => {
  const { gladys, api } = await start(t, { api_key: API_KEY, image_model: 'custom' });
  const ack = await gladys.fake.sceneAction(SCENE_ACTIONS.GENERATE_IMAGE, { prompt: 'x' });
  assert.equal(ack.success, false);
  assert.equal(api.requests.filter((r) => r.route === IMAGES).length, 0);
});

test('an image model typed by hand is refused at once as the chat model', async (t) => {
  const { gladys } = await start(t);
  await gladys.fake.configUpdated({
    api_key: API_KEY,
    model: 'custom',
    custom_model: 'black-forest-labs/FLUX.2-dev',
  });
  const status = gladys.fake.connectionStatuses.at(-1);
  assert.equal(status.connected, false);
  assert.match(JSON.stringify(status), /n’est pas un modèle de discussion/);
});

test('a deprecated model, or one without function calling, only warns', async (t) => {
  const { gladys } = await start(t);
  await gladys.fake.configUpdated({
    api_key: API_KEY,
    model: 'custom',
    custom_model: 'meta-models/Muse-Glimmer-30B',
  });
  assert.equal(gladys.fake.connectionStatuses.at(-1).connected, true);
  let ack = await gladys.fake.action(ACTIONS.TEST_CONNECTION, {});
  assert.match(ack.data.message.fr, /est obsolète chez Together AI/);
  await gladys.fake.configUpdated({
    api_key: API_KEY,
    model: 'custom',
    custom_model: 'Prism-ML/Ternary-Bonsai-27B',
  });
  ack = await gladys.fake.action(ACTIONS.TEST_CONNECTION, {});
  assert.match(ack.data.message.en, /does not list function calling/);
});

test('a new configuration is applied and checked at once', async (t) => {
  const { gladys, app } = await start(t);
  await gladys.fake.configUpdated({
    api_key: API_KEY,
    model: 'custom',
    custom_model: 'acme/Llama-9-Unknown',
  });
  assert.equal(app.getConfig().model, 'custom');
  const status = gladys.fake.connectionStatuses.at(-1);
  assert.equal(status.connected, false);
  assert.match(JSON.stringify(status), /acme\/Llama-9-Unknown/);
});

test('a key refused at startup shows on the status, without the key', async (t) => {
  const wrong = 'tgp_v1_wrongwrongwrongwrongwrong';
  const { gladys } = await start(t, { api_key: wrong });
  const status = gladys.fake.connectionStatuses.at(-1);
  assert.equal(status.connected, false);
  assert.match(JSON.stringify(status), /Together AI a refusé la clé d’API/);
  assert.doesNotMatch(JSON.stringify(status), /wrongwrong/);
});
