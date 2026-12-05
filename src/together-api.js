// -----------------------------------------------------------------------------
// Client of the Together AI API (https://api.together.ai, OpenAI compatible).
//
// Plain fetch, no SDK. Three endpoints (OpenAPI spec of docs.together.ai,
// read on 2026-12-05):
//   - POST /v1/chat/completions    the assistant
//   - POST /v1/images/generations  the `generate_image` scene action
//                                  (`response_format: "base64"`)
//   - GET  /v2/supported-models    the catalog of the models (capabilities,
//                                  features, price per million tokens,
//                                  status). Needs the key: without one it
//                                  answers 401, so it doubles as the key check
//                                  and spends nothing.
//
// Every call runs under a deadline. A 429, 503, 529 or another 5xx is retried
// while the deadline leaves room for it, honouring Retry-After (docs: rate
// limits, "retry with exponential backoff"); anything else fails at once with
// a TogetherError that says what went wrong without echoing the key.
//
// What the real API answered (2026-12-05, without a key or with a made-up
// one): 401 `{"error":{"message":"Unauthorized"}}` on /v1, and
// `{"code":16,"message":"missing authorization header","details":[…]}` on
// /v2. The docs add (error codes page): 400 invalid request or context too
// long, 402 balance at its cut-off (prepaid: $0), 403 model not allowed
// (plan, card, passthrough models turned off: code
// `third_party_data_sharing_blocked`), 404 model unknown, 413 body too large,
// 429 rate limited, 500 / 503 / 504 / 524 / 529 server side.
// -----------------------------------------------------------------------------

export const DEFAULT_BASE_URL = 'https://api.together.ai';

/** The error kinds, also the `kind` variable of the `error` scene trigger. */
export const ERROR_KINDS = {
  AUTH: 'auth',
  BILLING: 'billing',
  ACCESS: 'access',
  MODEL: 'model',
  RATE_LIMIT: 'rate_limit',
  TOO_LARGE: 'too_large',
  REQUEST: 'request',
  SERVER: 'server',
  UNREACHABLE: 'unreachable',
  TIMEOUT: 'timeout',
};

/** The code of a 403 for a passthrough model while zero data retention is on. */
export const PASSTHROUGH_BLOCKED = 'third_party_data_sharing_blocked';

const RETRY_BASE_MS = 1000;
const RETRY_MAX_MS = 8000;
const MAX_ATTEMPTS = 3;
const CATALOG_PAGE_SIZE = 200;
const CATALOG_MAX_PAGES = 10;

export class TogetherError extends Error {
  /**
   * @param {string} kind - One of ERROR_KINDS.
   * @param {string} message - What went wrong (never the key).
   * @param {object} [details] - `{ status, retryAfterMs, code }`.
   */
  constructor(kind, message, { status = null, retryAfterMs = null, code = null } = {}) {
    super(message);
    this.name = 'TogetherError';
    this.kind = kind;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
    this.code = code;
  }
}

/**
 * @description The kind of a failure, from its HTTP status and message.
 * @param {number} status - The HTTP status.
 * @param {string} [message] - The message of the body.
 * @returns {string} One of ERROR_KINDS.
 */
export function kindOf(status, message = '') {
  const text = String(message ?? '');
  if (status === 401) {
    return ERROR_KINDS.AUTH;
  }
  if (status === 402) {
    return ERROR_KINDS.BILLING;
  }
  if (status === 403) {
    return ERROR_KINDS.ACCESS;
  }
  if (
    status === 404 ||
    /model .*(not found|does not exist|not available|is not supported)|unable to access model|invalid model/i.test(
      text,
    )
  ) {
    return ERROR_KINDS.MODEL;
  }
  if (status === 413) {
    return ERROR_KINDS.TOO_LARGE;
  }
  if (status === 429) {
    return ERROR_KINDS.RATE_LIMIT;
  }
  if (status === 408 || status === 504 || status === 524) {
    return ERROR_KINDS.TIMEOUT;
  }
  if (status >= 500) {
    return ERROR_KINDS.SERVER;
  }
  // 400 bad request, 422 (image safety checker): this request only.
  return ERROR_KINDS.REQUEST;
}

/**
 * @description Hide what looks like a key.
 * @param {string} text - A text.
 * @returns {string} The text, keys masked.
 */
export function maskKeys(text) {
  return (
    String(text ?? '')
      .replace(/Bearer\s+\S+/gi, 'Bearer ***')
      // Together keys: `tgp_v1_…`, older ones 64 hex characters.
      .replace(/\btgp_[A-Za-z0-9_-]{8,}/g, '***')
      .replace(/\b[0-9a-f]{48,}\b/gi, '***')
  );
}

/**
 * @description The message and code of an error body, short and without secrets.
 * @param {unknown} body - The parsed body, or the raw text.
 * @returns {{ message: string, code: string|null }} The message and code.
 */
export function errorOf(body) {
  let message = '';
  let code = null;
  if (typeof body === 'string') {
    message = body;
  } else if (body && typeof body === 'object') {
    // /v1: `{ error: { message, type, param, code } }`; /v2: `{ code, message,
    // details: [{ title, detail }] }` (OpenAPI spec, ErrorData).
    const error = body.error && typeof body.error === 'object' ? body.error : body;
    const candidate = error.message ?? body.message ?? body.details?.[0]?.detail ?? body.error;
    message = typeof candidate === 'string' ? candidate : JSON.stringify(candidate ?? '');
    const rawCode = error.code ?? error.type ?? null;
    code = typeof rawCode === 'string' ? rawCode : null;
  }
  return {
    message: maskKeys(message).replace(/\s+/g, ' ').trim().slice(0, 300),
    code,
  };
}

/**
 * @description Milliseconds asked by a Retry-After header.
 * @param {string|null} value - The header.
 * @param {number} now - Now (ms).
 * @returns {number|null} Milliseconds, null when absent or unreadable.
 */
export function parseRetryAfter(value, now = Date.now()) {
  if (!value) {
    return null;
  }
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1000;
  }
  const at = Date.parse(value);
  return Number.isFinite(at) ? Math.max(0, at - now) : null;
}

/**
 * @description Build a client.
 * @param {object} options - Options.
 * @param {() => string} options.getApiKey - The current API key.
 * @param {string} [options.baseUrl] - The API host (tests point it to a fake).
 * @param {typeof fetch} [options.fetchImpl] - fetch.
 * @param {(ms: number) => Promise<void>} [options.sleep] - Waiting (tests skip it).
 * @param {() => number} [options.now] - Clock.
 * @returns {object} `{ chat, images, supportedModels }`.
 */
export function createTogetherClient({
  getApiKey,
  baseUrl = DEFAULT_BASE_URL,
  fetchImpl = globalThis.fetch,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now = Date.now,
}) {
  const host = String(baseUrl).replace(/\/+$/, '');

  /**
   * @description One HTTP call, retried on 429 / 5xx / network while the
   * deadline allows.
   * @param {string} method - GET or POST.
   * @param {string} path - The path, from the host.
   * @param {object} [options] - `{ body, timeoutMs, retries }`.
   * @returns {Promise<object>} The parsed JSON body.
   */
  async function request(method, path, { body, timeoutMs = 30_000, retries = true }) {
    const apiKey = getApiKey();
    if (!apiKey) {
      throw new TogetherError(ERROR_KINDS.AUTH, 'No Together AI API key in the configuration');
    }
    const deadline = now() + timeoutMs;
    let lastError = null;
    for (let attempt = 1; attempt <= (retries ? MAX_ATTEMPTS : 1); attempt += 1) {
      const remaining = deadline - now();
      if (remaining <= 0) {
        break;
      }
      try {
        return await once(method, `${host}${path}`, body, apiKey, remaining);
      } catch (err) {
        lastError = err;
        const retryable =
          err.kind === ERROR_KINDS.RATE_LIMIT ||
          err.kind === ERROR_KINDS.SERVER ||
          err.kind === ERROR_KINDS.UNREACHABLE;
        if (!retryable || !retries || attempt === MAX_ATTEMPTS) {
          throw err;
        }
        const wait = err.retryAfterMs ?? RETRY_BASE_MS * 2 ** (attempt - 1);
        // A long wait asked by the API, or no room left for the wait and a
        // useful answer: fail now, with the real reason, rather than later
        // with a timeout.
        if (wait > RETRY_MAX_MS || now() + wait + 1000 >= deadline) {
          throw err;
        }
        await sleep(wait);
      }
    }
    throw (
      lastError ??
      new TogetherError(ERROR_KINDS.TIMEOUT, `No answer within ${Math.round(timeoutMs / 1000)} s`)
    );
  }

  async function once(method, url, body, apiKey, timeoutMs) {
    let response;
    try {
      response = await fetchImpl(url, {
        method,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: 'application/json',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        throw new TogetherError(
          ERROR_KINDS.TIMEOUT,
          `No answer within ${Math.round(timeoutMs / 1000)} s`,
        );
      }
      throw new TogetherError(
        ERROR_KINDS.UNREACHABLE,
        `Cannot reach Together AI (${err?.cause?.code ?? err?.message ?? 'network error'})`,
      );
    }
    const text = await response.text().catch(() => '');
    let parsed;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }
    if (!response.ok) {
      const { message, code } = errorOf(parsed ?? text);
      const detail = message || response.statusText || 'error';
      throw new TogetherError(
        kindOf(response.status, detail),
        `HTTP ${response.status}: ${detail}`,
        {
          status: response.status,
          retryAfterMs: parseRetryAfter(response.headers.get('retry-after'), now()),
          code: code ?? (detail.includes(PASSTHROUGH_BLOCKED) ? PASSTHROUGH_BLOCKED : null),
        },
      );
    }
    if (!parsed || typeof parsed !== 'object') {
      throw new TogetherError(
        ERROR_KINDS.SERVER,
        'Together AI answered something that is not JSON',
        { status: response.status },
      );
    }
    return parsed;
  }

  return {
    /**
     * @description POST /v1/chat/completions.
     * @param {object} body - A chat completion request.
     * @param {object} [options] - `{ timeoutMs, retries }`.
     * @returns {Promise<object>} The completion.
     */
    chat(body, options = {}) {
      return request('POST', '/v1/chat/completions', { ...options, body });
    },

    /**
     * @description POST /v1/images/generations.
     * @param {object} body - `{ model, prompt, width, height, n, response_format, output_format }`.
     * @param {object} [options] - `{ timeoutMs, retries }`.
     * @returns {Promise<object>} `{ id, model, data: [{ b64_json }] }`.
     */
    images(body, options = {}) {
      // Never retried: a second try may bill a second image.
      return request('POST', '/v1/images/generations', { retries: false, ...options, body });
    },

    /**
     * @description GET /v2/supported-models of the serverless offer, every
     * page. Proves the key without spending anything.
     * @param {object} [options] - `{ timeoutMs }`.
     * @returns {Promise<Array<object>>} The models.
     */
    async supportedModels(options = {}) {
      const all = [];
      let after = null;
      for (let page = 1; page <= CATALOG_MAX_PAGES; page += 1) {
        const query = new URLSearchParams({
          product: 'PRODUCT_SERVERLESS',
          limit: String(CATALOG_PAGE_SIZE),
        });
        if (after) {
          query.set('after', after);
        }
        const body = await request('GET', `/v2/supported-models?${query}`, {
          timeoutMs: 15_000,
          retries: false,
          ...options,
        });
        const models = Array.isArray(body?.data) ? body.data : [];
        all.push(...models);
        after = typeof body?.next_cursor === 'string' && body.next_cursor ? body.next_cursor : null;
        if (!after || models.length === 0) {
          break;
        }
      }
      return all;
    },
  };
}
