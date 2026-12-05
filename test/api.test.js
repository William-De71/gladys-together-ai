import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createTogetherClient,
  ERROR_KINDS,
  errorOf,
  kindOf,
  maskKeys,
  parseRetryAfter,
  PASSTHROUGH_BLOCKED,
  TogetherError,
} from '../src/together-api.js';
import {
  API_KEY,
  BILLING_BODY,
  CATALOG,
  CATALOG_MODELS,
  CHAT,
  IMAGES,
  PASSTHROUGH_BODY,
  RATE_LIMIT_BODY,
  startFakeTogether,
} from './helpers/fake-together.js';

const client = (api, options = {}) => {
  const waits = [];
  const instance = createTogetherClient({
    getApiKey: () => options.key ?? API_KEY,
    baseUrl: api.url,
    sleep: async (ms) => {
      waits.push(ms);
    },
    now: () => 1_000_000,
    ...options,
  });
  return { instance, waits };
};

test('sends the key as a Bearer token and returns the JSON body of each route', async (t) => {
  const api = await startFakeTogether();
  t.after(api.close);
  const { instance } = client(api);
  const body = await instance.chat({
    model: 'zai-org/GLM-5.3-Flash',
    messages: [{ role: 'user', content: 'hi' }],
  });
  assert.equal(body.choices[0].message.content, 'Bonjour !');
  const sent = api.requests[0];
  assert.equal(sent.authorization, `Bearer ${API_KEY}`);
  assert.equal(sent.path, '/v1/chat/completions');
  assert.equal(sent.body.model, 'zai-org/GLM-5.3-Flash');
  const image = await instance.images({ model: 'black-forest-labs/FLUX.2-dev', prompt: 'a cat' });
  assert.equal(image.data[0].type, 'b64_json');
  assert.deepEqual(await instance.supportedModels(), CATALOG_MODELS);
  assert.deepEqual(
    api.requests.map((request) => request.route),
    [CHAT, IMAGES, CATALOG],
  );
  assert.match(api.requests[2].path, /product=PRODUCT_SERVERLESS&limit=200$/);
});

test('the catalog follows next_cursor', async (t) => {
  const api = await startFakeTogether();
  t.after(api.close);
  const { instance } = client(api);
  api.reply(CATALOG, {
    status: 200,
    body: { object: 'list', data: CATALOG_MODELS.slice(0, 2), next_cursor: 'abc' },
  });
  api.reply(CATALOG, {
    status: 200,
    body: { object: 'list', data: CATALOG_MODELS.slice(2), next_cursor: null },
  });
  assert.equal((await instance.supportedModels()).length, CATALOG_MODELS.length);
  assert.match(api.requests.at(-1).path, /after=abc$/);
});

test('no key: fails before any request', async (t) => {
  const api = await startFakeTogether();
  t.after(api.close);
  const { instance } = client(api, { key: '' });
  await assert.rejects(
    instance.chat({}),
    (err) => err instanceof TogetherError && err.kind === ERROR_KINDS.AUTH,
  );
  assert.equal(api.requests.length, 0);
});

test('HTTP failures become error kinds, the key never in the message', async (t) => {
  const api = await startFakeTogether();
  t.after(api.close);
  const wrong = 'tgp_v1_wrongwrongwrongwrongwrong';
  const { instance } = client(api, { key: wrong });
  // The real answer to a wrong key is a 401, on /v1 and /v2.
  await assert.rejects(
    instance.chat({}),
    (err) =>
      err.kind === ERROR_KINDS.AUTH &&
      err.status === 401 &&
      err.message === 'HTTP 401: Unauthorized' &&
      !err.message.includes(wrong),
  );
  await assert.rejects(
    instance.supportedModels(),
    (err) => err.kind === ERROR_KINDS.AUTH && /missing authorization header/.test(err.message),
  );
  const good = client(api).instance;
  api.reply(CHAT, { status: 402, body: BILLING_BODY });
  await assert.rejects(good.chat({}), (err) => err.kind === ERROR_KINDS.BILLING);
  api.reply(IMAGES, { status: 403, body: PASSTHROUGH_BODY });
  await assert.rejects(
    good.images({}),
    (err) => err.kind === ERROR_KINDS.ACCESS && err.code === PASSTHROUGH_BLOCKED,
  );
  api.reply(CHAT, { status: 404, body: { error: { message: 'model not found', type: 'x' } } });
  await assert.rejects(good.chat({}), (err) => err.kind === ERROR_KINDS.MODEL);
  api.reply(CHAT, { status: 413, body: { error: { message: 'Request Entity Too Large' } } });
  await assert.rejects(good.chat({}), (err) => err.kind === ERROR_KINDS.TOO_LARGE);
  const before = api.requests.length;
  api.reply(CHAT, {
    status: 400,
    body: { error: { message: 'reasoning is not supported for this model', type: 'invalid' } },
  });
  await assert.rejects(
    good.chat({}),
    (err) => err.kind === ERROR_KINDS.REQUEST && /reasoning/.test(err.message),
  );
  assert.equal(api.requests.length, before + 1, 'a refused request is never retried');
  api.reply(CHAT, { status: 200, body: 'not json' });
  await assert.rejects(good.chat({}, { retries: false }), (err) => err.kind === ERROR_KINDS.SERVER);
});

test('429, 503 and 529 are retried with Retry-After or backoff, then give up', async (t) => {
  const api = await startFakeTogether();
  t.after(api.close);
  const { instance, waits } = client(api, { now: Date.now });
  api.reply(CHAT, { status: 429, body: RATE_LIMIT_BODY, headers: { 'Retry-After': '2' } });
  api.reply(CHAT, { status: 529, body: { error: { message: 'Overloaded' } } });
  const body = await instance.chat({});
  assert.equal(body.choices[0].message.content, 'Bonjour !');
  assert.deepEqual(waits, [2000, 2000]);
  for (let i = 0; i < 3; i += 1) {
    api.reply(CHAT, { status: 503, body: { error: { message: 'busy' } } });
  }
  await assert.rejects(instance.chat({}), (err) => err.kind === ERROR_KINDS.SERVER);
  assert.equal(api.requests.length, 6);
  // An image is never retried: a second try may bill a second image.
  api.reply(IMAGES, { status: 503, body: { error: { message: 'busy' } } });
  await assert.rejects(instance.images({}), (err) => err.kind === ERROR_KINDS.SERVER);
  assert.equal(api.requests.length, 7);
});

test('a wait that would not fit in the deadline fails at once with the real reason', async (t) => {
  const api = await startFakeTogether();
  t.after(api.close);
  const { instance, waits } = client(api, { now: Date.now });
  api.reply(CHAT, { status: 429, body: RATE_LIMIT_BODY, headers: { 'Retry-After': '60' } });
  await assert.rejects(
    instance.chat({}, { timeoutMs: 18_000 }),
    (err) => err.kind === ERROR_KINDS.RATE_LIMIT && /Rate limit exceeded/.test(err.message),
  );
  assert.deepEqual(waits, []);
});

test('an unreachable API and a timeout are named as such', async () => {
  const unreachable = createTogetherClient({
    getApiKey: () => 'k',
    baseUrl: 'http://127.0.0.1:9',
    sleep: async () => {},
  });
  await assert.rejects(
    unreachable.chat({}, { retries: false }),
    (err) => err.kind === ERROR_KINDS.UNREACHABLE,
  );
  const slow = createTogetherClient({
    getApiKey: () => 'k',
    fetchImpl: (url, { signal }) =>
      new Promise((resolve, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason)),
      ),
  });
  // AbortSignal.timeout does not keep the process alive: this timer does.
  const hold = setTimeout(() => {}, 1000);
  await assert.rejects(
    slow.chat({}, { timeoutMs: 50, retries: false }),
    (err) => err.kind === ERROR_KINDS.TIMEOUT,
  );
  clearTimeout(hold);
});

test('kinds, error bodies, keys and Retry-After are read safely', () => {
  assert.equal(kindOf(401), 'auth');
  assert.equal(kindOf(402), 'billing');
  assert.equal(kindOf(403), 'access');
  assert.equal(kindOf(404), 'model');
  assert.equal(kindOf(400, 'Unable to access model nope/nope'), 'model');
  assert.equal(kindOf(408), 'timeout');
  assert.equal(kindOf(504), 'timeout');
  assert.equal(kindOf(524), 'timeout');
  assert.equal(kindOf(413), 'too_large');
  assert.equal(kindOf(429), 'rate_limit');
  assert.equal(kindOf(529), 'server');
  assert.equal(kindOf(400), 'request');
  assert.equal(kindOf(422), 'request');
  assert.equal(maskKeys(`key ${API_KEY} refused`), 'key *** refused');
  assert.equal(maskKeys(`old ${'a1'.repeat(32)} key`), 'old *** key');
  assert.deepEqual(errorOf({ error: { message: 'Bearer abc.def is invalid', type: 'auth' } }), {
    message: 'Bearer *** is invalid',
    code: 'auth',
  });
  assert.deepEqual(errorOf(PASSTHROUGH_BODY).code, PASSTHROUGH_BLOCKED);
  assert.equal(
    errorOf({ code: 16, message: 'missing authorization header' }).message,
    'missing authorization header',
  );
  assert.equal(errorOf({ details: [{ detail: 'nope' }] }).message, 'nope');
  assert.equal(errorOf('x'.repeat(500)).message.length, 300);
  assert.equal(parseRetryAfter('3'), 3000);
  assert.equal(parseRetryAfter(new Date(10_000).toUTCString(), 4000), 6000);
  assert.equal(parseRetryAfter('soon'), null);
  assert.equal(parseRetryAfter(null), null);
});
