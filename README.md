# Headphone Audio Presets

[Română](README.ro.md) · [English](README.md) · [Español](README.es.md)

This repository has two parts:

- **SoundPreset Studio**, a web app in [`web/`](web/) for shaping and comparing equalizer presets on audio you play inside the page.
- **Windows preset installers** for JVC HA-RX330 and the Razer series, which apply a preset to a playback output through Equalizer APO and HeSuVi.

These are listening-preference presets. They are not measured headphone corrections. The Razer Series preset has not been validated on every Razer model.

## SoundPreset Studio (web app)

![SoundPreset Studio with the audio player, live spectrum, equalizer curve with its sliders, and preset list](docs/soundpreset-studio.png)

### What it does

- Plays your own audio file (chosen or dragged into the page; any format your browser can decode) or a demo loop synthesized by the app. No music is bundled.
- Shows the live spectrum of the equalized signal, the calculated EQ curve, the peak gain and a clipping warning.
- Offers bass, voice and treble controls, a 10-band equalizer (31 Hz to 16 kHz) and a preamp that can be set automatically to leave headroom.
- Lets you bypass the EQ, reset it, and compare two settings in slots A and B.
- Saves your own presets in the browser: save, rename, update and delete (with undo).
- Is available in Romanian, English and Spanish.

### Built-in presets

General: Balanced, Deep Bass, Vocal Clarity, Gaming, Cinema, Warm.
Headphone: JVC HA-RX330, Razer Series.

The JVC and Razer presets in the web app use **the same equalizer settings**. The Windows installers differ only in the HeSuVi impulse response they use, and those files are not part of this repository, so the web app does not reproduce that difference.

### Sharing, export and import

| Action | Format |
| --- | --- |
| Share | A link that carries the preset name and settings after `#`. Opening it lets you apply or dismiss the preset. |
| Export JSON | The current settings, or all your custom presets, in a `soundpreset-studio` JSON file. |
| Export for Equalizer APO | A text file with `Preamp` and `Filter` lines for the current settings. |
| Import | A JSON file exported by the app, or AutoEQ parametric EQ text (`ParametricEQ.txt`), pasted or opened as a file. AutoEQ `GraphicEQ` text is not supported. |

### Using an export in Equalizer APO

1. Export the current settings for Equalizer APO.
2. Copy the file to `C:\Program Files\EqualizerAPO\config` (Windows may ask for administrator permission).
3. Add a line to `config.txt` in that folder, with the name of your file:

   ```
   Include: my-preset.txt
   ```

4. To undo, remove that line.

If one of the Windows installers below is already active on the same output, the two equalizers add up.

### Privacy

Audio is processed in your browser and is not uploaded. The app has no account and no analytics. Custom presets and your last session are kept in the browser's local storage; the audio itself is not stored. The production build sets a Content Security Policy that blocks connections to other sites.

### Limits

- Only audio played inside the page is processed. The app does not change system sound or other applications.
- It is not a calibration: nothing is measured, neither your headphones nor your hearing.
- The automated browser tests cover Chromium only (desktop, plus an emulated phone screen for layout). Other browsers and physical phones have not been tested.

## Windows installers

### Download and setup

Get the appropriate executable from the [Releases page](../../releases). Each installer offers Romanian, English and Spanish.

1. Install [Equalizer APO](https://sourceforge.net/projects/equalizerapo/) and [HeSuVi](https://sourceforge.net/projects/hesuvi/) from their official pages.
2. In Equalizer APO's **Device Selector**, enable the playback output connected to your headphones. Analog headphones may appear as Speakers or a Realtek device.
3. Open the preset installer, reload the device list, select the same output, and apply the preset. Approve the Windows administrator prompt.
4. Restart Windows if the change is not immediately audible. Use **Restore** to return to the saved configuration.

The setup backs up the previous Equalizer APO configuration. Other outputs retain their previous configuration. The programs are unsigned and do not bundle third-party installers or impulse responses.

### Profiles

Both profiles use a +3.5 dB low shelf at 75 Hz, −2 dB at 250 Hz, +1.5 dB at 2200 Hz, and a −5 dB preamp. The JVC preset uses HeSuVi's `dh+` response. The Razer preset uses `razer.wav` and can be applied to a Razer output such as Kraken V4 Game.

These are listening-preference presets. They are not measured headphone corrections. The Razer Series preset has not been validated on every Razer model.

### Build and verification

On Windows with the .NET Framework 4 C# compiler, run `.\build.ps1` in PowerShell. It creates `JVC-RX330-Setup.exe` and `Razer-Series-Setup.exe`.

The executables were compiled and their generated configuration files checked locally. Audio playback and installation on another PC have not been tested.

## Developing the web app

### Requirements

[Node.js](https://nodejs.org/) 22 (22.22.2 or later), 24 (24.15 or later) or 26 and newer, with npm.

### Install and run

```sh
cd web
npm ci
npm run dev
```

Open the address printed in the terminal.

### Checks and tests

Run these in `web/`:

```sh
npm run lint
npm run typecheck
npm test                          # unit tests (npm run test:watch to watch)
npx playwright install chromium   # once, before the browser tests
npm run test:engine               # audio engine in a real browser
npm run build
npm run test:e2e                  # app tests, run against the build
```

### Production build

`npm run build` writes a static site to `web/dist`; `npm run preview` serves it locally. Asset paths are relative, so the site also works from a subfolder.

### Project structure

```text
web/
  src/
    contracts.ts   types and limits shared by all parts
    dsp/           Web Audio engine, filter maths, demo loop
    presets/       built-in presets, storage, sharing, import and export
    ui/            React components
    i18n/          Romanian, English and Spanish texts
  e2e/
    engine/        audio engine tests in the browser
    app/           end-to-end tests of the app
.github/workflows/ checks and manual Pages deployment
PresetSetup.cs     Windows installer
Translations.cs    installer texts
build.ps1          builds both installers
```

### Publishing to GitHub Pages

The web app is not published yet. To publish it:

1. In the repository on GitHub, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Open **Actions → Deploy web app to GitHub Pages** and choose **Run workflow**.

Deployment only happens when that workflow is started by hand.
