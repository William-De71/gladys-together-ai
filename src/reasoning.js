// -----------------------------------------------------------------------------
// The reasoning of earlier answers, kept in memory.
//
// Reasoning models of Together return their chain of thought next to
// `content`, in `reasoning` (GPT-OSS, DeepSeek V4 Pro) or `reasoning_content`
// (Kimi, GLM, MiniMax). For multi-turn tool calling, the docs ask to pass it
// back "under the same key" with the earlier assistant turn (docs: reasoning,
// "Use the same field for input and output"). The Gladys core keeps only the
// text and the tool calls of an answer in its history: the reasoning is kept
// here, by answer, and put back when the answer comes back in a history.
//
// An answer is known by the ids of its tool calls (passed to the core as they
// are), or by a hash of its text when it called no tool. An answer not known
// here (the integration restarted, another provider gave it) goes back without
// reasoning, which the docs do not forbid.
//
// Bounded: 1,000 answers, 24 hours, 4 M characters in all. Memory only: the
// reasoning is never written to /data and never reaches the core.
// -----------------------------------------------------------------------------

import { createHash } from 'node:crypto';

const MAX_ENTRIES = 1000;
const MAX_AGE_MS = 24 * 3600_000;
const MAX_CHARS = 4_000_000;

/** The fields a reasoning may arrive in. */
export const REASONING_FIELDS = ['reasoning_content', 'reasoning'];

/**
 * @description The key of an assistant message.
 * @param {object} message - `{ content, tool_calls }`.
 * @returns {string|null} The key, null for an empty message.
 */
export function keyOf(message) {
  const calls = Array.isArray(message?.tool_calls) ? message.tool_calls : [];
  const ids = calls.map((call) => call?.id).filter((id) => typeof id === 'string' && id);
  if (ids.length > 0) {
    return `calls:${ids.join(',')}`;
  }
  const text = typeof message?.content === 'string' ? message.content.trim() : '';
  if (!text) {
    return null;
  }
  return `text:${createHash('sha256').update(text).digest('hex').slice(0, 32)}`;
}

/**
 * @description The reasoning of an answer of the API, and the field it came in.
 * @param {object} message - `choices[0].message` of a completion.
 * @returns {{ field: string, text: string }|null} The reasoning, null when none.
 */
export function reasoningOf(message) {
  for (const field of REASONING_FIELDS) {
    const text = message?.[field];
    if (typeof text === 'string' && text) {
      return { field, text };
    }
  }
  return null;
}

/**
 * @description Build the store.
 * @param {object} [options] - Options.
 * @param {() => number} [options.now] - Clock.
 * @returns {{ remember: Function, recall: Function, size: Function, clear: Function }} The store.
 */
export function createReasoningStore({ now = Date.now } = {}) {
  // Insertion order = age order: the first entries go first.
  const entries = new Map();
  let chars = 0;

  const drop = (key) => {
    const entry = entries.get(key);
    if (entry) {
      chars -= entry.text.length;
      entries.delete(key);
    }
  };

  const prune = () => {
    const limit = now() - MAX_AGE_MS;
    for (const [key, entry] of entries) {
      if (entries.size <= MAX_ENTRIES && chars <= MAX_CHARS && entry.at >= limit) {
        break;
      }
      drop(key);
    }
  };

  return {
    /**
     * @description Keep the reasoning of an answer.
     * @param {object} message - The answer as the core receives it.
     * @param {{ field: string, text: string }|null} reasoning - See reasoningOf().
     */
    remember(message, reasoning) {
      const key = keyOf(message);
      if (!key || !reasoning?.text) {
        return;
      }
      drop(key);
      entries.set(key, { field: reasoning.field, text: reasoning.text, at: now() });
      chars += reasoning.text.length;
      prune();
    },

    /**
     * @description The reasoning of an answer.
     * @param {object} message - The assistant message of a history.
     * @returns {{ field: string, text: string }|undefined} The reasoning, undefined when not known.
     */
    recall(message) {
      const key = keyOf(message);
      const entry = key ? entries.get(key) : undefined;
      if (!entry || entry.at < now() - MAX_AGE_MS) {
        return undefined;
      }
      return { field: entry.field, text: entry.text };
    },

    /** @returns {number} The answers kept. */
    size() {
      return entries.size;
    },

    /** @description Forget everything (the API key changed). */
    clear() {
      entries.clear();
      chars = 0;
    },
  };
}
