# TinyASR en Monai

## Primer uso

El primer toque del micrófono descarga el modelo seleccionado y abre el micrófono al terminar. TinyASR es la opción inicial para español compatible. Whisper se usa en inglés, cuando TinyASR no está disponible o cuando se desactiva en Ajustes. Se respetan las preferencias explícitas de desactivación. Con NEXT_PUBLIC_TINYASR_PILOT=0 se puede excluir TinyASR antes de compilar.

Los modelos se almacenan en el navegador del dispositivo. La aplicación pide persistencia cuando está disponible y coordina las descargas entre pestañas mediante Web Locks. Si se borran datos del sitio o el navegador libera espacio, se recuperan los recursos que faltan al próximo uso. En Ajustes se puede eliminar la copia local. El próximo toque en el micrófono la recupera automáticamente.

## Paquete

Al compilar se recuperan los tres archivos oficiales de [TinyASR 388ffb2](https://github.com/dkaraush/tinyasr/tree/388ffb2eb7d3ba39d9c6b39272f2d6a47b1dc454) con licencia y avisos en public/tinyasr/. El comando `node scripts/prepare-tinyasr.mjs` recupera archivos ausentes, verifica su identidad Git y escribe el manifiesto SHA-256. Para cambiar de versión actualizar también la clave de caché en tinyasr-cache.ts y comprobar la ABI del Worker. El modelo, el detector Silero y el motor suman 35.024.679 bytes. La interfaz redondea a 36 MB. No forman parte de la precarga del shell.

El Worker usa WASM SIMD en un hilo, español fijo y PCM mono a 16 kHz. La sesión se crea antes de solicitar el micrófono y termina con el evento de fin de frase (eou) con texto, al pulsar detener o a los 15 s. No se usa el detector de idioma. Los parciales no pasan al parser. Se mantiene la confirmación de QuickAdd.

## Historial y privacidad

Ajustes → Voz → Historial de dictados reúne hasta 100 registros por usuario en IndexedDB del navegador. Cada uno incluye el audio, el texto, la cronología y, cuando se confirma un movimiento, la corrección final y el importe. Los registros de voz permanecen en el dispositivo al cerrar sesión. Borrar el historial antes de dejar un dispositivo compartido. El audio se exporta por separado del JSON. No se envía a entrenamiento. La sincronización habitual de movimientos confirmados sigue funcionando.

TinyASR genera parciales y usa audio WAV mono. Whisper conserva el formato original de MediaRecorder y genera el texto al finalizar. La vista provisional se muestra en el flujo del formulario. Probar con frases de 5 a 15 segundos, confirmar que el importe no se guarda durante la grabación y comparar el audio con la corrección del historial.

## Verificación del 31 de diciembre de 2026

- `node scripts/test-tinyasr-worker.mjs` produjo cero palabras con dos segundos de silencio.
- Con [voz sintética de Piper en español mexicano](https://github.com/rhasspy/piper-samples/blob/main/samples/es/es_MX/ald/medium/speaker_0.mp3) el Worker produjo 10 parciales no vacíos y 58 palabras finales en Node. Para repetir, convertir mediante `ffmpeg -i muestra.mp3 -ac 1 -ar 16000 -f f32le muestra.pcm` y ejecutar `node scripts/test-tinyasr-worker.mjs muestra.pcm`. Esto comprueba la ejecución, sin evaluar exactitud.
- `node scripts/check-tinyasr.mjs muestra.mp3` prueba la carga del AudioWorklet y la transcripción en Chromium. Usar BROWSER=webkit para WebKit. Ambos navegadores fallaron al arrancar en el entorno restringido.
- Webpack compiló con fuentes de prueba locales. Turbopack no pudo abrir un puerto. La verificación del manifiesto se ejecutó por separado sobre la salida de Webpack.

## Comparación pendiente

Ejecutar `node_modules/.bin/vite --config vitest.config.mts --host 127.0.0.1` y abrir /scripts/voice-benchmark.html en el puerto mostrado. Usar una sesión nueva por motor, seleccionar los mismos audios junto a un JSON como el siguiente y descargar los informes. Los nombres deben ser únicos y los importes se expresan en centavos.

```json
[
  { "file": "almuerzo.wav", "cents": 3500000 },
  { "file": "silencio.wav", "cents": null }
]
```

Usar las 100 muestras consentidas del [protocolo](../superpowers/plans/2026-12-31-monai-tinyasr.md). El banco reproduce bloques de 100 ms y mide desde el fin de la alimentación de audio. La aplicación real usa bloques de 20 ms. Revisar manualmente controles ambiguos, números mal reconocidos, memoria, tiempos de arranque y bytes transferidos. Un control con monto requiere inspección. Si hay errores de ejecución, investigar antes de comparar latencias.

En Safari de iOS y Chrome de Android instalar la PWA con conexión. Descargar el paquete, cerrar y reabrir en modo avión. Probar permisos rechazados, silencio, borrador editado, cierre manual y por tiempo, confirmación única y sincronización al reconectar. Verificar que no se envían grabaciones ni transcripciones a servicios de IA. Borrar el paquete y comprobar que el borrador, la cola y Whisper se conservan.

Siguen pendientes las mediciones en móviles y con el corpus colombiano.
