// -----------------------------------------------------------------------------
// Image generation: the `generate_image` scene action and the "Generate"
// button of the image widget draw an image with an image model of Together AI
// (POST /v1/images/generations, docs: text-to-image, read on 2026-12-05) and
// show it on the dashboard.
//
// An AI provider integration has no devices (SDK README, "AI providers"), so
// the image is not a camera: the last one is kept in /data and the `image`
// widget shows it (`onWidgetGetImage`, raw base64, at most 300 KB decoded,
// cached one hour per key: the key changes with the bytes).
//
// Every image model of Together is a "passthrough" model, run by its author
// (Black Forest Labs, RunDiffusion…): while the organization keeps zero data
// retention — the default of a new organization — Together refuses them with
// 403 `third_party_data_sharing_blocked`. The administrator must turn on
// "Prompt storage" then "Passthrough models" in the privacy settings of the
// organization; the message says so. Never retried: a second try may bill a
// second image.
// -----------------------------------------------------------------------------

import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { createLogger } from '@gladysassistant/integration-sdk';
import { IMAGE_MODELS, IMAGE_SIZES, resolveModel } from './config.js';
import { ERROR_KINDS, PASSTHROUGH_BLOCKED, TogetherError } from './together-api.js';

const logger = createLogger({ name: 'images' });

export const IMAGE_FILE = '/data/last-image.jpg';
export const IMAGE_TIMEOUT_MS = 100_000;
/** The widget image limit of the core (raw bytes). */
export const MAX_IMAGE_BYTES = 300 * 1024;
/** Bounds of the prompt (the core caps a typed value at 1,000 characters). */
export const MAX_PROMPT_CHARS = 1000;

/** The error kinds of an image, on top of those of together-api.js. */
export const IMAGE_ERRORS = {
  PASSTHROUGH: 'passthrough',
  SAFETY: 'safety',
  TOO_BIG: 'too_big',
};

/**
 * @description The format of image bytes, from their magic numbers.
 * @param {Buffer} bytes - The bytes.
 * @returns {string|null} `jpeg`, `png`, `webp` or null.
 */
export function formatOf(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 12) {
    return null;
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'png';
  }
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') {
    return 'webp';
  }
  return null;
}

/**
 * @description The widget image key of image bytes.
 * @param {Buffer} bytes - The bytes.
 * @returns {string} `img-<16 hex>`, valid for the core (`^[a-z0-9][a-z0-9-]{0,63}$`).
 */
export function keyOf(bytes) {
  return `img-${createHash('sha256').update(bytes).digest('hex').slice(0, 16)}`;
}

/**
 * @description The kind of an image failure, for the message shown.
 * @param {unknown} err - The error.
 * @returns {string} An IMAGE_ERRORS or ERROR_KINDS value.
 */
export function imageErrorKind(err) {
  if (err instanceof TogetherError) {
    if (err.code === PASSTHROUGH_BLOCKED || err.message.includes(PASSTHROUGH_BLOCKED)) {
      return IMAGE_ERRORS.PASSTHROUGH;
    }
    if (err.status === 422 || /nsfw|safety/i.test(err.message)) {
      return IMAGE_ERRORS.SAFETY;
    }
    return err.kind;
  }
  return err?.kind ?? ERROR_KINDS.SERVER;
}

/**
 * @description Build the image generator.
 * @param {object} options - Options.
 * @param {object} options.client - The Together AI client.
 * @param {() => object} options.getConfig - The normalized config.
 * @param {object} [options.usage] - The usage store.
 * @param {string} [options.file] - Where the last image is kept.
 * @param {() => number} [options.now] - Clock.
 * @returns {object} `{ generate, load, last, image }`.
 */
export function createImages({ client, getConfig, usage, file = IMAGE_FILE, now = Date.now }) {
  // The last image: `{ key, bytes, prompt, model, at, size }`.
  let last = null;
  // One generation at a time: a second tap or scene waits for the first.
  let running = Promise.resolve();

  async function persist(entry) {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(`${file}.tmp`, entry.bytes);
    await rename(`${file}.tmp`, file);
    const meta = { prompt: entry.prompt, model: entry.model, at: entry.at, size: entry.size };
    await writeFile(`${file}.json.tmp`, JSON.stringify(meta));
    await rename(`${file}.json.tmp`, `${file}.json`);
  }

  async function generateNow({ prompt, size = 'landscape' }) {
    const text = String(prompt ?? '')
      .trim()
      .slice(0, MAX_PROMPT_CHARS);
    if (!text) {
      throw new TogetherError(ERROR_KINDS.REQUEST, 'The prompt is empty');
    }
    const config = getConfig();
    const model = resolveModel(config, 'image_model');
    if (!model) {
      throw new TogetherError(
        ERROR_KINDS.MODEL,
        'The configuration chooses another image model but its id is empty',
      );
    }
    const dimensions = IMAGE_SIZES[size] ?? IMAGE_SIZES.landscape;
    const started = now();
    const response = await client.images(
      {
        model,
        prompt: text,
        width: dimensions.width,
        height: dimensions.height,
        n: 1,
        response_format: 'base64',
        output_format: 'jpeg',
      },
      { timeoutMs: IMAGE_TIMEOUT_MS },
    );
    const b64 = response?.data?.[0]?.b64_json;
    const bytes = typeof b64 === 'string' && b64 ? Buffer.from(b64, 'base64') : null;
    if (!bytes || !formatOf(bytes)) {
      throw new TogetherError(ERROR_KINDS.SERVER, 'Together AI returned no readable image');
    }
    if (bytes.length > MAX_IMAGE_BYTES) {
      const error = new TogetherError(
        ERROR_KINDS.REQUEST,
        `The image weighs ${Math.round(bytes.length / 1024)} KB, more than the 300 KB the dashboard accepts`,
      );
      error.imageKind = IMAGE_ERRORS.TOO_BIG;
      throw error;
    }
    const cost = IMAGE_MODELS[model]?.price ?? null;
    const ms = now() - started;
    last = { key: keyOf(bytes), bytes, prompt: text, model, at: now(), size };
    usage?.recordImage({ model, ms, cost });
    logger.info(
      `Image generated by ${model} in ${(ms / 1000).toFixed(1)} s (${Math.round(bytes.length / 1024)} KB)`,
    );
    await persist(last).catch((err) => logger.warn(`Last image not saved: ${err?.message ?? err}`));
    return { ...last, cost, ms };
  }

  return {
    /**
     * @description Generate an image and keep it as the last one.
     * @param {object} request - `{ prompt, size }` (`landscape`, `square`, `portrait`).
     * @returns {Promise<object>} `{ key, prompt, model, at, size, cost, ms }`.
     */
    generate(request) {
      const result = running.then(() => generateNow(request));
      running = result.catch(() => {});
      return result;
    },

    /** @description Read the last image kept in /data (missing: none). */
    async load() {
      try {
        const bytes = await readFile(file);
        const meta = JSON.parse(await readFile(`${file}.json`, 'utf8'));
        if (formatOf(bytes)) {
          last = {
            key: keyOf(bytes),
            bytes,
            prompt: String(meta.prompt ?? ''),
            model: String(meta.model ?? ''),
            at: Number(meta.at) || 0,
            size: String(meta.size ?? 'landscape'),
          };
        }
      } catch {
        // No image yet.
      }
    },

    /**
     * @description The last image, without its bytes.
     * @returns {object|null} `{ key, prompt, model, at, size }`.
     */
    last() {
      if (!last) {
        return null;
      }
      const { bytes: _bytes, ...rest } = last;
      return rest;
    },

    /**
     * @description The raw base64 of an image key (`onWidgetGetImage`).
     * @param {string} key - The key.
     * @returns {string|null} The base64, null for an unknown key.
     */
    image(key) {
      return last && last.key === key ? last.bytes.toString('base64') : null;
    },
  };
}
