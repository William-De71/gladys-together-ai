// -----------------------------------------------------------------------------
// What is known about the models, from the catalog of Together AI
// (GET /v2/supported-models?product=PRODUCT_SERVERLESS with the key), read
// every 12 hours. Each entry (OpenAPI spec, DE.SupportedModel) gives:
//
//   - `name` (the id used for inference, such as `zai-org/GLM-5.3-Flash`) and
//     `serverlessEndpoint`;
//   - `capabilities` (CAPABILITY_CHAT, CAPABILITY_IMAGE_GENERATION…),
//     `inputModalities` (MODALITY_IMAGE: it reads images), `features`
//     (FEATURE_TOOL_CALLING, FEATURE_REASONING);
//   - `pricing` in dollars per million tokens `{ input, output, cachedInput }`;
//   - `status` (…_DEPRECATED, …_HIDDEN).
//
// The list tells the administrator at once that a model id is wrong, not a
// chat model, deprecated or without function calling, says whether a typed
// model reads images or reasons, and prices the requests. Never tested with a
// real key: every field is optional here, and the presets of config.js carry
// the docs prices as a fallback. A failure keeps the last list: it helps, it
// is never needed to answer.
// -----------------------------------------------------------------------------

import { MODELS, presetName } from './config.js';

export const CATALOG_TTL_MS = 12 * 3600_000;
const RETRY_AFTER_FAILURE_MS = 10 * 60_000;

const has = (list, value) => Array.isArray(list) && list.includes(value);

/**
 * @description A finite, non-negative price, else null.
 * @param {unknown} value - The value.
 * @returns {number|null} Dollars per million tokens.
 */
function priceOf(value) {
  const number = Number(value);
  return value !== null && value !== undefined && Number.isFinite(number) && number >= 0
    ? number
    : null;
}

/**
 * @description Summarize the entries of the catalog by inference id.
 * @param {Array<object>} models - The entries of /v2/supported-models.
 * @returns {Map<string, object>} id -> `{ id, name, chat, images, tools,
 * reasoning, deprecated, price }`, `price` in dollars per million tokens
 * `{ input, output, cached }` (null when unknown).
 */
export function summarizeModels(models) {
  const out = new Map();
  for (const model of Array.isArray(models) ? models : []) {
    const ids = [model?.name, model?.serverlessEndpoint].filter(
      (value) => typeof value === 'string' && value,
    );
    if (ids.length === 0) {
      continue;
    }
    const pricing = model.pricing && typeof model.pricing === 'object' ? model.pricing : null;
    const input = priceOf(pricing?.input);
    const output = priceOf(pricing?.output);
    const entry = {
      id: ids[0],
      name: typeof model.displayName === 'string' && model.displayName ? model.displayName : null,
      chat: has(model.capabilities, 'CAPABILITY_CHAT'),
      images: has(model.inputModalities, 'MODALITY_IMAGE'),
      tools: has(model.features, 'FEATURE_TOOL_CALLING'),
      reasoning: has(model.features, 'FEATURE_REASONING'),
      deprecated: model.status === 'SUPPORTED_MODEL_STATUS_DEPRECATED',
      price:
        input === null && output === null
          ? null
          : { input: input ?? 0, output: output ?? 0, cached: priceOf(pricing?.cachedInput) },
    };
    for (const id of ids) {
      out.set(id, entry);
    }
  }
  return out;
}

/**
 * @description Build the catalog cache.
 * @param {object} options - Options.
 * @param {() => Promise<Array<object>>} options.fetchModels - `client.supportedModels`.
 * @param {() => number} [options.now] - Clock.
 * @param {(err: Error) => void} [options.onError] - Failures (logged).
 * @returns {object} `{ refresh, ensure, accept, info, price, name, loaded }`.
 */
export function createCatalog({ fetchModels, now = Date.now, onError = () => {} }) {
  let models = new Map();
  let loadedAt = 0;
  let failedAt = 0;
  let pending = null;

  /**
   * @description Keep a list read elsewhere (the key check reads it too).
   * @param {Array<object>} list - The entries of /v2/supported-models.
   */
  function accept(list) {
    const summary = summarizeModels(list);
    if (summary.size > 0) {
      models = summary;
      loadedAt = now();
    }
  }

  async function refresh() {
    if (pending) {
      return pending;
    }
    pending = (async () => {
      try {
        accept(await fetchModels());
      } catch (err) {
        failedAt = now();
        onError(err);
      }
    })().finally(() => {
      pending = null;
    });
    return pending;
  }

  return {
    refresh,
    accept,

    /**
     * @description The list, read again when older than 12 hours (and not
     * after a failure of less than 10 minutes).
     * @returns {Promise<void>} When it is as fresh as it can be.
     */
    async ensure() {
      const stale = models.size === 0 || now() - loadedAt > CATALOG_TTL_MS;
      const cooling = failedAt > 0 && now() - failedAt < RETRY_AFTER_FAILURE_MS;
      if (stale && !cooling) {
        await refresh();
      }
    },

    /**
     * @param {string|null} id - A model id.
     * @returns {object|undefined} The summary of the catalog.
     */
    info(id) {
      return id ? models.get(id) : undefined;
    },

    /**
     * @description The price of a chat model: the catalog, else the docs
     * price of a preset.
     * @param {string|null} id - A model id.
     * @returns {object|null} Dollars per million tokens `{ input, output, cached }`.
     */
    price(id) {
      if (!id) {
        return null;
      }
      return models.get(id)?.price ?? MODELS[id]?.price ?? null;
    },

    /**
     * @param {string|null} id - A model id.
     * @returns {string} Its display name ("GLM-5.3 Flash"), or the id.
     */
    name(id) {
      if (!id) {
        return '–';
      }
      const known = presetName(id);
      return known !== id ? known : (models.get(id)?.name ?? id);
    },

    /** @returns {boolean} Whether the catalog was read. */
    loaded() {
      return models.size > 0;
    },
  };
}
