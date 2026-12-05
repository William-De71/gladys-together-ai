// -----------------------------------------------------------------------------
// The AI provider: one OpenAI chat completion in, one out, answered by a
// serverless model of Together AI.
//
// The whole agentic loop (prompts, tools, history) stays in the Gladys core:
// this handler picks the model, prepares the request (convert.js), calls
// /v1/chat/completions and bounds the answer. It runs no tool.
//
// What each `purpose` gets:
//   - `intent-classification` (the router, before every chat turn): the
//     router model, reasoning off, under 18 s (the core waits 20 s);
//   - `chat`, `weekly-digest` and anything else: the chat model at the
//     reasoning level of the configuration, under 110 s (the core waits 120 s).
//
// Hybrid models reason by default on Together (docs: reasoning): `reasoning:
// { enabled }` is always sent to them, `false` included. A model typed by
// hand gets it when the catalog lists FEATURE_REASONING. A model that refuses
// the parameter never gets it again until a restart.
// -----------------------------------------------------------------------------

import { AI_CHAT_PURPOSES, createLogger } from '@gladysassistant/integration-sdk';
import { IMAGE_READER, MODELS, outputBudget, reasoningFor, resolveModel } from './config.js';
import {
  hasImages,
  toApiMessages,
  toApiToolChoice,
  toApiTools,
  toOpenAiCompletion,
} from './convert.js';
import { reasoningOf } from './reasoning.js';
import { ERROR_KINDS, TogetherError } from './together-api.js';
import { cachedTokens, costOf } from './usage.js';

const logger = createLogger({ name: 'chat' });

export const CHAT_TIMEOUT_MS = 110_000;
export const ROUTER_TIMEOUT_MS = 18_000;

/**
 * @description The use counted for a purpose.
 * @param {string} purpose - The `purpose` of the request.
 * @returns {string} `router`, `digest` or `chat`.
 */
export function useOf(purpose) {
  if (purpose === AI_CHAT_PURPOSES.INTENT_CLASSIFICATION) {
    return 'router';
  }
  if (purpose === AI_CHAT_PURPOSES.WEEKLY_DIGEST) {
    return 'digest';
  }
  return 'chat';
}

/**
 * @description How a model reasons: the preset, else the catalog.
 * @param {string} model - The model id.
 * @param {object|undefined} info - The catalog entry.
 * @returns {string|null} `toggle`, `effort` or null.
 */
export function reasoningKind(model, info) {
  if (MODELS[model]) {
    return MODELS[model].reasoning;
  }
  if (/gpt-oss/i.test(model)) {
    // Adjustable effort only (docs: reasoning).
    return 'effort';
  }
  return info?.reasoning ? 'toggle' : null;
}

/**
 * @description Build the Together AI request of a core request.
 * @param {object} request - `{ messages, tools?, tool_choice?, max_tokens?, purpose }`.
 * @param {object} config - The normalized config.
 * @param {object} [options] - Options.
 * @param {Set<string>} [options.noReasoning] - Models that refused the reasoning parameters.
 * @param {object} [options.catalog] - The catalog.
 * @param {Function} [options.recall] - The reasoning of earlier answers.
 * @returns {object} The body.
 */
export function buildBody(request, config, { noReasoning = new Set(), catalog, recall } = {}) {
  const router = request?.purpose === AI_CHAT_PURPOSES.INTENT_CLASSIFICATION;
  const model = resolveModel(config, router ? 'fast_model' : 'model');
  if (!model) {
    throw new TogetherError(
      ERROR_KINDS.MODEL,
      'The configuration chooses another model but its id is empty',
    );
  }
  const info = catalog?.info(model);
  const readsImages = MODELS[model]?.images ?? info?.images;
  if (readsImages === false && hasImages(request?.messages)) {
    throw new TogetherError(
      ERROR_KINDS.REQUEST,
      `${catalog?.name(model) ?? model} cannot read images: choose ${MODELS[IMAGE_READER].name} as the chat model`,
    );
  }
  const body = {
    model,
    // A model that refused the reasoning parameters gets no kept reasoning either.
    messages: toApiMessages(request?.messages, {
      recall: noReasoning.has(model) ? undefined : recall,
    }),
    // The caller's `max_tokens` is sized for an answer without reasoning;
    // it counts the reasoning tokens too.
    max_tokens: outputBudget(config.max_tokens, request?.max_tokens),
  };
  const tools = toApiTools(request?.tools);
  if (tools.length > 0) {
    body.tools = tools;
    const choice = toApiToolChoice(request?.tool_choice);
    if (choice !== undefined) {
      body.tool_choice = choice;
    }
  }
  if (!noReasoning.has(model)) {
    Object.assign(
      body,
      reasoningFor(reasoningKind(model, info), router ? 'none' : config.reasoning),
    );
  }
  return body;
}

/**
 * @description The same body without any reasoning parameter or kept reasoning.
 * @param {object} body - The body.
 * @returns {object} The body.
 */
function withoutReasoning(body) {
  const { reasoning: _reasoning, reasoning_effort: _effort, ...rest } = body;
  return {
    ...rest,
    messages: rest.messages.map(({ reasoning: _r, reasoning_content: _rc, ...message }) => message),
  };
}

/**
 * @description Whether a refusal is about the reasoning parameters.
 * @param {unknown} err - The error.
 * @returns {boolean} True for a 400 or 422 that names them.
 */
function refusedReasoning(err) {
  return (
    err instanceof TogetherError &&
    err.kind === ERROR_KINDS.REQUEST &&
    (err.status === 400 || err.status === 422) &&
    /reasoning|effort|thinking/i.test(err.message)
  );
}

/**
 * @description Whether a body carries reasoning parameters or kept reasoning.
 * @param {object} body - The body.
 * @returns {boolean} True when there is something to drop.
 */
function carriesReasoning(body) {
  return (
    body.reasoning !== undefined ||
    body.reasoning_effort !== undefined ||
    body.messages.some((message) => message.reasoning || message.reasoning_content)
  );
}

/**
 * @description Create the `onAiChat` handler.
 * @param {object} options - Options.
 * @param {object} options.client - The Together AI client.
 * @param {() => object} options.getConfig - The normalized config.
 * @param {object} [options.catalog] - The model catalog.
 * @param {object} [options.usage] - The usage store (usage.js).
 * @param {object} [options.reasoning] - The reasoning store (reasoning.js).
 * @param {(err: TogetherError, context: object) => void} [options.onFailure] - Failure hook.
 * @param {() => void} [options.onSuccess] - Success hook.
 * @param {() => number} [options.now] - Clock.
 * @returns {(request: object) => Promise<object>} The handler.
 */
export function createChatHandler({
  client,
  getConfig,
  catalog,
  usage,
  reasoning,
  onFailure = () => {},
  onSuccess = () => {},
  now = Date.now,
}) {
  // Models that refused the reasoning parameters: never sent to them again
  // until the integration restarts.
  const noReasoning = new Set();
  const name = (id) => catalog?.name(id) ?? id;

  return async function onAiChat(request) {
    const config = getConfig();
    // The catalog is read again every 12 hours, never awaited: it helps, an
    // answer never waits for it.
    Promise.resolve()
      .then(() => catalog?.ensure?.())
      .catch(() => {});
    const use = useOf(request?.purpose);
    const router = use === 'router';
    const timeoutMs = router ? ROUTER_TIMEOUT_MS : CHAT_TIMEOUT_MS;
    const started = now();
    const left = () => timeoutMs - (now() - started);
    let body;
    try {
      body = buildBody(request, config, {
        noReasoning,
        catalog,
        recall: (message) => reasoning?.recall(message),
      });
      let response;
      for (;;) {
        try {
          response = await client.chat(body, { timeoutMs: Math.max(1000, left()) });
          break;
        } catch (err) {
          if (carriesReasoning(body) && refusedReasoning(err)) {
            logger.warn(
              `${body.model} refused the reasoning parameters: sent without them from now on`,
            );
            noReasoning.add(body.model);
            body = withoutReasoning(body);
            continue;
          }
          throw err;
        }
      }
      const completion = toOpenAiCompletion(response);
      const message = completion.choices[0].message;
      const finish = completion.choices[0].finish_reason;
      const ms = now() - started;
      if (!message.content && !message.tool_calls) {
        if (finish === 'length') {
          throw new TogetherError(
            ERROR_KINDS.REQUEST,
            `The answer was cut at max_tokens (${body.max_tokens}) before any text: raise it in the configuration`,
          );
        }
        if (finish === 'content_filter') {
          throw new TogetherError(ERROR_KINDS.REQUEST, 'The model filtered the answer');
        }
      }
      if (finish === 'length') {
        logger.warn(
          `The answer hit max_tokens (${body.max_tokens}): raise it in the configuration`,
        );
      }
      reasoning?.remember(message, reasoningOf(response?.choices?.[0]?.message));
      const tokens = response?.usage ?? {};
      const cached = cachedTokens(tokens);
      logger.info(
        `${request?.purpose ?? 'chat'}: ${name(body.model)} answered in ${(ms / 1000).toFixed(1)} s` +
          ` (${tokens.prompt_tokens ?? '?'} in${cached ? `, ${cached} cached` : ''}, ${tokens.completion_tokens ?? '?'} out` +
          `${message.tool_calls ? `, ${message.tool_calls.length} tool call(s)` : ''})`,
      );
      usage?.recordSuccess({
        use,
        model: body.model,
        usage: response?.usage,
        ms,
        cost: costOf(response?.usage, catalog?.price(body.model) ?? MODELS[body.model]?.price),
      });
      onSuccess();
      return completion;
    } catch (err) {
      const error =
        err instanceof TogetherError
          ? err
          : new TogetherError(ERROR_KINDS.SERVER, err?.message ?? String(err));
      logger.warn(`${request?.purpose ?? 'chat'} failed (${error.kind}): ${error.message}`);
      usage?.recordError({ use, model: body?.model, kind: error.kind, message: error.message });
      onFailure(error, { use, model: body?.model });
      throw error;
    }
  };
}
