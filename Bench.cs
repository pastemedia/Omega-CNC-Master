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
    private static Task Run(string exe,string dir,params string[] operations)=>ExecuteAvr(exe,dir,false,operations);
    private static async Task ExecuteAvr(string exe,string dir,bool mega,string[] operations)
    {
        var info=new ProcessStartInfo(exe) { UseShellExecute=false, CreateNoWindow=true, WorkingDirectory=dir, RedirectStandardError=true, RedirectStandardOutput=true };
        foreach(string option in new[]{"-c","usbasp","-p",mega?"m2560":"m328p","-B","10"}.Concat(operations))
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
    // Read-only path. Only the fixed target enum and a request ID cross the bridge.
    private static readonly string[] SnapshotArgs = {
        "-A","-n","-U","signature:r:id.bin:r","-U","lfuse:r:low.bin:r",
        "-U","hfuse:r:high.bin:r","-U","efuse:r:ext.bin:r","-U","lock:r:lock.bin:r",
        "-U","eeprom:r:ee.bin:r","-U","flash:r:before.bin:r"
    };
    private static readonly string[] IdentifyArgs = { "-n","-U","signature:r:id.bin:r" };
    private static string Identify(bool mega,byte[] bytes)
    {
        var signature=Convert.ToHexString(bytes);
        if(signature!=(mega?"1E9801":"1E950F"))throw new IOException("Signature differs from the requested chip.");
        return signature;
    }
    private static object Snapshot(bool mega,Func<string,byte[]> read)
    {
        byte[] Field(string key,int length)
        {
            byte[] bytes=read(key);
            if(bytes.Length!=length)throw new IOException("Incomplete "+key+" read. Discard the capture.");
            return bytes;
        }
        var signature=Identify(mega,Field("id",3));
        var config=new[]{"low","high","ext","lock"}.Select(k=>(int)Field(k,1)[0]).ToArray();
        return new { signature,config,flash=Field("before",mega?262144:32768),eeprom=Field("ee",mega?4096:1024) };
    }
    private async Task Capture(CoreWebView2 core,string request,bool mega,bool identify=false)
    {
        var title=window.Title;
        string dir=null;
        object snapshot=null;
        string error="Capture cancelled.";
        busy=true;
        try
        {
            var picker=new Microsoft.Win32.OpenFileDialog { Title="Choose trusted AVRDUDE for a USBasp read",Filter="AVRDUDE|avrdude.exe" };
            if(picker.ShowDialog(window)!=true)return;
            string chip=mega?"ATmega2560":"ATmega328P";
            var scope=identify?"Read only the three-byte device signature.":"Read flash, EEPROM and configuration into the editor.";
            if(MessageBox.Show(window,$"Read {chip} on an isolated USBasp fixture? ISP resets the target. Disconnect machinery, drivers and tools first. Confirm the supply, signal levels and ISP wiring. {scope} Only read hardware you are authorized to inspect.",identify?"Identify controller":"Read controller memory",MessageBoxButton.YesNo,MessageBoxImage.Warning,MessageBoxResult.No)!=MessageBoxResult.Yes)return;
            dir=Directory.CreateTempSubdirectory("OmegaRead").FullName;
            window.Title="Omega CNC Studio — Reading "+chip+". Keep connected.";
            await ExecuteAvr(picker.FileName,dir,mega,identify?IdentifyArgs:SnapshotArgs);
            snapshot=identify ? new {signature=Identify(mega,File.ReadAllBytes(Path.Combine(dir,"id.bin")))} : Snapshot(mega,k=>File.ReadAllBytes(Path.Combine(dir,k+".bin")));
            error=null;
        }
        catch(Exception ex)
        {
            error="Read failed. Check the target, programmer, power and AVRDUDE version.";
            MessageBox.Show(window,ex.Message,"Controller read stopped");
        }
        finally
        {
            if(dir!=null)try{Directory.Delete(dir,true);}catch(Exception){MessageBox.Show(window,"Private temporary data remains in "+dir+". Secure the folder.","Cleanup incomplete");}
            window.Title=title;
            busy=false;
            core.PostWebMessageAsJson(System.Text.Json.JsonSerializer.Serialize(new {request,snapshot,error}));
        }
    }
    // Fixed three-pulse PB5 fixture test. The page cannot supply executable bytes.
    private const string FixtureHex = """
:10000000259A33E02D9A00E010E022E001501040E4
:100010002040E1F72D9800E010E022E00150104070
:100020002040E1F73A9571F700E010E02AE0015036
:0800300010402040E1F7E5CF8C
:00000001FF
""";

    private static byte[] FixtureFlash()
    {
        var expected=Enumerable.Repeat((byte)255,32768).ToArray();
        foreach(string row in FixtureHex.Split('\n')){
            var line=Convert.FromHexString(row.Trim()[1..]);
            if(line.Length!=line[0]+5 || line.Sum(b=>(int)b)%256!=0)
                throw new IOException("Invalid internal fixture image.");
            if(line[3]==0)Array.Copy(line,4,expected,(line[1]<<8)|line[2],line[0]);
        }
        return expected;
    }
    private static bool MatchesFixture(Func<string,byte[]> baseline,Func<string,byte[]> after)
        =>after("before").SequenceEqual(FixtureFlash()) &&
          new[]{"id","low","high","ext","lock","ee"}.All(key=>baseline(key).SequenceEqual(after(key)));

    public async void Handle(object sender,CoreWebView2WebMessageReceivedEventArgs e)
    {
        if(busy || e.Source!="https://omega.invalid/index.html")return;
        string msg=e.TryGetWebMessageAsString();
        if(System.Text.RegularExpressions.Regex.IsMatch(msg,@"^identify:(328p|2560):[0-9a-f-]{36}$")){
            await Capture((CoreWebView2)sender,msg,msg.StartsWith("identify:2560:"),true);
            return;
        }
        if(System.Text.RegularExpressions.Regex.IsMatch(msg,@"^mcu:(328p|2560):[0-9a-f-]{36}$")){
            await Capture((CoreWebView2)sender,msg,msg.StartsWith("mcu:2560:"));
            return;
        }
        bool guided=System.Text.RegularExpressions.Regex.IsMatch(msg,@"^fixture-led:[0-9a-f-]{36}$");
        if(!guided && !msg.StartsWith("bench:"))return;
        object readback=null;
        string result="Cancelled before programming.";
        string title=window.Title;
        busy=true;
        string dir=null;
        try
        {
            bool inspect=msg=="bench:inspect", switches=msg=="bench:switch";
            int count=guided?3:0;
            if(!guided && !inspect && !switches && (!int.TryParse(msg[6..],out count) || count<1 || count>60))return;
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
            string hex=guided?FixtureHex+"\n":System.Text.Json.JsonSerializer.Deserialize<string>(await ((CoreWebView2)sender).ExecuteScriptAsync(switches?"switchTestHex()":$"blink({count})"));
            File.WriteAllText(Path.Combine(dir,"test.hex"),hex,System.Text.Encoding.ASCII);
            await Run(exe,dir,"-U","flash:w:test.hex:i","-U","flash:v:test.hex:i");
            if(guided){
                // A new directory prevents stale pre-write files from satisfying this read.
                string post=Directory.CreateDirectory(Path.Combine(dir,"post")).FullName;
                await ExecuteAvr(exe,post,false,SnapshotArgs);
                byte[] After(string key)=>File.ReadAllBytes(Path.Combine(post,key+".bin"));
                if(!MatchesFixture(Read,After))throw new IOException("Full readback mismatch. Keep the target isolated.");
                readback=Snapshot(false,After);
                result=null;
            }
            MessageBox.Show(window,"AVRDUDE verified the fixture test. Power down before disconnecting ISP or fitting switches. No machine firmware installed.");
        }
        catch(Exception ex){
            result="Operation stopped. Target state unknown. Inspect before retrying.";
            MessageBox.Show(ex.Message,"Bench operation stopped");
        }
        finally
        {
            busy=false;
            window.Title=title;
            if(dir!=null)try{Directory.Delete(dir,true);}catch(Exception){MessageBox.Show(window,"Secure temporary files in "+dir,"Cleanup incomplete");}
            if(guided)((CoreWebView2)sender).PostWebMessageAsJson(System.Text.Json.JsonSerializer.Serialize(new {request=msg,snapshot=readback,error=result}));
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
        if(!SnapshotArgs.Contains("-n")||SnapshotArgs.Any(x=>x.Contains(":w:")))return false;
        var programmed=FixtureFlash();
        byte[] After(string key)=>key=="before"?programmed:Read(key);
        if(!MatchesFixture(Read,After)||MatchesFixture(Read,Read))return false;
        programmed[^1]=0;
        if(MatchesFixture(Read,After))return false;
        programmed[^1]=255;
        if(MatchesFixture(Read,k=>k=="ee"?new byte[1024]:After(k)))return false;
        if(!IdentifyArgs.SequenceEqual(new[]{"-n","-U","signature:r:id.bin:r"}) || Identify(false,Read("id"))!="1E950F")return false;
        try { Identify(true,Read("id"));return false; } catch(IOException){}
        Snapshot(false,Read);
        Snapshot(true,k=>k switch {
            "id"=>new byte[]{0x1e,0x98,0x01},"before"=>new byte[262144],"ee"=>new byte[4096],_=>Read(k)
        });
        try { Snapshot(true,Read);return false; } catch(IOException){}
        foreach(var field in new[]{"id","low","high","ext","lock","ee","before"})
        {
            try { Snapshot(false,k=>k==field?Array.Empty<byte>():Read(k));return false; } catch(IOException){}
            if(Inspect(k=>k==field?Array.Empty<byte>():Read(k))==(true,true))return false;
            var changed=Read(field).ToArray();
            changed[changed.Length-1]=0;
            if(Inspect(k=>k==field?changed:Read(k))==(true,true))return false;
        }
        return true;
    }
    public bool IsBusy=>busy;
}
