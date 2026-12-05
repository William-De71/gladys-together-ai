// -----------------------------------------------------------------------------
// Consumption counters, for the widget: requests, errors, tokens, generated
// images and an estimated cost per local day (timezone of Gladys), from the
// `usage` of every answer and the prices of Together AI (dollars per million
// tokens of the catalog, else the docs price of a preset; dollars per image of
// the serverless catalog for the image models, "estimates, not rates"). The
// Together bill stays the reference: a model without a known price costs
// nothing here, and requests made outside Gladys with the same key are not in
// these counters.
//
// Kept in /data/usage.json (the only writable folder), written at most every
// 10 s and at shutdown; 62 days are kept. A missing or broken file starts
// empty: these are statistics, never needed to answer.
// -----------------------------------------------------------------------------

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { localParts, usableTimeZone } from './time.js';

export const USAGE_FILE = '/data/usage.json';
const KEEP_DAYS = 62;
const SAVE_DELAY_MS = 10_000;

/** What a request is for, as counted. */
export const USES = ['chat', 'router', 'digest'];

/**
 * @description An empty day.
 * @returns {object} The counters.
 */
function emptyDay() {
  return {
    requests: 0,
    errors: 0,
    prompt_tokens: 0,
    completion_tokens: 0,
    cached_tokens: 0,
    images: 0,
    cost: 0,
    by_use: {},
  };
}

/**
 * @description A finite, non-negative amount.
 * @param {unknown} value - The value.
 * @returns {number} The amount, 0 otherwise.
 */
function amount(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

/**
 * @description The cached prompt tokens of a usage, wherever the model puts
 * them (the usage shape "varies by model", docs: OpenAI compatibility).
 * @param {object} usage - The `usage` of an answer.
 * @returns {number} Tokens.
 */
export function cachedTokens(usage) {
  return count(usage?.prompt_tokens_details?.cached_tokens ?? usage?.cached_tokens);
}

/**
 * @description What an answer costs, from its usage and the prices.
 * @param {object} usage - The `usage` of the answer.
 * @param {object|null} price - Dollars per million tokens `{ input, output, cached }`.
 * @returns {number|null} Dollars, null when the price is unknown.
 */
export function costOf(usage, price) {
  if (!price) {
    return null;
  }
  const prompt = count(usage?.prompt_tokens);
  const cached = Math.min(prompt, cachedTokens(usage));
  const completion = count(usage?.completion_tokens);
  const cachedPrice = Number.isFinite(price.cached) ? price.cached : price.input;
  return (
    ((prompt - cached) * amount(price.input) +
      cached * amount(cachedPrice) +
      completion * amount(price.output)) /
    1e6
  );
}

/**
 * @description A finite, non-negative integer.
 * @param {unknown} value - The value.
 * @returns {number} The integer, 0 otherwise.
 */
function count(value) {
  const number = Math.round(Number(value));
  return Number.isFinite(number) && number > 0 ? number : 0;
}

/**
 * @description Build the usage store.
 * @param {object} [options] - Options.
 * @param {string} [options.file] - The JSON file.
 * @param {() => number} [options.now] - Clock.
 * @param {() => string} [options.timeZone] - The timezone of Gladys.
 * @param {number} [options.saveDelayMs] - Write debounce.
 * @param {(err: Error) => void} [options.onError] - Write failures.
 * @returns {object} The store.
 */
export function createUsage({
  file = USAGE_FILE,
  now = Date.now,
  timeZone = () => usableTimeZone(),
  saveDelayMs = SAVE_DELAY_MS,
  onError = () => {},
} = {}) {
  let data = { days: {}, last_request: null, last_error: null, last_image: null };
  let timer = null;

  const today = () => localParts(now(), timeZone()).date;

  function day(key = today()) {
    if (!data.days[key]) {
      data.days[key] = emptyDay();
      prune();
    }
    return data.days[key];
  }

  function prune() {
    const keys = Object.keys(data.days).sort();
    for (const key of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) {
      delete data.days[key];
    }
  }

  function scheduleSave() {
    if (timer) {
      return;
    }
    timer = setTimeout(() => {
      timer = null;
      save().catch(onError);
    }, saveDelayMs);
    timer.unref?.();
  }

  async function save() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    await mkdir(dirname(file), { recursive: true });
    const temp = `${file}.tmp`;
    await writeFile(temp, JSON.stringify(data));
    await rename(temp, file);
  }

  return {
    /** @description Read the file (missing or broken: start empty). */
    async load() {
      try {
        const parsed = JSON.parse(await readFile(file, 'utf8'));
        if (parsed && typeof parsed.days === 'object' && parsed.days) {
          data = {
            days: parsed.days,
            last_request: parsed.last_request ?? null,
            last_error: parsed.last_error ?? null,
            last_image: parsed.last_image ?? null,
          };
          prune();
        }
      } catch {
        // First start, or an unreadable file: counters start again.
      }
    },

    /**
     * @description Count one answered request.
     * @param {object} entry - `{ use, model, usage, ms, cost }`, `cost` in dollars.
     */
    recordSuccess({ use, model, usage, ms, cost = null }) {
      const counters = day();
      const prompt = count(usage?.prompt_tokens);
      const completion = count(usage?.completion_tokens);
      counters.requests += 1;
      counters.prompt_tokens += prompt;
      counters.completion_tokens += completion;
      counters.cached_tokens = count(counters.cached_tokens) + cachedTokens(usage);
      counters.cost = amount(counters.cost) + amount(cost);
      const key = USES.includes(use) ? use : 'chat';
      counters.by_use[key] = (counters.by_use[key] ?? 0) + prompt + completion;
      data.last_request = {
        at: now(),
        use: key,
        model: String(model ?? ''),
        ms: count(ms),
        ok: true,
      };
      scheduleSave();
    },

    /**
     * @description Count one generated image.
     * @param {object} entry - `{ model, ms, cost }`, `cost` in dollars.
     */
    recordImage({ model, ms, cost = null }) {
      const counters = day();
      counters.images = count(counters.images) + 1;
      counters.cost = amount(counters.cost) + amount(cost);
      data.last_image = { at: now(), model: String(model ?? ''), ms: count(ms) };
      scheduleSave();
    },

    /**
     * @description Count one failed request.
     * @param {object} entry - `{ use, model, kind, message }`.
     */
    recordError({ use, model, kind, message }) {
      const counters = day();
      counters.requests += 1;
      counters.errors += 1;
      const key = USES.includes(use) ? use : 'chat';
      data.last_request = { at: now(), use: key, model: String(model ?? ''), ok: false };
      data.last_error = {
        at: now(),
        use: key,
        model: String(model ?? ''),
        kind: String(kind ?? ''),
        message: String(message ?? '').slice(0, 200),
      };
      scheduleSave();
    },

    /**
     * @description What the widget shows.
     * @returns {object} `{ today, month, days: [{ date, tokens }], last_request, last_error }`.
     */
    snapshot() {
      const todayKey = today();
      const month = todayKey.slice(0, 7);
      const totals = emptyDay();
      for (const [key, counters] of Object.entries(data.days)) {
        if (key.startsWith(month)) {
          totals.requests += count(counters.requests);
          totals.errors += count(counters.errors);
          totals.prompt_tokens += count(counters.prompt_tokens);
          totals.completion_tokens += count(counters.completion_tokens);
          totals.cached_tokens += count(counters.cached_tokens);
          totals.images += count(counters.images);
          totals.cost += amount(counters.cost);
        }
      }
      const days = Object.keys(data.days)
        .sort()
        .slice(-30)
        .map((key) => ({
          date: key,
          tokens: count(data.days[key].prompt_tokens) + count(data.days[key].completion_tokens),
        }));
      return {
        today_key: todayKey,
        today: { ...emptyDay(), ...(data.days[todayKey] ?? {}) },
        month: totals,
        days,
        last_request: data.last_request,
        last_error: data.last_error,
        last_image: data.last_image,
      };
    },

    save,

    /** @description Stop the pending write (tests, shutdown after save). */
    stop() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    },
  };
}
