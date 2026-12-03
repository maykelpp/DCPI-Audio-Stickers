# DCPI Audio Stickers — contexto para Claude

## Objetivo
Analizar y continuar este proyecto Android de stickers con sonido integrado con WhatsApp Web. El trabajo actual es corregir un fallo puntual del menú, sin reescribir ni reemplazar funciones que ya trabajan.

## Estado conocido
- Proyecto Android basado en WebView que carga `https://web.whatsapp.com`.
- El botón flotante verde `🔊` aparece en WhatsApp Web.
- Al tocarlo, el panel completo de stickers no se abre.
- Se probó una compilación llamada `DCPI_STICKERS_MENU_FIX_04.apk`, pero el fallo continuó.
- El usuario indica que `referencia/DCPI-Stickers-TikTok.apk` es la APK que realmente funciona y debe tratarse como referencia funcional. No asumir que el ZIP actual coincide exactamente con el código de esa APK: comprobarlo antes de afirmar equivalencia.

## Archivos importantes
- `android/app/src/main/java/com/stickersconsonido/MainActivity.kt`: WebView e inyección de scripts.
- `android/app/src/main/assets/shim.js`: botón flotante y puente de mensajes.
- `android/app/src/main/assets/ui.js`: interfaz, Shadow DOM, panel, pestañas y `WAAS.togglePanel`.
- `android/app/src/main/assets/main.js`: inicialización.
- `android/app/src/main/assets/logger.js`: registro.
- `android/app/src/main/assets/wa.js`: integración con WhatsApp.
- `android/app/src/main/assets/convert.js`: conversión de contenido.
- `respaldo-ui/ui.js.original`: respaldo previo de interfaz. No sobrescribirlo.

## Hallazgos ya comprobados
1. `node --check` pasó sin errores en los seis scripts principales: `shim.js`, `logger.js`, `convert.js`, `wa.js`, `ui.js` y `main.js`.
2. `shim.js` crea el FAB. Al pulsarlo intenta llamar a `window.WAAS.togglePanel()` y, si falla, envía `postMessage({__waas:'togglePanel'})`.
3. `ui.js` construye el panel en un Shadow DOM dentro de `#waas-root`.
4. En el fragmento revisado de `ui.js`, `WAAS.togglePanel = toggle` se asigna ANTES de llamar a `selectTab(active)`. No volver a atribuir el fallo a un orden contrario.
5. `mount()` contiene una salida temprana si ya existe `#waas-root`. Es una posible línea de investigación, no una causa demostrada.
6. La causa raíz del fallo todavía NO está identificada.

## Instrucciones de trabajo
- Primero inspecciona y compara el código completo, en especial el estado de `shim.js`, `ui.js`, `main.js` y `MainActivity.kt`.
- Conserva el comportamiento existente. No hagas una reescritura general ni cambios cosméticos.
- No elimines ni sustituyas la copia `respaldo-ui/ui.js.original`.
- No afirmes que una corrección funciona sin ejecutar pruebas y explicar qué se verificó.
- Antes de editar, identifica la causa concreta y señala el archivo/línea implicados.
- Haz el cambio mínimo posible, con diff claro.
- Comprueba sintaxis JavaScript y compilación Android si el entorno lo permite.
- Si falta información para demostrar la causa, pide únicamente la evidencia mínima necesaria; evita mandar largas listas de comandos al usuario.
- No confundas la APK de referencia con el código fuente: la APK sirve como referencia funcional para comparar, no como fuente editable.

## Entorno del usuario
- Desarrollo principalmente desde Termux en Android.
- Dispositivo de referencia: Samsung Galaxy A15, Android 16, no rooteado.
- El usuario quiere instrucciones breves y comandos mínimos. Evita solicitar muchas ejecuciones manuales.

## Entrega esperada
1. Diagnóstico breve con evidencia.
2. Diff de los archivos modificados.
3. Proyecto completo actualizado.
4. APK de prueba solo si la compilación se completa correctamente.
5. Pasos de prueba concretos para confirmar que el FAB abre y cierra el panel.
