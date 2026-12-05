# Together AI

## Überblick

Diese Integration lässt den Gladys-Assistenten auf **Together AI** laufen, einer Cloud, die offene Modelle (GLM, DeepSeek, Kimi, Qwen, Nemotron …) auf eigenen Servern in Nordamerika bereitstellt, pro Token in Dollar abgerechnet. Sobald sie unter **Einstellungen → Künstliche Intelligenz** gewählt ist, geht jede KI-Anfrage von Gladys an Together AI: der Chat und die Geräte, die er steuert, die Szenen, die er erstellt, die Szenenaktion „die KI fragen“ und der Wochenrückblick. Sie funktioniert mit oder ohne Gladys-Plus-Konto.

Dazu kommen eine Szenenaktion, die **ein Bild zeichnet** (FLUX.2 …) und es im Dashboard zeigt, zwei Szenenauslöser (der Assistent hat einen Fehler, der Assistent antwortet wieder) und zwei Widgets: die Nutzung mit **geschätzten Kosten in Dollar** und das letzte Bild.

Nicht mit Together AI verbunden. Noch nicht mit einem echten Schlüssel getestet: Rückmeldungen sind willkommen.

## Voraussetzungen

- Gladys Assistant 5.3.0 oder neuer.
- Ein **Together-AI**-Konto auf [api.together.ai](https://api.together.ai) mit **Prepaid-Guthaben**: Es gibt keine kostenlose Testphase, der erste Kauf beträgt mindestens 15 $ (spätere 5 $), und das Guthaben verfällt nicht. Erreicht es 0 $, stoppt die API, bis du Guthaben aufladest; die automatische Aufladung ist optional.
- Einen **API-Schlüssel**: Settings → **API keys** deines Projekts. Kopiere ihn: Er bleibt nur in Gladys.
- **Preis**: pro Token, je nach Modell verschieden (zum Beispiel GLM-5.3 Flash: 0,15 $ pro Million Eingabe-Tokens und 0,50 $ pro Million Ausgabe-Tokens; Kimi K3.1 Pro: 2 $ und 10 $, Preise von Dezember 2026). Eine Chat-Nachricht ergibt mindestens zwei Anfragen (Router, dann Chat). Ein Bild kostet je nach Modell etwa 0,002 $ bis 0,03 $. Maßgeblich bleibt die Together-Rechnung.
- **Limits**: kein festes Kontingent; Together kann Anfragen bei hoher Nachfrage bremsen (HTTP 429 oder 503).
- Was dein Zuhause verlässt: jede Chat-Nachricht, der Verlauf, die Werkzeuge, die Gladys anbietet, und ihre Ergebnisse (der Zustand der Geräte, die der Assistent liest) und die Chat-Bilder gehen per HTTPS an Together AI. Neue Organisationen haben **Zero Data Retention**: Together speichert keine Anfragen und trainiert kein Modell damit (Training ist eine eigene Zustimmung, standardmäßig aus). Die Antworten steuern deine Geräte und erstellen Szenen.

## Konfiguration

| Feld oder Schaltfläche         | Standard      | Zweck                                                                             |
| ------------------------------ | ------------- | --------------------------------------------------------------------------------- |
| API-Schlüssel                  | —             | Pflichtfeld. Nie wieder angezeigt, nie protokolliert                              |
| Chat-Modell                    | GLM-5.3 Flash | Beantwortet den Chat, erstellt die Szenen, schreibt den Wochenrückblick           |
| Router-Modell                  | Qwen3.5 9B    | Sortiert jede Nachricht vor der Antwort und muss in 20 Sekunden antworten         |
| ID des anderen Modells         | —             | Nur für „Anderes Modell“: die genaue ID eines Serverless-Chat-Modells             |
| Nachdenken des Chat-Modells    | Aus           | Nachdenken ergibt bessere Szenen, langsamere Antworten und mehr Tokens            |
| Maximale Antwortlänge (Tokens) | 8192          | Eine Obergrenze, Nachdenken inbegriffen: Nur geschriebene Tokens werden berechnet |
| Bildmodell                     | FLUX.2 [dev]  | Das Modell der Aktion „ein Bild erzeugen“ und der Widget-Schaltfläche             |
| ID des anderen Bildmodells     | —             | Nur für „Anderes Bildmodell“: die genaue ID eines Bildmodells                     |
| Verbindung testen              | —             | Eine kurze Antwort jedes Modells mit ihrer Zeit                                   |

Der Status im Bildschirm Konfiguration zeigt, ob Together AI den Schlüssel annimmt und ob beide Modelle Serverless-Chat-Modelle sind, ohne etwas auszugeben.

## Nutzung

1. Integrationen → **Together AI** → Konfiguration: API-Schlüssel einfügen, die Standardmodelle behalten, **Verbindung testen** drücken.
2. Einstellungen → **Künstliche Intelligenz**: **Together AI** wählen.
3. Sprich im Chat mit Gladys: „Schalte das Wohnzimmer ein“, „Wie warm ist es im Schlafzimmer?“, „Erstelle eine Szene, die bei Sonnenuntergang die Rollläden schließt“.

### Die Modelle wählen

- **GLM-5.3 Flash** (Standard für den Chat): das Modell, das Together für Function Calling empfiehlt, günstig (0,15 $ / 0,50 $ pro Million Tokens); es liest keine Bilder.
- **DeepSeek V4.1 Flash**, **MiniMax M3.1 Flash** und **GLM-5.3**: weitere fähige Modelle mit Werkzeugen, ohne Bilder; GLM-5.3 ist das stärkste der drei und teurer.
- **Nemotron 3.5 Super VL** und **Kimi K3.1 Pro**: Sie **lesen die Bilder** des Chats; Kimi K3.1 Pro ist das leistungsfähigste Modell der Liste und das teuerste (2 $ / 10 $).
- **Qwen3.5 9B** (Standard für den Router): klein, schnell und günstig, liest Bilder.
- **Anderes Modell**: jede ID der [Serverless-Chat-Modelle](https://docs.together.ai/docs/serverless/models), die Function Calling beherrscht, etwa `openai/gpt-oss-120b`. Kein „Passthrough“-Modell (die Modelle Qwen3.6 bis Qwen4): Sie laufen beim Hersteller, verlangen Streaming und sind durch Zero Data Retention gesperrt. Ein Bild- oder Audiomodell wird sofort abgelehnt.

Bei Together denken die meisten Modelle **standardmäßig** nach: Die Integration schickt dem Router immer „Nachdenken aus“ und dem Chat-Modell die Stufe der Konfiguration (hybride Modelle kennen nur aus und an; GPT-OSS nutzt die Stufe). Lehnt ein Modell den Parameter ab, sendet die Integration ihn von da an nicht mehr. Das Nachdenken einer Antwort bleibt im Speicher und geht mit der nächsten Runde eines Werkzeugaufrufs zurück, wie es die Dokumentation von Together verlangt; es erreicht Gladys nie.

### Bilderzeugung

Die Szenenaktion **„Together AI: ein Bild erzeugen“** zeichnet ein Bild nach einer Beschreibung (auf Englisch für die besten Ergebnisse, Szenenvariablen erlaubt) im Quer-, Quadrat- oder Hochformat und zeigt es im Widget **KI-Bild**; das Widget hat auch eine Schaltfläche **Erzeugen** mit demselben Formular. Ideen: jeden Monat ein Bild der Jahreszeit auf dem Bildschirm im Flur, ein Bild zum Geburtstag, ein Bild aus einer Szenenvariable.

Jedes Bildmodell von Together läuft bei seinem Hersteller (Black Forest Labs, RunDiffusion): Together sperrt sie, solange deine Organisation Zero Data Retention behält, ihre Voreinstellung. Um sie zu nutzen, aktiviert ein Admin der Organisation **Prompt storage** und dann **Passthrough models** in den Datenschutzeinstellungen der Organisation. Together speichert dann die Anfragen und Antworten der Organisation, auch die des Chats. Die Integration sagt es, wenn ein Bild aus diesem Grund abgelehnt wird.

### Dashboard-Widgets

Das Widget **Together-AI-Nutzung** zeigt Anfragen, Tokens und geschätzte Kosten des Tages, die geschätzten Kosten und die Bilder des Monats, die Tokens pro Tag über 30 Tage, ob Together antwortet, die Modelle, die letzte Anfrage und den letzten Fehler sowie einen Link zur Abrechnungsseite. Die Kosten **schätzt** die Integration anhand der Preise von Together (der Katalog der Modelle, alle 12 Stunden gelesen, oder die Preise der Dokumentation): Maßgeblich bleibt die Rechnung, und Anfragen außerhalb von Gladys mit demselben Schlüssel sind nicht enthalten.

Das Widget **KI-Bild** zeigt das letzte Bild, seine Beschreibung, sein Modell und seine Uhrzeit sowie die Schaltfläche **Erzeugen**.

![Die beiden Widgets: Nutzung des Tages und des Monats, Tokens pro Tag, Modelle, letzter Fehler; das letzte Bild mit seiner Beschreibung und der Schaltfläche Erzeugen (generierte Illustration, kein Screenshot)](https://raw.githubusercontent.com/William-De71/gladys-together-ai/main/docs/assets/widgets.de.png)

### Szenen

- **Aktion „Together AI: ein Bild erzeugen“**: Beschreibung und Format; Ausgabe: das Bildmodell.
- **Auslöser „Together AI: Der Assistent hat einen Fehler“**: einmal pro Ausfall (Schlüssel abgelehnt, Guthaben leer, Modell verweigert, Anfragelimit, Anfrage zu groß, Modell nicht verfügbar, API nicht erreichbar, zu langsam, Together-AI-Fehler), mit Art, Meldung, Anfrage und Modell.
- **Auslöser „Together AI: Der Assistent antwortet wieder“**: die erste Antwort nach einem Ausfall, mit den Minuten des Ausfalls.

Beispiele: Hat der Assistent einen Fehler, weil das Guthaben leer ist, dem Administrator eine Telegram-Nachricht schicken; antwortet er wieder, ihm sagen, wie viele Minuten der Ausfall dauerte; am 21. Dezember „a watercolor of a snowy village at dawn“ für das Tablet im Flur erzeugen.

## Fehlerbehebung

- **„Together AI hat den API-Schlüssel abgelehnt“**: Der Schlüssel ist falsch oder gelöscht.
- **„Das Together-AI-Guthaben ist aufgebraucht“**: Lade in den Abrechnungseinstellungen der Organisation Guthaben auf (oder aktiviere die automatische Aufladung).
- **„Together AI verweigert … für dieses Konto“**: Das Modell verlangt einen anderen Tarif oder eine hinterlegte Karte, oder es ist ein Passthrough-Modell, das Zero Data Retention sperrt.
- **„Together AI begrenzt die Anfragen“**: Warte eine Minute; Together bremst bei hoher Nachfrage.
- **„… ist kein Serverless-Modell von Together AI“**: Die ID ist falsch oder das Modell wurde eingestellt.
- **„Bildmodelle sind durch Zero Data Retention gesperrt“**: siehe Bilderzeugung oben.
- **„cannot read images“**: Wähle Nemotron 3.5 Super VL oder Kimi K3.1 Pro als Chat-Modell.
- **„The answer was cut at max_tokens“**: Erhöhe die maximale Antwortlänge.
- Protokolle: Einstellungen → System, die Protokolle der Integration. Teile nie deinen API-Schlüssel.
