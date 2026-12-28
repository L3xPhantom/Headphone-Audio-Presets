# Perfiles de audio para auriculares

[Română](README.ro.md) · [English](README.md) · [Español](README.es.md)

Este repositorio tiene dos partes:

- **SoundPreset Studio**, una aplicación web en [`web/`](web/) para ajustar y comparar perfiles de ecualización sobre el audio que se reproduce en la propia página.
- **Instaladores para Windows** de JVC HA-RX330 y la serie Razer, que aplican un perfil a una salida de audio mediante Equalizer APO y HeSuVi.

Son ajustes de preferencia auditiva. No constituyen una calibración medida. El perfil Razer no se ha validado en todos los modelos.

## SoundPreset Studio (aplicación web)

![SoundPreset Studio con el reproductor de audio, el espectro en tiempo real, la curva del ecualizador con sus controles deslizantes y la lista de perfiles](docs/soundpreset-studio.png)

### Qué hace

- Reproduce un archivo de audio propio (elegido o arrastrado a la página; cualquier formato que tu navegador pueda decodificar) o un bucle de demostración sintetizado por la aplicación. No incluye música.
- Muestra el espectro en tiempo real de la señal ecualizada, la curva calculada del ecualizador, la ganancia máxima y un aviso de saturación (clipping).
- Ofrece controles de graves, voz y agudos, un ecualizador de 10 bandas (de 31 Hz a 16 kHz) y una preamplificación que puede ajustarse automáticamente para dejar margen.
- Permite omitir el ecualizador, restablecerlo y comparar dos ajustes en las posiciones A y B.
- Guarda tus perfiles en el navegador: puedes guardarlos, renombrarlos, actualizarlos y eliminarlos (con opción de deshacer).
- Está disponible en rumano, inglés y español.

### Perfiles incluidos

Generales: Equilibrado, Graves profundos, Voces claras, Juegos, Cine, Cálido.
Para auriculares: JVC HA-RX330, Razer Series.

Los perfiles JVC y Razer de la aplicación web usan **los mismos ajustes de ecualización**. Los instaladores para Windows solo se diferencian en la respuesta al impulso de HeSuVi que utilizan, y esos archivos no forman parte de este repositorio, así que la aplicación web no reproduce esa diferencia.

### Compartir, exportar e importar

| Acción | Formato |
| --- | --- |
| Compartir | Un enlace que lleva el nombre y los ajustes del perfil después de `#`. Quien lo abre puede aplicarlo o descartarlo. |
| Exportar JSON | Los ajustes actuales, o todos tus perfiles, en un archivo JSON `soundpreset-studio`. |
| Exportar para Equalizer APO | Un archivo de texto con líneas `Preamp` y `Filter` para los ajustes actuales. |
| Importar | Un archivo JSON exportado por la aplicación o texto de ecualizador paramétrico de AutoEQ (`ParametricEQ.txt`), pegado o abierto como archivo. No se admite el texto `GraphicEQ` de AutoEQ. |

### Usar una exportación en Equalizer APO

1. Exporta los ajustes actuales para Equalizer APO.
2. Copia el archivo en `C:\Program Files\EqualizerAPO\config` (Windows puede pedir permisos de administrador).
3. Añade a `config.txt`, en la misma carpeta, una línea con el nombre de tu archivo:

   ```
   Include: mi-perfil.txt
   ```

4. Para deshacer el cambio, borra esa línea.

Si en la misma salida ya está activo uno de los instaladores para Windows descritos más abajo, las dos ecualizaciones se suman.

### Privacidad

El audio se procesa en tu navegador y no se sube a ningún sitio. La aplicación no tiene cuentas ni analítica. Tus perfiles y la última sesión se conservan en el almacenamiento local del navegador; el audio no se guarda. La compilación de producción define una política de seguridad de contenido (CSP) que bloquea las conexiones con otros sitios.

### Limitaciones

- Solo se procesa el audio reproducido dentro de la página. La aplicación no modifica el sonido del sistema ni el de otros programas.
- No es una calibración: no se miden ni tus auriculares ni tu audición.
- Las pruebas automáticas en navegador cubren únicamente Chromium (escritorio y una pantalla de móvil emulada para el diseño). No se han probado otros navegadores ni teléfonos reales.

## Instaladores para Windows

### Instalación

Descarga el ejecutable deseado desde la página [Releases](../../releases). Los instaladores están disponibles en rumano, inglés y español.

1. Instala [Equalizer APO](https://sourceforge.net/projects/equalizerapo/) y [HeSuVi](https://sourceforge.net/projects/hesuvi/) desde sus páginas oficiales.
2. En **Device Selector** de Equalizer APO, activa la salida de audio que usan los auriculares. Los auriculares con cable pueden aparecer como Speakers o Realtek.
3. Abre el instalador, recarga la lista de dispositivos, selecciona la misma salida y aplica el perfil. Confirma la solicitud de administrador de Windows.
4. Reinicia Windows si el cambio no se oye de inmediato. El botón de restauración recupera la configuración guardada.

Se guarda la configuración anterior de Equalizer APO y las demás salidas la conservan. Los ejecutables no están firmados y no incluyen instaladores ni respuestas al impulso de terceros.

### Perfiles

Ambos perfiles usan un filtro low shelf de +3,5 dB a 75 Hz, −2 dB a 250 Hz, +1,5 dB a 2200 Hz y una preamplificación de −5 dB. El perfil JVC usa la respuesta `dh+` de HeSuVi. El perfil Razer usa `razer.wav` y puede aplicarse a una salida Razer como Kraken V4 Game.

Son ajustes de preferencia auditiva. No constituyen una calibración medida. El perfil Razer no se ha validado en todos los modelos.

### Compilación y verificación

En Windows con el compilador C# de .NET Framework 4, ejecuta `.\build.ps1` en PowerShell. Se generan `JVC-RX330-Setup.exe` y `Razer-Series-Setup.exe`.

Los ejecutables se compilaron y sus archivos de configuración generados se comprobaron localmente. La reproducción de audio y la instalación en otro equipo no se han probado.

## Desarrollo de la aplicación web

### Requisitos

[Node.js](https://nodejs.org/) 22 (desde 22.22.2), 24 (desde 24.15) o 26 y posteriores, con npm.

### Instalar y ejecutar

```sh
cd web
npm ci
npm run dev
```

Abre la dirección que aparece en la terminal.

### Comprobaciones y pruebas

Ejecuta estos comandos en `web/`:

```sh
npm run lint
npm run typecheck
npm test                          # pruebas unitarias (npm run test:watch para modo continuo)
npx playwright install chromium   # una sola vez, antes de las pruebas en navegador
npm run test:engine               # motor de audio en un navegador real
npm run build
npm run test:e2e                  # pruebas de la aplicación sobre la compilación
```

### Compilación de producción

`npm run build` genera un sitio estático en `web/dist`; `npm run preview` lo sirve en local. Las rutas de los recursos son relativas, por lo que el sitio también funciona desde una subcarpeta.

### Estructura del proyecto

```text
web/
  src/
    contracts.ts   tipos y límites comunes a todas las partes
    dsp/           motor Web Audio, cálculo de filtros, bucle de demostración
    presets/       perfiles incluidos, almacenamiento, compartir, importar y exportar
    ui/            componentes de React
    i18n/          textos en rumano, inglés y español
  e2e/
    engine/        pruebas en navegador del motor de audio
    app/           pruebas de extremo a extremo de la aplicación
.github/workflows/ comprobaciones y despliegue manual en Pages
PresetSetup.cs     instalador para Windows
Translations.cs    textos del instalador
build.ps1          compila los dos instaladores
```

### Publicar en GitHub Pages

La aplicación web todavía no está publicada. Para publicarla:

1. En el repositorio de GitHub, abre **Settings → Pages** y elige **GitHub Actions** en **Source**.
2. Abre **Actions → Deploy web app to GitHub Pages** y pulsa **Run workflow**.

El despliegue solo se produce cuando ese flujo de trabajo se inicia manualmente.
