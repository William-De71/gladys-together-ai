// -----------------------------------------------------------------------------
// Texts of the integration, in English, French, German and Spanish (English
// fallback).
//
// The manifest carries its own labels; these are the texts the code writes at
// runtime: connection statuses, the result of the test button, the widget.
// German says "du", Spanish "usted", like Gladys. Model names are never
// translated.
// -----------------------------------------------------------------------------

const LANGUAGES = ['en', 'fr', 'de', 'es'];

const TEXTS = {
  // connection status and test action
  statusNoKey: {
    en: 'No Together AI API key: create one at api.together.ai (Settings, API keys; the first purchase of credits, $15 at least, is needed) and paste it in the configuration.',
    fr: 'Pas de clé d’API Together AI : créez-en une sur api.together.ai (Settings, API keys ; il faut d’abord acheter des crédits, 15 $ au moins) et collez-la dans la configuration.',
    de: 'Kein Together-AI-API-Schlüssel: Erstelle einen auf api.together.ai (Settings, API keys; zuerst ist ein Kauf von Guthaben nötig, mindestens 15 $) und füge ihn in die Konfiguration ein.',
    es: 'No hay clave de API de Together AI: cree una en api.together.ai (Settings, API keys; antes hay que comprar créditos, 15 $ como mínimo) y péguela en la configuración.',
  },
  statusBadKey: {
    en: 'Together AI refused the API key (wrong, deleted, or from a project you left).',
    fr: 'Together AI a refusé la clé d’API (fausse, supprimée, ou d’un projet que vous avez quitté).',
    de: 'Together AI hat den API-Schlüssel abgelehnt (falsch, gelöscht oder aus einem Projekt, das du verlassen hast).',
    es: 'Together AI ha rechazado la clave de API (errónea, eliminada o de un proyecto que usted ha abandonado).',
  },
  statusBilling: {
    en: 'The Together AI balance is empty (prepaid account at $0): add credits in the billing settings of the organization.',
    fr: 'Le solde Together AI est épuisé (compte prépayé à 0 $) : ajoutez des crédits dans les réglages de facturation de l’organisation.',
    de: 'Das Together-AI-Guthaben ist aufgebraucht (Prepaid-Konto bei 0 $): Lade in den Abrechnungseinstellungen der Organisation Guthaben auf.',
    es: 'El saldo de Together AI está agotado (cuenta prepago a 0 $): añada créditos en los ajustes de facturación de la organización.',
  },
  statusAccess: {
    en: 'Together AI refuses {model} for this account (plan, card on file, or a passthrough model blocked by zero data retention): choose another model.',
    fr: 'Together AI refuse {model} pour ce compte (offre, carte enregistrée, ou modèle passthrough bloqué par la rétention zéro) : choisissez un autre modèle.',
    de: 'Together AI verweigert {model} für dieses Konto (Tarif, hinterlegte Karte oder ein Passthrough-Modell, das Zero Data Retention sperrt): Wähle ein anderes Modell.',
    es: 'Together AI rechaza {model} para esta cuenta (plan, tarjeta registrada o un modelo passthrough bloqueado por la retención cero): elija otro modelo.',
  },
  statusNoModel: {
    en: '{model} is not a serverless model of Together AI (wrong id or retired model): choose another model.',
    fr: '{model} n’est pas un modèle serverless de Together AI (identifiant faux ou modèle retiré) : choisissez un autre modèle.',
    de: '{model} ist kein Serverless-Modell von Together AI (falsche ID oder eingestelltes Modell): Wähle ein anderes Modell.',
    es: '{model} no es un modelo serverless de Together AI (identificador erróneo o modelo retirado): elija otro modelo.',
  },
  statusNotChat: {
    en: '{model} is not a chat model (image, audio, embeddings…): choose a chat model.',
    fr: '{model} n’est pas un modèle de discussion (image, audio, plongements…) : choisissez un modèle de discussion.',
    de: '{model} ist kein Chat-Modell (Bild, Audio, Embeddings …): Wähle ein Chat-Modell.',
    es: '{model} no es un modelo de chat (imagen, audio, embeddings…): elija un modelo de chat.',
  },
  warnNoTools: {
    en: 'The catalog of Together AI does not list function calling for {model}: the assistant may fail to control the devices.',
    fr: 'Le catalogue de Together AI n’indique pas l’appel d’outils pour {model} : l’assistant risque de ne pas piloter les appareils.',
    de: 'Der Katalog von Together AI nennt für {model} kein Function Calling: Der Assistent kann die Geräte womöglich nicht steuern.',
    es: 'El catálogo de Together AI no indica llamadas a funciones para {model}: puede que el asistente no controle los dispositivos.',
  },
  warnDeprecated: {
    en: '{model} is deprecated at Together AI: choose a newer model before it is retired.',
    fr: '{model} est obsolète chez Together AI : choisissez un modèle plus récent avant son retrait.',
    de: '{model} ist bei Together AI veraltet: Wähle ein neueres Modell, bevor es eingestellt wird.',
    es: '{model} está obsoleto en Together AI: elija un modelo más reciente antes de que se retire.',
  },
  statusNoCustom: {
    en: 'A model is set to “Other model” but the model id field is empty or invalid.',
    fr: 'Un modèle est réglé sur « Autre modèle » mais le champ de l’identifiant est vide ou invalide.',
    de: 'Ein Modell steht auf „Anderes Modell“, aber das Feld der Modell-ID ist leer oder ungültig.',
    es: 'Un modelo está en «Otro modelo» pero el campo del identificador está vacío o no es válido.',
  },
  statusRateLimited: {
    en: 'Together AI is limiting the requests (high demand or too many requests): try again in a minute.',
    fr: 'Together AI limite les requêtes (forte demande ou trop de requêtes) : réessayez dans une minute.',
    de: 'Together AI begrenzt die Anfragen (hohe Nachfrage oder zu viele Anfragen): Versuche es in einer Minute erneut.',
    es: 'Together AI está limitando las solicitudes (alta demanda o demasiadas solicitudes): inténtelo dentro de un minuto.',
  },
  statusTooLarge: {
    en: 'A request of the assistant is too large for Together AI: send smaller images.',
    fr: 'Une requête de l’assistant est trop grosse pour Together AI : envoyez des images plus petites.',
    de: 'Eine Anfrage des Assistenten ist zu groß für Together AI: Sende kleinere Bilder.',
    es: 'Una solicitud del asistente es demasiado grande para Together AI: envíe imágenes más pequeñas.',
  },
  statusUnreachable: {
    en: 'Cannot reach Together AI (api.together.ai): check the internet access of Gladys.',
    fr: 'Impossible de joindre Together AI (api.together.ai) : vérifiez l’accès Internet de Gladys.',
    de: 'Together AI ist nicht erreichbar (api.together.ai): Prüfe den Internetzugang von Gladys.',
    es: 'No se puede acceder a Together AI (api.together.ai): compruebe el acceso a Internet de Gladys.',
  },
  statusApiError: {
    en: 'Together AI error: {detail}',
    fr: 'Erreur de Together AI : {detail}',
    de: 'Together-AI-Fehler: {detail}',
    es: 'Error de Together AI: {detail}',
  },
  statusInitFailed: {
    en: 'Initialization failed, check the integration logs.',
    fr: 'L’initialisation a échoué, consultez les journaux de l’intégration.',
    de: 'Die Initialisierung ist fehlgeschlagen, prüfe die Protokolle der Integration.',
    es: 'La inicialización ha fallado, consulte los registros de la integración.',
  },
  role_chat: { en: 'Chat', fr: 'Discussion', de: 'Chat', es: 'Chat' },
  role_router: { en: 'Router', fr: 'Routeur', de: 'Router', es: 'Enrutador' },
  testAnswered: {
    en: '{model} answered in {seconds} s.',
    fr: '{model} a répondu en {seconds} s.',
    de: '{model} hat in {seconds} s geantwortet.',
    es: '{model} ha respondido en {seconds} s.',
  },

  // images
  imageDone: {
    en: 'Image generated by {model} in {seconds} s.',
    fr: 'Image générée par {model} en {seconds} s.',
    de: 'Bild von {model} in {seconds} s erzeugt.',
    es: 'Imagen generada por {model} en {seconds} s.',
  },
  imagePassthrough: {
    en: 'Image models are blocked by zero data retention: turn on Prompt storage, then Passthrough models, in the privacy settings of the Together organization.',
    fr: 'Les modèles d’image sont bloqués par la rétention zéro : activez Prompt storage puis Passthrough models dans les réglages de confidentialité de l’organisation Together.',
    de: 'Bildmodelle sind durch Zero Data Retention gesperrt: Aktiviere Prompt storage und dann Passthrough models in den Datenschutzeinstellungen der Together-Organisation.',
    es: 'Los modelos de imagen están bloqueados por la retención cero: active Prompt storage y luego Passthrough models en los ajustes de privacidad de la organización de Together.',
  },
  imageSafety: {
    en: 'The safety checker of the image model refused this prompt: rephrase it.',
    fr: 'Le filtre de sécurité du modèle d’image a refusé cette demande : reformulez-la.',
    de: 'Der Sicherheitsfilter des Bildmodells hat diese Beschreibung abgelehnt: Formuliere sie um.',
    es: 'El filtro de seguridad del modelo de imagen ha rechazado esta descripción: reformúlela.',
  },
  imageTooBig: {
    en: 'The image is larger than the 300 KB the dashboard accepts: choose a smaller size or another image model.',
    fr: 'L’image dépasse les 300 Ko acceptés par le tableau de bord : choisissez un format plus petit ou un autre modèle d’image.',
    de: 'Das Bild ist größer als die 300 KB, die das Dashboard annimmt: Wähle ein kleineres Format oder ein anderes Bildmodell.',
    es: 'La imagen supera los 300 KB que acepta el panel: elija un formato más pequeño u otro modelo de imagen.',
  },
  imageEmptyPrompt: {
    en: 'Describe the image to generate.',
    fr: 'Décrivez l’image à générer.',
    de: 'Beschreibe das Bild, das erzeugt werden soll.',
    es: 'Describa la imagen que desea generar.',
  },
  imageFailed: {
    en: 'Image not generated: {detail}',
    fr: 'Image non générée : {detail}',
    de: 'Bild nicht erzeugt: {detail}',
    es: 'Imagen no generada: {detail}',
  },

  // widget
  widgetNoKey: {
    en: 'No Together AI API key yet: add it in the configuration of the integration, then choose Together AI in Settings, Artificial Intelligence.',
    fr: 'Pas encore de clé d’API Together AI : ajoutez-la dans la configuration de l’intégration, puis choisissez Together AI dans Paramètres, Intelligence artificielle.',
    de: 'Noch kein Together-AI-API-Schlüssel: Füge ihn in der Konfiguration der Integration hinzu und wähle dann Together AI unter Einstellungen, Künstliche Intelligenz.',
    es: 'Todavía no hay clave de API de Together AI: añádala en la configuración de la integración y luego elija Together AI en Ajustes, Inteligencia artificial.',
  },
  tileImagesMonth: {
    en: 'Images (month)',
    fr: 'Images du mois',
    de: 'Bilder (Monat)',
    es: 'Imágenes (mes)',
  },
  tileRequestsToday: {
    en: 'Requests today',
    fr: 'Appels du jour',
    de: 'Anfragen heute',
    es: 'Solicitudes hoy',
  },
  tileTokensToday: {
    en: 'Tokens today',
    fr: 'Jetons du jour',
    de: 'Tokens heute',
    es: 'Tokens hoy',
  },
  tileCostToday: {
    en: 'Cost today',
    fr: 'Coût du jour',
    de: 'Kosten heute',
    es: 'Coste hoy',
  },
  tileCostMonth: {
    en: 'Month cost',
    fr: 'Coût du mois',
    de: 'Monatskosten',
    es: 'Coste del mes',
  },
  chartTokensTitle: {
    en: 'Thousands of tokens per day',
    fr: 'Milliers de jetons par jour',
    de: 'Tausend Tokens pro Tag',
    es: 'Miles de tokens por día',
  },
  chartTokensSeries: { en: 'Tokens', fr: 'Jetons', de: 'Tokens', es: 'Tokens' },
  buttonConsole: {
    en: 'Together console',
    fr: 'Console Together',
    de: 'Together-Konsole',
    es: 'Consola de Together',
  },
  rowState: { en: 'Together AI', fr: 'Together AI', de: 'Together AI', es: 'Together AI' },
  stateOk: { en: 'Answering', fr: 'Répond', de: 'Antwortet', es: 'Responde' },
  stateNoKey: {
    en: 'No API key',
    fr: 'Pas de clé d’API',
    de: 'Kein API-Schlüssel',
    es: 'Sin clave de API',
  },
  stateFailing: {
    en: 'Failing since {time}',
    fr: 'En erreur depuis {time}',
    de: 'Fehler seit {time}',
    es: 'Con errores desde {time}',
  },
  rowModels: { en: 'Models', fr: 'Modèles', de: 'Modelle', es: 'Modelos' },
  rowLastRequest: {
    en: 'Last request',
    fr: 'Dernière requête',
    de: 'Letzte Anfrage',
    es: 'Última solicitud',
  },
  valueLastRequest: {
    en: '{use}, {ago}',
    fr: '{use}, {ago}',
    de: '{use}, {ago}',
    es: '{use}, {ago}',
  },
  valueLastRequestTime: {
    en: '{use}, {ago} ({seconds} s)',
    fr: '{use}, {ago} ({seconds} s)',
    de: '{use}, {ago} ({seconds} s)',
    es: '{use}, {ago} ({seconds} s)',
  },
  rowLastError: {
    en: 'Last error',
    fr: 'Dernière erreur',
    de: 'Letzter Fehler',
    es: 'Último error',
  },
  use_chat: { en: 'chat', fr: 'discussion', de: 'Chat', es: 'chat' },
  use_router: { en: 'router', fr: 'routeur', de: 'Router', es: 'enrutador' },
  use_digest: {
    en: 'weekly digest',
    fr: 'résumé hebdo',
    de: 'Wochenrückblick',
    es: 'resumen semanal',
  },
  kind_auth: {
    en: 'key refused',
    fr: 'clé refusée',
    de: 'Schlüssel abgelehnt',
    es: 'clave rechazada',
  },
  kind_model: {
    en: 'model unavailable',
    fr: 'modèle indisponible',
    de: 'Modell nicht verfügbar',
    es: 'modelo no disponible',
  },
  kind_rate_limit: {
    en: 'rate limit',
    fr: 'limite de requêtes',
    de: 'Anfragelimit',
    es: 'límite de solicitudes',
  },
  kind_too_large: {
    en: 'request too large',
    fr: 'requête trop grosse',
    de: 'Anfrage zu groß',
    es: 'solicitud muy grande',
  },
  kind_request: {
    en: 'request refused',
    fr: 'requête refusée',
    de: 'Anfrage abgelehnt',
    es: 'solicitud rechazada',
  },
  kind_server: {
    en: 'Together AI error',
    fr: 'erreur de Together AI',
    de: 'Together-AI-Fehler',
    es: 'error de Together AI',
  },
  kind_billing: {
    en: 'balance empty',
    fr: 'solde épuisé',
    de: 'Guthaben leer',
    es: 'saldo agotado',
  },
  kind_access: {
    en: 'model refused',
    fr: 'modèle refusé',
    de: 'Modell verweigert',
    es: 'modelo rechazado',
  },

  // image widget
  imageWidgetEmpty: {
    en: 'No image yet: tap Generate, or use the “Together AI: generate an image” action in a scene.',
    fr: 'Pas encore d’image : touchez Générer, ou utilisez l’action « Together AI : générer une image » dans une scène.',
    de: 'Noch kein Bild: Tippe auf Erzeugen oder nutze die Aktion „Together AI: ein Bild erzeugen“ in einer Szene.',
    es: 'Todavía no hay imagen: toque Generar o use la acción «Together AI: generar una imagen» en una escena.',
  },
  imageAlt: {
    en: 'Image generated by AI: {prompt}',
    fr: 'Image générée par IA : {prompt}',
    de: 'Von KI erzeugtes Bild: {prompt}',
    es: 'Imagen generada por IA: {prompt}',
  },
  rowImageModel: {
    en: 'Model',
    fr: 'Modèle',
    de: 'Modell',
    es: 'Modelo',
  },
  rowGenerated: { en: 'Generated', fr: 'Générée', de: 'Erzeugt', es: 'Generada' },
  buttonGenerate: { en: 'Generate', fr: 'Générer', de: 'Erzeugen', es: 'Generar' },
  fieldPrompt: {
    en: 'Describe the image',
    fr: 'Décrivez l’image',
    de: 'Beschreibe das Bild',
    es: 'Describa la imagen',
  },
  fieldSize: { en: 'Format', fr: 'Format', de: 'Format', es: 'Formato' },
  size_landscape: { en: 'Landscape', fr: 'Paysage', de: 'Querformat', es: 'Horizontal' },
  size_square: { en: 'Square', fr: 'Carré', de: 'Quadratisch', es: 'Cuadrado' },
  size_portrait: { en: 'Portrait', fr: 'Portrait', de: 'Hochformat', es: 'Vertical' },
  kind_unreachable: {
    en: 'unreachable',
    fr: 'injoignable',
    de: 'nicht erreichbar',
    es: 'inaccesible',
  },
  kind_timeout: { en: 'too slow', fr: 'trop lent', de: 'zu langsam', es: 'demasiado lento' },

  // durations
  never: { en: 'Never', fr: 'Jamais', de: 'Nie', es: 'Nunca' },
  justNow: { en: 'just now', fr: 'à l’instant', de: 'gerade eben', es: 'ahora mismo' },
  minutesAgo: {
    en: '{n} min ago',
    fr: 'il y a {n} min',
    de: 'vor {n} Min.',
    es: 'hace {n} min',
  },
  hoursAgo: { en: '{n} h ago', fr: 'il y a {n} h', de: 'vor {n} Std.', es: 'hace {n} h' },
  daysAgo: {
    en: '{n} days ago',
    fr: 'il y a {n} jours',
    de: 'vor {n} Tagen',
    es: 'hace {n} días',
  },
};

/**
 * @description Whether a value is a language of the integration.
 * @param {unknown} value - The value.
 * @returns {boolean} True for en, fr, de, es.
 */
function isLanguage(value) {
  return LANGUAGES.includes(value);
}

/**
 * @description A text in a language, with its values.
 * @param {string} key - A TEXTS key.
 * @param {string} language - The language (English when unknown).
 * @param {object} [values] - The values of the `{placeholders}`.
 * @returns {string} The text, the key itself when unknown.
 */
function t(key, language, values = {}) {
  const entry = TEXTS[key];
  if (!entry) {
    return key;
  }
  const template = entry[isLanguage(language) ? language : 'en'] ?? entry.en;
  return template.replace(/\{(\w+)\}/g, (whole, name) =>
    values[name] === undefined || values[name] === null ? '' : String(values[name]),
  );
}

/**
 * @description A text in the four languages.
 * @param {string|Function} key - A TEXTS key, or `(language) => text`.
 * @param {object|Function} [values] - The values, or `(language) => values`.
 * @returns {object} `{ en, fr, de, es }`.
 */
function all(key, values = {}) {
  return Object.fromEntries(
    LANGUAGES.map((language) => [
      language,
      typeof key === 'function'
        ? key(language)
        : t(key, language, typeof values === 'function' ? values(language) : values),
    ]),
  );
}

/**
 * @description How long ago an instant was: "just now", "12 min ago", "3 h ago".
 * @param {number} at - The instant, in ms (0: never).
 * @param {number} now - Now, in ms.
 * @param {string} language - The language.
 * @returns {string} The text.
 */
function ago(at, now, language) {
  if (!at) {
    return t('never', language);
  }
  const minutes = Math.floor((now - at) / 60000);
  if (minutes < 1) {
    return t('justNow', language);
  }
  if (minutes < 60) {
    return t('minutesAgo', language, { n: minutes });
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 48) {
    return t('hoursAgo', language, { n: hours });
  }
  return t('daysAgo', language, { n: Math.floor(hours / 24) });
}

/**
 * @description A number in the format of a language.
 * @param {number} value - The number.
 * @param {string} language - The language.
 * @param {number} [decimals] - The decimals at most.
 * @returns {string} "12,5" in French.
 */
function formatNumber(value, language, decimals = 1) {
  if (!Number.isFinite(value)) {
    return '–';
  }
  return new Intl.NumberFormat(isLanguage(language) ? language : 'en', {
    maximumFractionDigits: decimals,
  }).format(value);
}

export { LANGUAGES, TEXTS, isLanguage, t, all, ago, formatNumber };
