# Gladys Together AI

[English](README.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · **Español**

[![Licencia: Apache-2.0](https://img.shields.io/badge/licencia-Apache--2.0-blue.svg)](LICENSE)
[![Última versión](https://img.shields.io/github/v/release/William-De71/gladys-together-ai?sort=semver)](https://github.com/William-De71/gladys-together-ai/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-together-ai/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-together-ai/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Together AI para Gladys Assistant](cover.jpg)

Integración externa de [Gladys Assistant](https://gladysassistant.com) que hace funcionar el asistente de Gladys con **Together AI**: modelos abiertos (GLM, DeepSeek, Kimi, Qwen, Nemotron…) servidos en la infraestructura de Together, facturados por token en dólares. Una vez elegida en Ajustes → Inteligencia artificial, el modelo elegido responde al chat, controla sus dispositivos, crea escenas, responde a la acción de escena «preguntar a la IA» y redacta el resumen semanal — con o sin cuenta de Gladys Plus. Una acción de escena también dibuja imágenes (FLUX.2…) para el panel.

Documentación de usuario: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Sin relación con Together AI. **Aún no probada con una clave real**: las respuestas sin clave y con una clave errónea (401 en `/v1` y `/v2`) se capturaron de la API real el 5 de diciembre de 2026, el resto sigue la documentación oficial y su especificación OpenAPI; las pruebas se ejecutan contra una API falsa construida a partir de ellas. Sus comentarios son bienvenidos.

## Funciones

- **Proveedor de IA** (`type: "ai"`, Gladys 5.3+): cada solicitud de IA de Gladys va a los modelos serverless de Together AI — el chat con sus llamadas a herramientas, el enrutador de intenciones, la acción de escena «preguntar a la IA», el resumen semanal.
- **Dos modelos**: un modelo de chat (GLM-5.3 Flash por defecto) y un modelo de enrutador (Qwen3.5 9B), entre GLM-5.3 Flash, DeepSeek V4.1 Flash, Nemotron 3.5 Super VL, MiniMax M3.1 Flash, GLM-5.3, Kimi K3.1 Pro, Qwen3.5 9B o cualquier otro identificador de modelo de chat serverless (por ejemplo `openai/gpt-oss-120b`).
- **Razonamiento** del modelo del chat (desactivado, bajo, medio, alto): `reasoning: { enabled }` para los modelos híbridos, `reasoning_effort` para GPT-OSS; siempre desactivado para el enrutador (la mayoría de los modelos razonan por defecto en Together). El razonamiento de una llamada a herramienta vuelve con el turno siguiente, en el campo del que vino.
- **Generación de imágenes**: una acción de escena y un botón de widget dibujan una imagen (FLUX.2 [dev], [pro], [flex], Juggernaut Lightning o cualquier identificador de modelo de imagen) en tres formatos, mostrada en un widget.
- **Coste estimado en dólares**: cada respuesta se valora con el catálogo de Together (entrada, entrada en caché, salida) o los precios de la documentación para los modelos propuestos, cada imagen con su estimación del catálogo, por día y por mes.
- **Disparadores de escena**: el asistente falla (clave rechazada, saldo agotado, modelo rechazado, límite de solicitudes, solicitud demasiado grande, modelo no disponible, API inaccesible) y vuelve a responder — una vez por fallo.
- **Dos widgets**: el consumo (solicitudes, tokens, coste estimado, imágenes, tokens por día durante 30 días, último error) y la última imagen con un botón Generar.
- Botón **Probar la conexión**; la pantalla de configuración indica si Together acepta la clave y si ambos modelos son modelos de chat serverless, sin gastar nada, y avisa de un modelo obsoleto o sin llamadas a funciones.
- Inglés, francés, alemán y español.

## Funcionamiento

![Arquitectura: Gladys habla con el contenedor de la integración, que habla con Together AI por HTTPS (ilustración)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "solicitud de IA (formato OpenAI), acción de escena, widget por WebSocket" --> I[contenedor gladys-together-ai]
  I -- "completion, imagen, eventos de escena, widgets" --> G
  I -- "HTTPS /v1/chat/completions" --> T[Together AI api.together.ai]
  I -- "HTTPS /v1/images/generations" --> T
  I -- "HTTPS /v2/supported-models (clave, precios)" --> T
  T -- "ejecuta modelos abiertos" --> M[GLM, DeepSeek, Kimi, Qwen…]
  T -- "passthrough (modelos de imagen)" --> P[Black Forest Labs, RunDiffusion]
```

Todo el bucle agéntico (prompts, herramientas, historial, redimensionado de imágenes) se queda en Gladys; la integración elige el modelo y prepara cada solicitud y su respuesta:

```mermaid
sequenceDiagram
  participant U as Usuario
  participant G as Gladys
  participant I as Integración
  participant T as Together AI
  U->>G: «Enciende el salón»
  G->>I: solicitud del enrutador (purpose intent-classification)
  I->>T: Qwen/Qwen3.5-9B, razonamiento desactivado
  T-->>I: «devices»
  I-->>G: completion
  G->>I: solicitud de chat con las herramientas de los dispositivos, tool_choice required
  I->>T: zai-org/GLM-5.3-Flash, razonamiento desactivado
  T-->>I: llamada a herramienta device_set_value
  I-->>G: completion con tool_calls
  G->>G: ejecuta la herramienta, añade el resultado
  G->>I: solicitud de chat con el resultado de la herramienta
  I->>T: mismo modelo, historial (razonamiento de la llamada devuelto)
  T-->>I: «El salón está encendido.» + usage
  I-->>G: completion (usage valorado en dólares)
  G->>U: «El salón está encendido.»
```

Lo que gestiona la integración: llamadas a herramientas y resultados siempre emparejados (los identificadores que Gladys escribe para las llamadas que no lo tienen, como `unknown`, reciben uno estable; una llamada sola recibe un resultado de reemplazo), los parámetros de razonamiento que admite cada modelo (un modelo que los rechaza ya no los recibe), el razonamiento que Together devuelve en `reasoning` o `reasoning_content`, guardado en memoria y nunca transmitido a Gladys, y los límites que Gladys impone a una completion. Un 429, 503 o 529 se reintenta mientras el tiempo de espera del núcleo lo permita (18 s para el enrutador, 110 s para el chat); una espera larga, un saldo agotado o una solicitud demasiado grande falla al instante con su motivo. Una solicitud de imagen nunca se reintenta (podría facturarse dos veces).

### Transporte

`transports: ["cloud"]`: cada solicitud va a `api.together.ai` por HTTPS. **Together ve cada mensaje del chat, el historial, la definición y los resultados de las herramientas (el estado de los dispositivos que lee el asistente), las imágenes del chat y las descripciones de imágenes**, y las respuestas controlan sus dispositivos y escenas. Las organizaciones nuevas tienen retención cero (ninguna solicitud guardada, ningún entrenamiento). Los modelos de imagen son modelos «passthrough» que ejecutan sus autores: exigen Prompt storage y Passthrough models activados en la organización, lo que pone fin a la retención cero. Gladys nunca recurre a Gladys Plus cuando Together falla: el chat dice qué ocurre. `/data` guarda los contadores del widget y la última imagen.

## Modelos

| Opción                | Identificador                          | Uso                                                      | Razonamiento   |
| --------------------- | -------------------------------------- | -------------------------------------------------------- | -------------- |
| GLM-5.3 Flash         | `zai-org/GLM-5.3-Flash`                | Chat (por defecto), sin imágenes (0,15 $ / 0,50 $ por M) | sí / no        |
| DeepSeek V4.1 Flash   | `deepseek-ai/DeepSeek-V4.1-Flash-1017` | Chat, sin imágenes (0,30 $ / 1,20 $, caché 0,006 $)      | sí / no        |
| Nemotron 3.5 Super VL | `nvidia/NVIDIA-Nemotron-3.5-Super-VL`  | Chat o enrutador, lee imágenes (0,15 $ / 0,50 $)         | ninguno        |
| MiniMax M3.1 Flash    | `MiniMaxAI/MiniMax-M3.1-Flash`         | Chat, sin imágenes (0,15 $ / 0,60 $)                     | sí / no        |
| GLM-5.3               | `zai-org/GLM-5.3`                      | Chat, sin imágenes, más potente (1,40 $ / 4,40 $)        | sí / no        |
| Kimi K3.1 Pro         | `moonshotai/Kimi-K3.1-Pro`             | Chat, lee imágenes, el más capaz (2 $ / 10 $)            | sí / no        |
| Qwen3.5 9B            | `Qwen/Qwen3.5-9B`                      | Enrutador (por defecto), lee imágenes (0,17 $ / 0,25 $)  | sí / no        |
| Otro modelo           | su identificador                       | Cualquier modelo de chat serverless con herramientas     | según catálogo |

Precios por millón de tokens de entrada / salida según la documentación del 5 de diciembre de 2026; la integración lee el catálogo de la clave (`/v2/supported-models`) cada 12 horas para los precios, las imágenes, las llamadas a funciones y el estado de cada modelo. Los modelos de chat «passthrough» (Qwen3.6 Plus a Qwen4 Max) se excluyen: exigen streaming y la retención cero los bloquea.

| Modelo de imagen     | Identificador                            | Precio estimado de una imagen    |
| -------------------- | ---------------------------------------- | -------------------------------- |
| FLUX.2 [dev]         | `black-forest-labs/FLUX.2-dev`           | unos 0,015 $ (por defecto)       |
| FLUX.2 [pro]         | `black-forest-labs/FLUX.2-pro`           | unos 0,03 $                      |
| FLUX.2 [flex]        | `black-forest-labs/FLUX.2-flex`          | unos 0,03 $ (texto en la imagen) |
| Juggernaut Lightning | `Rundiffusion/Juggernaut-Lightning-Flux` | unos 0,002 $                     |

Formatos: horizontal 768 × 512, cuadrado 640 × 640, vertical 512 × 768 (el panel admite imágenes de 300 KB como máximo).

## Escenas y widgets

![Los dos widgets: consumo del día y del mes, tokens por día, modelos, último error; la última imagen con su descripción y el botón Generar (ilustración generada, no una captura de pantalla)](docs/assets/widgets.es.png)

- **Acción «Together AI: generar una imagen»**: campos `prompt` (obligatorio) y `size` (`landscape`, `square`, `portrait`); salida `model`. La imagen va al widget «Imagen IA».
- **Disparador «Together AI: el asistente falla»**: variables `kind` (`auth`, `billing`, `access`, `rate_limit`, `too_large`, `model`, `unreachable`, `timeout`, `server`), `message`, `use`, `model`; filtro por tipo. Una solicitud rechazada (HTTP 400, un modelo que no lee imágenes) y una imagen fallida no disparan nada.
- **Disparador «Together AI: el asistente vuelve a responder»**: variable `down_minutes`.
- **Widget «Consumo Together AI»**: contado por la integración a partir del `usage` de cada respuesta y los precios de Together; las solicitudes hechas fuera de Gladys con la misma clave no se incluyen, y la factura de Together sigue siendo la referencia.
- **Widget «Imagen IA»**: la última imagen, su descripción, su modelo y su hora, y un botón **Generar** con un formulario (descripción, formato).

Ejemplos:

- _Cuando el asistente falla_ (tipo `billing`) → enviar un mensaje de Telegram al administrador: «el saldo de Together AI está agotado, añada créditos».
- _Cuando el asistente vuelve a responder_ → enviar «el asistente ha vuelto tras `{{down_minutes}}` minutos».
- _El 21 de diciembre a las 8:00_ → generar «a watercolor of a snowy village at dawn» para la tableta de la entrada.

## Requisitos

- Gladys Assistant **5.3.0** o posterior (proveedores de IA); las instancias más antiguas no pueden instalar la integración.
- Una cuenta de Together AI con créditos prepago (primera compra de 15 $ como mínimo, sin prueba gratuita) y una clave de API de un proyecto (Settings → API keys).

### Precio y límites

- **Prepago**: los créditos no caducan; a 0 $ la API responde 402 hasta que añada créditos (la recarga automática es opcional). Un turno de chat hace al menos dos solicitudes (enrutador y luego chat), más cuando se llaman herramientas.
- **Sin cuota fija**: Together puede limitar las solicitudes cuando la demanda es alta (429 o 503), reintentadas dentro del tiempo que concede el núcleo.
- Los modelos de imagen los facturan sus autores por imagen a través de Together, como estimación.

## Instalación

- **Desde la tienda**: Integraciones → Together AI → Instalar.
- **Desde la URL del repositorio**: Integraciones → integración externa → `https://github.com/William-De71/gladys-together-ai`.
- **Modo desarrollador**: ejecute `npm start` con las variables que proporciona Gladys (vea Desarrollo).

## Configuración

| Campo o botón                 | Por defecto   | Significado                                                                 |
| ----------------------------- | ------------- | --------------------------------------------------------------------------- |
| Clave de API                  | —             | Obligatoria, secreta: nunca se vuelve a mostrar ni se registra              |
| Modelo del chat               | GLM-5.3 Flash | Chat, creación de escenas, resumen semanal                                  |
| Modelo del enrutador          | Qwen3.5 9B    | Clasifica cada mensaje antes de la respuesta, en menos de 20 s              |
| Identificador del otro modelo | —             | Se usa cuando un modelo está en «Otro modelo»                               |
| Razonamiento                  | desactivado   | Del modelo del chat; el enrutador siempre tiene el razonamiento desactivado |
| Longitud máxima               | 8192 tokens   | Razonamiento incluido; solo se facturan los tokens escritos                 |
| Modelo de imagen              | FLUX.2 [dev]  | De la acción de escena y del botón del widget                               |
| Otro modelo de imagen         | —             | Se usa cuando el modelo de imagen está en «Otro modelo de imagen»           |
| Probar la conexión            | —             | Una respuesta corta de cada modelo, con su tiempo                           |

## Uso

1. En Gladys (Integraciones → Together AI → Configuración): pegue la clave de API, elija los modelos; pulse **Probar la conexión**.
2. Ajustes → **Inteligencia artificial**: elija **Together AI** como proveedor.
3. Hable con Gladys en el chat; añada los widgets a un panel; use la acción y los disparadores en sus escenas.

## Desarrollo

```bash
npm install
npm test                       # node --test, un Together AI falso en 127.0.0.1, nunca la red
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg a partir de docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<idioma>.png
```

En local, el SDK lee `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` y `GLADYS_INTEGRATION_SELECTOR` (proporcionadas por Gladys en modo desarrollador), y la integración lee `TZ`. `DEBUG=gladys-integration-sdk` muestra los registros del SDK.

Las pruebas cubren el cliente HTTP (errores, reintentos, plazos, páginas del catálogo), el catálogo y sus precios, la conversión en ambos sentidos (`validateAiCompletion` del SDK, emparejamiento, razonamiento devuelto), el gestor de chat (modelos por uso, razonamiento, parámetro rechazado, coste), la generación de imágenes (formatos, rechazo passthrough, tamaño máximo, archivo conservado), los disparadores, los contadores, los widgets (`validateWidgetContent`, `validateWidgetImage`), el manifiesto, los cuatro idiomas, el script de release y la integración completa contra el Gladys falso del SDK. `test/structure.test.js` congela cada clave que guardan los usuarios.

## Proceso de release

![Pipeline de release (ilustración)](docs/assets/release-pipeline.svg)

Cada fusión en `main` lanza la CI y luego calcula la versión a partir de los [Conventional Commits](https://www.conventionalcommits.org/) desde la última etiqueta: `feat` → menor, `fix` / `perf` → parche, `!` o `BREAKING CHANGE` → mayor (una menor por debajo de 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` solos no publican nada. Se genera la sección del changelog, se sube la etiqueta, se construye la imagen multiarquitectura, luego `main` recibe el commit de release, se crea la GitHub Release y un último job comprueba la imagen pública, el validador de la tienda y el topic.

- El título de la pull request se convierte en el commit fusionado y luego en la línea del changelog: escríbalo en inglés, para el usuario (`pr-title.yml` lo comprueba). No edite nunca `CHANGELOG.md` a mano.
- 1.0.0 es una decisión: Actions → Release → Run workflow con `release-as: 1.0.0`. `dry-run` muestra la versión y las notas sin publicar.
- **Rama protegida**: los rulesets exigen una pull request en `main` y bloquean las etiquetas `v*`; solo pasan el mantenedor y las deploy keys. La release sube con la deploy key del entorno `release` (secreto `RELEASE_DEPLOY_KEY`, solo `main`): una ejecución desde otra rama nunca la obtiene. `build.yml` y `github-release.yml` no arrancan con una etiqueta: la release los llama, o lánzelos a mano (Actions → Run workflow, con `version` para la imagen) para terminar una release.
- Tras la primera release, haga público el paquete `ghcr.io` (Package settings → Change visibility), o Gladys no podrá descargarlo.

## Solución de problemas

Vea [docs/es.md](docs/es.md#solución-de-problemas). Informe de los problemas con las versiones de Gladys y de la integración, los modelos elegidos y el mensaje de **Probar la conexión**. No pegue nunca su clave de API.

## Contribuir

Las issues y pull requests son bienvenidas, sobre todo de personas con una clave de Together AI: una solicitud que falla (sin la clave) ayuda mucho. Ejecute `npm run format:check && npm run lint && npm test` antes de abrir una pull request, y mantenga sin cambios cada clave guardada (vea [CLAUDE.md](CLAUDE.md)).

## Seguridad

Vea [SECURITY.md](SECURITY.md): informe de las vulnerabilidades en privado. La clave de API es un campo `secret`: nunca se registra, nunca se escribe en `/data`, solo se envía a `api.together.ai` por HTTPS.

## Capturas pendientes

Las imágenes de arriba son ilustraciones, no capturas. Las capturas reales irán en `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (la configuración con su estado), `ai-settings.png` (Together AI elegida en Ajustes → Inteligencia artificial), `chat.png` (un chat que enciende un dispositivo), `widgets.png` (los dos widgets en un panel, con una imagen generada real).

## Licencia

[Licencia Apache 2.0](LICENSE) — vea también [NOTICE](NOTICE). Together AI es una marca de Together Computer, Inc.; los nombres de los modelos pertenecen a sus propietarios. Este proyecto no está afiliado a Together AI ni cuenta con su respaldo o patrocinio. Gracias a la documentación y al SDK de Gladys, y a la documentación de Together AI.
