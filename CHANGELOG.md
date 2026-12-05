# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions
follow [Semantic Versioning](https://semver.org/). This file is generated at
each release from the Conventional Commits: do not edit it by hand.

## [0.1.0] - 2026-12-05

### Added

- **ai:** the Gladys AI provider on the serverless open models of Together AI, with the administrator's API key: the chat and its tool calls, the intent router, the scene "ask the AI" action and the weekly digest
- **models:** a chat model and a router model among GLM-5.3 Flash, DeepSeek V4.1 Flash, Nemotron 3.5 Super VL, MiniMax M3.1 Flash, GLM-5.3, Kimi K3.1 Pro, Qwen3.5 9B or any other serverless chat model; reasoning turned off for the router and set for the chat (`reasoning` for hybrid models, `reasoning_effort` for GPT-OSS), dropped for a model that refuses it, and passed back with the next turn of a tool call
- **images:** a scene action and a widget button that draw an image with FLUX.2 or another image model of Together, shown in the "AI image" widget
- **cost:** each answer priced in dollars with the catalog of Together or the docs prices (cached tokens included), each image at its estimated price, per day and per month
- **scenes:** triggers when the assistant fails (key refused, balance empty, model refused, rate limit, request too large, model unavailable, API unreachable) and when it answers again
- **widgets:** usage (requests, tokens, estimated cost, images, tokens per day over 30 days, last answer and last error) and the last generated image
- **configuration:** "Test the connection" button; connection status checked without spending anything, with warnings for a deprecated model or one without function calling
- **i18n:** English, French, German and Spanish for the manifest, the runtime texts, the documentation and the README

[0.1.0]: https://github.com/William-De71/gladys-together-ai/releases/tag/v0.1.0
