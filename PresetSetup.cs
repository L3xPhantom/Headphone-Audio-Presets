using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows.Forms;
using Microsoft.Win32;

class Endpoint {
    public string Id, Name;
    public override string ToString() { return Name; }
}

class PresetSetup : Form {
#if RAZER
    const string Brand="Razer Series", PresetFolder="Razer-Series-Preset", ProfileTag="RAZER", Hrir="razer.wav";
    const string Subtitle="subtitleRazer";
#else
    const string Brand="JVC HA-RX330", PresetFolder="JVC-RX330-Preset", ProfileTag="JVC", Hrir="dh+.wav";
    const string Subtitle="subtitle";
#endif
    static readonly string Apo = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "EqualizerAPO");
    static readonly string Config = Path.Combine(Apo, "config");
    static readonly string Root = Path.Combine(Config, "config.txt");
    static readonly string HeSuVi = Path.Combine(Config, "HeSuVi");
    static readonly string Preset = Path.Combine(Config, PresetFolder);
    static readonly string Marker = "# " + PresetFolder + " Setup";
    static readonly string Render = @"SOFTWARE\Microsoft\Windows\CurrentVersion\MMDevices\Audio\Render";
    static readonly Encoding Utf8 = new UTF8Encoding(false);
    ComboBox devices;
    Label status;
    Button apply, selector, restore;
    Dictionary<Control,string> translated = new Dictionary<Control,string>();

    [STAThread] static void Main(string[] args) {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try {
            int lang;
            if (args.Length>1 && Int32.TryParse(args[args.Length-1],out lang) && lang>=0 && lang<=2) Tr.Language=lang;
            if (args.Length == 3 && args[0] == "--apply") {
                Guid id; if (!Guid.TryParse(args[1], out id)) throw new Exception(Tr.T("invalid"));
                ApplyPreset(id.ToString());
                MessageBox.Show(Tr.T("applied"), Brand, MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            if (args.Length == 2 && args[0] == "--restore") {
                Restore(); MessageBox.Show(Tr.T("restored"), Brand); return;
            }
            Application.Run(new PresetSetup());
        } catch (Exception e) { MessageBox.Show(e.Message, Brand, MessageBoxButtons.OK, MessageBoxIcon.Warning); }
    }
    static List<Endpoint> Outputs() {
        var result = new List<Endpoint>();
        using (var root = Registry.LocalMachine.OpenSubKey(Render)) {
            if (root == null) return result;
            foreach (string key in root.GetSubKeyNames()) {
                using (var d = root.OpenSubKey(key)) {
                    if (d == null || Convert.ToInt32(d.GetValue("DeviceState", 0)) != 1) continue;
                    using (var p = d.OpenSubKey("Properties")) {
                        if (p == null) continue;
                        string a = Convert.ToString(p.GetValue("{a45c254e-df1c-4efd-8020-67d146a850e0},2", "Audio"));
                        string b = Convert.ToString(p.GetValue("{b3f8fa53-0004-438e-9003-51a46e139bfc},6", ""));
                        result.Add(new Endpoint { Id=key.Trim('{','}').ToLowerInvariant(), Name=String.IsNullOrEmpty(b) ? a : a + " (" + b + ")" });
                    }
                }
            }
        }
        result.Sort((a,b) => String.Compare(a.Name,b.Name,StringComparison.CurrentCultureIgnoreCase));
        return result;
    }
    static bool Ready() { return File.Exists(Root) && File.Exists(Path.Combine(HeSuVi,"hesuvi.txt")) && File.Exists(Path.Combine(HeSuVi,"hrir",Hrir)) && File.Exists(Path.Combine(HeSuVi,"hrir","44",Hrir)); }
    static void Write(string file, string text) { File.WriteAllText(file,text,Utf8); }
    static string BackupName(string rootText) {
        var m=Regex.Match(rootText,@"(?m)^# Backup: (config\."+ProfileTag+@"-before-[0-9-]+\.txt)\s*$");
        if (!m.Success) throw new Exception(Tr.T("backupUnknown"));
        return m.Groups[1].Value;
    }
    static void ApplyPreset(string id) {
        if (!Ready()) throw new Exception(Tr.T("notReady"));
        bool found=false; foreach (var d in Outputs()) if (d.Id==id) found=true;
        if (!found) throw new Exception(Tr.T("disconnected"));
        string old=File.ReadAllText(Root);
        string backup;
        if (old.StartsWith(Marker)) {
            backup=BackupName(old);
            if (!File.Exists(Path.Combine(Config,backup))) throw new Exception(Tr.T("backupMissing"));
        } else {
            backup="config."+ProfileTag+"-before-" + DateTime.Now.ToString("yyyyMMdd-HHmmss-fff") + ".txt";
            File.Copy(Root,Path.Combine(Config,backup),false);
        }
        string owner=Path.Combine(Preset,"preset-owner.txt");
        if (Directory.Exists(Preset) && !File.Exists(owner)) throw new Exception(Tr.T("folderExists"));
        Directory.CreateDirectory(Preset);
        BuildPresetFiles(Preset, HeSuVi, id);
        string next=Marker+"\r\n# Backup: "+backup+"\r\nIf: (sizeof(regexSearch(\""+id+"\", tolower(deviceGuid))) > 0) and (sizeof(regexSearch(\"capture\", stage)) == 0)\r\n  Include: "+PresetFolder+"\\hesuvi.txt\r\nElse:\r\n  Include: "+backup+"\r\nEndIf:\r\n";
        Write(Root,next);
    }
    static void BuildPresetFiles(string destination, string sourceDir, string id) {
        string owner=Path.Combine(destination,"preset-owner.txt");
        Write(owner,Brand+" preset setup\r\n");
        // The user’s installed HeSuVi provides its own processing files and impulse responses.
        string[] names={"hesuvi","deact","eocc","incc","matrix","matrix5.1","move","lfc","mix","master","cfact","crofe","cfmaster","conn","gain"};
        foreach (string n in names) {
            string source=Path.Combine(sourceDir,n+".txt");
            if (!File.Exists(source)) throw new Exception(Tr.T("missingFile") + n + ".txt");
            File.Copy(source,Path.Combine(destination,n+".txt"),true);
        }
        Write(Path.Combine(destination,"devna.txt"),"Eval: device=\""+id+"\"\r\n");
        Write(Path.Combine(destination,"deact.txt"),"Eval: active=true\r\n");
        Write(Path.Combine(destination,"eocc.txt"),"Eval: enough=true\r\n");
        Write(Path.Combine(destination,"cfact.txt"),"Eval: usecf=false\r\n");
        foreach (string n in new string[]{"prelude","eqf","eqs","eqc","eqb"}) Write(Path.Combine(destination,n+".txt"),"# disabled\r\n");
        Write(Path.Combine(destination,"conv.txt"),"Convolution: "+Path.Combine(sourceDir,"hrir",Hrir)+"\r\n");
        Write(Path.Combine(destination,"conv44.txt"),"Convolution: "+Path.Combine(sourceDir,"hrir","44",Hrir)+"\r\n");
        Write(Path.Combine(destination,"postlude.txt"),"Stage: post-mix\r\nChannel: L R\r\nPreamp: -5 dB\r\nFilter: ON LS Fc 75 Hz Gain 3.5 dB\r\nFilter: ON PK Fc 250 Hz Gain -2 dB Q 0.9\r\nFilter: ON PK Fc 2200 Hz Gain 1.5 dB Q 0.9\r\n");
    }
    static void Restore() {
        string current=File.ReadAllText(Root);
        if (!current.StartsWith(Marker)) throw new Exception(Tr.T("changed"));
        string backup=Path.Combine(Config,BackupName(current));
        if (!File.Exists(backup)) throw new Exception(Tr.T("backupMissing"));
        File.Copy(backup,Root,true);
    }
    Label LabelAt(string text,int x,int y,int w,int h,int size,bool bold) {
        var l=new Label(); l.Text=text; l.SetBounds(x,y,w,h); l.ForeColor=Color.FromArgb(230,235,243);
        l.Font=new Font("Segoe UI",size,bold?FontStyle.Bold:FontStyle.Regular); Controls.Add(l); return l;
    }
    Button ButtonAt(string text,int x,int y,int w,int h,EventHandler click) {
        var b=new Button(); b.Text=text; b.SetBounds(x,y,w,h); b.FlatStyle=FlatStyle.Flat; b.FlatAppearance.BorderSize=0;
        b.BackColor=Color.FromArgb(44,61,82); b.ForeColor=Color.White; b.Font=new Font("Segoe UI",10,FontStyle.Bold); b.Click+=click; Controls.Add(b); return b;
    }
    static void Open(string target) { try { Process.Start(new ProcessStartInfo(target) { UseShellExecute=true }); } catch (Exception e) { MessageBox.Show(e.Message); } }
    static void Elevated(string args) {
        try { Process.Start(new ProcessStartInfo(Application.ExecutablePath,args) { UseShellExecute=true, Verb="runas" }); }
        catch (Exception e) { MessageBox.Show(Tr.T("startFailed")+e.Message); }
    }
    void Translate(Control control,string key) {
        translated[control]=key; control.Text=Tr.T(key);
    }
    void ChangeLanguage() {
        foreach (var item in translated) item.Key.Text=Tr.T(item.Value);
        RefreshState();
    }
    void RefreshState() {
        bool ready=Ready();
        status.Text=Tr.T(ready ? "ready" : "missing");
        apply.Enabled=ready && devices.SelectedItem!=null;
        selector.Enabled=File.Exists(Path.Combine(Apo,"DeviceSelector.exe"));
        restore.Enabled=File.Exists(Root) && File.ReadAllText(Root).StartsWith(Marker);
    }
    void Reload() {
        devices.Items.Clear(); foreach (var d in Outputs()) devices.Items.Add(d);
        if (devices.Items.Count>0) devices.SelectedIndex=0;
        RefreshState();
    }
    PresetSetup() {
        Text=Brand+" · Audio Setup"; ClientSize=new Size(650,420); FormBorderStyle=FormBorderStyle.FixedSingle;
        MaximizeBox=false; StartPosition=FormStartPosition.CenterScreen; BackColor=Color.FromArgb(19,25,35);
        LabelAt(Brand,24,18,420,40,25,true);
        var language=new ComboBox(); language.DropDownStyle=ComboBoxStyle.DropDownList;
        language.SetBounds(469,25,154,28); language.Items.AddRange(new object[]{"Română","English","Español"});
        language.SelectedIndex=Tr.Language; Controls.Add(language);
        Translate(LabelAt("",26,64,590,28,12,false),Subtitle);
        Translate(LabelAt("",26,103,590,24,11,true),"step1");
        ButtonAt("Equalizer APO",26,133,155,34,delegate { Open("https://sourceforge.net/projects/equalizerapo/files/latest/download"); });
        ButtonAt("HeSuVi",190,133,120,34,delegate { Open("https://sourceforge.net/projects/hesuvi/files/HeSuVi_2.0.0.1.exe/download"); });
        selector=ButtonAt("Device Selector",320,133,155,34,delegate { Open(Path.Combine(Apo,"DeviceSelector.exe")); });
        Translate(LabelAt("",26,186,600,25,11,true),"step2");
        devices=new ComboBox(); devices.DropDownStyle=ComboBoxStyle.DropDownList; devices.SetBounds(26,217,465,28); devices.Font=new Font("Segoe UI",10); Controls.Add(devices);
        Translate(ButtonAt("",501,214,122,34,delegate { Reload(); }),"reload");
        status=LabelAt("",26,253,595,42,10,false);
        apply=ButtonAt("",26,302,215,42,delegate {
            var d=devices.SelectedItem as Endpoint; if (d==null) return;
            if (MessageBox.Show(String.Format(Tr.T("applyQuestion"),d.Name),Tr.T("confirm"),MessageBoxButtons.YesNo,MessageBoxIcon.Question)==DialogResult.Yes) Elevated("--apply "+d.Id+" "+Tr.Language);
        });
        Translate(apply,"apply");
        restore=ButtonAt("",253,302,148,42,delegate {
            if (MessageBox.Show(Tr.T("restoreQuestion"),Tr.T("confirm"),MessageBoxButtons.YesNo)==DialogResult.Yes) Elevated("--restore "+Tr.Language);
        });
        Translate(restore,"restore");
        Translate(LabelAt("",26,364,600,40,9,false),"jack");
        language.SelectedIndexChanged+=delegate { Tr.Language=language.SelectedIndex; ChangeLanguage(); };
        devices.SelectedIndexChanged+=delegate { if(status!=null && apply!=null) RefreshState(); };
        Reload();
    }
}
