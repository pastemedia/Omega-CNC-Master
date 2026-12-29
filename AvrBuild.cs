using System;
using System.IO;
using System.Text.Json;
using System.Threading.Tasks;
using System.Diagnostics;
using System.Threading;
using System.Windows;
using Microsoft.Web.WebView2.Core;

namespace Omega;

internal sealed class AvrBuild(Window owner)
{
    public bool Busy { get; private set; }

    public async void Handle(object sender, CoreWebView2WebMessageReceivedEventArgs args)
    {
        if(args.Source!="https://omega.invalid/index.html")return;
        string msg;
        try { msg=args.TryGetWebMessageAsString(); } catch { return; }
        // Inventory only. Never run a PATH candidate or disclose installation paths.
        if(msg.StartsWith("build-tools:",StringComparison.Ordinal))
        {
            if(!Guid.TryParseExact(msg[12..],"D",out var token))return;
            var tools=await Task.Run(DetectTools);
            try { ((CoreWebView2)sender).PostWebMessageAsJson(JsonSerializer.Serialize(new {buildTools=token.ToString(),tools})); }
            catch(InvalidOperationException) { }
            catch(System.Runtime.InteropServices.COMException) { }
            return;
        }
        if(!msg.StartsWith("avrbuild:",StringComparison.Ordinal))return;
        var core=(CoreWebView2)sender;
        string id="";
        void Reply(string elf,string error)=>core.PostWebMessageAsJson(JsonSerializer.Serialize(new {avrBuild=id,elf,error}));
        bool acquired=false;
        try
        {
            using var request=JsonDocument.Parse(msg[9..]);
            var root=request.RootElement;
            id=Guid.Parse(root.GetProperty("id").GetString()).ToString();
            if(Busy)throw new IOException("Another build is running.");
            Busy=acquired=true;
            var mcu=root.GetProperty("mcu").GetString();
            var opt=root.GetProperty("opt").GetString();
            var code=root.GetProperty("source").GetString();
            Validate(mcu,opt,code);
            var compiler=Compiler(mcu);
            var picker=new Microsoft.Win32.OpenFileDialog {
                Title="Select "+compiler+" from a trusted toolchain for "+mcu,
                Filter="GCC|"+compiler,CheckFileExists=true,RestoreDirectory=true
            };
            if(picker.ShowDialog(owner)!=true){Reply(null,"Build cancelled.");return;}
            var path=picker.FileName;
            if(!Path.GetFileName(path).Equals(compiler,StringComparison.OrdinalIgnoreCase)||new Uri(path).IsUnc)
                throw new IOException("Select the local compiler for this target.");
            Reply(Convert.ToBase64String(await Compile(path,mcu,opt,code)),null);
        }
        catch(Exception e){ Reply(null,e.Message); }
        finally{ if(acquired)Busy=false; }
    }

    internal static string[] DetectTools()
    {
        var found=new System.Collections.Generic.HashSet<string>();
        var dirs=(Environment.GetEnvironmentVariable("PATH")??"").Split(Path.PathSeparator);
        foreach(var entry in dirs)
        {
            var dir=entry.Trim().Trim('"');
            if(dir.Length<3||!char.IsAsciiLetter(dir[0])||dir[1]!=':'||!Path.IsPathFullyQualified(dir))continue;
            foreach(var prefix in new[]{"avr","arm-none-eabi","xtensa-esp32-elf"})
                foreach(var suffix in new[]{"gcc","objcopy","size"})
                {
                    var name=prefix+"-"+suffix+".exe";
                    if(File.Exists(Path.Combine(dir,name)))found.Add(name);
                }
        }
        return [..found];
    }

    private static string Compiler(string mcu)=>mcu switch
    {
        "atmega328p" or "atmega2560"=>"avr-gcc.exe",
        "cortex-m0plus" or "cortex-m3"=>"arm-none-eabi-gcc.exe",
        "esp32"=>"xtensa-esp32-elf-gcc.exe",
        _=>throw new InvalidDataException("Unknown build target.")
    };

    private static void Validate(string mcu,string opt,string code)
    {
        Compiler(mcu);
        if(opt is not ("2" or "s")||
           string.IsNullOrEmpty(code)||code.Length>24000||code.Contains('\\')||code.Contains("??"))
            throw new InvalidDataException("Invalid build request.");
        foreach(var line in code.Split('\n')){
            if(!line.Contains('#'))continue;
            if(line is "#include <stdint.h>" or "#include <avr/pgmspace.h>" or "#ifndef OMEGA_HOST" or "#endif")continue;
            if(!line.StartsWith("#define OMEGA_",StringComparison.Ordinal)||line.LastIndexOf('#')!=0)
                throw new InvalidDataException("Unexpected compiler directive.");
        }
    }
    internal static async Task<byte[]> Compile(string path,string mcu,string opt,string code)
    {
        Validate(mcu,opt,code);
        var folder=Directory.CreateTempSubdirectory("OmegaBuild").FullName;
        try
        {
            await File.WriteAllTextAsync(Path.Combine(folder,"build.c"),code);
            var start=new ProcessStartInfo(path){
                WorkingDirectory=folder,UseShellExecute=false,CreateNoWindow=true,RedirectStandardError=true,
                ArgumentList={"-std=c99","-Wall","-Werror","-O"+opt}
            };
            var flags=start.ArgumentList;
            if(mcu.StartsWith("atmega",StringComparison.Ordinal))flags.Add("-mmcu="+mcu);
            else
            {
                using var stream=typeof(AvrBuild).Assembly.GetManifestResourceStream("Omega.analysis.ld");
                using var reader=new StreamReader(stream);
                await File.WriteAllTextAsync(Path.Combine(folder,"analysis.ld"),reader.ReadToEnd());
                if(mcu=="esp32")flags.Add("-mtext-section-literals");
                else { flags.Add("-mcpu="+mcu); flags.Add("-mthumb"); }
                flags.Add("-ffreestanding");
                flags.Add("-nostdlib");
                flags.Add("-Wl,-n,--build-id=none");
                flags.Add("-Wl,--defsym=OMEGA_CODE="+(mcu=="esp32"?"1074593792":mcu=="cortex-m3"?"134217728":"268435456"));
                flags.Add("-Wl,--defsym=OMEGA_RAM="+(mcu=="esp32"?"1073414144":"536870912"));
                flags.Add("-T");
                flags.Add("analysis.ld");
            }
            flags.Add("build.c");flags.Add("-o");flags.Add("build.elf");
            start.Environment["PATH"]=Path.GetDirectoryName(path)+Path.PathSeparator+Environment.GetEnvironmentVariable("PATH");
            using var process=Process.Start(start);
            var errors=process.StandardError.ReadToEndAsync();
            using var limit=new CancellationTokenSource(TimeSpan.FromSeconds(45));
            try{ await process.WaitForExitAsync(limit.Token); }
            catch(OperationCanceledException){
                if(!process.HasExited)process.Kill(true);
                throw new IOException("Compiler timed out.");
            }
            var log=await errors;
            if(process.ExitCode!=0)throw new IOException("GCC failed. "+log[..Math.Min(log.Length,1800)]);
            var file=Path.Combine(folder,"build.elf");
            if(new FileInfo(file).Length>65536)throw new IOException("Unexpected ELF size.");
            return await File.ReadAllBytesAsync(file);
        }
        finally{try{Directory.Delete(folder,true);}catch(IOException){}}
    }
}
