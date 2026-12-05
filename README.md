# Gladys Together AI

**English** · [Français](README.fr.md) · [Deutsch](README.de.md) · [Español](README.es.md)

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/William-De71/gladys-together-ai?sort=semver)](https://github.com/William-De71/gladys-together-ai/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-together-ai/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-together-ai/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Together AI for Gladys Assistant](cover.jpg)

[Gladys Assistant](https://gladysassistant.com) external integration that runs the assistant of Gladys on **Together AI**: open models (GLM, DeepSeek, Kimi, Qwen, Nemotron…) served on the infrastructure of Together, billed per token in dollars. Once selected in Settings → Artificial Intelligence, the model you chose answers the chat, controls your devices, creates scenes, answers the "ask the AI" scene action and writes the weekly digest — with or without a Gladys Plus account. A scene action also draws images (FLUX.2…) for the dashboard.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Not affiliated with Together AI. **Not tested with a real key yet**: the answers without a key and with a wrong key (401 on `/v1` and `/v2`) were captured from the real API on 5 December 2026, the rest follows the official documentation and its OpenAPI spec; the tests run against a fake API built from them. Feedback welcome.

## Features

- **AI provider** (`type: "ai"`, Gladys 5.3+): every AI request of Gladys goes to the serverless models of Together AI — the chat with its tool calls, the intent router, the scene "ask the AI" action, the weekly digest.
- **Two models**: a chat model (GLM-5.3 Flash by default) and a router model (Qwen3.5 9B), among GLM-5.3 Flash, DeepSeek V4.1 Flash, Nemotron 3.5 Super VL, MiniMax M3.1 Flash, GLM-5.3, Kimi K3.1 Pro, Qwen3.5 9B or any other serverless chat model id (such as `openai/gpt-oss-120b`).
- **Reasoning** of the chat model (off, low, medium, high): `reasoning: { enabled }` for hybrid models, `reasoning_effort` for GPT-OSS; always off for the router (most models reason by default at Together). The reasoning of a tool call goes back with the next turn, under the field it came in.
- **Image generation**: a scene action and a widget button draw an image (FLUX.2 [dev], [pro], [flex], Juggernaut Lightning or any image model id) in three formats, shown in a dashboard widget.
- **Estimated cost in dollars**: each answer is priced with the catalog of Together (input, cached input, output) or the docs prices of the presets, each image at its catalog estimate, per day and per month.
- **Scene triggers**: the assistant fails (key refused, balance empty, model refused, rate limit, request too large, model unavailable, API unreachable) and answers again — once per failure.
- **Two dashboard widgets**: the usage (requests, tokens, estimated cost, images, tokens per day over 30 days, last error) and the last image with a Generate button.
- **Test the connection** button; the configuration screen shows whether Together accepts the key and whether both models are serverless chat models, without spending anything, and warns about a deprecated model or one without function calling.
- English, French, German and Spanish.

## How it works

![Architecture: Gladys talks to the integration container, which talks to Together AI over HTTPS (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "AI request (OpenAI format), scene action, widget over WebSocket" --> I[gladys-together-ai container]
  I -- "completion, image, scene events, widgets" --> G
  I -- "HTTPS /v1/chat/completions" --> T[Together AI api.together.ai]
  I -- "HTTPS /v1/images/generations" --> T
  I -- "HTTPS /v2/supported-models (key check, prices)" --> T
  T -- "runs open models" --> M[GLM, DeepSeek, Kimi, Qwen…]
  T -- "passthrough (image models)" --> P[Black Forest Labs, RunDiffusion]
```

The whole agentic loop (prompts, tools, history, image resizing) stays in Gladys; the integration picks the model and prepares each request and its answer:

```mermaid
sequenceDiagram
  participant U as User
  participant G as Gladys
  participant I as Integration
  participant T as Together AI
  U->>G: "Turn on the living room"
  G->>I: router request (purpose intent-classification)
  I->>T: Qwen/Qwen3.5-9B, reasoning off
  T-->>I: "devices"
  I-->>G: completion
  G->>I: chat request with the device tools, tool_choice required
  I->>T: zai-org/GLM-5.3-Flash, reasoning off
  T-->>I: tool call device_set_value
  I-->>G: completion with tool_calls
  G->>G: runs the tool, adds the result
  G->>I: chat request with the tool result
  I->>T: same model, history (reasoning of the call put back)
  T-->>I: "The living room is on." + usage
  I-->>G: completion (usage priced in dollars)
  G->>U: "The living room is on."
```

What the integration handles: tool calls and results always paired (the ids Gladys writes for calls without one, such as `unknown`, get stable ones; a lone call gets a placeholder result), the reasoning parameters each model takes (a model that refuses them no longer gets them), the reasoning Together returns in `reasoning` or `reasoning_content` kept in memory and never passed to Gladys, and the bounds Gladys puts on a completion. A 429, 503 or 529 is retried while the time the core waits allows it (18 s for the router, 110 s for the chat); a long wait, an empty balance or a request too large fails at once with its reason. An image request is never retried (it could bill twice).

### Transport

`transports: ["cloud"]`: every request goes to `api.together.ai` over HTTPS. **Together sees every chat message, the history, the tool definitions and results (the state of the devices the assistant reads), the chat images and the image prompts**, and the answers drive your devices and scenes. New organizations have zero data retention (no prompt stored, no training). Image models are "passthrough" models run by their authors: they need prompt storage and passthrough models turned on in the organization, which ends zero data retention. Gladys never falls back to Gladys Plus when Together fails: the chat says what is wrong. `/data` keeps the usage counters of the widget and the last image.

## Models

| Choice                | Model id                               | Use                                             | Reasoning |
| --------------------- | -------------------------------------- | ----------------------------------------------- | --------- |
| GLM-5.3 Flash         | `zai-org/GLM-5.3-Flash`                | Chat (default), no images ($0.15 / $0.50 per M) | off, on   |
| DeepSeek V4.1 Flash   | `deepseek-ai/DeepSeek-V4.1-Flash-1017` | Chat, no images ($0.30 / $1.20, cached $0.006)  | off, on   |
| Nemotron 3.5 Super VL | `nvidia/NVIDIA-Nemotron-3.5-Super-VL`  | Chat or router, reads images ($0.15 / $0.50)    | none      |
| MiniMax M3.1 Flash    | `MiniMaxAI/MiniMax-M3.1-Flash`         | Chat, no images ($0.15 / $0.60)                 | off, on   |
| GLM-5.3               | `zai-org/GLM-5.3`                      | Chat, no images, stronger ($1.40 / $4.40)       | off, on   |
| Kimi K3.1 Pro         | `moonshotai/Kimi-K3.1-Pro`             | Chat, reads images, the most capable ($2 / $10) | off, on   |
| Qwen3.5 9B            | `Qwen/Qwen3.5-9B`                      | Router (default), reads images ($0.17 / $0.25)  | off, on   |
| Other model           | your id                                | Any serverless chat model that calls functions  | catalog   |

Prices per million input / output tokens from the docs on 5 December 2026; the integration reads the catalog of the key (`/v2/supported-models`) every 12 hours for the prices, the images, the function calling and the status of each model. "Passthrough" chat models (Qwen3.6 Plus to Qwen4 Max) are left out: they need streaming and are blocked by zero data retention.

| Image model          | Model id                                 | Estimated price of an image  |
| -------------------- | ---------------------------------------- | ---------------------------- |
| FLUX.2 [dev]         | `black-forest-labs/FLUX.2-dev`           | about $0.015 (default)       |
| FLUX.2 [pro]         | `black-forest-labs/FLUX.2-pro`           | about $0.03                  |
| FLUX.2 [flex]        | `black-forest-labs/FLUX.2-flex`          | about $0.03 (text in images) |
| Juggernaut Lightning | `Rundiffusion/Juggernaut-Lightning-Flux` | about $0.002                 |

Formats: landscape 768 × 512, square 640 × 640, portrait 512 × 768 (the dashboard takes images of 300 KB at most).

## Scenes and widgets

![The two widgets: usage of the day and of the month, tokens per day, models, last error; the last image with its description and the Generate button (generated illustration, not a screenshot)](docs/assets/widgets.en.png)

- **Action "Together AI: generate an image"**: fields `prompt` (required) and `size` (`landscape`, `square`, `portrait`); output `model`. The image goes to the "AI image" widget.
- **Trigger "Together AI: the assistant fails"**: variables `kind` (`auth`, `billing`, `access`, `rate_limit`, `too_large`, `model`, `unreachable`, `timeout`, `server`), `message`, `use`, `model`; filter by kind. A refused request (HTTP 400, a model that cannot read an image) and a failed image start nothing.
- **Trigger "Together AI: the assistant answers again"**: variable `down_minutes`.
- **Widget "Together AI usage"**: counted by the integration from the `usage` of each answer and the prices of Together; requests made outside Gladys with the same key are not in it, and the Together bill stays the reference.
- **Widget "AI image"**: the last image, its description, model and time, and a **Generate** button with a form (description, format).

Examples:

- _When the assistant fails_ (kind `billing`) → send a Telegram message to the administrator: "the Together AI balance is empty, add credits".
- _When the assistant answers again_ → send "the assistant is back after `{{down_minutes}}` minutes".
- _On 21 December at 8:00_ → generate "a watercolor of a snowy village at dawn" for the hall tablet.

## Requirements

- Gladys Assistant **5.3.0** or later (AI providers); older instances cannot install the integration.
- A Together AI account with prepaid credits (first purchase $15 at least, no free trial) and an API key of a project (Settings → API keys).

### Price and limits

- **Prepaid**: credits never expire; at $0 the API answers 402 until you add credits (auto-recharge is optional). A chat turn makes at least two requests (router, then chat), more when tools are called.
- **No fixed quota**: Together may limit requests when demand is high (429 or 503), retried within the time the core allows.
- Image models are billed per image by their authors through Together, as an estimate.

## Installation

- **From the store**: Integrations → Together AI → Install.
- **From the repository URL**: Integrations → external integration → `https://github.com/William-De71/gladys-together-ai`.
- **Developer mode**: run `npm start` with the variables given by Gladys (see Development).

## Configuration

| Field or button       | Default       | Meaning                                                 |
| --------------------- | ------------- | ------------------------------------------------------- |
| API key               | —             | Required, a secret: never shown again, never logged     |
| Chat model            | GLM-5.3 Flash | Chat, scene creation, weekly digest                     |
| Router model          | Qwen3.5 9B    | Sorts every message before the answer, within 20 s      |
| Other model id        | —             | Used when a model is set to "Other model"               |
| Reasoning             | off           | Of the chat model; the router always gets reasoning off |
| Maximum answer length | 8192 tokens   | Reasoning included; only the tokens written are billed  |
| Image model           | FLUX.2 [dev]  | Of the scene action and of the widget button            |
| Other image model id  | —             | Used when the image model is set to "Other image model" |
| Test the connection   | —             | One short answer from each model, with its time         |

## Usage

1. In Gladys (Integrations → Together AI → Configuration): paste the API key, choose the models; press **Test the connection**.
2. Settings → **Artificial Intelligence**: choose **Together AI** as the provider.
3. Talk to Gladys in the chat; add the widgets to a dashboard; use the action and the triggers in your scenes.

## Development

```bash
npm install
npm test                       # node --test, a fake Together AI on 127.0.0.1, never the network
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

Locally, the SDK reads `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` and `GLADYS_INTEGRATION_SELECTOR` (given by Gladys in developer mode), and the integration reads `TZ`. `DEBUG=gladys-integration-sdk` shows the SDK logs.

The tests cover the HTTP client (errors, retries, deadlines, catalog pages), the catalog and its prices, the conversion both ways (`validateAiCompletion` of the SDK, pairing, reasoning put back), the chat handler (models per purpose, reasoning, refused parameter, cost), the image generation (formats, passthrough refusal, size limit, file kept), the triggers, the usage counters, the widgets (`validateWidgetContent`, `validateWidgetImage`), the manifest, the four languages, the release script, and the whole integration against the fake Gladys of the SDK. `test/structure.test.js` freezes every key users store.

## Release process

![Release pipeline (illustration)](docs/assets/release-pipeline.svg)

Every merge on `main` runs the CI, then computes the version from the [Conventional Commits](https://www.conventionalcommits.org/) since the last tag: `feat` → minor, `fix` / `perf` → patch, `!` or `BREAKING CHANGE` → major (a minor below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` alone publish nothing. The changelog section is generated, the tag pushed, the multi-architecture image built, then `main` receives the release commit, the GitHub Release is created and a last job checks the public image, the store validator and the topic.

- The pull request title becomes the squash commit, then the changelog line: write it in English, for the user (`pr-title.yml` checks it). Never edit `CHANGELOG.md` by hand.
- 1.0.0 is a decision: Actions → Release → Run workflow with `release-as: 1.0.0`. `dry-run` shows the version and the notes without publishing.
- **Protected branch**: rulesets require a pull request on `main` and lock the `v*` tags; only the maintainer and deploy keys get through. The release pushes with the deploy key of the `release` environment (secret `RELEASE_DEPLOY_KEY`, `main` only): a run from another branch never gets it. `build.yml` and `github-release.yml` do not start on a tag: the release calls them, or run them by hand (Actions → Run workflow, with `version` for the image) to finish a release.
- After the first release, make the `ghcr.io` package public (Package settings → Change visibility), or Gladys cannot pull it.

## Troubleshooting

See [docs/en.md](docs/en.md#troubleshooting). Report issues with the versions of Gladys and of the integration, the models chosen and the message of **Test the connection**. Never paste your API key.

## Contributing

Issues and pull requests are welcome, especially from people with a Together AI key: a failing request (without the key) helps a lot. Run `npm run format:check && npm run lint && npm test` before opening a pull request, and keep every stored key unchanged (see [CLAUDE.md](CLAUDE.md)).

## Security

See [SECURITY.md](SECURITY.md): report vulnerabilities privately. The API key is a `secret` field: never logged, never written to `/data`, sent only to `api.together.ai` over HTTPS.

## Screenshots to come

The images above are illustrations, not screenshots. Real screenshots will go in `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (the configuration with its status), `ai-settings.png` (Together AI chosen in Settings → Artificial Intelligence), `chat.png` (a chat that switches a device on), `widgets.png` (both widgets on a dashboard, with a real generated image).

## License

[Apache License 2.0](LICENSE) — see also [NOTICE](NOTICE). Together AI is a trademark of Together Computer, Inc.; model names belong to their owners. This project is not affiliated with, endorsed or sponsored by Together AI. Thanks to the Gladys documentation and SDK, and to the Together AI documentation.
