<p align="center">
  <img src="docs/images/icon.png" alt="Litorama icon" width="96">
</p>

<h1 align="center">Litorama</h1>

<p align="center">
  <img src="docs/images/movil-inicio-novedades.png" alt="Home screen with city news and events" width="190">
  <img src="docs/images/movil-mapa-listado.png" alt="Map with events, outages, collection zones and EcoPuntos" width="190">
  <img src="docs/images/movil-ficha-corte.png" alt="Scheduled power outage details" width="190">
  <img src="docs/images/movil-asistente-deteccion.png" alt="Recycling assistant detecting products in a photo" width="190">
</p>

Litorama is a recycling and environmental awareness app for Android and the web (PWA). It combines local news and alerts, a map of recycling points and collection schedules, and an AI-assisted recycling guide that analyzes photos.

Developed as part of the author's final degree project for the Information Systems Engineering degree.

The rest of the English documentation is at the end of this file: [English version](#english).

---

<a id="espanol"></a>

## Español

Litorama es una aplicación de reciclaje y concientización ambiental para Android y la web (PWA). Reúne noticias y alertas locales, un mapa de puntos de reciclaje y horarios de recolección, y una guía de reciclaje asistida por inteligencia artificial que analiza fotos.

Desarrollada como parte del proyecto final de la carrera de Ingeniería en Sistemas de Información del autor.

### Funcionalidades

Litorama reúne en un solo lugar las noticias de las municipalidades de Santa Fe y Santo Tomé, los eventos que anuncian y los cortes de luz programados por la Empresa Provincial de la Energía (EPE), junto con herramientas para aprender a reciclar y gestionar mejor los residuos.

- **Mapa de la ciudad:** eventos, cortes de luz, EcoPuntos y zonas de recolección se ubican en un mapa, con dónde y cuándo ocurre cada cosa.
- **Noticias y eventos:** las noticias se ordenan por categoría y por ciudad. Los eventos municipales se pueden ver con anticipación y agendar en el calendario.
- **Cortes de luz programados:** los trabajos programados de la EPE se muestran antes de que ocurran, con la zona afectada dibujada en el mapa.
- **Asistente de reciclaje (Eco):** a partir de una foto, reconoce los productos, indica cuáles son reciclables, cómo separarlos y adónde llevarlos. Descubrir productos nuevos hace subir de nivel.
- **Reciclaje y residuos en el mapa:** EcoPuntos cercanos para llevar reciclables, EcoCargas para recargar productos de limpieza a granel y zonas de recolección con los días y horarios del camión.
- **Notificaciones a medida:** noticias de ciertas categorías o ciudades, eventos cercanos o cortes que afecten la zona del usuario.
- **Datos del usuario:** se puede entrar sin cuenta o con una cuenta de Google para conservar los datos entre dispositivos. Sin publicidad, sin venta de información y con la opción de solicitar la eliminación de los datos.

En el proyecto original, la información proviene de sitios públicos oficiales:

- Noticias y eventos de Santa Fe (Municipalidad de Santa Fe): https://santafenoticias.gob.ar/
- Noticias y eventos de Santo Tomé (Municipalidad de Santo Tomé): https://www.santotome.gob.ar/
- Cortes de luz programados (Empresa Provincial de la Energía de Santa Fe): https://epe.santafe.gov.ar/institucional/trabajos-programados
- Recolección de residuos en Santa Fe: https://santafeciudad.gov.ar/residuos/
- Recolección de residuos en Santo Tomé: https://www.santotome.gob.ar/ciudadania/Medio_Ambiente_y_Zoonosis/Recoleccion_de_Residuos

Los procesos que obtienen y transforman esta información son privados y no están incluidos. Para usar estas u otras fuentes hay que implementar procesos propios; [docs/BACKEND.md](docs/BACKEND.md) describe qué datos necesita la app.

Litorama es un proyecto independiente y académico. No es una aplicación oficial, no representa a ningún organismo de gobierno y no cuenta con el respaldo del Gobierno de la Provincia de Santa Fe, de las Municipalidades de Santa Fe o Santo Tomé ni de la EPE. Usa inteligencia artificial para procesar las noticias y analizar las fotos del asistente, por lo que la información puede contener errores.

### Plataformas soportadas

La app soporta oficialmente:

- **Android nativo:** builds de la app nativa generados con Expo (`npm run android` o EAS Build).
- **Web:** exportada como sitio estático (`npm run build`) que puede publicarse en cualquier hosting estático e instalarse como PWA en Android, escritorio e iOS. En iPhone, las notificaciones push requieren instalar la PWA en la pantalla de inicio (iOS 16.4 o posterior).

La app nativa para iOS no está soportada oficialmente; en iPhone y iPad se usa la versión web.

### Stack

Expo, React Native, TypeScript y Expo Router, con Appwrite para los servicios de backend, Firebase Cloud Messaging para las notificaciones push web y MapLibre para los mapas.

### Estructura del proyecto

| Ruta | Propósito |
| --- | --- |
| `app/` | Rutas basadas en archivos, layouts y las pantallas de inicio, mapa y asistente. |
| `components/` | Componentes de UI por funcionalidad y compartidos. |
| `services/` | Autenticación, acceso a datos, mapas, multimedia e integraciones de notificaciones. |
| `utils/` | Tipos compartidos, contexto, temas, constantes y utilidades. |
| `assets/` | Imágenes, íconos, fuentes y textos de la interfaz en español. |
| `docs/` | Contrato del backend y procesos de soporte a implementar ([BACKEND.md](docs/BACKEND.md)). |
| `public/` | Manifest de la PWA, service worker, íconos y módulos worker de MapLibre copiados. |
| `scripts/` | Generación de assets, copia del worker y herramientas para previsualizar la PWA. |
| `__tests__/` | Tests de Jest para pantallas, componentes, servicios y comportamiento de la PWA. |
| `types/` | Declaraciones de TypeScript adicionales. |
| `plugins/` | Config plugins de Expo para el build de Android. |

Los archivos `.web` y `.native` adaptan la interfaz y las integraciones a cada plataforma. Los archivos `appwrite-client` de la raíz configuran el SDK de backend de cada plataforma.

### Desarrollo

Instalar las dependencias e iniciar el servidor de desarrollo:

```bash
npm ci --legacy-peer-deps
npm start
```

Usar `npm run web` para desarrollo web o `npm run android` para un build nativo de Android.

### Configuración y procesos de soporte

El backend no forma parte de este repositorio. En el proyecto original, procesos de soporte privados obtienen información de fuentes externas y la convierten en los registros que muestra la app, y otro proceso da vida al asistente de reciclaje. La app solo depende del formato de esos datos, no de su origen, así que se pueden implementar procesos propios con las fuentes que se prefieran. [docs/BACKEND.md](docs/BACKEND.md) describe la configuración de Appwrite, los formatos de datos y los procesos a implementar.

Copiar `.env.example` a `.env` y completar los valores del proyecto de Appwrite y de la app web de Firebase propios. Los valores `EXPO_PUBLIC_*` quedan embebidos en el bundle del cliente, así que nunca deben contener credenciales privadas.

Los builds nativos de Android necesitan además un `google-services.json` de Firebase: ubicarlo en `cloud/google-services.json` (no versionado) o indicar su ruta con `GOOGLE_SERVICES_JSON`. Sin una key de MapTiler, el mapa usa los servidores públicos de teselas de OpenStreetMap.

### Verificación y exportación web

```bash
npm run typecheck
npm run lint
npm run test:ci
npm run build
```

El build web se exporta a `dist/` para hosting estático. En Appwrite Sites, usar `npm ci --legacy-peer-deps`, `npm run build`, salida `./dist` y fallback `index.html`.

### Licencia

El código se distribuye bajo la [Licencia Apache 2.0](LICENSE). El texto de la licencia es el que tiene validez; este resumen es solo orientativo.

**Se permite:**

- Usar el código para cualquier fin, incluso comercial.
- Modificarlo, hacer forks y crear obras derivadas.
- Distribuirlo o publicar apps basadas en él, con el código abierto o cerrado.

**Se exige:**

- Incluir una copia de [LICENSE](LICENSE) en toda redistribución.
- Conservar el archivo [NOTICE](NOTICE), que atribuye el proyecto a su autor y al repositorio original (https://github.com/Totremont/litorama), e incluir su contenido en las obras derivadas que se distribuyan (en un archivo NOTICE, en la documentación o en los créditos de la app).
- Conservar los avisos de copyright existentes en el código.
- Indicar de forma visible qué archivos se modificaron.

**No incluye:**

- Derechos sobre el nombre "Litorama", el logo ni los íconos de la app, salvo para indicar el origen del código: un fork debería usar su propio nombre e identidad visual.
- Garantías: el código se ofrece "tal cual", sin responsabilidad del autor.
- Los datos de las fuentes externas (sitios municipales, EPE, OpenStreetMap, MapTiler), que tienen sus propios términos de uso y licencias.

---

<a id="english"></a>

## English

### Features

Litorama brings together the news published by the Santa Fe and Santo Tomé municipalities (Argentina), the events they announce and the power outages scheduled by the provincial energy company (EPE), along with tools to learn how to recycle and manage waste better.

- **City map:** events, power outages, EcoPuntos (recycling points) and collection zones are placed on a map, showing where and when each one happens.
- **News and events:** news is sorted by category and city. Municipal events can be seen in advance and added to the calendar.
- **Scheduled power outages:** EPE's scheduled works are shown before they happen, with the affected area drawn on the map.
- **Recycling assistant (Eco):** from a photo, it recognizes products and explains which ones are recyclable, how to sort them and where to take them. Discovering new products levels the user up.
- **Recycling and waste on the map:** nearby EcoPuntos to drop off recyclables, EcoCargas to refill bulk cleaning products, and collection zones with the truck's days and times.
- **Custom notifications:** news from selected categories or cities, nearby events, or outages affecting the user's area.
- **User data:** users can sign in anonymously or with a Google account to keep their data across devices. No ads, no data selling, and users can request the deletion of their data.

In the original project, the information comes from official public websites:

- Santa Fe news and events (Municipalidad de Santa Fe): https://santafenoticias.gob.ar/
- Santo Tomé news and events (Municipalidad de Santo Tomé): https://www.santotome.gob.ar/
- Scheduled power outages (Empresa Provincial de la Energía de Santa Fe): https://epe.santafe.gov.ar/institucional/trabajos-programados
- Waste collection in Santa Fe: https://santafeciudad.gov.ar/residuos/
- Waste collection in Santo Tomé: https://www.santotome.gob.ar/ciudadania/Medio_Ambiente_y_Zoonosis/Recoleccion_de_Residuos

The processes that gather and transform this information are private and not included. Using these or other sources requires implementing your own processes; [docs/BACKEND.md](docs/BACKEND.md) describes the data the app needs.

Litorama is an independent academic project. It is not an official app, does not represent any government body and is not endorsed by the Government of the Province of Santa Fe, the Santa Fe or Santo Tomé municipalities or EPE. It uses artificial intelligence to process news and analyze the assistant's photos, so the information may contain errors.

### Supported platforms

The app officially supports:

- **Native Android:** native app builds generated with Expo (`npm run android` or EAS Build).
- **Web:** exported as a static site (`npm run build`) that can be served from any static host and installed as a PWA on Android, desktop and iOS. On iPhone, push notifications require installing the PWA on the Home Screen (iOS 16.4 or later).

The native iOS app is not officially supported; iPhone and iPad users use the web version.

### Stack

Expo, React Native, TypeScript, and Expo Router, with Appwrite for backend services, Firebase Cloud Messaging for web push notifications, and MapLibre for maps.

### Project structure

| Path | Purpose |
| --- | --- |
| `app/` | File-based routes, layouts, and the home, map, and assistant screens. |
| `components/` | Feature-specific and shared UI components. |
| `services/` | Authentication, data access, maps, media, and notification integrations. |
| `utils/` | Shared types, context, themes, constants, and helpers. |
| `assets/` | Images, icons, fonts, and Spanish UI strings. |
| `docs/` | Backend contract and support processes to implement ([BACKEND.md](docs/BACKEND.md)). |
| `public/` | PWA manifest, service worker, icons, and copied MapLibre worker modules. |
| `scripts/` | Asset generation, worker copying, and local PWA preview tools. |
| `__tests__/` | Jest tests for screens, components, services, and PWA behavior. |
| `types/` | Additional TypeScript declarations. |
| `plugins/` | Expo config plugins for the Android build. |

Platform-specific `.web` and `.native` files adapt the UI and integrations for each target. The root `appwrite-client` files configure the platform-specific backend SDKs.

### Development

Install dependencies and start the development server:

```bash
npm ci --legacy-peer-deps
npm start
```

Use `npm run web` for web development or `npm run android` for a native Android build.

### Configuration and support processes

The backend is not part of this repository. In the original project, private support processes gather information from external sources and turn it into the records the app shows, and another one powers the recycling assistant. The app only depends on the format of that data, not on its origin, so you can implement your own processes with any sources you like. [docs/BACKEND.md](docs/BACKEND.md) describes the Appwrite setup, the data formats and the processes to implement.

Copy `.env.example` to `.env` and fill in the values of your own Appwrite project and Firebase web app. `EXPO_PUBLIC_*` values are embedded in the client bundle, so never use them for private credentials.

Native Android builds also need a Firebase `google-services.json`: place it at `cloud/google-services.json` (untracked) or point `GOOGLE_SERVICES_JSON` to it. Without a MapTiler key the map uses the public OpenStreetMap tile servers.

### Verification and web export

```bash
npm run typecheck
npm run lint
npm run test:ci
npm run build
```

The web build is exported to `dist/` for static hosting. On Appwrite Sites, use `npm ci --legacy-peer-deps`, `npm run build`, output `./dist`, and fallback `index.html`.

### License

The code is licensed under the [Apache License 2.0](LICENSE). The license text is what applies; this summary is only a guide.

**You may:**

- Use the code for any purpose, including commercial use.
- Modify it, fork it and create derivative works.
- Distribute it or publish apps based on it, as open or closed source.

**You must:**

- Include a copy of [LICENSE](LICENSE) in every redistribution.
- Keep the [NOTICE](NOTICE) file, which credits the project to its author and the original repository (https://github.com/Totremont/litorama), and include its content in distributed derivative works (in a NOTICE file, in the documentation or in the app credits).
- Keep the existing copyright notices in the code.
- Clearly state which files you modified.

**Not included:**

- Rights to the "Litorama" name, logo or app icons, other than to describe the origin of the code: a fork should use its own name and visual identity.
- Warranties: the code is provided "as is", without liability for the author.
- Data from external sources (municipal websites, EPE, OpenStreetMap, MapTiler), which have their own terms of use and licenses.
