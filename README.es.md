# Perfiles de audio para auriculares

[Română](README.ro.md) · [English](README.md) · [Español](README.es.md)

Instaladores para Windows de JVC HA-RX330 y la serie Razer. La interfaz está disponible en rumano, inglés y español.

## Instalación

Descarga el ejecutable deseado desde [Releases](../../releases).

1. Instala [Equalizer APO](https://sourceforge.net/projects/equalizerapo/) y [HeSuVi](https://sourceforge.net/projects/hesuvi/) desde sus páginas oficiales.
2. En **Device Selector**, activa la salida de audio que usan los auriculares. Los auriculares con cable pueden aparecer como Speakers o Realtek.
3. Abre el instalador, recarga la lista, selecciona la misma salida y aplica el perfil. Confirma la solicitud de administrador de Windows.
4. Reinicia Windows si el cambio no se oye de inmediato. El botón de restauración recupera la configuración guardada.

Se guarda la configuración anterior y las demás salidas la conservan. Los ejecutables no están firmados y no incluyen instaladores ni respuestas impulsionales de terceros.

## Perfiles

Ambos perfiles usan +3,5 dB a 75 Hz, −2 dB a 250 Hz, +1,5 dB a 2200 Hz y un preamplificador de −5 dB. JVC usa `dh+` de HeSuVi y Razer usa `razer.wav`, por ejemplo en la salida Kraken V4 Game.

Son ajustes de preferencia auditiva. No constituyen una calibración medida. El perfil Razer no se ha validado en todos los modelos.

## Compilación y verificación

En Windows con el compilador C# de .NET Framework 4, ejecuta ` .\build.ps1 ` en PowerShell. Se generan `JVC-RX330-Setup.exe` y `Razer-Series-Setup.exe`.

Los ejecutables se compilaron y se comprobaron sus archivos de configuración localmente. La instalación y la escucha en otro equipo siguen sin probarse.
