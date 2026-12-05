// -----------------------------------------------------------------------------
// Connection status and the "Test the connection" action.
//
// The status shown in the Configuration screen says whether Together AI can
// answer: a key is there, Together accepts it and both chosen models are
// serverless chat models (GET /v2/supported-models with the key, which spends
// nothing: no or a wrong key is a 401). A deprecated model, or one the
// catalog lists without function calling, only warns. Only the test action
// spends a few tokens, on purpose, to show a real answer and its time.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { MODELS, reasoningFor, resolveModel } from './config.js';
import { reasoningKind } from './chat.js';
import { ERROR_KINDS, TogetherError } from './together-api.js';
import { all, t } from './i18n.js';

const logger = createLogger({ name: 'connection' });

const TEST_TIMEOUT_MS = 25_000;
const ROLES = [
  ['chat', 'model'],
  ['router', 'fast_model'],
];

/**
 * @description The localized reason of a failure.
 * @param {unknown} err - The error.
 * @param {string} [name] - The display name of the model concerned.
 * @returns {object} `{ en, fr, de, es }`.
 */
export function failureMessage(err, name) {
  const kind = err instanceof TogetherError ? err.kind : ERROR_KINDS.SERVER;
  switch (kind) {
    case ERROR_KINDS.AUTH:
      return all('statusBadKey');
    case ERROR_KINDS.BILLING:
      return all('statusBilling');
    case ERROR_KINDS.ACCESS:
      return all('statusAccess', { model: name ?? '?' });
    case ERROR_KINDS.MODEL:
      return all('statusNoModel', { model: name ?? '?' });
    case ERROR_KINDS.RATE_LIMIT:
      return all('statusRateLimited');
    case ERROR_KINDS.TOO_LARGE:
      return all('statusTooLarge');
    case ERROR_KINDS.UNREACHABLE:
    case ERROR_KINDS.TIMEOUT:
      return all('statusUnreachable');
    default:
      return all('statusApiError', { detail: err?.message ?? String(err) });
  }
}

/**
 * @description Check the configuration against Together AI, without generating text.
 * @param {object} client - The Together AI client.
 * @param {object} catalog - The model catalog.
 * @param {object} config - The normalized config.
 * @returns {Promise<{ ok: boolean, message?: object, warnings: Array<object> }>} The result.
 */
export async function checkConnection(client, catalog, config) {
  if (!config.api_key) {
    return { ok: false, message: all('statusNoKey'), warnings: [] };
  }
  const warnings = [];
  for (const [, field] of ROLES) {
    if (!resolveModel(config, field)) {
      return { ok: false, message: all('statusNoCustom'), warnings };
    }
  }
  try {
    catalog.accept(await client.supportedModels());
  } catch (err) {
    logger.warn(`Key check failed: ${err?.message ?? err}`);
    // The key works for the chat even when the catalog has a hiccup: only a
    // refused key is a failure here.
    if (err instanceof TogetherError && err.kind !== ERROR_KINDS.AUTH) {
      return { ok: true, warnings };
    }
    return { ok: false, message: failureMessage(err), warnings };
  }
  for (const model of new Set(ROLES.map(([, field]) => resolveModel(config, field)))) {
    const entry = catalog.info(model);
    const name = catalog.name(model);
    if (!entry) {
      // A preset may be missing from the catalog under another name: only a
      // model typed by hand is refused.
      if (catalog.loaded() && !MODELS[model]) {
        return { ok: false, message: all('statusNoModel', { model }), warnings };
      }
      continue;
    }
    if (!entry.chat) {
      return { ok: false, message: all('statusNotChat', { model }), warnings };
    }
    if (!entry.tools && !MODELS[model]) {
      warnings.push(all('warnNoTools', { model: name }));
    }
    if (entry.deprecated) {
      warnings.push(all('warnDeprecated', { model: name }));
    }
  }
  return { ok: true, warnings };
}

/**
 * @description The "Test the connection" action: one tiny real answer from
 * each model.
 * @param {object} client - The Together AI client.
 * @param {object} catalog - The model catalog.
 * @param {object} config - The normalized config.
 * @param {() => number} [now] - Clock.
 * @returns {Promise<object>} The message shown under the button, `{ en, fr, de, es }`.
 */
export async function testConnection(client, catalog, config, now = Date.now) {
  if (!config.api_key) {
    return all('statusNoKey');
  }
  const lines = [];
  const tested = new Map();
  for (const [role, field] of ROLES) {
    const model = resolveModel(config, field);
    if (!model) {
      lines.push((language) => `${t(`role_${role}`, language)} — ${t('statusNoCustom', language)}`);
      continue;
    }
    if (tested.has(model)) {
      const same = tested.get(model);
      lines.push((language) => `${t(`role_${role}`, language)} — ${same(language)}`);
      continue;
    }
    const name = catalog.name(model);
    const started = now();
    let line;
    try {
      await client.chat(
        {
          model,
          max_tokens: 1024,
          messages: [{ role: 'user', content: 'Reply with the single word OK.' }],
          ...reasoningFor(reasoningKind(model, catalog.info?.(model)), 'none'),
        },
        { timeoutMs: TEST_TIMEOUT_MS, retries: false },
      );
      const seconds = (now() - started) / 1000;
      line = (language) =>
        t('testAnswered', language, {
          model: name,
          seconds: seconds.toLocaleString(language, { maximumFractionDigits: 1 }),
        });
    } catch (err) {
      logger.warn(`Test of ${model} failed: ${err?.message ?? err}`);
      const reason = failureMessage(err, name);
      line = (language) => reason[language];
    }
    tested.set(model, line);
    lines.push((language) => `${t(`role_${role}`, language)} — ${line(language)}`);
  }
  return all((language) => lines.map((line) => line(language)).join('\n'));
}
