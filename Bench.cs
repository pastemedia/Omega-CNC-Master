using System;
using System.IO;
using System.Diagnostics;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using Microsoft.Web.WebView2.Core;

namespace Omega;
internal sealed class Bench(Window window)
{
    private bool busy;
    private static async Task Run(string exe,string dir,params string[] operations)
    {
        var info=new ProcessStartInfo(exe) { UseShellExecute=false, CreateNoWindow=true, WorkingDirectory=dir, RedirectStandardError=true, RedirectStandardOutput=true };
        foreach(string option in new[]{"-c","usbasp","-p","m328p","-B","10"}.Concat(operations))
            info.ArgumentList.Add(option);
        using var proc=Process.Start(info);
        var errors=proc.StandardError.ReadToEndAsync();
        var output=proc.StandardOutput.ReadToEndAsync();
        using var timeout=new CancellationTokenSource(TimeSpan.FromMinutes(3));
        try { await proc.WaitForExitAsync(timeout.Token); }
        catch(OperationCanceledException) { proc.Kill(true); throw new IOException("Programmer timed out. Check target condition before retrying."); }
        await output;
        string text=await errors;
        if(proc.ExitCode!=0)throw new IOException("AVRDUDE failed. Stop and inspect the connection and chip state.\n"+text.Substring(Math.Max(0,text.Length-1000)));
    }
    public async void Handle(object sender,CoreWebView2WebMessageReceivedEventArgs e)
    {
        if(busy || e.Source!="https://omega.invalid/index.html")return;
        string msg=e.TryGetWebMessageAsString();
        if(!msg.StartsWith("bench:"))return;
        string title=window.Title;
        busy=true;
        string dir=null;
        try
        {
            bool inspect=msg=="bench:inspect", switches=msg=="bench:switch";
            int count=0;
            if(!inspect && !switches && (!int.TryParse(msg[6..],out count) || count<1 || count>60))return;
            var picker=new Microsoft.Win32.OpenFileDialog { Title="Choose trusted AVRDUDE executable for USBasp",Filter="AVRDUDE|avrdude.exe" };
            if(picker.ShowDialog(window)!=true)return;
            if(MessageBox.Show(window,"Connect ONLY a separate factory-new ATmega328P on a bench fixture. Disconnect all motors, tools and machine wiring. Confirm regulated supply and PB5 indicator resistor. Remove all switch wiring during ISP. Read signature, fuses, lock bits, flash and EEPROM?","Isolated bench check",MessageBoxButton.YesNo,MessageBoxImage.Warning,MessageBoxResult.No)!=MessageBoxResult.Yes)return;
            dir=Directory.CreateTempSubdirectory("OmegaBench").FullName;
            var exe=picker.FileName;
            window.Title="Omega CNC Studio — Checking blank chip. Keep connected.";
            await Run(exe,dir,"-A","-n","-U","signature:r:id.bin:r","-U","lfuse:r:low.bin:r","-U","hfuse:r:high.bin:r","-U","efuse:r:ext.bin:r","-U","lock:r:lock.bin:r","-U","eeprom:r:ee.bin:r","-U","flash:r:before.bin:r");
            byte[] Read(string file)=>File.ReadAllBytes(Path.Combine(dir,file+".bin"));
            var (factory,erased)=Inspect(Read);
            if(inspect){
                string Hex(string file)=>Convert.ToHexString(Read(file));
                MessageBox.Show(window,$"Signature {Hex("id")}   Fuses L/H/E {Hex("low")}/{Hex("high")}/{Hex("ext")}   Lock {Hex("lock")}\nFactory profile match: {factory}\nFull flash and EEPROM erased: {erased}\nInspection only. No programming requested.","ATmega328P inspection");
                return;
            }
            string test=switches?"PB1/PB2/PB4 switch indicator":$"{count}-pulse PB5 LED";
            if(!factory||!erased)
                throw new IOException("Expected unlocked ATmega328P, factory fuses and fully erased flash and EEPROM. No write performed.");
            if(MessageBox.Show(window,$"Blank target detected. Write and verify the {test} test to this same chip? This erases flash. Do not unplug during the operation.","Program bench test",MessageBoxButton.YesNo,MessageBoxImage.Warning,MessageBoxResult.No)!=MessageBoxResult.Yes)return;
            window.Title="Omega CNC Studio — Writing fixture test. Keep connected.";
            string hex=System.Text.Json.JsonSerializer.Deserialize<string>(await ((CoreWebView2)sender).ExecuteScriptAsync(switches?"switchTestHex()":$"blink({count})"));
            File.WriteAllText(Path.Combine(dir,"test.hex"),hex,System.Text.Encoding.ASCII);
            await Run(exe,dir,"-U","flash:w:test.hex:i","-U","flash:v:test.hex:i");
            MessageBox.Show(window,"AVRDUDE verified the fixture test. Power down before disconnecting ISP or fitting switches. No machine firmware installed.");
        }
        catch(Exception ex){MessageBox.Show(ex.Message,"Bench operation stopped");}
        finally
        {
            busy=false;
            window.Title=title;
            if(dir!=null)try{Directory.Delete(dir,true);}catch(IOException){}catch(UnauthorizedAccessException){}
        }
    }
    private static (bool Factory,bool Erased) Inspect(Func<string,byte[]> Read)
    {
        var data=Read("before");
        var ee=Read("ee");
        var ext=Read("ext");
        var locks=Read("lock");
        bool erased=data.Length==32768 && data.All(v=>v==255) && ee.Length==1024 && ee.All(v=>v==255);
        bool factory=Read("id").SequenceEqual(new byte[]{0x1e,0x95,0x0f}) &&
            Read("low").SequenceEqual(new byte[]{0x62}) && Read("high").SequenceEqual(new byte[]{0xd9}) &&
            ext.Length==1 && (ext[0]&7)==7 && locks.Length==1 && (locks[0]&63)==63;
        return (factory,erased);
    }

    internal static bool CheckFixtureGuard()
    {
        var flash=Enumerable.Repeat((byte)255,32768).ToArray();
        var ee=Enumerable.Repeat((byte)255,1024).ToArray();
        byte[] Read(string key)=>key switch {
            "id"=>new byte[]{0x1e,0x95,0x0f},"low"=>new byte[]{0x62},"high"=>new byte[]{0xd9},
            "ext"=>new byte[]{0xff},"lock"=>new byte[]{0xff},"ee"=>ee,"before"=>flash,
            _=>throw new InvalidOperationException()
        };
        if(Inspect(Read)!=(true,true))return false;
        foreach(var field in new[]{"id","low","high","ext","lock","ee","before"})
        {
            if(Inspect(k=>k==field?Array.Empty<byte>():Read(k))==(true,true))return false;
            var changed=Read(field).ToArray();
            changed[changed.Length-1]=0;
            if(Inspect(k=>k==field?changed:Read(k))==(true,true))return false;
        }
        return true;
    }
    public bool IsBusy=>busy;
}
