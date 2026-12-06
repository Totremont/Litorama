# Backend and support processes

Litorama is the client of a larger system. In the original project, a set of **support processes** gathers information from external sources (municipal websites, news sites, utility companies, open data, image recognition models) and turns it into the records this app displays. Those processes are private and are not part of this repository.

The app does not depend on where the information comes from: it only reads the resulting records from Appwrite. Anyone continuing the development must implement their own support processes, using whatever sources they prefer, as long as they produce data in the formats described here.

The rest of the English documentation is at the end of this file: [English version](#english).

---

<a id="espanol"></a>

## Español

Litorama es el cliente de un sistema más grande. En el proyecto original, un conjunto de **procesos de soporte** obtiene información de fuentes externas (sitios municipales, sitios de noticias, empresas de servicios, datos abiertos, modelos de reconocimiento de imágenes) y la convierte en los registros que muestra esta app. Esos procesos son privados y no forman parte de este repositorio.

A la app no le importa de dónde viene la información: solo lee los registros resultantes desde Appwrite. Quien quiera continuar el desarrollo debe implementar sus propios procesos de soporte, con las fuentes que prefiera, siempre que produzcan datos en los formatos que se describen acá. Las definiciones de TypeScript están en `utils/types/database.ts` y `utils/types/shared-types.ts`.

### Proyecto de Appwrite

La app espera un proyecto de Appwrite con:

- Una base de datos (`EXPO_PUBLIC_APPWRITE_DATABASE_ID`) con las tablas listadas abajo. Los IDs de las tablas están fijos en `utils/appwrite.ts`.
- Un bucket de almacenamiento para las fotos de los usuarios (`EXPO_PUBLIC_APPWRITE_STORAGE_BUCKET_ID`).
- Una función para el asistente de reciclaje (`EXPO_PUBLIC_APPWRITE_ASSISTANT_FUNCTION_ID`).
- OAuth de Google y sesiones anónimas habilitados, y un proveedor FCM en Messaging para las notificaciones push.

Las coordenadas usan el formato de punto de Appwrite, `[longitud, latitud]`. Las fechas son milisegundos epoch. Los polígonos son arreglos de anillos.

### Tablas

| Tabla | Tipo | Escrita por | Contenido |
| --- | --- | --- | --- |
| `citynew` | `CityNew` | Proceso de noticias | Noticias locales: título, resumen, imagen, enlace, ciudad y categorías. |
| `citynewevent` | `CityNewEvent` | Proceso de noticias | Eventos extraídos de una noticia: fechas, lugares y direcciones, vinculados a su `citynew`. |
| `poweroutage` | `PowerOutage` | Proceso de cortes | Cortes de luz programados con su rango horario, direcciones afectadas y, cuando se puede calcular, un polígono y un centro. |
| `ecopunto` | `EcoPunto` | Proceso de datos de referencia | Puntos de reciclaje con ubicación, horario y materiales aceptados. |
| `zone` | `Zone` | Proceso de datos de referencia | Zonas de recolección de residuos con su polígono, horario y tipos de recolección. |
| `product` | `Product` | Proceso de datos de referencia | Catálogo de productos que usa el asistente; el `$id` coincide con una clave de `ProductId`. Su relación `recyclingProcess` contiene los pasos de reciclaje de su categoría. |
| `fact` | `Fact` | Proceso de datos de referencia | Consejos breves de reciclaje por categoría. |
| `userphoto` | `UserPhoto` | Proceso del asistente | Fotos analizadas; la app las lista y las elimina. |
| `prediction` | `Prediction` | Proceso del asistente | Productos detectados en una foto, con bounding boxes en píxeles de la imagen almacenada. |
| `usernew` | `UserNew` | App | Noticias guardadas por un usuario. |
| `userdata` | `UserData` | App, leída por los procesos | Preferencias, suscripciones, última ubicación conocida, push target y productos descubiertos. |

Los permisos de las filas deben permitir que cada usuario lea los datos compartidos y lea/escriba solo sus propias filas de `userdata`, `usernew` y `userphoto`.

### Procesos de soporte a implementar

La división que sigue es solo una sugerencia; lo que importa son los datos resultantes.

#### Procesos de datos

Mantienen actualizadas `citynew`, `citynewevent`, `poweroutage`, `ecopunto`, `zone`, `product` y `fact`. Las fuentes, la periodicidad, el parseo y la geocodificación quedan a criterio de cada implementación. La app filtra por su cuenta las noticias y los cortes por fecha y ciudad, así que los procesos solo necesitan mantener los registros correctos y eliminar los que ya no aplican.

#### Proceso del asistente

Una Appwrite Function que `analyzeImage` (`services/assistant-service.ts`) llama de forma sincrónica:

- **Request** (`AssistantRequest`): la imagen en base64 junto con su título, tamaño, extensión y tipo MIME. La app reduce las fotos a 2048 px como máximo antes de enviarlas.
- **Trabajo**: guardar la imagen en el bucket, detectar los productos que contiene, crear la fila de `userphoto` con sus filas de `prediction` y agregar los IDs de los productos detectados a `discoveredProductIds` del usuario. Se puede usar cualquier método o modelo de detección.
- **Response** (`AssistantResult`): un `status` (`SUCCESS`, `ERROR`, `MAX_AI_USAGE_REACHED`, `INVALID_IMAGE` o `IMAGE_TOO_LARGE`) y el `userPhoto` creado. Los límites de uso, si los hay, se aplican acá.

#### Proceso de notificaciones

Envía notificaciones push mediante Appwrite Messaging al `targetId` guardado en el `userdata` de cada usuario, según sus preferencias (`catSubscriptions`, `citySubscriptions`, `notifyNearbyEvents`, `notifyNearbyOutages`, `notifyNewData`, `lastKnownLocation`). El payload `data` debe contener:

- `type`: un `NotificationType` (`NEWS`, `EVENTS`, `POWER_OUTAGES` o `ECOPUNTOS`).
- `mapId` (opcional): el ID del elemento del mapa a abrir.
- `mapTypes` (opcional): un arreglo JSON de valores de `MapDataType` para filtrar el mapa.

Un target puede desaparecer junto con la sesión que lo creó, así que el proceso debería limpiar `targetId` cuando Appwrite informa que el target no existe.

#### Eliminación de cuentas

Cuando un usuario solicita eliminar su cuenta, la app marca `pendingRemoval: true` en su `userdata` y cierra la sesión. Luego un proceso debe eliminar la cuenta, sus filas y sus archivos almacenados.

---

<a id="english"></a>

## English

TypeScript definitions for every format below live in `utils/types/database.ts` and `utils/types/shared-types.ts`.

### Appwrite project

The app expects an Appwrite project with:

- A database (`EXPO_PUBLIC_APPWRITE_DATABASE_ID`) with the tables listed below. Table IDs are fixed in `utils/appwrite.ts`.
- A storage bucket for user photos (`EXPO_PUBLIC_APPWRITE_STORAGE_BUCKET_ID`).
- A function for the recycling assistant (`EXPO_PUBLIC_APPWRITE_ASSISTANT_FUNCTION_ID`).
- Google OAuth and anonymous sessions enabled, and an FCM provider in Messaging for push notifications.

Coordinates use Appwrite's point format, `[longitude, latitude]`. Dates are epoch milliseconds. Polygons are arrays of rings.

### Tables

| Table | Type | Written by | Content |
| --- | --- | --- | --- |
| `citynew` | `CityNew` | News process | Local news: title, summary, picture, link, city and categories. |
| `citynewevent` | `CityNewEvent` | News process | Events extracted from a news item: dates, locations and addresses, linked to their `citynew`. |
| `poweroutage` | `PowerOutage` | Outages process | Scheduled power outages with their time range, affected addresses and, when it can be computed, a polygon and center. |
| `ecopunto` | `EcoPunto` | Reference data process | Recycling points with location, schedule and accepted materials. |
| `zone` | `Zone` | Reference data process | Waste collection zones with their polygon, schedule and pickup types. |
| `product` | `Product` | Reference data process | Product catalog used by the assistant; `$id` matches a `ProductId` key. Its `recyclingProcess` relationship holds the recycling steps for its category. |
| `fact` | `Fact` | Reference data process | Short recycling tips per category. |
| `userphoto` | `UserPhoto` | Assistant process | Analyzed photos; the app lists and deletes them. |
| `prediction` | `Prediction` | Assistant process | Products detected in a photo, with bounding boxes in pixels of the stored image. |
| `usernew` | `UserNew` | App | News saved by a user. |
| `userdata` | `UserData` | App, read by processes | Preferences, subscriptions, last known location, push target and discovered products. |

Row permissions must let each user read the shared data and read/write only their own `userdata`, `usernew` and `userphoto` rows.

### Support processes to implement

The split below is only a suggestion; what matters is the resulting data.

#### Data processes

Keep `citynew`, `citynewevent`, `poweroutage`, `ecopunto`, `zone`, `product` and `fact` up to date. Sources, scheduling, parsing and geocoding are entirely up to the implementation. The app filters news and outages by date and city on its own, so processes only need to keep records accurate and remove the ones that no longer apply.

#### Assistant process

An Appwrite Function called synchronously by `analyzeImage` in `services/assistant-service.ts`:

- **Request** (`AssistantRequest`): the image as base64 plus its title, size, extension and MIME type. The app downscales photos to at most 2048 px before sending them.
- **Work**: store the image in the bucket, detect the products in it, create the `userphoto` row with its `prediction` rows, and add the detected product IDs to the user's `discoveredProductIds`. Any detection method or model can be used.
- **Response** (`AssistantResult`): a `status` (`SUCCESS`, `ERROR`, `MAX_AI_USAGE_REACHED`, `INVALID_IMAGE` or `IMAGE_TOO_LARGE`) and the created `userPhoto`. Usage limits, if any, are enforced here.

#### Notifications process

Sends push notifications through Appwrite Messaging to the `targetId` stored in each user's `userdata`, following their preferences (`catSubscriptions`, `citySubscriptions`, `notifyNearbyEvents`, `notifyNearbyOutages`, `notifyNewData`, `lastKnownLocation`). The `data` payload must contain:

- `type`: a `NotificationType` (`NEWS`, `EVENTS`, `POWER_OUTAGES` or `ECOPUNTOS`).
- `mapId` (optional): the ID of the map item to open.
- `mapTypes` (optional): a JSON array of `MapDataType` values to filter the map.

A target can disappear together with the session that created it, so the process should clear `targetId` when Appwrite reports the target as missing.

#### Account removal

When a user requests account removal, the app sets `pendingRemoval: true` in their `userdata` and signs out. A process must then delete the account, its rows and its stored files.
