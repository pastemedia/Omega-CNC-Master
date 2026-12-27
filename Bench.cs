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
        busy=true;
        string dir=null;
        try
        {
            string msg=e.TryGetWebMessageAsString();
            if(!msg.StartsWith("bench:") || !int.TryParse(msg[6..],out int count) || count<1 || count>60)return;
            var picker=new Microsoft.Win32.OpenFileDialog { Title="Choose trusted AVRDUDE executable for USBasp",Filter="AVRDUDE|avrdude.exe" };
            if(picker.ShowDialog(window)!=true)return;
            if(MessageBox.Show(window,"Connect ONLY a separate factory-new ATmega328P on a bench fixture. Disconnect all motors, tools and machine wiring. Confirm safe power and PB5 LED resistor. Read signature, fuses and flash?","Isolated bench check",MessageBoxButton.YesNo,MessageBoxImage.Warning,MessageBoxResult.No)!=MessageBoxResult.Yes)return;
            dir=Directory.CreateTempSubdirectory("OmegaBench").FullName;
            var exe=picker.FileName;
            window.Title="Omega CNC Studio — Checking blank chip. Keep connected.";
            await Run(exe,dir,"-A","-n","-U","signature:r:id.bin:r","-U","lfuse:r:low.bin:r","-U","hfuse:r:high.bin:r","-U","flash:r:before.bin:r");
            byte[] Read(string file)=>File.ReadAllBytes(Path.Combine(dir,file+".bin"));
            var data=Read("before");
            if(!Read("id").SequenceEqual(new byte[]{0x1e,0x95,0x0f})||!Read("low").SequenceEqual(new byte[]{0x62})||!Read("high").SequenceEqual(new byte[]{0xd9})||data.Length!=32768||data.Any(v=>v!=255))
                throw new IOException("Expected a blank ATmega328P with factory clock and boot settings. No write performed.");
            if(MessageBox.Show(window,$"Blank target detected. Write and verify a {count}-pulse PB5 LED test to this same chip? This erases flash. Do not unplug during the operation.","Program bench test",MessageBoxButton.YesNo,MessageBoxImage.Warning,MessageBoxResult.No)!=MessageBoxResult.Yes)return;
            window.Title="Omega CNC Studio — Writing LED test. Keep connected.";
            string hex=System.Text.Json.JsonSerializer.Deserialize<string>(await ((CoreWebView2)sender).ExecuteScriptAsync($"blink({count})"));
            File.WriteAllText(Path.Combine(dir,"test.hex"),hex,System.Text.Encoding.ASCII);
            await Run(exe,dir,"-U","flash:w:test.hex:i","-U","flash:v:test.hex:i");
            MessageBox.Show(window,"AVRDUDE verified the LED test. Disconnect ISP safely and check the indicator. No machine firmware installed.");
        }
        catch(Exception ex){MessageBox.Show(ex.Message,"Bench operation stopped");}
        finally
        {
            busy=false;
            window.Title="Omega CNC Studio";
            if(dir!=null)try{Directory.Delete(dir,true);}catch(IOException){}
        }
    }
    public bool IsBusy=>busy;
}
