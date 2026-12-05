// Widget contents for the generated illustrations, built by the real code of
// the integration: the app itself (src/app.js) wired to the fake Gladys of the
// SDK and the fake Together AI of the tests (a real local HTTP server), on a
// made-up Thursday, 12 November 2026 at 18:00 in Paris, after two weeks of
// made-up use (seeded random numbers), one request over the rate limit this
// morning and a dozen images. The image is drawn with shapes: it stands for
// what an image model would make. Never real data.
// Written as JSON for render.js: node gen.mjs <repo> <out.json>

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [repo, out] = process.argv.slice(2);
const load = (file) => import(pathToFileURL(join(repo, file)).href);
const { createApp, SCENE_ACTIONS } = await load('src/app.js');
const { LANGUAGES } = await load('src/i18n.js');
const { createFakeGladys } = await import(
  pathToFileURL(join(repo, 'node_modules/@gladysassistant/integration-sdk/lib/testing.js')).href
);
const { startFakeTogether, completion, API_KEY, RATE_LIMIT_BODY } = await load(
  'test/helpers/fake-together.js',
);

const manifest = JSON.parse(readFileSync(join(repo, 'gladys-assistant-integration.json'), 'utf8'));
const WIDGET_KEYS = ['usage', 'image'];
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 10, 12, 17, 0, 0);
const PROMPT = 'A watercolor of a snowy village at dawn';

// The picture shown for the image (16:9, drawn shapes).
const PICTURE = `data:image/svg+xml;base64,${Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="800" height="450">' +
    '<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b4a9e"/><stop offset="1" stop-color="#f6b07a"/></linearGradient></defs>' +
    '<rect width="800" height="450" fill="url(#s)"/><circle cx="600" cy="240" r="60" fill="#ffd98a" opacity=".9"/>' +
    '<path d="M0 290 Q200 240 400 280 T800 260 V450 H0Z" fill="#eef3fb"/><path d="M0 350 Q250 310 500 345 T800 330 V450 H0Z" fill="#dce5f4"/>' +
    '<rect x="170" y="250" width="110" height="75" fill="#8a5a3c"/><path d="M158 255 L225 200 L292 255Z" fill="#f4f7fc"/>' +
    '<rect x="190" y="275" width="22" height="20" fill="#ffcf6e"/><rect x="240" y="275" width="22" height="20" fill="#ffcf6e"/>' +
    '<rect x="330" y="265" width="90" height="62" fill="#6f4a33"/><path d="M320 270 L375 225 L430 270Z" fill="#f4f7fc"/>' +
    '<rect x="352" y="288" width="18" height="18" fill="#ffcf6e"/><rect x="460" y="230" width="14" height="95" fill="#7d6a8a"/>' +
    '<path d="M446 232 L467 180 L488 232Z" fill="#f4f7fc"/>' +
    '<path d="M560 340 L590 270 L620 340Z" fill="#2f5d50"/><path d="M610 345 L645 260 L680 345Z" fill="#355f52"/></svg>',
).toString('base64')}`;

// A small seeded generator (mulberry32): the same picture at every run.
function random(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * @description One language: both widgets.
 * @param {string} language - Language.
 * @returns {Promise<object>} The widget contents and the image key.
 */
async function contents(language) {
  const next = random(20261101);
  const clock = { now: NOW - 14 * DAY };
  const api = await startFakeTogether();
  const dir = mkdtempSync(join(tmpdir(), 'together-illustration-'));
  const gladys = createFakeGladys({ config: { api_key: API_KEY } });
  const app = createApp(gladys, {
    baseUrl: api.url,
    sleep: async () => {},
    usageFile: join(dir, 'usage.json'),
    imageFile: join(dir, 'last-image.jpg'),
    now: () => clock.now,
    timeZone: 'Europe/Paris',
  });
  await gladys.connect();
  await app.whenReady();
  const ask = async (purpose, promptTokens, completionTokens) => {
    const model = purpose === 'chat' ? 'zai-org/GLM-5.3-Flash' : 'Qwen/Qwen3.5-9B';
    api.reply('POST /v1/chat/completions', {
      status: 200,
      body: completion(
        { content: 'OK' },
        {
          model,
          usage: {
            prompt_tokens: promptTokens,
            completion_tokens: completionTokens,
            cached_tokens: Math.floor(promptTokens * 0.8),
          },
        },
      ),
    });
    await gladys.fake.aiChat({ messages: [{ role: 'user', content: 'x' }], purpose });
  };
  for (let day = 11; day >= 0; day -= 1) {
    const turns = day === 0 ? 7 : 4 + Math.floor(next() * 12);
    for (let turn = 0; turn < turns; turn += 1) {
      clock.now = NOW - day * DAY - (turns - turn) * HOUR + 2 * 60 * 1000;
      await ask('intent-classification', 600 + Math.floor(next() * 300), 8);
      await ask('chat', 3500 + Math.floor(next() * 3000), 150 + Math.floor(next() * 500));
    }
    // One image a morning (a scene), the last one this morning.
    clock.now = NOW - day * DAY - 10 * HOUR;
    await gladys.fake.sceneAction(SCENE_ACTIONS.GENERATE_IMAGE, {
      prompt: PROMPT,
      size: 'landscape',
    });
    if (day === 0) {
      clock.now = NOW - 8 * HOUR;
      api.reply('POST /v1/chat/completions', {
        status: 429,
        headers: { 'Retry-After': '40' },
        body: RATE_LIMIT_BODY,
      });
      await gladys.fake.aiChat({ messages: [{ role: 'user', content: 'x' }], purpose: 'chat' });
    }
  }
  clock.now = NOW - 3 * 60 * 1000;
  await ask('chat', 5600, 340);
  clock.now = NOW;
  const result = {};
  for (const key of WIDGET_KEYS) {
    result[key] = (await gladys.fake.widgetGet(key, { language })).data.content;
  }
  const key = app.images.last().key;
  app.usage.stop();
  await gladys.fake.shutdown();
  await api.close();
  rmSync(dir, { recursive: true, force: true });
  return { result, key };
}

const all = {};
const images = {};
for (const language of LANGUAGES) {
  const { result, key } = await contents(language);
  all[language] = result;
  images[key] = PICTURE;
}

const card = (key) => {
  const widget = manifest.widgets.find((item) => item.key === key);
  return { icon: widget.icon, label: widget.label };
};
writeFileSync(
  out,
  JSON.stringify({
    contents: all,
    images,
    cards: Object.fromEntries(WIDGET_KEYS.map((key) => [key, card(key)])),
  }),
);
