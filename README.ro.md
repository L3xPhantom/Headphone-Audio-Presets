# Preseturi audio pentru căști

[Română](README.ro.md) · [English](README.md) · [Español](README.es.md)

Instalatoare Windows pentru JVC HA-RX330 și seria Razer. Interfața este disponibilă în română, engleză și spaniolă.

## Instalare

Descarcă executabilul dorit din [Releases](../../releases).

1. Instalează [Equalizer APO](https://sourceforge.net/projects/equalizerapo/) și [HeSuVi](https://sourceforge.net/projects/hesuvi/) din paginile oficiale.
2. În **Device Selector**, bifează ieșirea audio folosită de căști. Căștile pe jack pot apărea ca Speakers sau Realtek.
3. Deschide instalatorul, reîncarcă lista, selectează aceeași ieșire și aplică profilul. Confirmă solicitarea de administrator Windows.
4. Repornește Windows dacă efectul nu se aude imediat. Butonul de restaurare revine la configurația salvată.

Configurația anterioară este salvată, iar celelalte ieșiri o păstrează. Executabilele nu sunt semnate și nu includ instalatoarele sau răspunsurile impulsionale ale proiectelor terțe.

## Profiluri

Ambele profiluri folosesc +3,5 dB la 75 Hz, −2 dB la 250 Hz, +1,5 dB la 2200 Hz și preamplificare −5 dB. JVC folosește `dh+` din HeSuVi, iar Razer folosește `razer.wav`, de exemplu pe ieșirea Kraken V4 Game.

Acestea sunt setări de preferință auditivă. Nu reprezintă o calibrare măsurată. Profilul Razer nu a fost validat pe toate modelele.

## Compilare și verificare

Pe Windows cu compilatorul C# din .NET Framework 4, rulează ` .\build.ps1 ` în PowerShell. Se generează `JVC-RX330-Setup.exe` și `Razer-Series-Setup.exe`.

Compilarea și fișierele generate au fost verificate local. Instalarea și ascultarea pe alt calculator rămân netestate.
