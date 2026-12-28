# Headphone Audio Presets

[Română](README.ro.md) · [English](README.md) · [Español](README.es.md)

Windows preset installers for JVC HA-RX330 and the Razer series. Each installer offers Romanian, English and Spanish.

## Download and setup

Get the appropriate executable from the [Releases page](../../releases).

1. Install [Equalizer APO](https://sourceforge.net/projects/equalizerapo/) and [HeSuVi](https://sourceforge.net/projects/hesuvi/) from their official pages.
2. In Equalizer APO's **Device Selector**, enable the playback output connected to your headphones. Analog headphones may appear as Speakers or a Realtek device.
3. Open the preset installer, reload the device list, select the same output, and apply the preset. Approve the Windows administrator prompt.
4. Restart Windows if the change is not immediately audible. Use **Restore** to return to the saved configuration.

The setup backs up the previous Equalizer APO configuration. Other outputs retain their previous configuration. The programs are unsigned and do not bundle third-party installers or impulse responses.

## Profiles

Both profiles use a +3.5 dB low shelf at 75 Hz, −2 dB at 250 Hz, +1.5 dB at 2200 Hz, and a −5 dB preamp. The JVC preset uses HeSuVi's `dh+` response. The Razer preset uses `razer.wav` and can be applied to a Razer output such as Kraken V4 Game.

These are listening-preference presets. They are not measured headphone corrections. The Razer Series preset has not been validated on every Razer model.

## Build and verification

On Windows with the .NET Framework 4 C# compiler, run ` .\build.ps1 ` in PowerShell. It creates `JVC-RX330-Setup.exe` and `Razer-Series-Setup.exe`.

The executables were compiled and their generated configuration files checked locally. Audio playback and installation on another PC have not been tested.
