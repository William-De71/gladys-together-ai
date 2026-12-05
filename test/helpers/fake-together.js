// -----------------------------------------------------------------------------
// A fake Together AI on 127.0.0.1, for the tests: real HTTP, no network.
//
// Every request is recorded (`requests`); the answer of each route comes from
// a queue of handlers (`reply(route, handler)`), or a default one. A handler
// returns `{ status, body, headers }`. Captured from the real API on
// 2026-12-05: the 401 bodies without a key or with a made-up one (/v1 and
// /v2). The rest follows the OpenAPI spec of docs.together.ai (never seen
// with a real key): a completion, an image in base64, the catalog of
// /v2/supported-models (entries built from the docs tables), the error codes.
//
// `node --test` also runs this file: nothing starts on import.
// -----------------------------------------------------------------------------

import { createServer } from 'node:http';

export const API_KEY = 'tgp_v1_Zm9vYmFyYmF6cXV4Zm9vYmFyYmF6cXV4Zm9vYmFy';

/** The body of /v1 without a valid key (captured). */
export const UNAUTHORIZED_BODY = { error: { message: 'Unauthorized' } };

/** The body of /v2 without a key (captured). */
export const UNAUTHORIZED_V2_BODY = {
  code: 16,
  message: 'missing authorization header',
  details: [
    {
      '@type': 'type.googleapis.com/common.errors.v1.ProblemDetail',
      type: 'https://api.together.ai/problems/unauthenticated',
      title: 'Unauthorized',
      status: 401,
      detail: 'missing authorization header',
    },
  ],
};

/** The 403 of a passthrough model under zero data retention (docs shape). */
export const PASSTHROUGH_BODY = {
  error: {
    message: 'This model shares data with a third party: turn on passthrough models',
    type: 'forbidden',
    code: 'third_party_data_sharing_blocked',
  },
};

/** A 402 of an empty balance (docs shape). */
export const BILLING_BODY = {
  error: { message: 'Credit limit exceeded', type: 'payment_required', code: null },
};

/** A 429 (docs shape). */
export const RATE_LIMIT_BODY = {
  error: { message: 'Rate limit exceeded', type: 'rate_limit', code: null },
};

/** A real 16 × 8 JPEG (ImageMagick), so the core's image checks pass. */
export const JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAIABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABgf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCUAHVPf//Z',
  'base64',
);

/**
 * @description A chat completion as Together AI returns it (OpenAI shape, the
 * reasoning in `reasoning_content` for GLM, docs: reasoning).
 * @param {object} [message] - The assistant message.
 * @param {object} [extra] - Other fields (finish_reason, usage, model).
 * @returns {object} The body.
 */
export function completion(message = { role: 'assistant', content: 'Bonjour !' }, extra = {}) {
  return {
    id: 'o9d6ZqX-2kFHot-8f1e3c0b7a6d5e4f',
    object: 'chat.completion',
    created: 1795599101,
    model: extra.model ?? 'zai-org/GLM-5.3-Flash',
    prompt: [],
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          reasoning_content: 'The user greets: answer briefly.',
          ...message,
        },
        finish_reason: extra.finish_reason ?? 'stop',
      },
    ],
    usage: extra.usage ?? {
      prompt_tokens: 1800,
      completion_tokens: 60,
      total_tokens: 1860,
      cached_tokens: 1000,
    },
  };
}

/**
 * @description An entry of /v2/supported-models (OpenAPI DE.SupportedModel).
 * @param {string} name - The inference id.
 * @param {object} [options] - `{ chat, images, tools, reasoning, price, status, capabilities }`.
 * @returns {object} The entry.
 */
export function supported(name, options = {}) {
  return {
    id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    name,
    displayName: options.displayName ?? name.split('/').pop(),
    inputModalities: options.images ? ['MODALITY_TEXT', 'MODALITY_IMAGE'] : ['MODALITY_TEXT'],
    outputModalities: [options.image ? 'MODALITY_IMAGE' : 'MODALITY_TEXT'],
    products: ['PRODUCT_SERVERLESS'],
    features: [
      ...(options.tools === false ? [] : ['FEATURE_TOOL_CALLING']),
      ...(options.reasoning ? ['FEATURE_REASONING'] : []),
    ],
    capabilities: options.capabilities ?? [
      options.image ? 'CAPABILITY_IMAGE_GENERATION' : 'CAPABILITY_CHAT',
    ],
    publisher: name.split('/')[0],
    status: options.status ?? 'SUPPORTED_MODEL_STATUS_SUPPORTED',
    displayType: options.image ? 'image' : 'chat',
    baseModelId: '',
    baseModel: '',
    deploymentProfiles: [],
    serverlessEndpoint: name,
    ...(options.price ? { pricing: options.price } : {}),
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  };
}

/** The catalog served by default (prices of the docs, 2026-12-05). */
export const CATALOG_MODELS = [
  supported('zai-org/GLM-5.3-Flash', {
    reasoning: true,
    price: { input: 0.15, output: 0.5, cachedInput: 0.03 },
  }),
  supported('deepseek-ai/DeepSeek-V4.1-Flash-1017', {
    reasoning: true,
    price: { input: 0.3, output: 1.2, cachedInput: 0.006 },
  }),
  supported('nvidia/NVIDIA-Nemotron-3.5-Super-VL', {
    images: true,
    price: { input: 0.15, output: 0.5, cachedInput: 0.02 },
  }),
  supported('Qwen/Qwen3.5-9B', {
    images: true,
    reasoning: true,
    price: { input: 0.17, output: 0.25 },
  }),
  supported('moonshotai/Kimi-K3.1-Pro', {
    images: true,
    reasoning: true,
    price: { input: 2, output: 10, cachedInput: 0.2 },
  }),
  supported('openai/gpt-oss-120b', { reasoning: true, price: { input: 0.15, output: 0.6 } }),
  supported('meta-models/Muse-Glimmer-30B', {
    status: 'SUPPORTED_MODEL_STATUS_DEPRECATED',
    price: { input: 0.35, output: 1.5 },
  }),
  supported('Prism-ML/Ternary-Bonsai-27B', { tools: false, price: { input: 0, output: 0 } }),
  supported('black-forest-labs/FLUX.2-dev', { image: true }),
];

export const CHAT = 'POST /v1/chat/completions';
export const IMAGES = 'POST /v1/images/generations';
export const CATALOG = 'GET /v2/supported-models';

/**
 * @description Start the fake Together AI.
 * @returns {Promise<object>} `{ url, requests, reply, close }`.
 */
export async function startFakeTogether() {
  const requests = [];
  const queues = new Map();
  const defaults = {
    [CHAT]: () => ({ status: 200, body: completion() }),
    [IMAGES]: (request) => ({
      status: 200,
      body: {
        id: 'img-1',
        model: request.body?.model,
        object: 'list',
        data: [{ index: 0, type: 'b64_json', b64_json: JPEG.toString('base64') }],
      },
    }),
    [CATALOG]: () => ({ status: 200, body: { object: 'list', data: CATALOG_MODELS } }),
  };

  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      const path = decodeURIComponent(req.url);
      const route = `${req.method} ${path.split('?')[0]}`;
      const request = {
        route,
        path,
        headers: req.headers,
        authorization: req.headers.authorization,
        body: raw ? JSON.parse(raw) : null,
      };
      requests.push(request);
      let answer;
      const queue = queues.get(route);
      if (request.authorization !== `Bearer ${API_KEY}`) {
        answer = {
          status: 401,
          body: route === CATALOG ? UNAUTHORIZED_V2_BODY : UNAUTHORIZED_BODY,
        };
      } else {
        const handler = queue?.length ? queue.shift() : defaults[route];
        answer = handler
          ? handler(request)
          : { status: 404, body: { error: { message: 'route not found', type: 'not_found' } } };
      }
      res.writeHead(answer.status, {
        'Content-Type': 'application/json',
        ...(answer.headers ?? {}),
      });
      res.end(typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    /**
     * @description Queue the answer of the next request of a route.
     * @param {string} route - CHAT, IMAGES or CATALOG.
     * @param {Function|object} handler - `(request) => answer`, or the answer.
     */
    reply(route, handler) {
      if (!queues.has(route)) {
        queues.set(route, []);
      }
      queues.get(route).push(typeof handler === 'function' ? handler : () => handler);
    },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
