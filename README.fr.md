# Gladys Together AI

[English](README.md) · **Français** · [Deutsch](README.de.md) · [Español](README.es.md)

[![Licence : Apache-2.0](https://img.shields.io/badge/licence-Apache--2.0-blue.svg)](LICENSE)
[![Dernière version](https://img.shields.io/github/v/release/William-De71/gladys-together-ai?sort=semver)](https://github.com/William-De71/gladys-together-ai/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-together-ai/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-together-ai/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Together AI pour Gladys Assistant](cover.jpg)

Intégration externe de [Gladys Assistant](https://gladysassistant.com) qui fait tourner l’assistant de Gladys sur **Together AI** : des modèles ouverts (GLM, DeepSeek, Kimi, Qwen, Nemotron…) servis sur l’infrastructure de Together, facturés au jeton en dollars. Une fois choisie dans Paramètres → Intelligence artificielle, le modèle choisi répond au chat, pilote vos appareils, crée des scènes, répond à l’action de scène « demander à l’IA » et rédige le résumé hebdomadaire — avec ou sans compte Gladys Plus. Une action de scène dessine aussi des images (FLUX.2…) pour le tableau de bord.

Documentation utilisateur : [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Sans lien avec Together AI. **Pas encore testée avec une vraie clé** : les réponses sans clé et avec une fausse clé (401 sur `/v1` et `/v2`) ont été capturées sur la vraie API le 5 décembre 2026, le reste suit la documentation officielle et sa spécification OpenAPI ; les tests tournent contre une fausse API construite d’après elles. Vos retours sont les bienvenus.

## Fonctionnalités

- **Fournisseur d’IA** (`type: "ai"`, Gladys 5.3+) : chaque requête d’IA de Gladys part vers les modèles serverless de Together AI — le chat et ses appels d’outils, le routeur d’intentions, l’action de scène « demander à l’IA », le résumé hebdomadaire.
- **Deux modèles** : un modèle de chat (GLM-5.3 Flash par défaut) et un modèle de routeur (Qwen3.5 9B), parmi GLM-5.3 Flash, DeepSeek V4.1 Flash, Nemotron 3.5 Super VL, MiniMax M3.1 Flash, GLM-5.3, Kimi K3.1 Pro, Qwen3.5 9B ou tout autre identifiant de modèle serverless de chat (par exemple `openai/gpt-oss-120b`).
- **Réflexion** du modèle du chat (désactivée, faible, moyenne, élevée) : `reasoning: { enabled }` pour les modèles hybrides, `reasoning_effort` pour GPT-OSS ; toujours désactivée pour le routeur (la plupart des modèles réfléchissent par défaut chez Together). La réflexion d’un appel d’outil repart avec le tour suivant, dans le champ d’où elle venait.
- **Génération d’images** : une action de scène et un bouton de widget dessinent une image (FLUX.2 [dev], [pro], [flex], Juggernaut Lightning ou tout identifiant de modèle d’image) en trois formats, affichée dans un widget.
- **Coût estimé en dollars** : chaque réponse est chiffrée avec le catalogue de Together (entrée, entrée en cache, sortie) ou les prix de la documentation pour les modèles proposés, chaque image à son estimation du catalogue, par jour et par mois.
- **Déclencheurs de scène** : l’assistant est en erreur (clé refusée, solde épuisé, modèle refusé, limite de requêtes, requête trop grosse, modèle indisponible, API injoignable) et répond de nouveau — une fois par panne.
- **Deux widgets** : la consommation (requêtes, jetons, coût estimé, images, jetons par jour sur 30 jours, dernière erreur) et la dernière image avec un bouton Générer.
- Bouton **Tester la connexion** ; l’écran de configuration indique si Together accepte la clé et si les deux modèles sont des modèles serverless de chat, sans rien dépenser, et prévient d’un modèle obsolète ou sans appel d’outils.
- Anglais, français, allemand et espagnol.

## Fonctionnement

![Architecture : Gladys parle au conteneur de l’intégration, qui parle à Together AI en HTTPS (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "requête d’IA (format OpenAI), action de scène, widget par WebSocket" --> I[conteneur gladys-together-ai]
  I -- "complétion, image, événements de scène, widgets" --> G
  I -- "HTTPS /v1/chat/completions" --> T[Together AI api.together.ai]
  I -- "HTTPS /v1/images/generations" --> T
  I -- "HTTPS /v2/supported-models (clé, prix)" --> T
  T -- "exécute les modèles ouverts" --> M[GLM, DeepSeek, Kimi, Qwen…]
  T -- "passthrough (modèles d’image)" --> P[Black Forest Labs, RunDiffusion]
```

Toute la boucle agentique (prompts, outils, historique, redimensionnement des images) reste dans Gladys ; l’intégration choisit le modèle et prépare chaque requête et sa réponse :

```mermaid
sequenceDiagram
  participant U as Utilisateur
  participant G as Gladys
  participant I as Intégration
  participant T as Together AI
  U->>G: « Allume le salon »
  G->>I: requête du routeur (purpose intent-classification)
  I->>T: Qwen/Qwen3.5-9B, réflexion désactivée
  T-->>I: « devices »
  I-->>G: complétion
  G->>I: requête de chat avec les outils des appareils, tool_choice required
  I->>T: zai-org/GLM-5.3-Flash, réflexion désactivée
  T-->>I: appel d’outil device_set_value
  I-->>G: complétion avec tool_calls
  G->>G: exécute l’outil, ajoute le résultat
  G->>I: requête de chat avec le résultat de l’outil
  I->>T: même modèle, historique (réflexion de l’appel remise)
  T-->>I: « Le salon est allumé. » + usage
  I-->>G: complétion (usage chiffré en dollars)
  G->>U: « Le salon est allumé. »
```

Ce que l’intégration gère : appels d’outils et résultats toujours appariés (les identifiants que Gladys écrit pour les appels qui n’en ont pas, comme `unknown`, en reçoivent un stable ; un appel seul reçoit un résultat de remplacement), les paramètres de réflexion que chaque modèle accepte (un modèle qui les refuse ne les reçoit plus), la réflexion que Together renvoie dans `reasoning` ou `reasoning_content` gardée en mémoire et jamais transmise à Gladys, et les bornes que Gladys impose à une complétion. Un 429, 503 ou 529 est retenté tant que le délai du cœur le permet (18 s pour le routeur, 110 s pour le chat) ; une longue attente, un solde épuisé ou une requête trop grosse échoue tout de suite avec sa raison. Une requête d’image n’est jamais retentée (elle pourrait être facturée deux fois).

### Transport

`transports: ["cloud"]` : chaque requête part vers `api.together.ai` en HTTPS. **Together voit chaque message du chat, l’historique, la définition et les résultats des outils (l’état des appareils que l’assistant lit), les images du chat et les descriptions d’images**, et les réponses pilotent vos appareils et vos scènes. Les nouvelles organisations sont en rétention zéro (aucune requête conservée, aucun entraînement). Les modèles d’image sont des modèles « passthrough » exécutés par leurs auteurs : ils exigent Prompt storage et Passthrough models activés dans l’organisation, ce qui met fin à la rétention zéro. Gladys ne bascule jamais vers Gladys Plus quand Together échoue : le chat dit ce qui ne va pas. `/data` garde les compteurs du widget et la dernière image.

## Modèles

| Choix                 | Identifiant                            | Usage                                                 | Réflexion       |
| --------------------- | -------------------------------------- | ----------------------------------------------------- | --------------- |
| GLM-5.3 Flash         | `zai-org/GLM-5.3-Flash`                | Chat (défaut), sans images (0,15 $ / 0,50 $ par M)    | oui / non       |
| DeepSeek V4.1 Flash   | `deepseek-ai/DeepSeek-V4.1-Flash-1017` | Chat, sans images (0,30 $ / 1,20 $, cache 0,006 $)    | oui / non       |
| Nemotron 3.5 Super VL | `nvidia/NVIDIA-Nemotron-3.5-Super-VL`  | Chat ou routeur, lit les images (0,15 $ / 0,50 $)     | aucune          |
| MiniMax M3.1 Flash    | `MiniMaxAI/MiniMax-M3.1-Flash`         | Chat, sans images (0,15 $ / 0,60 $)                   | oui / non       |
| GLM-5.3               | `zai-org/GLM-5.3`                      | Chat, sans images, plus fort (1,40 $ / 4,40 $)        | oui / non       |
| Kimi K3.1 Pro         | `moonshotai/Kimi-K3.1-Pro`             | Chat, lit les images, le plus capable (2 $ / 10 $)    | oui / non       |
| Qwen3.5 9B            | `Qwen/Qwen3.5-9B`                      | Routeur (défaut), lit les images (0,17 $ / 0,25 $)    | oui / non       |
| Autre modèle          | votre identifiant                      | Tout modèle serverless de chat qui appelle des outils | selon catalogue |

Prix par million de jetons en entrée / sortie d’après la documentation du 5 décembre 2026 ; l’intégration lit le catalogue de la clé (`/v2/supported-models`) toutes les 12 heures pour les prix, les images, l’appel d’outils et le statut de chaque modèle. Les modèles de chat « passthrough » (Qwen3.6 Plus à Qwen4 Max) sont écartés : ils exigent le streaming et sont bloqués par la rétention zéro.

| Modèle d’image       | Identifiant                              | Prix estimé d’une image             |
| -------------------- | ---------------------------------------- | ----------------------------------- |
| FLUX.2 [dev]         | `black-forest-labs/FLUX.2-dev`           | environ 0,015 $ (défaut)            |
| FLUX.2 [pro]         | `black-forest-labs/FLUX.2-pro`           | environ 0,03 $                      |
| FLUX.2 [flex]        | `black-forest-labs/FLUX.2-flex`          | environ 0,03 $ (texte dans l’image) |
| Juggernaut Lightning | `Rundiffusion/Juggernaut-Lightning-Flux` | environ 0,002 $                     |

Formats : paysage 768 × 512, carré 640 × 640, portrait 512 × 768 (le tableau de bord accepte des images de 300 Ko au plus).

## Scènes et widgets

![Les deux widgets : consommation du jour et du mois, jetons par jour, modèles, dernière erreur ; la dernière image avec sa description et le bouton Générer (illustration générée, pas une capture d’écran)](docs/assets/widgets.fr.png)

- **Action « Together AI : générer une image »** : champs `prompt` (obligatoire) et `size` (`landscape`, `square`, `portrait`) ; sortie `model`. L’image va dans le widget « Image IA ».
- **Déclencheur « Together AI : l’assistant est en erreur »** : variables `kind` (`auth`, `billing`, `access`, `rate_limit`, `too_large`, `model`, `unreachable`, `timeout`, `server`), `message`, `use`, `model` ; filtre par type. Une requête refusée (HTTP 400, un modèle qui ne lit pas les images) et une image ratée ne déclenchent rien.
- **Déclencheur « Together AI : l’assistant répond de nouveau »** : variable `down_minutes`.
- **Widget « Conso Together AI »** : compté par l’intégration d’après l’`usage` de chaque réponse et les prix de Together ; les requêtes faites hors de Gladys avec la même clé n’y sont pas, et la facture Together reste la référence.
- **Widget « Image IA »** : la dernière image, sa description, son modèle et son heure, et un bouton **Générer** avec un formulaire (description, format).

Exemples :

- _Quand l’assistant est en erreur_ (type `billing`) → envoyer un message Telegram à l’administrateur : « le solde Together AI est épuisé, ajoutez des crédits ».
- _Quand l’assistant répond de nouveau_ → envoyer « l’assistant est revenu après `{{down_minutes}}` minutes ».
- _Le 21 décembre à 8 h_ → générer « a watercolor of a snowy village at dawn » pour la tablette de l’entrée.

## Prérequis

- Gladys Assistant **5.3.0** ou plus récent (fournisseurs d’IA) ; les instances plus anciennes ne peuvent pas installer l’intégration.
- Un compte Together AI avec des crédits prépayés (premier achat de 15 $ au moins, pas d’essai gratuit) et une clé d’API d’un projet (Settings → API keys).

### Prix et limites

- **Prépayé** : les crédits n’expirent pas ; à 0 $ l’API répond 402 jusqu’à l’ajout de crédits (la recharge automatique est facultative). Un tour de chat fait au moins deux requêtes (routeur, puis chat), plus quand des outils sont appelés.
- **Pas de quota fixe** : Together peut limiter les requêtes en cas de forte demande (429 ou 503), retentées dans le délai que le cœur accorde.
- Les modèles d’image sont facturés à l’image par leurs auteurs via Together, à titre d’estimation.

## Installation

- **Depuis le store** : Intégrations → Together AI → Installer.
- **Depuis l’URL du dépôt** : Intégrations → intégration externe → `https://github.com/William-De71/gladys-together-ai`.
- **Mode développeur** : lancez `npm start` avec les variables fournies par Gladys (voir Développement).

## Configuration

| Champ ou bouton               | Défaut        | Rôle                                                              |
| ----------------------------- | ------------- | ----------------------------------------------------------------- |
| Clé d’API                     | —             | Obligatoire, secrète : plus jamais affichée, jamais journalisée   |
| Modèle du chat                | GLM-5.3 Flash | Chat, création de scènes, résumé hebdomadaire                     |
| Modèle du routeur             | Qwen3.5 9B    | Trie chaque message avant la réponse, en moins de 20 s            |
| Identifiant de l’autre modèle | —             | Utilisé quand un modèle est sur « Autre modèle »                  |
| Réflexion                     | désactivée    | Du modèle du chat ; le routeur a toujours la réflexion désactivée |
| Longueur maximale             | 8192 jetons   | Réflexion comprise ; seuls les jetons écrits sont facturés        |
| Modèle d’image                | FLUX.2 [dev]  | De l’action de scène et du bouton du widget                       |
| Autre modèle d’image          | —             | Utilisé quand le modèle d’image est sur « Autre modèle d’image »  |
| Tester la connexion           | —             | Une réponse courte de chaque modèle, avec son temps               |

## Utilisation

1. Dans Gladys (Intégrations → Together AI → Configuration) : collez la clé d’API, choisissez les modèles ; appuyez sur **Tester la connexion**.
2. Paramètres → **Intelligence artificielle** : choisissez **Together AI** comme fournisseur.
3. Parlez à Gladys dans le chat ; ajoutez les widgets à un tableau de bord ; utilisez l’action et les déclencheurs dans vos scènes.

## Développement

```bash
npm install
npm test                       # node --test, un faux Together AI sur 127.0.0.1, jamais le réseau
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg depuis docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<langue>.png
```

En local, le SDK lit `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` et `GLADYS_INTEGRATION_SELECTOR` (fournis par Gladys en mode développeur), et l’intégration lit `TZ`. `DEBUG=gladys-integration-sdk` affiche les journaux du SDK.

Les tests couvrent le client HTTP (erreurs, nouvelles tentatives, délais, pages du catalogue), le catalogue et ses prix, la conversion dans les deux sens (`validateAiCompletion` du SDK, appariement, réflexion remise), le gestionnaire de chat (modèles par usage, réflexion, paramètre refusé, coût), la génération d’images (formats, refus passthrough, taille maximale, fichier conservé), les déclencheurs, les compteurs, les widgets (`validateWidgetContent`, `validateWidgetImage`), le manifeste, les quatre langues, le script de release, et l’intégration entière contre le faux Gladys du SDK. `test/structure.test.js` fige chaque clé que les utilisateurs stockent.

## Processus de release

![Pipeline de release (illustration)](docs/assets/release-pipeline.svg)

Chaque fusion sur `main` lance la CI, puis calcule la version d’après les [Conventional Commits](https://www.conventionalcommits.org/) depuis le dernier tag : `feat` → mineure, `fix` / `perf` → correctif, `!` ou `BREAKING CHANGE` → majeure (une mineure sous 1.0.0) ; `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` seuls ne publient rien. La section du changelog est générée, le tag poussé, l’image multi-architecture construite, puis `main` reçoit le commit de release, la GitHub Release est créée et un dernier job vérifie l’image publique, le validateur du store et le topic.

- Le titre de la pull request devient le commit fusionné, puis la ligne du changelog : écrivez-le en anglais, pour l’utilisateur (`pr-title.yml` le vérifie). N’éditez jamais `CHANGELOG.md` à la main.
- 1.0.0 est une décision : Actions → Release → Run workflow avec `release-as: 1.0.0`. `dry-run` montre la version et les notes sans rien publier.
- **Branche protégée** : des rulesets imposent une pull request sur `main` et verrouillent les tags `v*` ; seuls le mainteneur et les deploy keys passent. La release pousse avec la deploy key de l’environnement `release` (secret `RELEASE_DEPLOY_KEY`, `main` seulement) : un run d’une autre branche ne l’obtient jamais. `build.yml` et `github-release.yml` ne démarrent pas sur un tag : la release les appelle, ou lancez-les à la main (Actions → Run workflow, avec `version` pour l’image) pour finir une release.
- Après la première release, rendez public le package `ghcr.io` (Package settings → Change visibility), sinon Gladys ne peut pas le télécharger.

## Dépannage

Voir [docs/fr.md](docs/fr.md#dépannage). Signalez les problèmes avec les versions de Gladys et de l’intégration, les modèles choisis et le message de **Tester la connexion**. Ne collez jamais votre clé d’API.

## Contribuer

Issues et pull requests bienvenues, surtout de la part de personnes qui ont une clé Together AI : une requête qui échoue (sans la clé) aide beaucoup. Lancez `npm run format:check && npm run lint && npm test` avant d’ouvrir une pull request, et gardez chaque clé stockée inchangée (voir [CLAUDE.md](CLAUDE.md)).

## Sécurité

Voir [SECURITY.md](SECURITY.md) : signalez les vulnérabilités en privé. La clé d’API est un champ `secret` : jamais journalisée, jamais écrite dans `/data`, envoyée seulement à `api.together.ai` en HTTPS.

## Captures à venir

Les images ci-dessus sont des illustrations, pas des captures. Les vraies captures iront dans `docs/assets/screenshots/` (PNG, 1280 × 800) : `configuration.png` (la configuration avec son état), `ai-settings.png` (Together AI choisi dans Paramètres → Intelligence artificielle), `chat.png` (un chat qui allume un appareil), `widgets.png` (les deux widgets sur un tableau de bord, avec une vraie image générée).

## Licence

[Licence Apache 2.0](LICENSE) — voir aussi [NOTICE](NOTICE). Together AI est une marque de Together Computer, Inc. ; les noms de modèles appartiennent à leurs propriétaires. Ce projet n’est ni affilié à Together AI, ni approuvé ou sponsorisé par Together AI. Merci à la documentation et au SDK de Gladys, et à la documentation de Together AI.
