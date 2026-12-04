# Stickers con sonido para Android (no oficial)

APK que abre **WhatsApp Web** en un WebView y ejecuta en él la extensión
[Shirtep/WA-audio-stickers](https://github.com/Shirtep/WA-audio-stickers) para crear stickers con sonido.

> Proyecto **no oficial**, sin relación con WhatsApp/Meta. Usa funciones internas de WhatsApp Web que pueden cambiar.
> Los scripts de la extensión (`android/app/src/main/assets/`) van incluidos, con la pestaña TikTok añadida en `ui.js`
> (licencia PolyForm Noncommercial: solo uso no comercial; ver `THIRD_PARTY/`).

## Instalación

1. Descarga `stickers-con-sonido.apk` desde **Releases** (tags `v*`) o desde **Actions → último build → Artifacts**.
2. Ábrelo en el teléfono y permite instalar apps de origen desconocido.
3. Abre **Stickers con sonido** → en WhatsApp Web elige **Vincular con el número de teléfono** e introduce el código en tu WhatsApp (*Dispositivos vinculados*).

## Uso

1. Entra al chat donde quieres enviar el sticker.
2. Espera unos segundos a que cargue y pulsa el botón verde neón 🔊.
3. Sigue los pasos del panel (video → tramo → formato → crear y enviar).

## Compilar y firmar

Secretos del repo (*Settings → Secrets and variables → Actions*): `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`.

```sh
keytool -genkeypair -v -keystore stickers.jks -alias stickers -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 stickers.jks | gh secret set KEYSTORE_BASE64
gh secret set KEYSTORE_PASSWORD   # la contraseña elegida
gh secret set KEY_ALIAS           # stickers
gh secret set KEY_PASSWORD        # la misma contraseña (PKCS12)
```

Guarda `stickers.jks` en un lugar seguro: sin ella no podrás actualizar encima. No la subas al repo.
Lanzar un build: *Actions → Build APK → Run workflow*, o `git tag v1.0 && git push --tags` para publicar release.

## Pestaña TikTok (TikWM)

Cuarta pestaña del panel: pega un enlace de TikTok (`tiktok.com`, `vm.tiktok.com`, `vt.tiktok.com`…) y pulsa **Analizar** (o **Pegar**, que lo analiza solo).

1. Kotlin (`TikTokBridge.kt`) consulta `https://www.tikwm.com/api/` por HTTPS y obtiene vídeo (HD si existe), audio y portada.
2. Descarga los archivos al almacenamiento **local** de la app y, si lo dejas marcado, copia vídeo y audio a `Descargas/DCPI`.
3. Se muestra la vista previa y puedes **enviar el vídeo al editor** (pestaña Video) o **vídeo + audio** a «Video o GIF + audio».

TikWM solo se usa para resolver el enlace y bajar los archivos; la conversión y el envío a WhatsApp siguen siendo 100 % locales. No hay servidores propios.
Límite gratuito de TikWM: 1 petición por segundo (la app reintenta sola). El archivo se pasa al editor por el puente JavaScript de Android, sin red.

## Compilar en Termux

```sh
pkg install openjdk-17 gradle aapt2
./build-termux.sh      # genera stickers-con-sonido.apk en la raíz del proyecto
```

## ElizaWA · archivo de estados

ElizaWA se integra como una pestaña adicional dentro de la misma aplicación. No sustituye el editor de stickers ni la pestaña TikTok.

1. Abre el panel de la aplicación y entra en **ElizaWA**.
2. Pulsa **Vincular carpeta .Statuses** y, en el selector oficial de Android, navega hasta la carpeta de estados de WhatsApp que el sistema te permita seleccionar.
3. Pulsa **Actualizar estados**. Se muestran únicamente imágenes y vídeos visibles en la carpeta autorizada.
4. Pulsa **Guardar en ElizaWA** en cada elemento que quieras conservar. Después puedes consultar el archivo desde **Ver archivo guardado**.

**Privacidad y límites:** el acceso usa Storage Access Framework (SAF) y requiere que el usuario seleccione la carpeta. No intenta saltarse permisos, no accede a estados privados ni recupera estados que WhatsApp ya haya eliminado. Los archivos se copian al almacenamiento privado de la aplicación; permanecen allí mientras la app no se desinstale y no se borren sus datos. Esta primera versión no sincroniza ni sube archivos a servidores.

## ElizaWA (pestaña azul · «teléfono» dentro de la app)

ElizaWA es una pantalla de inicio con **aplicaciones** (cada módulo es un icono; se abre a pantalla completa y se vuelve con «← Inicio»). Incluye un widget con los estados nuevos sin guardar y el tema azul (4 tonos).

| App | Qué hace |
|---|---|
| 📥 **Estados** | Filtros (todos/imágenes/vídeos/hoy/sin guardar), buscador, orden, selección múltiple, «guardar todos los nuevos», vista tarjetas o rejilla, **vista previa reproducible en la tarjeta**, visor, ⚡ sticker rápido, conversión a sticker y 🖼 guardar en galería. |
| 🗂 **Archivo** | Copias guardadas con vista previa reproducible, favoritos ⭐, búsqueda, borrado (uno o varios, con confirmación), enviar al editor y 🖼 galería. |
| 🧰 **ElizaWA Tools** | Guardado automático, estadísticas, limpieza de archivo antiguo, copia/restauración de ajustes, diagnóstico del puente nativo y atajos. |
| 🎨 **Estilo** | Emoji o foto del encabezado, nombre, dedicatoria (con frases rápidas), contador de días juntos, tono de azul y marca de agua (texto, esquina, color, tamaño, opacidad). |

**Guardar en la galería:** estados y archivo → Imágenes/Vídeos › `ElizaWA`; el sticker rápido y los editores guardan el `.webp` en Imágenes › `ElizaWA` y el `.ogg` en Música › `ElizaWA` (Android 10+; en Android 8–9 queda en la carpeta de la app).

### Crear un módulo nuevo (otra «app»)
```js
WAAS.eliza.register({
  id: "miapp", icon: "🧪", title: "Mi app", order: 50,
  color: ["#ff7ac6", "#7a3cff"],              // degradado del icono (opcional)
  build(C) {                                   // C: utilidades de ElizaWA (h, S, E, bridge, say, view, quick, galleryItem…)
    return { el: C.h("div", null, "Hola"), show() {}, onStatuses() {}, onArchive() {}, badge: () => 0 };
  },
});
```
Debe registrarse antes de que arranque `main.js`; el icono aparece solo en la pantalla de inicio.

### Puente nativo (`ElizaWABridge.kt`)
`readChunk`, `deleteArchive`, miniaturas en `listStatuses`/`listArchive`, `savedIds`, `setAutoSave`/`autoSaveEnabled`, `saveToGallery` y `saveDataToGallery`. «ElizaWA Tools › Diagnóstico» comprueba que la APK las incluye todas.
- `shim.js` conserva la hoja de estilos azul (`WAAS.elizaCSS`) al aplicar el tema DCPI; antes el azul no llegaba a verse.

## Personalización Anime (fondos)

⚙️ **Ajustes › Personalización Anime** (app del teléfono ElizaWA): fondo **femenino** (2), **masculino** (2), **otros fondos** (3) y **↩ fondo original**. Además: intensidad del fondo (40–100 %), efecto cristal (glassmorphism) con desenfoque ajustable y modo ahorro sin cristal. El fondo elegido se guarda y se aplica en **todas las pestañas** del panel.

- **Arte:** ilustraciones **originales** en estilo anime (siluetas de personajes de espaldas y paisajes), en SVG vertical 1080×1920 (7 fondos, ≤ 23 KB cada uno, 124 KB en total, sin filtros ni imágenes externas). Se adaptan a cualquier pantalla (`cover`). **No incluyen personajes ni marcas de terceros.**
- **Cómo funciona:** `assets/anime.js` (catálogo + validación) y, en `ui.js`, dos capas dentro del `overlay` del panel con fundido cruzado de 0,7 s (el siguiente fondo se decodifica antes de mostrarse). Paneles y tarjetas usan vidrio translúcido; el texto se comprobó con ≥ 4,5:1 de contraste sobre capturas reales (peor caso medido 5,6:1).
- **Sin afectar a WhatsApp:** todo vive en el shadow DOM del panel; no se toca el DOM, los estilos ni los datos de WhatsApp Web. Solo se guardan claves propias (`waas-*`). Quien no usa anime ve exactamente el aspecto de siempre.
- **Añadir o cambiar fondos:** edita `tools/anime-art/generate.js` y ejecuta `node tools/anime-art/generate.js tools/anime-art/out && node tools/anime-art/build-anime-js.js tools/anime-art/out` (regenera `assets/anime.js`).

## Pruebas
`tests/run-all-tests.sh` ejecuta: servidor (55), interfaz DCPI (32), anime (6 unitarias + 54 de interfaz).
