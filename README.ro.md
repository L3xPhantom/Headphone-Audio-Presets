# Preseturi audio pentru căști

[Română](README.ro.md) · [English](README.md) · [Español](README.es.md)

Depozitul are două părți:

- **SoundPreset Studio**, o aplicație web din [`web/`](web/) cu care reglezi și compari preseturi de egalizare pe sunetul redat în pagină.
- **Instalatoare Windows** pentru JVC HA-RX330 și seria Razer, care aplică un profil pe o ieșire audio prin Equalizer APO și HeSuVi.

Acestea sunt setări de preferință auditivă. Nu reprezintă o calibrare măsurată. Profilul Razer nu a fost validat pe toate modelele.

## SoundPreset Studio (aplicația web)

![SoundPreset Studio cu playerul audio, spectrul în timp real, curba egalizatorului cu glisoarele sale și lista de preseturi](docs/soundpreset-studio.png)

### Ce face

- Redă un fișier audio propriu (ales sau tras în pagină; orice format pe care îl poate decoda browserul) sau o buclă demonstrativă sintetizată de aplicație. Nu include muzică.
- Afișează spectrul în timp real al semnalului egalizat, curba calculată a egalizatorului, amplificarea maximă și un avertisment de distorsiune prin limitare (clipping).
- Are comenzi pentru bași, voce și înalte, un egalizator cu 10 benzi (31 Hz – 16 kHz) și o preamplificare care poate fi stabilită automat, ca să rămână rezervă de nivel.
- Poți ocoli egalizatorul, îl poți reseta și poți compara două reglaje în pozițiile A și B.
- Preseturile tale se salvează în browser: le poți salva, redenumi, actualiza și șterge (cu anulare).
- Este disponibilă în română, engleză și spaniolă.

### Preseturi incluse

Generale: Echilibrat, Bas adânc, Voci clare, Jocuri, Cinema, Cald.
Pentru căști: JVC HA-RX330, Razer Series.

Profilurile JVC și Razer din aplicația web folosesc **aceleași reglaje de egalizare**. Instalatoarele Windows diferă doar prin răspunsul impulsional HeSuVi folosit, iar acele fișiere nu fac parte din depozit, așa că aplicația web nu reproduce diferența.

### Partajare, export și import

| Acțiune | Format |
| --- | --- |
| Partajare | Un link care conține numele și reglajele presetului după `#`. Cine îl deschide poate aplica sau ignora presetul. |
| Export JSON | Reglajele curente sau toate preseturile tale, într-un fișier JSON `soundpreset-studio`. |
| Export pentru Equalizer APO | Un fișier text cu liniile `Preamp` și `Filter` pentru reglajele curente. |
| Import | Un fișier JSON exportat de aplicație sau text AutoEQ pentru egalizator parametric (`ParametricEQ.txt`), lipit sau deschis ca fișier. Textul AutoEQ `GraphicEQ` nu este acceptat. |

### Folosirea unui export în Equalizer APO

1. Exportă reglajele curente pentru Equalizer APO.
2. Copiază fișierul în `C:\Program Files\EqualizerAPO\config` (Windows poate cere drepturi de administrator).
3. Adaugă în `config.txt`, din același dosar, o linie cu numele fișierului tău:

   ```
   Include: presetul-meu.txt
   ```

4. Pentru a reveni, șterge linia.

Dacă pe aceeași ieșire este deja activ unul dintre instalatoarele Windows de mai jos, cele două egalizări se adună.

### Confidențialitate

Sunetul este procesat în browser și nu este încărcat nicăieri. Aplicația nu are conturi și nu folosește instrumente de analiză a traficului. Preseturile tale și ultima sesiune rămân în stocarea locală a browserului; fișierul audio nu este păstrat. Versiunea de producție stabilește o politică de securitate a conținutului (CSP) care blochează conexiunile către alte site-uri.

### Limite

- Este procesat doar sunetul redat în pagină. Aplicația nu modifică sunetul sistemului sau al altor programe.
- Nu este o calibrare: nu se măsoară nici căștile, nici auzul tău.
- Testele automate în browser acoperă doar Chromium (desktop, plus un ecran de telefon emulat pentru aspect). Alte browsere și telefoanele reale nu au fost testate.

## Instalatoare Windows

### Instalare

Descarcă executabilul dorit din pagina [Releases](../../releases). Interfața instalatoarelor este disponibilă în română, engleză și spaniolă.

1. Instalează [Equalizer APO](https://sourceforge.net/projects/equalizerapo/) și [HeSuVi](https://sourceforge.net/projects/hesuvi/) din paginile oficiale.
2. În **Device Selector** din Equalizer APO, bifează ieșirea audio folosită de căști. Căștile pe jack pot apărea ca Speakers sau Realtek.
3. Deschide instalatorul, reîncarcă lista de dispozitive, selectează aceeași ieșire și aplică profilul. Confirmă solicitarea de administrator Windows.
4. Repornește Windows dacă efectul nu se aude imediat. Butonul de restaurare revine la configurația salvată.

Configurația anterioară Equalizer APO este salvată, iar celelalte ieșiri o păstrează. Executabilele nu sunt semnate și nu includ instalatoarele sau răspunsurile impulsionale ale proiectelor terțe.

### Profiluri

Ambele profiluri folosesc un filtru low shelf de +3,5 dB la 75 Hz, −2 dB la 250 Hz, +1,5 dB la 2200 Hz și o preamplificare de −5 dB. Profilul JVC folosește răspunsul `dh+` din HeSuVi. Profilul Razer folosește `razer.wav` și poate fi aplicat pe o ieșire Razer, de exemplu Kraken V4 Game.

Acestea sunt setări de preferință auditivă. Nu reprezintă o calibrare măsurată. Profilul Razer nu a fost validat pe toate modelele.

### Compilare și verificare

Pe Windows cu compilatorul C# din .NET Framework 4, rulează `.\build.ps1` în PowerShell. Se generează `JVC-RX330-Setup.exe` și `Razer-Series-Setup.exe`.

Executabilele au fost compilate, iar fișierele de configurare generate au fost verificate local. Redarea audio și instalarea pe alt calculator nu au fost testate.

## Dezvoltarea aplicației web

### Cerințe

[Node.js](https://nodejs.org/) 22 (de la 22.22.2), 24 (de la 24.15) sau 26 și mai nou, cu npm.

### Instalare și pornire

```sh
cd web
npm ci
npm run dev
```

Deschide adresa afișată în terminal.

### Verificări și teste

Comenzile se rulează în `web/`:

```sh
npm run lint
npm run typecheck
npm test                          # teste unitare (npm run test:watch pentru rulare continuă)
npx playwright install chromium   # o singură dată, înainte de testele în browser
npm run test:engine               # motorul audio într-un browser real
npm run build
npm run test:e2e                  # testele aplicației, pe versiunea compilată
```

### Versiunea de producție

`npm run build` generează un site static în `web/dist`; `npm run preview` îl servește local. Căile către resurse sunt relative, deci site-ul funcționează și dintr-un subdosar.

### Structura proiectului

```text
web/
  src/
    contracts.ts   tipuri și limite comune tuturor părților
    dsp/           motorul Web Audio, calculul filtrelor, bucla demonstrativă
    presets/       preseturi incluse, stocare, partajare, import și export
    ui/            componente React
    i18n/          texte în română, engleză și spaniolă
  e2e/
    engine/        teste în browser pentru motorul audio
    app/           teste cap la cap pentru aplicație
.github/workflows/ verificări și publicare manuală pe Pages
PresetSetup.cs     instalatorul Windows
Translations.cs    textele instalatorului
build.ps1          compilează ambele instalatoare
```

### Publicarea pe GitHub Pages

Aplicația web nu este publicată încă. Pentru a o publica:

1. În depozitul de pe GitHub, deschide **Settings → Pages** și alege la **Source** opțiunea **GitHub Actions**.
2. Deschide **Actions → Deploy web app to GitHub Pages** și apasă **Run workflow**.

Publicarea are loc numai când acest flux este pornit manual.
