import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { normalizeConfig, presetName } from '../src/config.js';
import { LANGUAGES } from '../src/i18n.js';
import {
  buildImageWidget,
  buildUsageWidget,
  compactTokens,
  CONSOLE_URL,
  formatCost,
  WIDGET_ACTIONS,
} from '../src/widgets.js';

const NOW = Date.UTC(2026, 10, 1, 17, 0, 0);
const day = (date, tokens) => ({ date, tokens });
const snapshot = {
  today_key: '2026-11-01',
  today: {
    requests: 42,
    errors: 2,
    prompt_tokens: 180_000,
    completion_tokens: 12_400,
    cached_tokens: 150_000,
    images: 1,
    cost: 0.0213,
    by_use: {},
  },
  month: {
    requests: 420,
    errors: 2,
    prompt_tokens: 1_800_000,
    completion_tokens: 124_000,
    cached_tokens: 1_500_000,
    images: 12,
    cost: 0.4271,
  },
  days: [day('2026-10-30', 95_000), day('2026-10-31', 240_000), day('2026-11-01', 192_400)],
  last_request: {
    at: NOW - 120_000,
    use: 'chat',
    model: 'zai-org/GLM-5.3-Flash',
    ms: 1400,
    ok: true,
  },
  last_error: {
    at: NOW - 3_600_000,
    use: 'router',
    model: 'Qwen/Qwen3.5-9B',
    kind: 'too_large',
    message: 'HTTP 413',
  },
};
const empty = {
  today_key: '2026-11-01',
  today: {
    requests: 0,
    errors: 0,
    prompt_tokens: 0,
    completion_tokens: 0,
    cached_tokens: 0,
    images: 0,
    cost: 0,
    by_use: {},
  },
  month: {
    requests: 0,
    errors: 0,
    prompt_tokens: 0,
    completion_tokens: 0,
    cached_tokens: 0,
    images: 0,
    cost: 0,
  },
  days: [],
  last_request: null,
  last_error: null,
};
const budget = (content) => {
  const count = (types) => content.components.filter((c) => types.includes(c.type)).length;
  assert.ok(content.components.length <= 8, `${content.components.length} components`);
  assert.ok(count(['value', 'gauge']) <= 6);
  assert.ok(count(['text']) <= 2);
  assert.ok(count(['chart', 'card-list', 'image']) <= 1);
  assert.ok(count(['status']) <= 1);
  assert.ok(count(['button']) <= 4);
};

test('every state gives a valid content within the budget, in every language', () => {
  const configured = normalizeConfig({ api_key: 'k' });
  const cases = [
    { snapshot, config: configured, failing: null },
    { snapshot, config: configured, failing: { kind: 'auth', since: NOW - 600_000 } },
    { snapshot: empty, config: configured, failing: null },
    { snapshot, config: normalizeConfig(), failing: null },
    {
      snapshot,
      config: normalizeConfig({
        api_key: 'k',
        model: 'custom',
        custom_model: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
      }),
      failing: null,
    },
  ];
  for (const language of LANGUAGES) {
    for (const options of cases) {
      const content = buildUsageWidget({
        ...options,
        modelName: presetName,
        language,
        now: NOW,
        timeZone: 'Europe/Paris',
      });
      assert.deepEqual(validateWidgetContent(content), [], language);
      budget(content);
    }
  }
});

test('the numbers of the day, the estimated cost, the tokens per day, the failing state', () => {
  const content = buildUsageWidget({
    snapshot,
    config: normalizeConfig({ api_key: 'k' }),
    failing: { kind: 'rate_limit', since: NOW - 600_000 },
    modelName: presetName,
    language: 'fr',
    now: NOW,
    timeZone: 'Europe/Paris',
  });
  const tiles = content.components.filter((c) => c.type === 'value');
  assert.deepEqual(
    tiles.map((tile) => tile.value),
    [42, '192 k', '0,02\u00a0$', '0,43\u00a0$', 12],
  );
  const chart = content.components.find((c) => c.type === 'chart');
  assert.equal(chart.unit, 'k');
  assert.deepEqual(
    chart.series[0].points.map((point) => point.v),
    [95, 240, 192.4],
  );
  const status = content.components.find((c) => c.type === 'status');
  assert.equal(status.items[0].color, 'danger');
  assert.match(status.items[0].value, /En erreur depuis 17:50/);
  assert.equal(status.items[1].value, 'GLM-5.3 Flash · Qwen3.5 9B');
  assert.match(status.items[2].value, /discussion, il y a 2 min \(1,4 s\)/);
  assert.match(status.items[3].value, /requête trop grosse/);
  const link = content.components.find((c) => c.type === 'button');
  assert.equal(link.link.url, CONSOLE_URL);
  assert.equal(link.label, 'Console Together');
});

test('costs stay short and never make up a figure', () => {
  assert.equal(formatCost(0, 'en'), '$0');
  assert.equal(formatCost(NaN, 'fr'), '0\u00a0$');
  assert.equal(formatCost(0.004, 'en'), '< $0.01');
  assert.equal(formatCost(0.004, 'fr'), '< 0,01\u00a0$');
  assert.equal(formatCost(1.234, 'de'), '1,23\u00a0$');
  assert.equal(formatCost(1234.5, 'en'), '$1,235');
  assert.ok(formatCost(123_456_789, 'es').length <= 12);
});

test('without a key: a message instead of the chart', () => {
  const content = buildUsageWidget({
    snapshot,
    config: normalizeConfig(),
    failing: null,
    language: 'en',
    now: NOW,
  });
  assert.ok(content.components.some((c) => c.type === 'text' && c.variant === 'body'));
  assert.ok(!content.components.some((c) => c.type === 'chart'));
  assert.equal(content.components.filter((c) => c.type === 'value').length, 5);
});

const LAST = {
  key: 'img-0123456789abcdef',
  prompt: 'A watercolor of a snowy village at dawn, soft light, wide view of the valley',
  model: 'black-forest-labs/FLUX.2-dev',
  at: NOW - 3_600_000,
  size: 'portrait',
};

test('the image widget: the last image, its prompt and a Generate form, in every language', () => {
  for (const language of LANGUAGES) {
    for (const last of [LAST, null]) {
      for (const config of [normalizeConfig({ api_key: 'k' }), normalizeConfig()]) {
        const content = buildImageWidget({
          last,
          config,
          modelName: presetName,
          language,
          now: NOW,
          timeZone: 'Europe/Paris',
        });
        assert.deepEqual(validateWidgetContent(content), [], language);
        budget(content);
      }
    }
  }
  const content = buildImageWidget({
    last: LAST,
    config: normalizeConfig({ api_key: 'k' }),
    modelName: presetName,
    language: 'fr',
    now: NOW,
    timeZone: 'Europe/Paris',
  });
  const image = content.components.find((c) => c.type === 'image');
  assert.equal(image.key, LAST.key);
  assert.match(image.alt, /^Image générée par IA : A watercolor/);
  const caption = content.components.find((c) => c.type === 'text');
  assert.equal(caption.variant, 'caption');
  assert.ok(caption.text.startsWith('“A watercolor') && caption.text.length <= 80);
  const status = content.components.find((c) => c.type === 'status');
  assert.equal(status.items[0].value, 'FLUX.2 [dev]');
  assert.equal(status.items[1].value, '17:00');
  const button = content.components.find((c) => c.type === 'button');
  assert.equal(button.action.key, WIDGET_ACTIONS.GENERATE);
  assert.equal(button.action.fields[0].default, LAST.prompt, 'the last prompt pre-fills the form');
  assert.equal(button.action.fields[1].default, 'portrait');
  // Without a key: only the message.
  const nokey = buildImageWidget({
    last: LAST,
    config: normalizeConfig(),
    language: 'en',
    now: NOW,
  });
  assert.deepEqual(
    nokey.components.map((c) => c.type),
    ['text'],
  );
});

test('token counts stay short', () => {
  assert.equal(compactTokens(850, 'en'), '850');
  assert.equal(compactTokens(12_400, 'en'), '12.4 k');
  assert.equal(compactTokens(50_298, 'de'), '50,3 k');
  assert.equal(compactTokens(715_632, 'es'), '716 k');
  assert.equal(compactTokens(1_924_000, 'fr'), '1,9 M');
  assert.equal(compactTokens(NaN, 'fr'), '0');
  assert.ok(compactTokens(123_456_789_012, 'de').length <= 12);
});
