// -----------------------------------------------------------------------------
// SDK wiring: every handler of the integration, registered on the Gladys
// client given, before `connect()`. Kept out of index.js so the tests run it
// against the fake Gladys of the SDK (`createFakeGladys`) and a fake
// Together AI API.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { normalizeConfig, resolveModel } from './config.js';
import { createTogetherClient, DEFAULT_BASE_URL, ERROR_KINDS } from './together-api.js';
import { createCatalog } from './catalog.js';
import { createChatHandler } from './chat.js';
import { createEvents } from './events.js';
import { createReasoningStore } from './reasoning.js';
import { createImages, IMAGE_ERRORS, IMAGE_FILE, imageErrorKind } from './images.js';
import { createUsage, USAGE_FILE } from './usage.js';
import { buildImageWidget, buildUsageWidget, WIDGET_ACTIONS, WIDGETS } from './widgets.js';
import { checkConnection, failureMessage, testConnection } from './connection.js';
import { all, formatNumber, t } from './i18n.js';
import { usableTimeZone } from './time.js';

const logger = createLogger({ name: 'app' });

/** Keys of the manifest `actions`: stored by users, forever. */
export const ACTIONS = { TEST_CONNECTION: 'test_connection' };

/** Keys of the manifest `scene_actions`: stored in scenes, forever. */
export const SCENE_ACTIONS = { GENERATE_IMAGE: 'generate_image' };

/** A widget is nudged at most this often after requests (the core allows 1 / 10 s). */
const WIDGET_NUDGE_MS = 30_000;

/**
 * @description The localized reason of an image failure.
 * @param {unknown} err - The error.
 * @param {string} name - The display name of the image model.
 * @returns {object} `{ en, fr, de, es }`.
 */
export function imageFailureMessage(err, name) {
  const kind = err?.imageKind ?? imageErrorKind(err);
  if (kind === IMAGE_ERRORS.PASSTHROUGH) {
    return all('imagePassthrough');
  }
  if (kind === IMAGE_ERRORS.SAFETY) {
    return all('imageSafety');
  }
  if (kind === IMAGE_ERRORS.TOO_BIG) {
    return all('imageTooBig');
  }
  if (kind === ERROR_KINDS.REQUEST) {
    return all('imageFailed', { detail: err?.message ?? String(err) });
  }
  const reason = failureMessage(err, name);
  return all((language) => t('imageFailed', language, { detail: reason[language] }));
}

/**
 * @description Register the handlers on a Gladys client, before `connect()`.
 * @param {object} gladys - A `GladysIntegration` (or the fake one of the SDK).
 * @param {object} [options] - Test seams.
 * @param {string} [options.baseUrl] - The Together AI host.
 * @param {typeof fetch} [options.fetchImpl] - fetch.
 * @param {(ms: number) => Promise<void>} [options.sleep] - Retry waits.
 * @param {string} [options.usageFile] - The usage file.
 * @param {string} [options.imageFile] - The last image file.
 * @param {() => number} [options.now] - Clock.
 * @param {string} [options.timeZone] - The timezone of Gladys.
 * @returns {object} Handles for the tests.
 */
export function createApp(
  gladys,
  {
    baseUrl = DEFAULT_BASE_URL,
    fetchImpl = globalThis.fetch,
    sleep,
    usageFile = USAGE_FILE,
    imageFile = IMAGE_FILE,
    now = Date.now,
    timeZone = usableTimeZone(),
  } = {},
) {
  let config = normalizeConfig();
  const getConfig = () => config;

  const client = createTogetherClient({
    getApiKey: () => config.api_key,
    baseUrl,
    fetchImpl,
    sleep,
    now,
  });
  const catalog = createCatalog({
    fetchModels: () => client.supportedModels(),
    now,
    onError: (err) => logger.warn(`Model catalog not read: ${err?.message ?? err}`),
  });

  const usage = createUsage({
    file: usageFile,
    now,
    timeZone: () => timeZone,
    onError: (err) => logger.warn(`Usage counters not saved: ${err?.message ?? err}`),
  });
  const reasoning = createReasoningStore({ now });
  const images = createImages({ client, getConfig, usage, file: imageFile, now });
  const events = createEvents({ publish: (key, data) => gladys.publishSceneEvent(key, data), now });

  // --- Widget nudges ----------------------------------------------------------
  let lastNudge = 0;
  const nudgeWidget = () => {
    if (now() - lastNudge < WIDGET_NUDGE_MS) {
      return;
    }
    lastNudge = now();
    Promise.resolve()
      .then(() => gladys.requestWidgetRefresh(WIDGETS.USAGE))
      .catch(() => {});
  };

  // --- Status follows the requests ----------------------------------------------
  // A failing provider shows on the Configuration screen; the next answer
  // clears it. A refused request (400) says nothing about the provider.
  const setStatus = (ok, message) =>
    Promise.resolve()
      .then(() => gladys.setConnectionStatus(ok, ok ? undefined : message))
      .catch((err) => logger.warn(`Status not updated: ${err?.message ?? err}`));

  const onFailure = (error, context) => {
    const wasFailing = events.state();
    events.failure(error, context);
    if (error.kind !== ERROR_KINDS.REQUEST && events.state() !== wasFailing) {
      setStatus(false, failureMessage(error, catalog.name(context?.model)));
    }
    nudgeWidget();
  };
  const onSuccess = () => {
    if (events.state()) {
      setStatus(true);
    }
    events.success();
    nudgeWidget();
  };

  // --- AI provider: every AI request of the instance arrives here ----------------
  gladys.onAiChat(
    createChatHandler({
      client,
      getConfig,
      catalog,
      usage,
      reasoning,
      onFailure,
      onSuccess,
      now,
    }),
  );

  // --- Image generation (scene action and widget button) ---------------------------
  // An image failure never starts the `error` trigger nor changes the status:
  // the assistant itself still answers.
  async function generate({ prompt, size }) {
    const result = await images.generate({ prompt, size });
    Promise.resolve()
      .then(() => gladys.requestWidgetRefresh(WIDGETS.IMAGE))
      .catch(() => {});
    nudgeWidget();
    return result;
  }

  gladys.onSceneAction(SCENE_ACTIONS.GENERATE_IMAGE, async (fields = {}) => {
    const name = catalog.name(resolveModel(config, 'image_model'));
    try {
      const result = await generate({ prompt: fields.prompt, size: fields.size });
      return { model: catalog.name(result.model) };
    } catch (err) {
      logger.warn(`generate_image failed: ${err?.message ?? err}`);
      throw new Error(imageFailureMessage(err, name).en, { cause: err });
    }
  });

  gladys.onWidgetAction(WIDGETS.IMAGE, async (actionKey, _params, { values } = {}) => {
    if (actionKey !== WIDGET_ACTIONS.GENERATE) {
      return undefined;
    }
    const name = catalog.name(resolveModel(config, 'image_model'));
    if (!String(values?.prompt ?? '').trim()) {
      return all('imageEmptyPrompt');
    }
    try {
      const result = await generate({ prompt: values.prompt, size: values.size });
      return all((language) =>
        t('imageDone', language, {
          model: catalog.name(result.model),
          seconds: formatNumber(result.ms / 1000, language, 1),
        }),
      );
    } catch (err) {
      logger.warn(`Widget image failed: ${err?.message ?? err}`);
      const message = imageFailureMessage(err, name);
      return Object.fromEntries(
        Object.entries(message).map(([language, text]) => [language, text.slice(0, 200)]),
      );
    }
  });

  gladys.onWidgetGetImage(async (key) => images.image(key));

  // --- Configuration button: "Test the connection" ---------------------------------
  gladys.onAction(ACTIONS.TEST_CONNECTION, async () => {
    logger.info('Action test_connection');
    const result = await testConnection(client, catalog, config, now);
    const { warnings } = await checkConnection(client, catalog, config).catch(() => ({
      warnings: [],
    }));
    if (warnings.length === 0) {
      return result;
    }
    return all((language) =>
      [result[language], ...warnings.map((warning) => warning[language])].join('\n'),
    );
  });

  // --- Dashboard widgets -------------------------------------------------------------
  gladys.onWidgetGet(WIDGETS.USAGE, async ({ language } = {}) =>
    buildUsageWidget({
      snapshot: usage.snapshot(),
      config,
      failing: events.state(),
      modelName: (id) => catalog.name(id),
      language,
      now: now(),
      timeZone,
    }),
  );
  gladys.onWidgetGet(WIDGETS.IMAGE, async ({ language } = {}) =>
    buildImageWidget({
      last: images.last(),
      config,
      modelName: (id) => catalog.name(id),
      language,
      now: now(),
      timeZone,
    }),
  );

  // --- Configuration ---------------------------------------------------------------
  async function applyConfig(raw) {
    const previousKey = config.api_key;
    config = normalizeConfig(raw);
    if (config.api_key !== previousKey) {
      reasoning.clear();
    }
    const { ok, message, warnings } = await checkConnection(client, catalog, config);
    logger.info(
      `Configuration: chat ${catalog.name(resolveModel(config, 'model') ?? '(custom, empty)')} ` +
        `(reasoning ${config.reasoning}), router ${catalog.name(resolveModel(config, 'fast_model') ?? '(custom, empty)')}, ` +
        `images ${catalog.name(resolveModel(config, 'image_model') ?? '(custom, empty)')}, ` +
        `max_tokens ${config.max_tokens}, API key ${config.api_key ? 'set' : 'missing'}`,
    );
    for (const warning of warnings) {
      logger.warn(warning.en);
    }
    await setStatus(ok, message);
    nudgeWidget();
  }

  gladys.onConfigUpdated(async (raw) => {
    await applyConfig(raw);
  });

  // Each (re)connection re-reads the configuration, which may have changed
  // while the integration was away. The promise lets the tests wait for it.
  let startup = Promise.resolve();
  gladys.on('connected', () => {
    startup = (async () => {
      await Promise.all([usage.load(), images.load()]);
      await applyConfig(await gladys.getConfig());
    })().catch(async (err) => {
      logger.error('Post-connection initialization failed', err);
      await setStatus(false, all('statusInitFailed'));
    });
  });

  // --- Graceful shutdown -------------------------------------------------------------
  gladys.handleShutdown(async (signal) => {
    logger.info(`Received ${signal} -> graceful shutdown`);
    await usage.save().catch(() => {});
    usage.stop();
  });

  return {
    getConfig,
    usage,
    events,
    client,
    catalog,
    images,
    reasoning,
    whenReady: () => startup,
  };
}
