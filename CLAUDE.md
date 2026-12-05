# CLAUDE.md

Project rules for coding assistants (Claude Code reads this file) and for human
contributors.

## What this is

A Gladys Assistant **external integration** that makes **Together AI** (a cloud
of open models — GLM, DeepSeek, Kimi, Qwen, Nemotron… — billed per token in
dollars, prepaid credits) the AI provider of a Gladys instance, and draws
images for the dashboard: a Node.js service (Node 22+, ESM, no build step) in
its own sandboxed Docker container, talking to Gladys through
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js)
and to the official API (`https://api.together.ai`, OpenAI compatible) with
the administrator's API key. Runtime dependency: the SDK only (plain `fetch`).
`type: "ai"`, Gladys 5.3.0+, `transports: ["cloud"]`,
`categories: ["assistants"]`. Not affiliated with Together AI.

The contract (SDK README, "AI providers"): one OpenAI-compatible chat
completion in (`messages`, `tools`, `tool_choice`, `max_tokens`, `purpose`,
`categories`, no `model`), one OpenAI-compatible completion out. The agentic
loop runs in the core; this integration only picks the model and prepares the
request. An AI provider has **no devices**: the generated image lives in
`/data` and in the `image` widget. **Never tested with a real key**: the 401
bodies without a key and with a made-up one were captured on 2026-12-05; the
docs (`docs.together.ai`, `.md` pages + `llms.txt` + `openapi.yaml`, read the
same day) give the rest.

## Commands

```bash
npm install
npm test                                  # node --test; a fake Together AI on 127.0.0.1
node --test test/chat.test.js             # one file
UPDATE_BASELINE=1 npm test                # rewrite test/fixtures/manifest.baseline.json (on purpose only)
npm run lint                              # ESLint
npm run format:check                      # Prettier, as the CI runs it
npx github:GladysAssistant/integration-store . --skip-image-check   # store checks
scripts/build-cover.sh                    # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh              # docs/assets/widgets.<lang>.png
node .github/scripts/release.mjs next     # the version the next release would get
```

## Architecture

```
index.js              SDK wiring only (new GladysIntegration + createApp)
src/app.js            every handler: onAiChat, generate_image scene action, widget
                      button and image, test button, widgets, configuration,
                      status following the requests
src/chat.js           the AI provider: model per purpose, reasoning parameters per
                      model (toggle / effort / none), retry without them when
                      refused, images only to models that read them, cut answers,
                      usage and cost, hooks; refreshes the catalog in the background
src/convert.js        messages of the core -> Together: calls and results paired
                      (placeholder ids, lone calls, orphans, duplicates), images,
                      kept reasoning put back; the answer bounded
src/reasoning.js      the reasoning of earlier answers, in memory, by tool call ids
                      or text hash, with the field it came in
src/images.js         image generation (base64 JPEG), the last image in /data,
                      300 KB limit, passthrough refusal
src/catalog.js        GET /v2/supported-models (chat, images, tools, reasoning,
                      price per million tokens, deprecated), every 12 h
src/together-api.js   fetch client: chat, images, supported models; deadline,
                      retries on 429 / 5xx / network with Retry-After (never for
                      images), 413 never retried, keys masked
src/events.js         triggers: error (once per failure kind), recovered
src/usage.js          /data/usage.json: requests, tokens, cached tokens, images,
                      estimated cost per local day; costOf(), cachedTokens()
src/widgets.js        the usage widget (dollars) and the image widget (form)
src/connection.js     status (catalog read with the key, nothing spent) and the
                      test button
src/config.js         chat presets (reasoning kind, images, docs prices), image
                      presets (price per image), sizes, custom ids, reasoning,
                      max_tokens; reasoningFor(), outputBudget()
src/i18n.js           runtime texts, en / fr / de / es
src/time.js           local days and times (TZ of Gladys, Intl only)
test/helpers/fake-together.js   the fake Together AI (chat, images, catalog, 401)
.github/scripts/release.mjs     version, changelog, bump (tested in test/)
```

## Rules

- **Every key users store is forever**: the keys of `config_schema` and the
  values of the `model` / `fast_model` / `reasoning` / `image_model` selects,
  `actions`, the widgets and the widget action `generate`, the triggers
  (fields, options, variables), the scene action `generate_image` (fields,
  options, outputs). `test/structure.test.js` compares them to
  `test/fixtures/manifest.baseline.json`: never update it to make a test pass
  without a documented migration. A new scene action field is optional or has
  a default.
- **Presets are serverless, non-passthrough chat models with function calling**
  (docs: serverless models, recommended models). Passthrough chat models
  (Qwen3.6 Plus to Qwen4 Max) need `stream: true` and are blocked by zero data
  retention: never a preset. When a preset is retired, add the successor, move
  the default and let `normalizeConfig` map the old value (changelog).
- **Reasoning** (docs: reasoning): hybrid models reason by default and take
  `reasoning: { enabled }` — always sent to them, `false` included, and always
  `false` for the router; GPT-OSS takes `reasoning_effort` low / medium / high
  (`none` → `low`); Nemotron gets nothing. A model typed by hand gets the toggle
  when the catalog lists FEATURE_REASONING. A 400 / 422 naming reasoning drops
  both parameters and the kept reasoning for that model until a restart. Never
  send `chat_template_kwargs` or `stream`.
- **Kept reasoning**: the `reasoning` / `reasoning_content` of an answer stays
  in memory (reasoning.js) and goes back, under the same field, with the
  assistant turn it belongs to; it never reaches the core and never goes to
  /data.
- **Images**: every image model of Together is a passthrough model — 403
  `third_party_data_sharing_blocked` under zero data retention, explained to
  the user. Always `response_format: "base64"`, `output_format: "jpeg"`, the
  sizes of `IMAGE_SIZES` (multiples of 8, under the 300 KB of the widget image),
  never retried (a second try may bill a second image), one generation at a
  time. An image failure is not an assistant failure: no trigger, no status.
- **Deadlines of the core**: the ack is awaited 20 s for
  `intent-classification`, 120 s otherwise; the handler gives up at 18 s and
  110 s. Retries (429, 5xx, network) only while the deadline leaves room; a
  Retry-After longer than 8 s fails at once. A 413 is kind `too_large`, never
  retried. The scene action and the widget button allow 110 s; the image
  request 100 s.
- **Never fall back silently**: a failure throws (the core names it to the
  user); never answer from another provider or model, never return an empty
  turn.
- **Calls and results stay paired**: placeholder ids of the core (`unknown`,
  `tool_call_unknown`) get a stable made-up id, results take the open calls in
  order, a call left alone gets `MISSING_OUTPUT`, an orphan result is dropped.
- **The completion is bounded like the core does** (`validateAiCompletion`).
- **The cost is an estimate in dollars**: the catalog price of the key
  (`pricing.input / output / cachedInput`), else the docs price of a preset,
  times the `usage` of each answer (cached tokens from
  `prompt_tokens_details.cached_tokens` or `cached_tokens`); an image at the
  catalog estimate of its preset. A model without a known price costs nothing
  here, never a made-up price. Say "estimated" wherever it is shown.
- **Scene events** once per transition: `error` when the failure kind changes,
  `recovered` at the first answer after. A refused request (`request` kind)
  starts nothing and does not change the status.
- **The API key** is a `secret`: never logged, never in /data, never in an
  error message (`maskKeys` hides `Bearer …`, `tgp_…` and long hex keys).
  Never call the API without a key.
- **The container rootfs is read-only.** Write only under `/data` (usage
  counters at most every 10 s and at shutdown, the last image).
- **Four languages.** Every user-facing text (manifest, `src/i18n.js`,
  `docs/*.md`, README) exists in en, fr, de, es; `test/i18n.test.js` checks it.
  German says "du", Spanish "usted". Tile labels stay within about 13
  characters; every text of the widget form is a multi-language object; the
  image `alt` ≤ 100 characters.
- **Widget budget**: the usage widget has 5 tiles, a chart, a status and a
  link (8 components): adding one means removing one.
- **Widget images.** After any change to a widget content, run
  `docs/illustrations/render.sh` again and look at the four PNG files.
- **Logo**: the together.ai logo names the service only; keep the "not
  affiliated" notices.
- **Versions belong to the Release workflow**: never edit `version` in
  `package.json`, the lockfile or the manifest, nor the `docker_image` tag.
  Below 1.0.0 until the maintainer runs Release with `release-as: 1.0.0`.
- **Changelog.** Never edit CHANGELOG.md by hand, it is generated at the
  release. Write the PR title as the line the user will read.
- **Commits and PR titles** follow Conventional Commits, in English.
- **Forum drafts** (`.github/forum-*.md`) are never committed.
- **Style.** Prettier formats, ESLint catches mistakes. Comments explain why,
  in English. Tests never touch the network.

## Pitfalls

- No key or a wrong key: **401** `{"error":{"message":"Unauthorized"}}` on
  `/v1`, `{"code":16,"message":"missing authorization header","details":[…]}`
  on `/v2` (captured 2026-12-05). `/v1/models` is no longer in the OpenAPI
  spec: the catalog is `/v2/supported-models?product=PRODUCT_SERVERLESS`
  (paginated by `next_cursor`), whose entries name the inference id in `name`
  and `serverlessEndpoint` — both are keys of the catalog.
- 402 = balance at its cut-off ($0 for prepaid accounts), kind `billing`;
  403 = model not allowed (plan, card, passthrough), kind `access`; 529 =
  overloaded, retried like a 5xx; 504 / 524 = timeouts.
- No rate limit headers are documented: the test button shows no "requests
  left".
- The docs disagree with themselves (GPT-OSS 120B is in the reasoning table but
  not in the serverless table): the catalog of the key wins at run time.
- `AbortSignal.timeout` does not keep the process alive: a test that waits on
  it needs its own timer.
- `node --test` also runs `test/helpers/`: nothing starts on import.
- The validator of the Gladys core creates `gladys-development.duckdb` in the
  current folder: run it from elsewhere.
