# Together AI

## Présentation

Cette intégration fait tourner l’assistant de Gladys sur **Together AI**, un cloud qui sert des modèles ouverts (GLM, DeepSeek, Kimi, Qwen, Nemotron…) sur ses propres serveurs en Amérique du Nord, facturés au jeton en dollars. Une fois choisie dans **Paramètres → Intelligence artificielle**, chaque requête d’IA de Gladys part chez Together AI : le chat et les appareils qu’il pilote, les scènes qu’il crée, l’action de scène « demander à l’IA » et le résumé hebdomadaire. Elle fonctionne avec ou sans compte Gladys Plus.

Elle ajoute aussi une action de scène qui **dessine une image** (FLUX.2…) affichée sur le tableau de bord, deux déclencheurs de scène (l’assistant est en erreur, l’assistant répond de nouveau) et deux widgets : la consommation avec un **coût estimé en dollars**, et la dernière image.

Sans lien avec Together AI. Pas encore testée avec une vraie clé : vos retours sont les bienvenus.

## Prérequis

- Gladys Assistant 5.3.0 ou plus récent.
- Un compte **Together AI** sur [api.together.ai](https://api.together.ai) avec des **crédits prépayés** : il n’y a pas d’essai gratuit, le premier achat est de 15 $ au moins (les suivants 5 $), et les crédits n’expirent pas. Quand le solde atteint 0 $, l’API s’arrête jusqu’à l’ajout de crédits ; la recharge automatique est facultative.
- Une **clé d’API** : Settings → **API keys** de votre projet. Copiez-la : elle reste uniquement dans Gladys.
- **Prix** : au jeton, différent pour chaque modèle (par exemple GLM-5.3 Flash : 0,15 $ par million de jetons en entrée et 0,50 $ par million en sortie ; Kimi K3.1 Pro : 2 $ et 10 $, prix de décembre 2026). Un message du chat fait au moins deux requêtes (routeur, puis chat). Une image coûte environ 0,002 $ à 0,03 $ selon le modèle. La facture Together reste la référence.
- **Limites** : pas de quota fixe ; Together peut ralentir les requêtes en cas de forte demande (HTTP 429 ou 503).
- Ce qui sort de chez vous : chaque message du chat, l’historique, les outils que Gladys propose et leurs résultats (l’état des appareils que l’assistant lit) et les images du chat partent chez Together AI en HTTPS. Les nouvelles organisations sont en **rétention zéro** : Together ne conserve aucune requête et n’entraîne aucun modèle avec (l’entraînement est un choix séparé, désactivé par défaut). Les réponses pilotent vos appareils et créent des scènes.

## Configuration

| Champ ou bouton                          | Défaut        | Rôle                                                                                 |
| ---------------------------------------- | ------------- | ------------------------------------------------------------------------------------ |
| Clé d’API                                | —             | Obligatoire. Plus jamais affichée, jamais journalisée                                |
| Modèle du chat                           | GLM-5.3 Flash | Répond au chat, crée les scènes, rédige le résumé hebdomadaire                       |
| Modèle du routeur                        | Qwen3.5 9B    | Trie chaque message avant la réponse et doit répondre en moins de 20 secondes        |
| Identifiant de l’autre modèle            | —             | Seulement pour « Autre modèle » : l’identifiant exact d’un modèle serverless de chat |
| Réflexion du modèle du chat              | Désactivée    | La réflexion donne de meilleures scènes, des réponses plus lentes et plus de jetons  |
| Longueur maximale d’une réponse (jetons) | 8192          | Un plafond, réflexion comprise : seuls les jetons écrits sont facturés               |
| Modèle d’image                           | FLUX.2 [dev]  | Le modèle de l’action « générer une image » et du bouton du widget                   |
| Identifiant de l’autre modèle d’image    | —             | Seulement pour « Autre modèle d’image » : l’identifiant exact d’un modèle d’image    |
| Tester la connexion                      | —             | Une réponse courte de chaque modèle avec son temps                                   |

L’état de l’écran Configuration indique si Together AI accepte la clé et si les deux modèles sont des modèles serverless de chat, sans rien dépenser.

## Utilisation

1. Intégrations → **Together AI** → Configuration : collez la clé d’API, gardez les modèles par défaut, appuyez sur **Tester la connexion**.
2. Paramètres → **Intelligence artificielle** : choisissez **Together AI**.
3. Parlez à Gladys dans le chat : « allume le salon », « quelle température dans la chambre ? », « crée une scène qui ferme les volets au coucher du soleil ».

### Choisir les modèles

- **GLM-5.3 Flash** (chat par défaut) : le modèle que Together recommande pour l’appel d’outils, peu cher (0,15 $ / 0,50 $ par million de jetons) ; il ne lit pas les images.
- **DeepSeek V4.1 Flash**, **MiniMax M3.1 Flash** et **GLM-5.3** : d’autres modèles capables avec les outils, sans images ; GLM-5.3 est le plus fort des trois, et coûte plus.
- **Nemotron 3.5 Super VL** et **Kimi K3.1 Pro** : ils **lisent les images** du chat ; Kimi K3.1 Pro est le modèle le plus capable de la liste et le plus cher (2 $ / 10 $).
- **Qwen3.5 9B** (routeur par défaut) : petit, rapide et peu cher, lit les images.
- **Autre modèle** : tout identifiant des [modèles serverless de chat](https://docs.together.ai/docs/serverless/models) qui sait appeler des outils, par exemple `openai/gpt-oss-120b`. Pas de modèle « passthrough » (les Qwen3.6 à Qwen4) : ils tournent chez leur auteur, exigent le streaming et sont bloqués par la rétention zéro. Un modèle d’image ou audio est refusé tout de suite.

Chez Together, la plupart des modèles réfléchissent **par défaut** : l’intégration envoie toujours « réflexion désactivée » au routeur, et le niveau de la configuration au modèle du chat (les modèles hybrides ne connaissent que désactivée et activée ; GPT-OSS utilise le niveau). Si un modèle refuse le paramètre, l’intégration l’envoie sans à partir de là. La réflexion d’une réponse est gardée en mémoire et renvoyée avec le tour suivant d’un appel d’outil, comme le demande la documentation de Together ; elle n’arrive jamais dans Gladys.

### Génération d’images

L’action de scène **« Together AI : générer une image »** dessine une image d’après une description (en anglais pour de meilleurs résultats, variables de scène acceptées) au format paysage, carré ou portrait, et l’affiche dans le widget **Image IA** ; le widget a aussi un bouton **Générer** avec le même formulaire. Idées : une image de saison sur l’écran de l’entrée chaque mois, une image pour un anniversaire, une image faite à partir d’une variable de scène.

Tous les modèles d’image de Together tournent chez leur auteur (Black Forest Labs, RunDiffusion) : Together les bloque tant que votre organisation garde la rétention zéro, son réglage par défaut. Pour les utiliser, un administrateur de l’organisation active **Prompt storage**, puis **Passthrough models**, dans les réglages de confidentialité de l’organisation. Together conserve alors les requêtes et réponses de l’organisation, chat compris. L’intégration le signale si une image est refusée pour cette raison.

### Widgets du tableau de bord

Le widget **Conso Together AI** affiche les requêtes, jetons et coût estimé du jour, le coût estimé et les images du mois, les jetons par jour sur 30 jours, si Together répond, les modèles, la dernière requête et la dernière erreur, et un lien vers la page de facturation. Le coût est **estimé** par l’intégration d’après les prix de Together (le catalogue des modèles, relu toutes les 12 heures, ou les prix de la documentation) : la facture reste la référence, et les requêtes faites hors de Gladys avec la même clé n’y sont pas.

Le widget **Image IA** affiche la dernière image, sa description, son modèle et son heure, et le bouton **Générer**.

![Les deux widgets : consommation du jour et du mois, jetons par jour, modèles, dernière erreur ; la dernière image avec sa description et le bouton Générer (illustration générée, pas une capture d’écran)](https://raw.githubusercontent.com/William-De71/gladys-together-ai/main/docs/assets/widgets.fr.png)

### Scènes

- **Action « Together AI : générer une image »** : description et format ; sortie : le modèle d’image.
- **Déclencheur « Together AI : l’assistant est en erreur »** : une fois par panne (clé refusée, solde épuisé, modèle refusé, limite de requêtes, requête trop grosse, modèle indisponible, API injoignable, trop lent, erreur de Together AI), avec le type, le message, la requête et le modèle.
- **Déclencheur « Together AI : l’assistant répond de nouveau »** : la première réponse après une panne, avec les minutes de panne.

Exemples : quand l’assistant est en erreur parce que le solde est épuisé, envoyer un message Telegram à l’administrateur ; quand il répond de nouveau, lui dire combien de minutes la panne a duré ; le 21 décembre, générer « a watercolor of a snowy village at dawn » pour la tablette de l’entrée.

## Dépannage

- **« Together AI a refusé la clé d’API »** : la clé est fausse ou supprimée.
- **« Le solde Together AI est épuisé »** : ajoutez des crédits dans les réglages de facturation de l’organisation (ou activez la recharge automatique).
- **« Together AI refuse … pour ce compte »** : le modèle demande une autre offre ou une carte enregistrée, ou c’est un modèle passthrough bloqué par la rétention zéro.
- **« Together AI limite les requêtes »** : attendez une minute ; Together ralentit en cas de forte demande.
- **« … n’est pas un modèle serverless de Together AI »** : l’identifiant est faux ou le modèle a été retiré.
- **« Les modèles d’image sont bloqués par la rétention zéro »** : voir Génération d’images ci-dessus.
- **« cannot read images »** : choisissez Nemotron 3.5 Super VL ou Kimi K3.1 Pro comme modèle du chat.
- **« The answer was cut at max_tokens »** : augmentez la longueur maximale d’une réponse.
- Journaux : Paramètres → Système, les journaux de l’intégration. Ne partagez jamais votre clé d’API.
