using System;
using System.Collections.Generic;
using System.Globalization;

static class Tr {
    public static int Language = InitialLanguage();
    static int InitialLanguage() {
        string code=CultureInfo.CurrentUICulture.TwoLetterISOLanguageName;
        return code=="ro" ? 0 : code=="es" ? 2 : 1;
    }
    static readonly Dictionary<string,string[]> Text = new Dictionary<string,string[]> {
        {"subtitle", new[]{"Dolby Headphone · Bass și claritate vocală","Dolby Headphone · Bass and vocal clarity","Dolby Headphone · Graves y claridad vocal"}},
        {"subtitleRazer", new[]{"Virtualizare Razer · Bass și claritate vocală","Razer virtualization · Bass and vocal clarity","Virtualización Razer · Graves y claridad vocal"}},
        {"step1", new[]{"1. Instalează componentele necesare","1. Install the required components","1. Instala los componentes necesarios"}},
        {"step2", new[]{"2. Alege ieșirea audio și bifeaz-o și în Device Selector","2. Choose the audio output and enable it in Device Selector","2. Elige la salida de audio y actívala en Device Selector"}},
        {"reload", new[]{"Reîncarcă","Reload","Recargar"}},
        {"apply", new[]{"Aplică profilul","Apply preset","Aplicar perfil"}},
        {"restore", new[]{"Restaurează","Restore","Restaurar"}},
        {"jack", new[]{"Căștile pe jack apar de obicei ca Realtek / Speakers. Selectează ieșirea lor.","Wired headphones may appear as Realtek / Speakers. Select their output.","Los auriculares con cable pueden aparecer como Realtek / Speakers. Selecciona su salida."}},
        {"ready", new[]{"Componentele sunt găsite. Selectează ieșirea folosită de căști.","Components found. Select the output used by your headphones.","Componentes encontrados. Selecciona la salida de los auriculares."}},
        {"missing", new[]{"Instalează întâi Equalizer APO și HeSuVi din paginile oficiale.","Install Equalizer APO and HeSuVi from their official pages first.","Instala primero Equalizer APO y HeSuVi desde sus páginas oficiales."}},
        {"confirm", new[]{"Confirmare","Confirmation","Confirmación"}},
        {"applyQuestion", new[]{"Aplici profilul pe «{0}»? Configurația existentă va fi salvată. Verifică dacă această ieșire este activată în Device Selector.","Apply the preset to “{0}”? The existing configuration will be backed up. Check that this output is enabled in Device Selector.","¿Aplicar el perfil a «{0}»? Se guardará la configuración actual. Comprueba que esta salida esté activada en Device Selector."}},
        {"restoreQuestion", new[]{"Restaurezi configurația salvată?","Restore the saved configuration?","¿Restaurar la configuración guardada?"}},
        {"applied", new[]{"Profilul a fost instalat. Dacă sunetul nu se schimbă imediat, repornește Windows.","The preset was installed. Restart Windows if the sound does not change immediately.","El perfil se instaló. Reinicia Windows si el sonido no cambia de inmediato."}},
        {"restored", new[]{"Configurația anterioară a fost restaurată.","The previous configuration was restored.","Se restauró la configuración anterior."}},
        {"invalid", new[]{"Dispozitiv invalid.","Invalid device.","Dispositivo no válido."}},
        {"notReady", new[]{"Instalează mai întâi Equalizer APO și HeSuVi.","Install Equalizer APO and HeSuVi first.","Instala primero Equalizer APO y HeSuVi."}},
        {"disconnected", new[]{"Ieșirea audio selectată nu mai este conectată.","The selected audio output is no longer connected.","La salida de audio seleccionada ya no está conectada."}},
        {"backupUnknown", new[]{"Copia configurației anterioare nu poate fi identificată.","The previous configuration backup could not be identified.","No se pudo identificar la copia de la configuración anterior."}},
        {"backupMissing", new[]{"Lipsește copia configurației anterioare.","The previous configuration backup is missing.","Falta la copia de la configuración anterior."}},
        {"folderExists", new[]{"Folderul profilului există deja și nu va fi suprascris.","The preset folder already exists and will not be overwritten.","La carpeta del perfil ya existe y no se sobrescribirá."}},
        {"missingFile", new[]{"Fișier HeSuVi lipsă: ","Missing HeSuVi file: ","Falta el archivo de HeSuVi: "}},
        {"changed", new[]{"Configurația activă a fost modificată. Restaurarea automată a fost oprită.","The active configuration has changed. Automatic restoration was stopped.","La configuración activa cambió. Se detuvo la restauración automática."}},
        {"startFailed", new[]{"Operațiunea nu a pornit: ","The operation could not start: ","No se pudo iniciar la operación: "}}
    };
    public static string T(string key) { return Text[key][Language]; }
}
