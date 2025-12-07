Instalación y uso (desarrollador)

1) Abrir Chrome y navegar a `chrome://extensions/`.
2) Activar "Modo desarrollador" (Developer mode).
3) Pulsar "Cargar descomprimida" (Load unpacked).
4) Seleccionar la carpeta `GeminiDownloaderExtension` que contiene `manifest.json`.
5) Abrir `https://myactivity.google.com/product/gemini` (o la URL correspondiente).
6) Deberías ver un botón flotante "⬇️ Descargar imágenes Gemini" abajo a la derecha.
7) Pulsa el botón: la extensión recorrerá los items, extraerá URLs y descargará las imágenes usando `chrome.downloads`.

Notas:
- La extensión usa las cookies de tu navegador, por eso puede descargar imágenes protegidas por sesión (Google).
- Si el DOM de la página cambia, puede que necesitemos ajustar el selector en `content.js` (actualmente usa `a.WFTFcf` y filtra por texto "Detalles").
- Revisa la consola del service worker (clic en "service worker" en la tarjeta de la extensión en chrome://extensions) si hay errores de descarga.

¿Quieres que adapte `collectGeminiImageUrls` exactamente a tu "Código Funcional GEMINI" para evitar roturas si Google cambia el DOM? Si sí, pega aquí ese código y lo adapto dentro de `content.js`.
