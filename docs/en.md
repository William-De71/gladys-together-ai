# Together AI

## Overview

This integration runs the Gladys assistant on **Together AI**, a cloud that serves open models (GLM, DeepSeek, Kimi, Qwen, Nemotron…) on its own servers in North America, billed per token in dollars. Once selected in **Settings → Artificial Intelligence**, every AI request of Gladys goes to Together AI: the chat and the devices it controls, the scenes it creates, the "ask the AI" scene action and the weekly digest. It works with or without a Gladys Plus account.

It also adds a scene action that **draws an image** (FLUX.2…) shown on the dashboard, two scene triggers (the assistant fails, the assistant answers again) and two dashboard widgets: the usage with an **estimated cost in dollars**, and the last image.

Not affiliated with Together AI. Not tested with a real key yet: feedback is welcome.

## Requirements

- Gladys Assistant 5.3.0 or newer.
- A **Together AI** account at [api.together.ai](https://api.together.ai) with **prepaid credits**: there is no free trial, the first purchase is $15 at least (later ones $5), and credits never expire. When the balance reaches $0 the API stops until you add credits; auto-recharge is optional.
- An **API key**: Settings → **API keys** of your project. Copy it: it stays in Gladys only.
- **Price**: per token, different for each model (for instance GLM-5.3 Flash: $0.15 per million input tokens and $0.50 per million output tokens; Kimi K3.1 Pro: $2 and $10, prices of December 2026). A chat message makes at least two requests (router, then chat). An image costs about $0.002 to $0.03 depending on the model. The Together bill stays the reference.
- **Limits**: no fixed quota; Together may slow requests down when demand is high (HTTP 429 or 503).
- What leaves your home: every chat message, the history, the tools Gladys offers and their results (the state of the devices the assistant reads) and the chat images go to Together AI over HTTPS. New organizations have **zero data retention**: Together keeps no prompt and trains no model on them (training is a separate opt-in, off by default). The answers control your devices and create scenes.

## Configuration

| Field or button                | Default       | Purpose                                                                |
| ------------------------------ | ------------- | ---------------------------------------------------------------------- |
| API key                        | —             | Required. Never shown again, never logged                              |
| Chat model                     | GLM-5.3 Flash | Answers the chat, creates the scenes, writes the weekly digest         |
| Router model                   | Qwen3.5 9B    | Sorts every message before the answer and must reply within 20 seconds |
| Other model id                 | —             | Only for "Other model": the exact id of a serverless chat model        |
| Reasoning of the chat model    | Off           | Reasoning gives better scenes, slower answers that use more tokens     |
| Maximum answer length (tokens) | 8192          | A ceiling, reasoning included: only the tokens written are billed      |
| Image model                    | FLUX.2 [dev]  | The model of the "generate an image" action and of the widget button   |
| Other image model id           | —             | Only for "Other image model": the exact id of an image model           |
| Test the connection            | —             | A short answer from each model with its time                           |

The status of the Configuration screen says whether Together AI accepts the key and whether both models are serverless chat models, without spending anything.

## Usage

1. Integrations → **Together AI** → Configuration: paste the API key, keep the default models, press **Test the connection**.
2. Settings → **Artificial Intelligence**: choose **Together AI**.
3. Talk to Gladys in the chat: "turn on the living room", "what is the temperature in the bedroom?", "create a scene that closes the shutters at sunset".

### Choosing the models

- **GLM-5.3 Flash** (chat default): the model Together recommends for function calling, cheap ($0.15 / $0.50 per million tokens); it does not read images.
- **DeepSeek V4.1 Flash**, **MiniMax M3.1 Flash** and **GLM-5.3**: other capable models with tools, without images; GLM-5.3 is the strongest of them, and costs more.
- **Nemotron 3.5 Super VL** and **Kimi K3.1 Pro**: they **read the images** of the chat; Kimi K3.1 Pro is the most capable model of the list and the most expensive ($2 / $10).
- **Qwen3.5 9B** (router default): small, fast and cheap, reads images.
- **Other model**: any id of the [serverless chat models](https://docs.together.ai/docs/serverless/models) that supports function calling, such as `openai/gpt-oss-120b`. Not a "passthrough" model (the Qwen3.6 to Qwen4 models): those run at their author, need streaming and are blocked by zero data retention. An image or audio model is refused at once.

At Together, most models reason **by default**: the integration always sends "reasoning off" to the router, and the level of the configuration to the chat model (hybrid models only know off and on; GPT-OSS uses the level). If a model refuses the parameter, the integration sends it without from then on. The reasoning of an answer is kept in memory and sent back with the next turn of a tool call, as the docs of Together ask; it never reaches Gladys.

### Image generation

The scene action **"Together AI: generate an image"** draws an image from a description (in English for the best results, scene variables allowed) in landscape, square or portrait format, and shows it in the **AI image** widget; the widget also has a **Generate** button with the same form. Ideas: a seasonal picture on the hall screen every month, an image for a birthday, a picture made from a scene variable.

Every image model of Together runs at its author (Black Forest Labs, RunDiffusion): Together blocks them while your organization keeps zero data retention, its default. To use them, an admin of the organization turns on **Prompt storage**, then **Passthrough models**, in the privacy settings of the organization. Together then stores the prompts and answers of the organization, chat included. The integration says so if an image is refused for that reason.

### Dashboard widgets

The **Together AI usage** widget shows the requests, tokens and estimated cost of the day, the estimated cost and the images of the month, the tokens per day over 30 days, whether Together answers, the models, the last request and the last error, and a link to the billing page. The cost is **estimated** by the integration from the prices of Together (the catalog of the models, read every 12 hours, or the docs prices): the bill stays the reference, and requests made outside Gladys with the same key are not in it.

The **AI image** widget shows the last image, its description, model and time, and the **Generate** button.

![The two widgets: usage of the day and of the month, tokens per day, models, last error; the last image with its description and the Generate button (generated illustration, not a screenshot)](https://raw.githubusercontent.com/William-De71/gladys-together-ai/main/docs/assets/widgets.en.png)

### Scenes

- **Action "Together AI: generate an image"**: description and format; output: the image model.
- **Trigger "Together AI: the assistant fails"**: once per failure (key refused, balance empty, model refused, rate limit, request too large, model unavailable, API unreachable, too slow, Together AI error), with the kind, the message, the request and the model.
- **Trigger "Together AI: the assistant answers again"**: the first answer after a failure, with the minutes of failure.

Examples: when the assistant fails because the balance is empty, send a Telegram message to the administrator; when it answers again, tell them how many minutes the failure lasted; on 21 December, generate "a watercolor of a snowy village at dawn" for the hall tablet.

## Troubleshooting

- **"Together AI refused the API key"**: the key is wrong or deleted.
- **"The Together AI balance is empty"**: add credits in the billing settings of the organization (or turn on auto-recharge).
- **"Together AI refuses … for this account"**: the model needs another plan or a card on file, or it is a passthrough model blocked by zero data retention.
- **"Together AI is limiting the requests"**: wait a minute; Together slows down when demand is high.
- **"… is not a serverless model of Together AI"**: the id is wrong or the model was retired.
- **"Image models are blocked by zero data retention"**: see Image generation above.
- **"cannot read images"**: choose Nemotron 3.5 Super VL or Kimi K3.1 Pro as the chat model.
- **"The answer was cut at max_tokens"**: raise the maximum answer length.
- Logs: Settings → System, the logs of the integration. Never share your API key.
