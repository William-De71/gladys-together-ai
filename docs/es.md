# Together AI

## Presentación

Esta integración hace funcionar el asistente de Gladys con **Together AI**, una nube que ofrece modelos abiertos (GLM, DeepSeek, Kimi, Qwen, Nemotron…) en sus propios servidores de Norteamérica, facturados por token en dólares. Una vez elegida en **Ajustes → Inteligencia artificial**, cada solicitud de IA de Gladys va a Together AI: el chat y los dispositivos que controla, las escenas que crea, la acción de escena «preguntar a la IA» y el resumen semanal. Funciona con o sin cuenta de Gladys Plus.

También añade una acción de escena que **dibuja una imagen** (FLUX.2…) mostrada en el panel, dos disparadores de escena (el asistente falla, el asistente vuelve a responder) y dos widgets: el consumo con un **coste estimado en dólares**, y la última imagen.

Sin relación con Together AI. Aún no probada con una clave real: sus comentarios son bienvenidos.

## Requisitos

- Gladys Assistant 5.3.0 o posterior.
- Una cuenta de **Together AI** en [api.together.ai](https://api.together.ai) con **créditos prepago**: no hay prueba gratuita, la primera compra es de 15 $ como mínimo (las siguientes, 5 $), y los créditos no caducan. Cuando el saldo llega a 0 $, la API se detiene hasta que añada créditos; la recarga automática es opcional.
- Una **clave de API**: Settings → **API keys** de su proyecto. Cópiela: solo se queda en Gladys.
- **Precio**: por token, distinto para cada modelo (por ejemplo GLM-5.3 Flash: 0,15 $ por millón de tokens de entrada y 0,50 $ por millón de salida; Kimi K3.1 Pro: 2 $ y 10 $, precios de diciembre de 2026). Un mensaje del chat hace al menos dos solicitudes (enrutador y luego chat). Una imagen cuesta entre unos 0,002 $ y 0,03 $ según el modelo. La factura de Together sigue siendo la referencia.
- **Límites**: no hay cuota fija; Together puede ralentizar las solicitudes cuando la demanda es alta (HTTP 429 o 503).
- Lo que sale de su casa: cada mensaje del chat, el historial, las herramientas que ofrece Gladys y sus resultados (el estado de los dispositivos que lee el asistente) y las imágenes del chat van a Together AI por HTTPS. Las organizaciones nuevas tienen **retención cero**: Together no conserva ninguna solicitud ni entrena ningún modelo con ellas (el entrenamiento es una opción aparte, desactivada por defecto). Las respuestas controlan sus dispositivos y crean escenas.

## Configuración

| Campo o botón                             | Por defecto   | Función                                                                           |
| ----------------------------------------- | ------------- | --------------------------------------------------------------------------------- |
| Clave de API                              | —             | Obligatoria. Nunca se vuelve a mostrar ni se registra                             |
| Modelo del chat                           | GLM-5.3 Flash | Responde al chat, crea las escenas, redacta el resumen semanal                    |
| Modelo del enrutador                      | Qwen3.5 9B    | Clasifica cada mensaje antes de la respuesta y debe contestar en menos de 20 s    |
| Identificador del otro modelo             | —             | Solo para «Otro modelo»: el identificador exacto de un modelo de chat serverless  |
| Razonamiento del modelo del chat          | Desactivado   | El razonamiento da mejores escenas, respuestas más lentas y más tokens            |
| Longitud máxima de una respuesta (tokens) | 8192          | Un límite, razonamiento incluido: solo se facturan los tokens escritos            |
| Modelo de imagen                          | FLUX.2 [dev]  | El modelo de la acción «generar una imagen» y del botón del widget                |
| Identificador del otro modelo de imagen   | —             | Solo para «Otro modelo de imagen»: el identificador exacto de un modelo de imagen |
| Probar la conexión                        | —             | Una respuesta corta de cada modelo con su tiempo                                  |

El estado de la pantalla Configuración indica si Together AI acepta la clave y si ambos modelos son modelos de chat serverless, sin gastar nada.

## Uso

1. Integraciones → **Together AI** → Configuración: pegue la clave de API, mantenga los modelos por defecto y pulse **Probar la conexión**.
2. Ajustes → **Inteligencia artificial**: elija **Together AI**.
3. Hable con Gladys en el chat: «enciende el salón», «¿qué temperatura hace en el dormitorio?», «crea una escena que cierre las persianas al atardecer».

### Elegir los modelos

- **GLM-5.3 Flash** (chat por defecto): el modelo que Together recomienda para las llamadas a funciones, barato (0,15 $ / 0,50 $ por millón de tokens); no lee imágenes.
- **DeepSeek V4.1 Flash**, **MiniMax M3.1 Flash** y **GLM-5.3**: otros modelos capaces con herramientas, sin imágenes; GLM-5.3 es el más potente de los tres, y cuesta más.
- **Nemotron 3.5 Super VL** y **Kimi K3.1 Pro**: **leen las imágenes** del chat; Kimi K3.1 Pro es el modelo más capaz de la lista y el más caro (2 $ / 10 $).
- **Qwen3.5 9B** (enrutador por defecto): pequeño, rápido y barato, lee imágenes.
- **Otro modelo**: cualquier identificador de los [modelos de chat serverless](https://docs.together.ai/docs/serverless/models) que admita llamadas a funciones, por ejemplo `openai/gpt-oss-120b`. Ningún modelo «passthrough» (los modelos Qwen3.6 a Qwen4): se ejecutan en su autor, exigen streaming y la retención cero los bloquea. Un modelo de imagen o de audio se rechaza al instante.

En Together, la mayoría de los modelos razonan **por defecto**: la integración siempre envía «razonamiento desactivado» al enrutador, y el nivel de la configuración al modelo del chat (los modelos híbridos solo conocen desactivado y activado; GPT-OSS usa el nivel). Si un modelo rechaza el parámetro, la integración lo envía sin él a partir de entonces. El razonamiento de una respuesta se guarda en memoria y se devuelve con el turno siguiente de una llamada a herramienta, como pide la documentación de Together; nunca llega a Gladys.

### Generación de imágenes

La acción de escena **«Together AI: generar una imagen»** dibuja una imagen a partir de una descripción (en inglés para obtener mejores resultados, se admiten variables de escena) en formato horizontal, cuadrado o vertical, y la muestra en el widget **Imagen IA**; el widget también tiene un botón **Generar** con el mismo formulario. Ideas: una imagen de temporada en la pantalla de la entrada cada mes, una imagen para un cumpleaños, una imagen hecha a partir de una variable de escena.

Todos los modelos de imagen de Together se ejecutan en su autor (Black Forest Labs, RunDiffusion): Together los bloquea mientras su organización mantenga la retención cero, su ajuste por defecto. Para usarlos, un administrador de la organización activa **Prompt storage** y luego **Passthrough models** en los ajustes de privacidad de la organización. Together conservará entonces las solicitudes y respuestas de la organización, incluidas las del chat. La integración lo indica si una imagen se rechaza por ese motivo.

### Widgets del panel

El widget **Consumo Together AI** muestra las solicitudes, tokens y coste estimado del día, el coste estimado y las imágenes del mes, los tokens por día durante 30 días, si Together responde, los modelos, la última solicitud y el último error, y un enlace a la página de facturación. La integración **estima** el coste con los precios de Together (el catálogo de los modelos, leído cada 12 horas, o los precios de la documentación): la factura sigue siendo la referencia, y las solicitudes hechas fuera de Gladys con la misma clave no se incluyen.

El widget **Imagen IA** muestra la última imagen, su descripción, su modelo y su hora, y el botón **Generar**.

![Los dos widgets: consumo del día y del mes, tokens por día, modelos, último error; la última imagen con su descripción y el botón Generar (ilustración generada, no una captura de pantalla)](https://raw.githubusercontent.com/William-De71/gladys-together-ai/main/docs/assets/widgets.es.png)

### Escenas

- **Acción «Together AI: generar una imagen»**: descripción y formato; salida: el modelo de imagen.
- **Disparador «Together AI: el asistente falla»**: una vez por fallo (clave rechazada, saldo agotado, modelo rechazado, límite de solicitudes, solicitud demasiado grande, modelo no disponible, API inaccesible, demasiado lento, error de Together AI), con el tipo, el mensaje, la solicitud y el modelo.
- **Disparador «Together AI: el asistente vuelve a responder»**: la primera respuesta tras un fallo, con los minutos de fallo.

Ejemplos: cuando el asistente falla porque el saldo está agotado, enviar un mensaje de Telegram al administrador; cuando vuelve a responder, decirle cuántos minutos duró el fallo; el 21 de diciembre, generar «a watercolor of a snowy village at dawn» para la tableta de la entrada.

## Solución de problemas

- **«Together AI ha rechazado la clave de API»**: la clave es errónea o se ha eliminado.
- **«El saldo de Together AI está agotado»**: añada créditos en los ajustes de facturación de la organización (o active la recarga automática).
- **«Together AI rechaza … para esta cuenta»**: el modelo exige otro plan o una tarjeta registrada, o es un modelo passthrough bloqueado por la retención cero.
- **«Together AI está limitando las solicitudes»**: espere un minuto; Together ralentiza cuando la demanda es alta.
- **«… no es un modelo serverless de Together AI»**: el identificador es erróneo o el modelo se ha retirado.
- **«Los modelos de imagen están bloqueados por la retención cero»**: vea Generación de imágenes arriba.
- **«cannot read images»**: elija Nemotron 3.5 Super VL o Kimi K3.1 Pro como modelo del chat.
- **«The answer was cut at max_tokens»**: aumente la longitud máxima de una respuesta.
- Registros: Ajustes → Sistema, los registros de la integración. No comparta nunca su clave de API.
