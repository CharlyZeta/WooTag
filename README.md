# 🏷️ WooTag AI Generator

**WooTag AI Generator** es una herramienta web para tiendas WooCommerce con dos módulos: **Etiquetas**, para diseñar e imprimir etiquetas de precio, e **Imágenes**, para armar piezas para redes sociales. Importa productos desde tu tienda o desde una planilla Excel, personaliza el diseño y genera hojas A4 listas para imprimir, con código QR por producto y optimización de textos vía Google Gemini AI. Con los mismos productos genera los PNG para historia, feed y cuadrado.

Desarrollado con la asistencia de **Antigravity** (Google DeepMind).

![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.0-3178C6?style=flat-square&logo=typescript)
![Vite](https://img.shields.io/badge/Vite-6.0-646CFF?style=flat-square&logo=vite)
![Firebase](https://img.shields.io/badge/Firebase-12-FFCA28?style=flat-square&logo=firebase)
![Version](https://img.shields.io/badge/versión-2.9.1-indigo?style=flat-square)
![Tests](https://img.shields.io/badge/tests-440%20passing-brightgreen?style=flat-square)

---

## 📸 Vista Previa

> Etiquetas: capturas de la **v2.5.20** con 10 productos de una tienda real. Imágenes para redes: capturas de la **v2.9.1** con productos, fotos y precios publicados en la tienda.

### Panel + hoja A4

![Lista de productos y hoja A4 con etiquetas](screenshots/lista-y-hoja.png)

> Lista de productos a la izquierda y hoja A4 a la derecha: nombre, SKU, descripción breve, precio formateado en es-AR y QR por producto. Los productos sin stock se marcan en rojo.

### Hoja A4

![Hoja A4 con 10 etiquetas listas para imprimir](screenshots/hoja-a4.png)

### Impresión (vista previa del navegador)

| 1 hoja de papel | 2 hojas de papel |
|---|---|
| ![Vista previa de impresión con una hoja](screenshots/print-1-hoja.png) | ![Vista previa de impresión con dos hojas](screenshots/print-2-hojas.png) |

### Operador de góndola (celular)

![Modo góndola en un celular con la cámara escaneando etiquetas y 10 etiquetas en la cola](screenshots/modo-movil.png)

> Operador en un celular real con la **cámara activa** (escaneando una hoja impresa), 10 etiquetas cargadas, hoja A4 completa al **100%** y la cola de impresión. Se entra desde `#/mobile`.

### Importar, Ajustes, Diseño, Historial y Auditoría

| Importar | Ajustes |
|---|---|
| ![Tab Importar](screenshots/importar.png) | ![Ajustes](screenshots/ajustes.png) |
| WooCommerce, planilla XLS y escáner | Layout A4, campos visibles y **Optimización con IA** |

| Diseño | Historial |
|---|---|
| ![Tab Diseño](screenshots/diseno.png) | ![Tab Historial](screenshots/historial.png) |
| Perfiles, tamaños de fuente y colores | Impresiones registradas con sus etiquetas |

| Auditoría de precios |
|---|
| ![Auditoría de precios](screenshots/auditoria-precios.png) |
| Detección de cambios de precio y SKU nuevos desde la última auditoría |

### Imágenes para redes

![Pestaña Imágenes con los datos del producto a la izquierda y las tres piezas a la derecha](screenshots/imagenes-panel.png)

> Datos editables a la izquierda y vista previa en vivo de los tres formatos a la derecha. En este ejemplo se muestran el precio de lista y el de transferencia, con **Precios por día** en "No mostrar".

| Historia 1080×1920 | Feed 4:5 1080×1350 | Cuadrado 1080×1080 |
|---|---|---|
| ![Pieza para historia](screenshots/pieza-historia.png) | ![Pieza para feed 4:5](screenshots/pieza-feed.png) | ![Pieza cuadrada](screenshots/pieza-cuadrado.png) |

> PNG tal como los descarga la app.

| Buscar producto | Marca y composición |
|---|---|
| ![Resultados de la búsqueda agrupados por rubro](screenshots/imagenes-buscar.png) | ![Configuración de marca](screenshots/imagenes-marca.png) |
| Por SKU o por nombre, con los resultados agrupados por rubro | Logo, colores, textos, fondo y redondeo de la transferencia |

---

## 🚀 Características Principales

### ☁️ Cuenta en la Nube (Firebase)

- **Autenticación**: Login y recuperación de contraseña con Firebase Authentication. Las cuentas las crea el administrador (FEAT-0004).
- **Sincronización Bidireccional**: Los perfiles de diseño, la configuración de etiqueta, los productos seleccionados y las credenciales de WooCommerce se sincronizan automáticamente en tiempo real (Firestore).
- **Multi-dispositivo**: Al iniciar sesión en tu teléfono, tus credenciales del PC se restauran instantáneamente, permitiendo usar el escáner móvil de inmediato sin volver a ingresar claves. Todo producto escaneado aparece mágicamente en tu computadora principal.
- Opcional — la app es completamente funcional sin cuenta.

### 📱 Modo Móvil (requiere cuenta)

- **Misma cuenta en PC y celular**: iniciá sesión con la misma cuenta cloud en el celular para heredar la configuración y las credenciales de WooCommerce.
- **Sincronización por perfil**: todo producto escaneado en el celular aparece en el PC por sincronización del perfil en Firestore (`users/{uid}`).
- **Acceso directo**: abrí `#/mobile` para entrar al modo operador móvil / góndola.

### 🔌 Integración WooCommerce

- **Modo Invitado / Offline**: La app es completamente funcional sin credenciales. Solo se requiere conexión para importar desde la API.
- **Conexión segura**: las credenciales viajan **sólo** en el header `Authorization: Basic` (nunca en la URL) y en `localStorage` se guardan ofuscadas con base64 + salt.
- **Sesión con expiración real**: la sesión de 24 h se cierra sola cuando vence (con aviso), sin necesidad de recargar.

#### Modal de Conexión

> Formulario para conectar con la API REST de WooCommerce. Acepta URL de la tienda, Consumer Key y Consumer Secret con opción de guardar localmente.

#### Importación de productos — Tab "Importar"

| Método | Descripción |
|--------|-------------|
| **Escáner QR Nativo** | Abre la cámara del dispositivo móvil para escanear el SKU de la etiqueta física y recuperar el producto desde WooCommerce automáticamente. |
| **Planilla XLS** | Descarga la plantilla oficial `.xlsx`, completá los datos y subila con drag & drop. Sin necesidad de conexión a la tienda. |
| **Por SKU** | Búsqueda exacta por código. Filtra solo productos publicados (`status=publish`). |
| **Por nombre** | Autocompletado en tiempo real (debounce 400ms) con imagen, nombre y SKU en dropdown. |
| **Por categoría** | Selector con paginación automática — obtiene **todas** las categorías, sin límite de 100. |

> Todos los métodos detectan duplicados y preguntan antes de agregar etiquetas repetidas.

---

### 📊 Importación XLS Segura

La planilla Excel oficial incluye las columnas `sku`, `name`, `price`, `sale_price`, `description`, `category`, `image_url`. El módulo aplica:

- Solo acepta `.xlsx` y `.xls`. Los archivos `.xlsm` (con macros VBA) son **rechazados**.
- Límite de **5 MB** por archivo y **500 filas** por importación.
- SheetJS con `{ cellFormula: false, cellHTML: false, bookVBA: false }` — no ejecuta fórmulas ni macros.
- Sanitización de celdas: solo `string` y `number`.
- URLs de imagen validadas: solo `http:` / `https:`. Se rechazan `javascript:`, `data:`, `file:`.

---

### 🎨 Personalización de Diseño

El panel lateral de **Etiquetas** está organizado en **5 pestañas**:

| Tab | Contenido |
|-----|-----------|
| **Lista** | Lista de productos a imprimir. Botón de acceso rápido a "Importar" cuando está vacía. |
| **Importar** | Importación por XLS + API WooCommerce (SKU / Nombre / Categoría). |
| **Ajustes** | Layout A4 (filas/columnas), visibilidad de campos, Precio Especial, Leyenda de Precio. |
| **Diseño** | Perfiles de diseño guardados (guardar/cargar/eliminar/exportar/importar como JSON). |
| **Historial** | Registro de impresiones con filtro por SKU/nombre. |

#### Campos configurables por etiqueta:
- Distribución: filas × columnas en A4 (ej: 4×2, 5×3, 2×1)
- Visibilidad: nombre, SKU, imagen, descripción, QR, precio oferta, bordes, decimales, separador de miles
- **Precio Especial**: porcentaje configurable (+/-), base (regular/oferta), posición, etiqueta personalizada
- **Leyenda de Precio**: texto libre con color y tamaño independientes
- Formato: `Intl.NumberFormat('es-AR')` → `$1.234,56`

---

### 🧠 Inteligencia Artificial (Gemini AI)

- **Optimización de descripciones**: convierte textos largos en frases de venta concisas (≤ 15 palabras). Modelo `gemini-3.5-flash-lite` (`gemini-2.0-flash` fue dado de baja por Google el 2026-06-01; FIX-0035).
- **Bring Your Own Key (BYOK)**: la API key se configura desde **Ajustes → Optimización con IA**, que abre un modal con el campo de la clave y el botón **"Probar API Key"** (hace una consulta genérica y exige una respuesta válida antes de dejar guardar).
- La clave se guarda **sólo en ese navegador** (`localStorage`): no se sincroniza a Firestore ni viaja en el bundle de producción.
- Sin clave (o con cuota agotada / error de red), la app **avisa** y conserva la descripción original; el botón ✨ nunca falla en silencio.

---

### 🖼️ Imágenes para redes (pestaña principal "Imágenes")

Arma las piezas de un producto para redes sociales y las descarga en PNG. Se entra con el selector **Etiquetas / Imágenes** de arriba a la derecha; al volver a Etiquetas, la lista y la configuración siguen como estaban.

#### Cómo se usa

1. **Buscar el producto** por SKU exacto o por nombre. Si hay varios, se listan **agrupados por rubro** (A→Z) para elegir uno. Sin tienda conectada no se puede buscar, pero se pueden cargar los datos y la foto a mano.
2. **Revisar los datos**: nombre (hasta 70 caracteres), descripción opcional (hasta 220), precio de lista, precio con transferencia y etiqueta de stock. Todo se puede corregir a mano y sólo cambia la pieza, nunca la tienda.
3. **Elegir qué precios mostrar**. El de lista y el de transferencia van siempre. En **Precios por día** se elige *Listado por plazo*, *Desde (la cuota más baja)* o *No mostrar*.
4. **Elegir las características**: **Elegir las mejores** toma hasta 6 de la ficha técnica, con Gemini si hay API key o con reglas propias si no. También se escriben a mano, una por línea, como `icono: texto` (hasta 8). Íconos: `volumen`, `medidas`, `energia`, `frio`, `peso`, `temperatura`, `tiempo`, `check`.
5. **Tildar los formatos** y descargar: **Descargar PNG** baja uno y **Descargar todos** baja los elegidos. Los archivos se llaman `<sku>_<formato>.png` (`story`, `portrait` o `square`).

| Formato | Tamaño |
|---------|--------|
| Historia 9:16 | 1080×1920 |
| Feed 4:5 | 1080×1350 |
| Cuadrado 1:1 | 1080×1080 |

#### Precios

- **Transferencia**: precio vigente (el de oferta, si hay) menos el descuento configurado en el plugin *Visor de Planes PxD*. Se puede redondear a $10, $100 o $1.000, hacia abajo o hacia arriba.
- **Precios por día**: usan la misma fórmula que el plugin.
- En un producto variable, los precios son los de la variante más barata y la app lo avisa.

#### Etiqueta de stock

Con stock muestra "Stock Disponible"; disponible para reserva, "Reservar"; sin stock no se dibuja. Los dos textos se cambian en la marca.

#### Marca y composición

El botón de ajustes del panel abre el logo (hasta 300 KB), los colores, los textos, la posición y el tamaño del logo, el fondo, el estilo de los planes, la superposición de la foto y el redondeo. Se guarda en el dispositivo y, con cuenta, también en la nube.

#### Requisitos en la tienda

| Dato | De dónde sale | Si no está disponible |
|------|---------------|-----------------------|
| Producto | API de WooCommerce | Si la búsqueda por nombre no trae nada, se reintenta con la búsqueda pública de la tienda (Store API) |
| Descuento y planes | `GET /wp-json/wc/cxd/v1/opciones` (plugin ≥ 3.5.0) | Planes guardados en el producto (`_cxd_p30` … `_cxd_p270`) y descuento de respaldo de la marca (10 % por defecto) |
| Foto | Directo de la tienda, si envía CORS | `GET /wp-json/wc/cxd/v1/imagen/{id}` (plugin ≥ 3.5.1) y, como último recurso, **Subir foto desde la PC** |

#### Avisos

- **"El contenido no entra"** o **"La foto quedó chica"**: conviene acortar textos o sacar planes o características. La descarga sigue habilitada.
- **"Falta la foto para descargar"**: sin foto no se puede descargar.
- La tipografía es Segoe UI, que viene con Windows. En otros sistemas se usa una alternativa y la pieza puede verse un poco distinta.

Los PNG se generan en el navegador: ni las piezas ni las fotos se suben a ningún servidor. Detalle técnico en los contratos [FEAT-0003](contracts/FEAT-0003.md), [FIX-0036](contracts/FIX-0036.md) y [FEAT-0006](contracts/FEAT-0006.md).

---

### 🖨️ Impresión

- Hoja A4 limpia (sin interfaz) con estilos CSS `@media print`.
- Múltiples páginas con paginación automática.
- **Indicador de páginas flotante**: badge animado actualizado en tiempo real al scrollear.
- Historial de impresiones persistido en `localStorage` con deduplicación visual por SKU (`×N`).

---

## 🛠️ Instalación y Uso

### Requisitos

- Node.js v18+
- npm
- Credenciales de la API REST de WooCommerce (Consumer Key + Consumer Secret)
- (Opcional) Proyecto Firebase para autenticación y sincronización en la nube
- (Opcional) API key de Gemini, que se configura **dentro de la app** (Ajustes → Optimización con IA), no en el build

### Pasos

```bash
# 1. Clonar el repositorio
git clone <url-del-repo>
cd WooTag

# 2. Instalar dependencias
npm install

# 3. Configurar variables de entorno
# Crear un archivo .env en la raíz con las variables de la sección siguiente

# 4. Iniciar en desarrollo
npm run dev
```

Abre `http://localhost:3000`. La app funciona en **modo diseño** sin credenciales. Para importar desde WooCommerce, hacé clic en **"Conectar"**. Para activar la nube, hacé clic en el ícono ☁️.

### Variables de Entorno

```env
# Firebase (requerido para autenticación y sincronización en la nube)
VITE_FIREBASE_API_KEY="..."
VITE_FIREBASE_AUTH_DOMAIN="proyecto.firebaseapp.com"
VITE_FIREBASE_PROJECT_ID="proyecto"
VITE_FIREBASE_STORAGE_BUCKET="proyecto.firebasestorage.app"
VITE_FIREBASE_MESSAGING_SENDER_ID="..."
VITE_FIREBASE_APP_ID="..."
VITE_FIREBASE_MEASUREMENTID="G-..."
```

> La API key de Gemini **no** va en `.env`: se carga desde la interfaz y queda sólo en el navegador.

---

## 🧪 Tests Automatizados

La aplicación cuenta con una robusta suite de pruebas unitarias y de integración que garantizan la estabilidad del sistema ante cada cambio.

```bash
npm test               # Ejecuta los 440 tests una vez
npm run test:watch     # Modo watch para desarrollo
npm run test:coverage  # Genera reporte de cobertura en /coverage
npm run typecheck      # Chequeo de tipos (tsc --noEmit, strict)
npm run lint           # ESLint (hooks + imports/vars muertos); bloquea el deploy
npm run verify:version # El deploy exige vX.Y.Z en el título y en el bundle
```

### Arquitectura de Testing
- **Motor**: [Vitest](https://vitest.dev/) (compatible con Vite, ultra rápido).
- **DOM**: [JSDOM](https://github.com/jsdom/jsdom) para simular el navegador en Node.
- **Componentes**: [React Testing Library](https://testing-library.com/docs/react-testing-library/intro/) para pruebas de comportamiento de usuario.
- **Guards de regresión**: `tests/` incluye verificaciones estáticas del propio repositorio (que no vuelvan el flujo de QR retirado, la telemetría de IP, los logs con datos de producto ni reglas de Firestore inseguras).

### Cobertura de la Suite (440 tests passing, 45 archivos)

| Grupo | Tests | Qué cubre |
|-------|-------|-----------|
| Importación y API | 98 | `xlsImport` (39): sanitización, límites, rechazo de macros. `wooService` (59): auth por header, 401/403 vs 500, paginación, normalización, `sourceId` y lectura de productos y parámetros del plugin de planes por día, ficha técnica con una característica por línea, y búsqueda por nombre agrupada por rubro. |
| Sincronización y nube | 84 | `cloudProfiles` (9), `priceSnapshotService` (13), auditoría con TTL (24), `AuthContext` (15), `accessControl` (23): perfiles, snapshots, frescura, login, cuentas habilitadas por el administrador y tiendas compartidas. |
| IA | 36 | `geminiService` (27): resultado tipado, prueba de clave, clasificación de errores y modelo vigente. `AiKeyModal` (5) y `LayoutTab` (4): configurar, probar, guardar y eliminar la key. |
| UI e impresión | 41 | `Tag` (8): formateo es-AR, oferta, precio especial y QR. `MobileScannerView` (5) incluye el visor de cámara siempre montado. `WooCommerceIcon` (2): logo con etiqueta accesible. `TagSheet` (3), `PriceAuditModal` (3), `ConnectionModal` (4) e `ImportTab` sin vinculación de dispositivos (3). `UsersAdmin` (13): login sin registro propio, panel de usuarios y asignación de tiendas. |
| Guards de regresión | 73 | `firestoreRules` (17), `docsSync` (6), `noDevicePairing` (7), `noIpLogger` (5), `noDebugLogs` (4), `typesConfig` (3), `lintConfig` (4), `lazyChunks` (3), `serviceWorker` (4), `devServerConfig` (2), `mobileModeLayout` (3), `versionGate` (4), `sidebarHeader` (3), `securityHardening` (7). |
| Imágenes para redes | 38 | `dailyPlans` (18): transferencia, redondeo y planes por día idénticos al plugin `calculadora-costoxd`. `template` (17): plantilla de la pieza, centrado en cuadrado y 4:5, stock/reserva, escape de HTML, modo Desde, marca y características (incluye fichas en una sola línea). `pieceRender` (3): recorte de márgenes y nombre de archivo. |
| Utilidades | 71 | `sharedSitePolicy` (9), `aiKeyStorage` (5), `security` (10), `crypto` (5), `cloudWriteBatcher` (15), `pageGeometry` (5), `productDuplicates` (5), `sessionTtl` (5), `sheetOptimizer` (6), `soundHapticService` (6). |

---

## 📦 Build para Producción

```bash
npm run build
```

Los archivos estáticos quedan en `dist/`, listos para alojar en cualquier servidor web o subcarpeta de WordPress.

La carga inicial está optimizada: `xlsx` y el escáner de cámara se descargan **bajo demanda** (al importar una planilla o abrir el escáner / `#/mobile`), no en la primera pantalla.

La app es **instalable** (PWA) pero **no funciona offline**: el service worker no cachea nada a propósito, para que cada deploy llegue en la próxima recarga.

---

## 🗂️ Estructura del Proyecto

```
App.tsx                        ← Estado global: sesión, config, perfiles, historial, auditoría, paginación
types.ts                       ← Interfaces globales + DEFAULT_CONFIG + APP_VERSION
index.tsx                      ← Bootstrap de React + registro del service worker
index.css                      ← Estilos globales + Tailwind (compilado en el build, FIX-0037)
tailwind.config.js / postcss.config.js ← Configuración de Tailwind y PostCSS
vite.config.ts                 ← Build, alias, chunks y configuración de Vitest
eslint.config.js               ← Lint (ESLint 9: hooks, imports/vars muertos); bloquea el deploy
firestore.rules / firebase.json ← Reglas de seguridad de Firestore y su configuración de despliegue
├── components/
│   ├── AiKeyModal.tsx         ← Modal "Optimización con IA": pegar, probar y guardar la API key
│   ├── CloudLoginModal.tsx    ← Modal de cuenta en la nube (login, estado de acceso)
│   ├── UsersAdminModal.tsx    ← FEAT-0004: panel del administrador (crear, habilitar y quitar cuentas)
│   ├── ConnectionModal.tsx    ← Modal de conexión a WooCommerce
│   ├── Controls.tsx           ← Panel lateral con 5 tabs + punto único de alta de productos
│   ├── MobileScannerView.tsx  ← Modo operador móvil / góndola (`#/mobile`)
│   ├── PriceAuditModal.tsx    ← Auditoría de precios (pendientes, frescura, refresco)
│   ├── QrScannerModal.tsx     ← Escáner QR de productos (no vincula dispositivos)
│   ├── Tag.tsx                ← Etiqueta individual con QR y formateo de precios
│   ├── TagSheet.tsx           ← Hoja A4 paginada
│   ├── WooCommerceIcon.tsx    ← Logo de WooCommerce para el estado de conexión del panel
│   ├── social/                ← FEAT-0003: pestaña "Imágenes" (piezas para redes)
│   │   ├── SocialTab.tsx      ← Búsqueda, edición, vista previa y descarga
│   │   ├── PiecePreview.tsx   ← Vista previa en iframe aislado + captura PNG
│   │   ├── BrandSettings.tsx  ← Marca, composición y redondeo de transferencia
│   │   ├── order.ts           ← Modelo y validación de la pieza
│   │   ├── brand.ts           ← Marca por defecto + validación
│   │   ├── template.ts        ← Plantilla HTML/CSS (con CSP propia)
│   │   ├── features.ts        ← Elección de características (reglas o Gemini)
│   │   ├── logoDual.ts        ← Logo de Dual por defecto (logo_dual.svg) como data URL
│   │   └── raw.d.ts           ← Tipos para importar SVG con `?raw`
│   └── controls/
│       ├── DataTab.tsx        ← Lista de productos a imprimir
│       ├── ImportTab.tsx      ← Importación (WooCommerce, XLS, escáner)
│       ├── LayoutTab.tsx      ← Ajustes de layout + configuración de IA
│       ├── DesignTab.tsx      ← Perfiles y tipografías/colores
│       └── HistoryTab.tsx     ← Historial de impresiones
├── contexts/
│   └── AuthContext.tsx        ← Contexto de autenticación Firebase
├── services/
│   ├── firebase.ts            ← Inicialización de Firebase (Auth + Firestore)
│   ├── cloudProfiles.ts       ← CRUD de perfiles en Firestore (load/update/subscribe)
│   ├── accessControl.ts       ← FEAT-0004: lista de cuentas habilitadas (`access`) y alta de usuarios
│   ├── priceSnapshotService.ts ← Snapshot de precios, detección de cambios y TTL de auditoría
│   ├── geminiService.ts       ← Optimización con Gemini (BYOK) + prueba de API key
│   ├── soundHapticService.ts  ← Feedback sonoro/háptico del modo móvil
│   └── wooService.ts          ← API REST WooCommerce (auth por header, SKU, nombre, categorías)
├── utils/
│   ├── aiKeyStorage.ts        ← API key de Gemini por dispositivo (localStorage)
│   ├── cloudWriteBatcher.ts   ← Debounce de escrituras de config/perfiles + flush
│   ├── crypto.ts              ← Ofuscación en reposo de credenciales (AES-GCM, clave = uid)
│   ├── dailyPlans.ts          ← Transferencia y planes por día (réplica del plugin costoxd)
│   ├── pageGeometry.ts        ← Geometría única de la hoja A4 + página por scroll
│   ├── pieceRender.ts         ← Foto a data URL, recorte, sombra, avisos y captura PNG
│   ├── productDuplicates.ts   ← Deduplicación por SKU compartida
│   ├── security.ts            ← Ofuscación de sesión en localStorage (base64 + salt)
│   ├── sessionTtl.ts          ← Vencimiento en vivo de la sesión de 24 h
│   ├── sharedSitePolicy.ts    ← FEAT-0005: conectar o cortar según las tiendas asignadas
│   ├── sheetOptimizer.ts      ← Cálculo de hojas completas / faltantes para la grilla
│   └── xlsImport.ts           ← Parseo seguro XLS (SheetJS) + plantilla
└── tests/                     ← Guards de regresión del repositorio (reglas, privacidad, logs)
```

---

## 🔐 Seguridad

| Aspecto | Implementación |
|---------|----------------|
| Credenciales WooCommerce | Cifradas con AES-GCM en Firestore usando el `uid` como clave → **ofuscación en reposo**, no confidencialidad: quien pueda leer el documento puede descifrarlas. El control real son las reglas de Firestore versionadas en `firestore.rules`. En `localStorage` se ofuscan con base64 + salt (sólo evita la inspección casual). |
| Sesión WooCommerce | Expira a las 24 h y **se cierra en vivo** (con aviso) al alcanzar el vencimiento; no hace falta recargar. |
| API Key Gemini | Se configura desde **Ajustes → Optimización con IA** y se guarda sólo en el navegador (`localStorage`). No se sincroniza a Firestore ni viaja en el bundle. |
| Privacidad / telemetría | No se registra la IP del usuario ni se contacta telemetría de terceros. La app sólo habla con tu WooCommerce, con Firebase (si usás cuenta) y con Gemini (si configurás tu API key). |
| Firebase Auth | Manejo de sesión delegado al SDK de Firebase. No se almacenan contraseñas. |
| Importación XLS | Solo `.xlsx`/`.xls`, sin macros VBA, sanitización de celdas y URLs de imagen. |
| Cabeceras HTTP | `public/.htaccess` envía CSP (`script-src 'self'`: ningún script de terceros ni inline), `frame-ancestors 'none'`/`X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` (sólo cámara) y HSTS (FIX-0037). |
| Clave de WooCommerce | WooTag sólo **lee** la tienda (todas las peticiones son GET): generá la clave REST con permiso **Lectura**. |
| Deploy | GitHub Actions publica por **FTPS** (TLS); usuario, contraseña y ruta del servidor viven sólo en los secrets del repo. Las actions están fijadas por SHA completo, `npm ci` corre con `--ignore-scripts` y los secretos entran a los scripts sólo como variables de entorno (FIX-0038). |

### 🔐 Reglas de Firestore

El control real de acceso a los datos son las **reglas de Firestore**, versionadas en el repositorio (`firestore.rules` + `firebase.json`). Antes vivían sólo en la consola del proyecto: no se podían auditar ni revisar en un PR.

**Qué permiten:**

- Cada usuario autenticado puede leer y escribir **únicamente** su propio documento `users/{suUid}` y sus subcolecciones (por ejemplo `users/{suUid}/snapshots/{siteId}`, los snapshots de precios), **y sólo si su email está habilitado** en `access/{email}` (FEAT-0004).
- `access/{email}` (`role: admin|user`, `active`): la gestiona sólo el administrador. Cada cuenta puede leer su propia entrada y anotar su último ingreso (`lastSeenAt`). El administrador no puede quitarse el rol ni deshabilitarse.
- `sharedSites/{siteId}` (FEAT-0005): tiendas que el administrador comparte, guardadas una sola vez (claves ofuscadas con el id). Una cuenta activa sólo lee las que figuran en `sites` de su entrada en `access`; escribir, sólo el administrador.
- `config/bootstrap`: marca que ya hay administrador. El primero que entra con las reglas publicadas toma el control desde la app (**Cuenta en la Nube → Ser el administrador**); después ya no se puede repetir.
- Todo lo demás queda **denegado por defecto**, incluida la colección `rooms` (retirada en FIX-0012). Cualquier colección nueva debe habilitarse explícitamente en las reglas.

**Despliegue (manual, desde tu máquina):**

```bash
npx firebase-tools deploy --only firestore:rules --project <TU_PROJECT_ID>
```

> No hace falta instalar nada en el proyecto: `npx` baja `firebase-tools` de forma temporal. **No** commitees el id del proyecto, credenciales ni `.env`: el project id se pasa en la línea de comandos y la autenticación la resuelve tu sesión local de Firebase.

> **Estado actual:** reglas desplegadas en el proyecto `wootag-cloud` y verificadas con el simulador de reglas (5/5 casos) y con un smoke test real de escritura en `users/{uid}/snapshots/{siteId}`.

**Usuarios (FEAT-0004):** la app ya no tiene "Crear una cuenta". El administrador crea las cuentas desde **Cuenta en la Nube → Administrar usuarios** (email, contraseña y rol), las habilita, deshabilita o quita, y ve el alta y el último ingreso de cada una. Para eso Firebase tiene que permitir el alta de cuentas (Authentication → Settings → User actions → *Enable create (sign-up)* tildado): alguien que se cree una cuenta por fuera de la app no ve ni guarda nada porque no está en `access`. Quitar una cuenta de la lista le corta el acceso; para borrarla del todo se usa la consola (Authentication → Users).

**Tiendas asignadas (FEAT-0005):** al crear la cuenta, o desde el botón 🏪 de su fila, el administrador tilda qué tiendas guardadas puede usar y si puede conectar otras propias ("Puede usar otras tiendas", apagado por defecto en las cuentas nuevas). La cuenta ve las asignadas como "Asignada por el administrador", se conecta sola si no tiene otra, y no puede editarlas ni borrarlas; sus claves nunca se copian a su perfil. Si se le quita la tienda que usa, se desconecta en vivo. El navegador necesita la clave para hablar con WooCommerce, así que quien la tiene asignada podría copiarla: usá claves de **solo lectura** y, si alguien se va, además de quitarle la tienda regenerá la clave. El permiso de tiendas propias es una regla de la app, no de Firestore: sin iniciar sesión en la nube cualquiera puede usar WooTag con su propia clave.

**Checklist de verificación (con dos cuentas, A y B):**

1. Con la cuenta **A**, la app sincroniza y persiste con normalidad (perfil, sitios, productos y snapshots de precios).
2. Con la cuenta **A**, intentar leer `users/{uidDeB}` desde la consola o el SDK de Firestore es **denegado** (`permission-denied`).
3. Con la cuenta **A**, listar la colección `users` es **denegado**.
4. **Sin sesión** (deslogueado), cualquier lectura o escritura en Firestore es **denegada**.
5. `rooms/{id}` ya no se usa: cualquier lectura o escritura sobre esa ruta es **denegada**.

---

## 📌 Estado del Proyecto

En **mejora continua** — en producción (v2.9.1 · 440 tests · reglas de Firestore desplegadas y verificadas).

El estado operativo del código (mapa de módulos, invariantes y contratos abiertos) vive en `contracts/` y en el mapa del grafo (`graphify-out/PROJECT_MAP.md`).

---

## 🛣 Roadmap

- [ ] Backfill de `sourceId` para listas guardadas antes de 2.5.3 (hoy esos productos no actualizan el snapshot de precios).
- [ ] Columna `quantity` en la planilla XLS para imprimir N etiquetas del mismo producto.
- [ ] Soporte multi-hoja para importar distintos grupos de productos.
- [ ] Firebase separado de `vendor-react` para bajar el chunk de 933 KB.
- [ ] Cobertura de UI (`App`/`Controls`) y de `cloudProfiles`.
- [x] Tailwind compilado en el build (FIX-0037).
- [ ] Fuentes self-hosteadas (hoy Inter desde Google Fonts, FIX-0024).
- [ ] Accesibilidad: `aria-label` en los botones de icono de los modales.
- [ ] Modo oscuro en la interfaz de configuración.
- [ ] PWA con caché real (hoy sólo instalable, sin offline) o retiro del service worker.
- [ ] Historial de impresiones sincronizado en la nube.

---

## 👨‍💻 Autor

**Gerardo Maidana**  
Backend Developer | Java & Spring Boot  
[LinkedIn](https://linkedin.com/in/gerardomaidana) · [GitHub](https://github.com/CharlyZeta/)

Desarrollado con **SDD-GL** — [ver el proyecto](https://github.com/CharlyZeta/WooTag) · [contratos versionados](contracts/)

---

## 🤝 Créditos

Desarrollado para potenciar la gestión de tiendas físicas WooCommerce.  