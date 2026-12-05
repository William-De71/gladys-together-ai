// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the administrator in Gladys from the `config_schema` of the
// manifest; the SDK fetches it (`gladys.getConfig()`) and notifies every
// change (`gladys.onConfigUpdated()`). This module provides the defaults and
// normalizes what arrives, so the rest of the code never deals with
// `undefined`, a number typed as a string, or a model the select no longer
// offers.
// -----------------------------------------------------------------------------

/**
 * The chat models offered in the Configuration screen, with what the docs of
 * Together AI say about them (serverless models, recommended models and
 * reasoning pages, read on 2026-12-05). All of them run on the infrastructure
 * of Together (none is a "passthrough" model, which zero data retention — the
 * default of a new organization — would block) and support function calling.
 *
 *   - `reasoning` how the model reasons: `toggle` (hybrid: `reasoning:
 *                 { enabled }`, on by default), `effort` (`reasoning_effort`
 *                 low / medium / high) or `null` (no reasoning parameter);
 *   - `images`    it reads the images of the chat (vision models table);
 *   - `price`     dollars per million tokens `{ input, cached, output }`, the
 *                 fallback when the catalog of the key cannot be read.
 */
export const MODELS = {
  'zai-org/GLM-5.3-Flash': {
    name: 'GLM-5.3 Flash',
    reasoning: 'toggle',
    images: false,
    price: { input: 0.15, cached: 0.03, output: 0.5 },
  },
  'deepseek-ai/DeepSeek-V4.1-Flash-1017': {
    name: 'DeepSeek V4.1 Flash',
    reasoning: 'toggle',
    images: false,
    price: { input: 0.3, cached: 0.006, output: 1.2 },
  },
  'nvidia/NVIDIA-Nemotron-3.5-Super-VL': {
    name: 'Nemotron 3.5 Super VL',
    reasoning: null,
    images: true,
    price: { input: 0.15, cached: 0.02, output: 0.5 },
  },
  'MiniMaxAI/MiniMax-M3.1-Flash': {
    name: 'MiniMax M3.1 Flash',
    reasoning: 'toggle',
    images: false,
    price: { input: 0.15, cached: 0.015, output: 0.6 },
  },
  'zai-org/GLM-5.3': {
    name: 'GLM-5.3',
    reasoning: 'toggle',
    images: false,
    price: { input: 1.4, cached: 0.26, output: 4.4 },
  },
  'moonshotai/Kimi-K3.1-Pro': {
    name: 'Kimi K3.1 Pro',
    reasoning: 'toggle',
    images: true,
    price: { input: 2, cached: 0.2, output: 10 },
  },
  'Qwen/Qwen3.5-9B': {
    name: 'Qwen3.5 9B',
    reasoning: 'toggle',
    images: true,
    price: { input: 0.17, cached: null, output: 0.25 },
  },
};

/** The values of each select, in the order of the manifest. */
export const CHAT_MODELS = [
  'zai-org/GLM-5.3-Flash',
  'deepseek-ai/DeepSeek-V4.1-Flash-1017',
  'nvidia/NVIDIA-Nemotron-3.5-Super-VL',
  'MiniMaxAI/MiniMax-M3.1-Flash',
  'zai-org/GLM-5.3',
  'moonshotai/Kimi-K3.1-Pro',
];
export const ROUTER_MODELS = [
  'Qwen/Qwen3.5-9B',
  'zai-org/GLM-5.3-Flash',
  'nvidia/NVIDIA-Nemotron-3.5-Super-VL',
];

/** The model that reads images, named when another one is asked to. */
export const IMAGE_READER = 'nvidia/NVIDIA-Nemotron-3.5-Super-VL';

/**
 * The image models offered for the `generate_image` scene action. All image
 * models of Together are "passthrough" models: they run at Black Forest Labs
 * or RunDiffusion and are blocked (403 `third_party_data_sharing_blocked`)
 * while the organization keeps zero data retention, its default. All of these
 * take `width` and `height` (docs: image generation parameters).
 *
 *   - `price` the estimated dollars per image of the serverless catalog
 *             (a pass-through charge: "estimates, not rates").
 */
export const IMAGE_MODELS = {
  'black-forest-labs/FLUX.2-dev': { name: 'FLUX.2 [dev]', price: 0.0154 },
  'black-forest-labs/FLUX.2-pro': { name: 'FLUX.2 [pro]', price: 0.03 },
  'black-forest-labs/FLUX.2-flex': { name: 'FLUX.2 [flex]', price: 0.03 },
  'Rundiffusion/Juggernaut-Lightning-Flux': { name: 'Juggernaut Lightning', price: 0.0017 },
};
export const IMAGE_MODEL_IDS = Object.keys(IMAGE_MODELS);

/**
 * The image sizes of the scene action, small enough for the dashboard (the
 * widget image is at most 300 KB) and multiples of 8 (docs).
 */
export const IMAGE_SIZES = {
  landscape: { width: 768, height: 512 },
  square: { width: 640, height: 640 },
  portrait: { width: 512, height: 768 },
};

export const CUSTOM_MODEL = 'custom';

/** The reasoning levels of the configuration (`reasoning` select). */
export const REASONING_LEVELS = ['none', 'low', 'medium', 'high'];

/** A model id typed by hand (`Qwen/Qwen3.5-9B`, `openai/gpt-oss-120b`). */
const MODEL_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,127}$/;

/** Bounds of the `max_tokens` field, mirrored by the manifest. */
export const MAX_TOKENS_MIN = 1024;
export const MAX_TOKENS_MAX = 32000;

// Defaults: they MUST stay consistent with the `default` values declared in
// the `config_schema` of the manifest (test/manifest.test.js checks it).
export const DEFAULT_CONFIG = {
  // A Together AI API key. A `secret` field: no default, never logged.
  api_key: '',
  // The model of the chat, the scene `ai.ask` action and the weekly digest.
  model: 'zai-org/GLM-5.3-Flash',
  // The model of the intent router, which runs before every chat turn and must
  // answer within 20 s.
  fast_model: 'Qwen/Qwen3.5-9B',
  // The id used by a select set to "custom".
  custom_model: '',
  // How hard the chat model thinks.
  reasoning: 'none',
  // Output budget of one answer (reasoning included): a ceiling, only the
  // tokens written are billed.
  max_tokens: 8192,
  // The model of the `generate_image` scene action.
  image_model: 'black-forest-labs/FLUX.2-dev',
  // The id used when `image_model` is "custom".
  custom_image_model: '',
};

/**
 * @description Merge the user config with the defaults.
 * @param {Record<string, unknown>} [raw] - Config returned by the SDK.
 * @returns {object} The normalized config.
 */
export function normalizeConfig(raw = {}) {
  const config = { ...DEFAULT_CONFIG, ...(raw ?? {}) };
  const id = (value) => {
    const text = String(value ?? '').trim();
    return MODEL_ID_PATTERN.test(text) ? text : '';
  };
  return {
    api_key: String(config.api_key ?? '').trim(),
    model: pickModel(config.model, CHAT_MODELS, DEFAULT_CONFIG.model),
    fast_model: pickModel(config.fast_model, ROUTER_MODELS, DEFAULT_CONFIG.fast_model),
    custom_model: id(config.custom_model),
    reasoning: REASONING_LEVELS.includes(config.reasoning)
      ? config.reasoning
      : DEFAULT_CONFIG.reasoning,
    max_tokens: clampInteger(config.max_tokens, MAX_TOKENS_MIN, MAX_TOKENS_MAX),
    image_model: pickModel(config.image_model, IMAGE_MODEL_IDS, DEFAULT_CONFIG.image_model),
    custom_image_model: id(config.custom_image_model),
  };
}

/**
 * @description The model id to call for a select value.
 * @param {object} config - The normalized config.
 * @param {'model'|'fast_model'|'image_model'} key - Which select.
 * @returns {string|null} The API model id, null when "custom" has no id.
 */
export function resolveModel(config, key) {
  const value = config[key];
  if (value === CUSTOM_MODEL) {
    const custom = key === 'image_model' ? config.custom_image_model : config.custom_model;
    return custom || null;
  }
  return value;
}

/**
 * @description The display name of a model id.
 * @param {string} id - An API model id.
 * @returns {string} "GLM-5.3 Flash", or the id itself.
 */
export function presetName(id) {
  return MODELS[id]?.name ?? IMAGE_MODELS[id]?.name ?? id;
}

/**
 * @description The reasoning parameters to send for a model and a wanted
 * level. Hybrid models reason by default on Together (docs: reasoning), so
 * `{ enabled: false }` is sent, not left out; `reasoning_effort` only exists
 * as low / medium / high, so `none` gives `low` there.
 * @param {string|null} kind - `toggle`, `effort` or null.
 * @param {string} level - `none`, `low`, `medium` or `high`.
 * @returns {object} The fields to merge into the body (may be empty).
 */
export function reasoningFor(kind, level) {
  if (kind === 'toggle') {
    return { reasoning: { enabled: level !== 'none' } };
  }
  if (kind === 'effort') {
    return { reasoning_effort: level === 'none' ? 'low' : level };
  }
  return {};
}

/**
 * @description The `max_tokens` to send: the configuration, raised to what
 * the caller asks.
 * @param {number} configured - The `max_tokens` of the configuration.
 * @param {number} [asked] - The `max_tokens` of the core request.
 * @returns {number} Tokens.
 */
export function outputBudget(configured, asked = 0) {
  return Math.min(MAX_TOKENS_MAX, Math.max(configured, Number(asked) || 0));
}

/**
 * @description A select value kept when offered by that select, else the default.
 * @param {unknown} value - The value.
 * @param {Array<string>} offered - The values of the select.
 * @param {string} fallback - The default.
 * @returns {string} A model id or "custom".
 */
function pickModel(value, offered, fallback) {
  if (value === CUSTOM_MODEL || offered.includes(value)) {
    return value;
  }
  return fallback;
}

/**
 * @description An integer within bounds.
 * @param {unknown} value - The value.
 * @param {number} min - The minimum.
 * @param {number} max - The maximum.
 * @returns {number} The integer.
 */
function clampInteger(value, min, max) {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number)) {
    return DEFAULT_CONFIG.max_tokens;
  }
  return Math.min(max, Math.max(min, number));
}
