# Gladys Together AI

[English](README.md) · [Français](README.fr.md) · **Deutsch** · [Español](README.es.md)

[![Lizenz: Apache-2.0](https://img.shields.io/badge/Lizenz-Apache--2.0-blue.svg)](LICENSE)
[![Neueste Version](https://img.shields.io/github/v/release/William-De71/gladys-together-ai?sort=semver)](https://github.com/William-De71/gladys-together-ai/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-together-ai/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-together-ai/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Together AI für Gladys Assistant](cover.jpg)

Externe Integration für [Gladys Assistant](https://gladysassistant.com), die den Gladys-Assistenten auf **Together AI** laufen lässt: offene Modelle (GLM, DeepSeek, Kimi, Qwen, Nemotron …) auf der Infrastruktur von Together, pro Token in Dollar abgerechnet. Sobald sie unter Einstellungen → Künstliche Intelligenz gewählt ist, beantwortet das gewählte Modell den Chat, steuert deine Geräte, erstellt Szenen, beantwortet die Szenenaktion „die KI fragen“ und schreibt den Wochenrückblick — mit oder ohne Gladys-Plus-Konto. Eine Szenenaktion zeichnet außerdem Bilder (FLUX.2 …) für das Dashboard.

Benutzerdokumentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Nicht mit Together AI verbunden. **Noch nicht mit einem echten Schlüssel getestet**: Die Antworten ohne Schlüssel und mit falschem Schlüssel (401 auf `/v1` und `/v2`) wurden am 5. Dezember 2026 von der echten API aufgezeichnet, der Rest folgt der offiziellen Dokumentation und ihrer OpenAPI-Spezifikation; die Tests laufen gegen eine daraus gebaute falsche API. Rückmeldungen sind willkommen.

## Funktionen

- **KI-Anbieter** (`type: "ai"`, Gladys 5.3+): Jede KI-Anfrage von Gladys geht an die Serverless-Modelle von Together AI — der Chat mit seinen Werkzeugaufrufen, der Intent-Router, die Szenenaktion „die KI fragen“, der Wochenrückblick.
- **Zwei Modelle**: ein Chat-Modell (standardmäßig GLM-5.3 Flash) und ein Router-Modell (Qwen3.5 9B), aus GLM-5.3 Flash, DeepSeek V4.1 Flash, Nemotron 3.5 Super VL, MiniMax M3.1 Flash, GLM-5.3, Kimi K3.1 Pro, Qwen3.5 9B oder jeder anderen ID eines Serverless-Chat-Modells (etwa `openai/gpt-oss-120b`).
- **Nachdenken** des Chat-Modells (aus, niedrig, mittel, hoch): `reasoning: { enabled }` für hybride Modelle, `reasoning_effort` für GPT-OSS; für den Router immer aus (die meisten Modelle denken bei Together standardmäßig nach). Das Nachdenken eines Werkzeugaufrufs geht mit der nächsten Runde zurück, im Feld, aus dem es kam.
- **Bilderzeugung**: Eine Szenenaktion und eine Widget-Schaltfläche zeichnen ein Bild (FLUX.2 [dev], [pro], [flex], Juggernaut Lightning oder jede ID eines Bildmodells) in drei Formaten, angezeigt in einem Widget.
- **Geschätzte Kosten in Dollar**: Jede Antwort wird mit dem Katalog von Together (Eingabe, gecachte Eingabe, Ausgabe) oder den Preisen der Dokumentation bewertet, jedes Bild mit seiner Schätzung aus dem Katalog, pro Tag und pro Monat.
- **Szenenauslöser**: Der Assistent hat einen Fehler (Schlüssel abgelehnt, Guthaben leer, Modell verweigert, Anfragelimit, Anfrage zu groß, Modell nicht verfügbar, API nicht erreichbar) und antwortet wieder — einmal pro Ausfall.
- **Zwei Widgets**: die Nutzung (Anfragen, Tokens, geschätzte Kosten, Bilder, Tokens pro Tag über 30 Tage, letzter Fehler) und das letzte Bild mit einer Schaltfläche Erzeugen.
- Schaltfläche **Verbindung testen**; der Konfigurationsbildschirm zeigt, ob Together den Schlüssel annimmt und ob beide Modelle Serverless-Chat-Modelle sind, ohne etwas auszugeben, und warnt vor einem veralteten Modell oder einem ohne Function Calling.
- Englisch, Französisch, Deutsch und Spanisch.

## Funktionsweise

![Architektur: Gladys spricht mit dem Container der Integration, der per HTTPS mit Together AI spricht (Illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "KI-Anfrage (OpenAI-Format), Szenenaktion, Widget per WebSocket" --> I[Container gladys-together-ai]
  I -- "Completion, Bild, Szenenereignisse, Widgets" --> G
  I -- "HTTPS /v1/chat/completions" --> T[Together AI api.together.ai]
  I -- "HTTPS /v1/images/generations" --> T
  I -- "HTTPS /v2/supported-models (Schlüssel, Preise)" --> T
  T -- "führt offene Modelle aus" --> M[GLM, DeepSeek, Kimi, Qwen …]
  T -- "Passthrough (Bildmodelle)" --> P[Black Forest Labs, RunDiffusion]
```

Die ganze agentische Schleife (Prompts, Werkzeuge, Verlauf, Bildverkleinerung) bleibt in Gladys; die Integration wählt das Modell und bereitet jede Anfrage und ihre Antwort vor:

```mermaid
sequenceDiagram
  participant U as Benutzer
  participant G as Gladys
  participant I as Integration
  participant T as Together AI
  U->>G: „Schalte das Wohnzimmer ein“
  G->>I: Router-Anfrage (purpose intent-classification)
  I->>T: Qwen/Qwen3.5-9B, Nachdenken aus
  T-->>I: „devices“
  I-->>G: Completion
  G->>I: Chat-Anfrage mit den Gerätewerkzeugen, tool_choice required
  I->>T: zai-org/GLM-5.3-Flash, Nachdenken aus
  T-->>I: Werkzeugaufruf device_set_value
  I-->>G: Completion mit tool_calls
  G->>G: führt das Werkzeug aus, fügt das Ergebnis hinzu
  G->>I: Chat-Anfrage mit dem Werkzeugergebnis
  I->>T: dasselbe Modell, Verlauf (Nachdenken des Aufrufs wieder dabei)
  T-->>I: „Das Wohnzimmer ist an.“ + usage
  I-->>G: Completion (usage in Dollar bewertet)
  G->>U: „Das Wohnzimmer ist an.“
```

Was die Integration übernimmt: Werkzeugaufrufe und Ergebnisse immer als Paar (die IDs, die Gladys für Aufrufe ohne ID schreibt, etwa `unknown`, erhalten stabile; ein einzelner Aufruf erhält ein Platzhalter-Ergebnis), die Nachdenk-Parameter, die jedes Modell annimmt (ein Modell, das sie ablehnt, erhält sie nicht mehr), das Nachdenken, das Together in `reasoning` oder `reasoning_content` zurückgibt, bleibt im Speicher und erreicht Gladys nie, und die Grenzen, die Gladys einer Completion setzt. Ein 429, 503 oder 529 wird wiederholt, solange die Wartezeit des Kerns es erlaubt (18 s für den Router, 110 s für den Chat); eine lange Wartezeit, ein leeres Guthaben oder eine zu große Anfrage schlägt sofort mit ihrem Grund fehl. Eine Bildanfrage wird nie wiederholt (sie könnte doppelt berechnet werden).

### Transport

`transports: ["cloud"]`: Jede Anfrage geht per HTTPS an `api.together.ai`. **Together sieht jede Chat-Nachricht, den Verlauf, die Definition und die Ergebnisse der Werkzeuge (den Zustand der Geräte, die der Assistent liest), die Chat-Bilder und die Bildbeschreibungen**, und die Antworten steuern deine Geräte und Szenen. Neue Organisationen haben Zero Data Retention (keine Anfrage gespeichert, kein Training). Die Bildmodelle sind „Passthrough“-Modelle, die ihre Hersteller betreiben: Sie verlangen aktiviertes Prompt storage und Passthrough models in der Organisation, was Zero Data Retention beendet. Gladys weicht nie auf Gladys Plus aus, wenn Together ausfällt: Der Chat sagt, was nicht stimmt. `/data` behält die Zähler des Widgets und das letzte Bild.

## Modelle

| Wahl                  | Modell-ID                              | Verwendung                                           | Nachdenken   |
| --------------------- | -------------------------------------- | ---------------------------------------------------- | ------------ |
| GLM-5.3 Flash         | `zai-org/GLM-5.3-Flash`                | Chat (Standard), ohne Bilder (0,15 $ / 0,50 $ pro M) | aus, an      |
| DeepSeek V4.1 Flash   | `deepseek-ai/DeepSeek-V4.1-Flash-1017` | Chat, ohne Bilder (0,30 $ / 1,20 $, Cache 0,006 $)   | aus, an      |
| Nemotron 3.5 Super VL | `nvidia/NVIDIA-Nemotron-3.5-Super-VL`  | Chat oder Router, liest Bilder (0,15 $ / 0,50 $)     | keins        |
| MiniMax M3.1 Flash    | `MiniMaxAI/MiniMax-M3.1-Flash`         | Chat, ohne Bilder (0,15 $ / 0,60 $)                  | aus, an      |
| GLM-5.3               | `zai-org/GLM-5.3`                      | Chat, ohne Bilder, stärker (1,40 $ / 4,40 $)         | aus, an      |
| Kimi K3.1 Pro         | `moonshotai/Kimi-K3.1-Pro`             | Chat, liest Bilder, das fähigste (2 $ / 10 $)        | aus, an      |
| Qwen3.5 9B            | `Qwen/Qwen3.5-9B`                      | Router (Standard), liest Bilder (0,17 $ / 0,25 $)    | aus, an      |
| Anderes Modell        | deine ID                               | Jedes Serverless-Chat-Modell mit Function Calling    | laut Katalog |

Preise pro Million Eingabe- / Ausgabe-Tokens laut Dokumentation vom 5. Dezember 2026; die Integration liest den Katalog des Schlüssels (`/v2/supported-models`) alle 12 Stunden für die Preise, die Bilder, das Function Calling und den Status jedes Modells. „Passthrough“-Chat-Modelle (Qwen3.6 Plus bis Qwen4 Max) sind ausgelassen: Sie verlangen Streaming und sind durch Zero Data Retention gesperrt.

| Bildmodell           | Modell-ID                                | Geschätzter Preis eines Bildes |
| -------------------- | ---------------------------------------- | ------------------------------ |
| FLUX.2 [dev]         | `black-forest-labs/FLUX.2-dev`           | etwa 0,015 $ (Standard)        |
| FLUX.2 [pro]         | `black-forest-labs/FLUX.2-pro`           | etwa 0,03 $                    |
| FLUX.2 [flex]        | `black-forest-labs/FLUX.2-flex`          | etwa 0,03 $ (Text im Bild)     |
| Juggernaut Lightning | `Rundiffusion/Juggernaut-Lightning-Flux` | etwa 0,002 $                   |

Formate: quer 768 × 512, quadratisch 640 × 640, hoch 512 × 768 (das Dashboard nimmt Bilder bis 300 KB an).

## Szenen und Widgets

![Die beiden Widgets: Nutzung des Tages und des Monats, Tokens pro Tag, Modelle, letzter Fehler; das letzte Bild mit seiner Beschreibung und der Schaltfläche Erzeugen (generierte Illustration, kein Screenshot)](docs/assets/widgets.de.png)

- **Aktion „Together AI: ein Bild erzeugen“**: Felder `prompt` (Pflicht) und `size` (`landscape`, `square`, `portrait`); Ausgabe `model`. Das Bild geht in das Widget „KI-Bild“.
- **Auslöser „Together AI: Der Assistent hat einen Fehler“**: Variablen `kind` (`auth`, `billing`, `access`, `rate_limit`, `too_large`, `model`, `unreachable`, `timeout`, `server`), `message`, `use`, `model`; Filter nach Art. Eine abgelehnte Anfrage (HTTP 400, ein Modell, das keine Bilder liest) und ein fehlgeschlagenes Bild lösen nichts aus.
- **Auslöser „Together AI: Der Assistent antwortet wieder“**: Variable `down_minutes`.
- **Widget „Together-AI-Nutzung“**: von der Integration aus dem `usage` jeder Antwort und den Preisen von Together gezählt; Anfragen außerhalb von Gladys mit demselben Schlüssel sind nicht enthalten, und die Together-Rechnung bleibt maßgeblich.
- **Widget „KI-Bild“**: das letzte Bild, seine Beschreibung, sein Modell und seine Uhrzeit, und eine Schaltfläche **Erzeugen** mit einem Formular (Beschreibung, Format).

Beispiele:

- _Wenn der Assistent einen Fehler hat_ (Art `billing`) → dem Administrator eine Telegram-Nachricht schicken: „Das Together-AI-Guthaben ist leer, bitte aufladen“.
- _Wenn der Assistent wieder antwortet_ → „Der Assistent ist nach `{{down_minutes}}` Minuten zurück“ senden.
- _Am 21. Dezember um 8:00_ → „a watercolor of a snowy village at dawn“ für das Tablet im Flur erzeugen.

## Voraussetzungen

- Gladys Assistant **5.3.0** oder neuer (KI-Anbieter); ältere Instanzen können die Integration nicht installieren.
- Ein Together-AI-Konto mit Prepaid-Guthaben (erster Kauf mindestens 15 $, keine Testphase) und ein API-Schlüssel eines Projekts (Settings → API keys).

### Preis und Limits

- **Prepaid**: Das Guthaben verfällt nicht; bei 0 $ antwortet die API mit 402, bis du Guthaben aufladest (automatische Aufladung optional). Eine Chat-Runde ergibt mindestens zwei Anfragen (Router, dann Chat), mehr bei Werkzeugaufrufen.
- **Kein festes Kontingent**: Together kann Anfragen bei hoher Nachfrage begrenzen (429 oder 503), wiederholt innerhalb der Zeit, die der Kern gewährt.
- Die Bildmodelle berechnen ihre Hersteller pro Bild über Together, als Schätzung.

## Installation

- **Aus dem Store**: Integrationen → Together AI → Installieren.
- **Über die URL des Repositorys**: Integrationen → externe Integration → `https://github.com/William-De71/gladys-together-ai`.
- **Entwicklermodus**: `npm start` mit den von Gladys gelieferten Variablen starten (siehe Entwicklung).

## Konfiguration

| Feld oder Schaltfläche     | Standard      | Bedeutung                                                        |
| -------------------------- | ------------- | ---------------------------------------------------------------- |
| API-Schlüssel              | —             | Pflichtfeld, geheim: nie wieder angezeigt, nie protokolliert     |
| Chat-Modell                | GLM-5.3 Flash | Chat, Szenenerstellung, Wochenrückblick                          |
| Router-Modell              | Qwen3.5 9B    | Sortiert jede Nachricht vor der Antwort, innerhalb von 20 s      |
| ID des anderen Modells     | —             | Genutzt, wenn ein Modell auf „Anderes Modell“ steht              |
| Nachdenken                 | aus           | Des Chat-Modells; der Router erhält immer „Nachdenken aus“       |
| Maximale Antwortlänge      | 8192 Tokens   | Nachdenken inbegriffen; nur geschriebene Tokens werden berechnet |
| Bildmodell                 | FLUX.2 [dev]  | Der Szenenaktion und der Widget-Schaltfläche                     |
| ID des anderen Bildmodells | —             | Genutzt, wenn das Bildmodell auf „Anderes Bildmodell“ steht      |
| Verbindung testen          | —             | Eine kurze Antwort jedes Modells, mit ihrer Zeit                 |

## Nutzung

1. In Gladys (Integrationen → Together AI → Konfiguration): API-Schlüssel einfügen, Modelle wählen; **Verbindung testen** drücken.
2. Einstellungen → **Künstliche Intelligenz**: **Together AI** als Anbieter wählen.
3. Sprich im Chat mit Gladys; füge die Widgets einem Dashboard hinzu; nutze die Aktion und die Auslöser in deinen Szenen.

## Entwicklung

```bash
npm install
npm test                       # node --test, ein falsches Together AI auf 127.0.0.1, nie das Netzwerk
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg aus docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<Sprache>.png
```

Lokal liest das SDK `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` und `GLADYS_INTEGRATION_SELECTOR` (von Gladys im Entwicklermodus geliefert), und die Integration liest `TZ`. `DEBUG=gladys-integration-sdk` zeigt die Protokolle des SDK.

Die Tests decken den HTTP-Client ab (Fehler, Wiederholungen, Fristen, Katalogseiten), den Katalog und seine Preise, die Umwandlung in beide Richtungen (`validateAiCompletion` des SDK, Paare, Nachdenken wieder eingesetzt), den Chat-Handler (Modelle je Zweck, Nachdenken, abgelehnter Parameter, Kosten), die Bilderzeugung (Formate, Passthrough-Ablehnung, Größenlimit, gespeicherte Datei), die Auslöser, die Zähler, die Widgets (`validateWidgetContent`, `validateWidgetImage`), das Manifest, die vier Sprachen, das Release-Skript und die ganze Integration gegen das falsche Gladys des SDK. `test/structure.test.js` friert jeden Schlüssel ein, den Benutzer speichern.

## Release-Prozess

![Release-Pipeline (Illustration)](docs/assets/release-pipeline.svg)

Jeder Merge auf `main` startet die CI und berechnet dann die Version aus den [Conventional Commits](https://www.conventionalcommits.org/) seit dem letzten Tag: `feat` → Minor, `fix` / `perf` → Patch, `!` oder `BREAKING CHANGE` → Major (eine Minor unter 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` allein veröffentlichen nichts. Der Changelog-Abschnitt wird erzeugt, der Tag gepusht, das Multi-Arch-Image gebaut, dann erhält `main` den Release-Commit, die GitHub Release wird erstellt und ein letzter Job prüft das öffentliche Image, den Store-Validator und das Topic.

- Der Titel des Pull Requests wird zum Squash-Commit und dann zur Changelog-Zeile: Schreibe ihn auf Englisch, für den Benutzer (`pr-title.yml` prüft ihn). Bearbeite `CHANGELOG.md` nie von Hand.
- 1.0.0 ist eine Entscheidung: Actions → Release → Run workflow mit `release-as: 1.0.0`. `dry-run` zeigt Version und Notizen, ohne zu veröffentlichen.
- **Geschützter Branch**: Rulesets verlangen einen Pull Request auf `main` und sperren die Tags `v*`; nur der Maintainer und Deploy Keys kommen durch. Das Release pusht mit dem Deploy Key der Umgebung `release` (Secret `RELEASE_DEPLOY_KEY`, nur `main`): Ein Lauf von einem anderen Branch erhält ihn nie. `build.yml` und `github-release.yml` starten nicht bei einem Tag: Das Release ruft sie auf, oder starte sie von Hand (Actions → Run workflow, mit `version` für das Image), um ein Release abzuschließen.
- Nach dem ersten Release das Paket `ghcr.io` öffentlich machen (Package settings → Change visibility), sonst kann Gladys es nicht laden.

## Fehlerbehebung

Siehe [docs/de.md](docs/de.md#fehlerbehebung). Melde Probleme mit den Versionen von Gladys und der Integration, den gewählten Modellen und der Meldung von **Verbindung testen**. Füge nie deinen API-Schlüssel ein.

## Mitwirken

Issues und Pull Requests sind willkommen, besonders von Leuten mit einem Together-AI-Schlüssel: Eine fehlschlagende Anfrage (ohne den Schlüssel) hilft sehr. Führe `npm run format:check && npm run lint && npm test` aus, bevor du einen Pull Request öffnest, und lass jeden gespeicherten Schlüssel unverändert (siehe [CLAUDE.md](CLAUDE.md)).

## Sicherheit

Siehe [SECURITY.md](SECURITY.md): Melde Schwachstellen vertraulich. Der API-Schlüssel ist ein `secret`-Feld: nie protokolliert, nie in `/data` geschrieben, nur per HTTPS an `api.together.ai` gesendet.

## Kommende Screenshots

Die Bilder oben sind Illustrationen, keine Screenshots. Echte Screenshots kommen in `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (die Konfiguration mit ihrem Status), `ai-settings.png` (Together AI unter Einstellungen → Künstliche Intelligenz gewählt), `chat.png` (ein Chat, der ein Gerät einschaltet), `widgets.png` (beide Widgets auf einem Dashboard, mit einem echten erzeugten Bild).

## Lizenz

[Apache License 2.0](LICENSE) — siehe auch [NOTICE](NOTICE). Together AI ist eine Marke von Together Computer, Inc.; Modellnamen gehören ihren Inhabern. Dieses Projekt ist nicht mit Together AI verbunden und wird von Together AI weder unterstützt noch gesponsert. Danke an die Dokumentation und das SDK von Gladys sowie an die Dokumentation von Together AI.
