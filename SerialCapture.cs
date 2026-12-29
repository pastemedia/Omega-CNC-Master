using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO.Ports;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using Microsoft.Web.WebView2.Core;
using Microsoft.Win32;

namespace Omega;

// Only explicitly initiated receive sessions on a disconnected test fixture.
internal sealed class SerialCapture(Window window, CoreWebView2 core)
{
    public bool Busy { get; private set; }
    static readonly int[] Rates = [9600, 19200, 38400, 57600, 115200, 230400];
    static string[] Ports() => SerialPort.GetPortNames()
        .Where(p => Regex.IsMatch(p, @"^COM[1-9][0-9]{0,3}$"))
        .Distinct().OrderBy(p => p.Length).ThenBy(p => p).ToArray();

    // Registry records can outlive a device. Return hints only for enumerated ports.
    // Do not send registry paths or USB instance serial numbers to the editor.
    static Dictionary<string,string> AdapterHints(string[] ports)
    {
        var hints = new Dictionary<string,string>();
        if (ports.Length == 0) return hints;
        foreach (string bus in new[] {"USB", "FTDIBUS"})
        {
            try
            {
                using var root = Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Enum\" + bus);
                if (root == null) continue;
                foreach (string key in root.GetSubKeyNames())
                {
                    var ids = Regex.Match(key, @"^VID_([0-9A-F]{4})[&+]PID_([0-9A-F]{4})", RegexOptions.IgnoreCase);
                    if (!ids.Success) continue;
                    using var model = root.OpenSubKey(key);
                    if (model == null) continue;
                    foreach (string instance in model.GetSubKeyNames())
                    {
                        using var props = model.OpenSubKey(instance + @"\Device Parameters");
                        if (props?.GetValue("PortName") is not string port || !ports.Contains(port)) continue;
                        string hint = $"VID {ids.Groups[1].Value} · PID {ids.Groups[2].Value}";
                        if (hints.TryGetValue(port,out string prior) && hint!=prior) hint="Multiple USB records";
                        hints[port]=hint;
                    }
                }
            }
            catch (Exception) { /* Port capture remains available without metadata. */ }
        }
        return hints;
    }

    string monitorToken;
    CancellationTokenSource monitorStop;

    static string Listen(string name, int baud, int seconds, CancellationToken stop = default,
        Action<string,int,long> progress = null)
    {
        using var port = new SerialPort(name, baud, Parity.None, 8, StopBits.One)
        {
            DtrEnable=false, RtsEnable=false, Handshake=Handshake.None, ReadTimeout=200
        };
        port.Open();
        return Pump(port.Read,seconds,stop,progress);
    }

    static string Pump(Func<byte[],int,int,int> read, int seconds, CancellationToken stop,
        Action<string,int,long> progress)
    {
        var buffer = new byte[512];
        var data = new StringBuilder();
        var timer = Stopwatch.StartNew();
        int sent=0;
        long last=0;
        while (!stop.IsCancellationRequested && timer.ElapsedMilliseconds < seconds*1000 && data.Length < 32768)
        {
            try
            {
                int n=read(buffer,0,Math.Min(buffer.Length,32768-data.Length));
                data.Append(Encoding.ASCII.GetString(buffer,0,n));
            }
            catch (TimeoutException) { }
            long ms=timer.ElapsedMilliseconds;
            if (progress!=null && (ms-last>=200 || data.Length==32768))
            {
                progress(data.ToString(sent,data.Length-sent),sent,ms);
                sent=data.Length;
                last=ms;
            }
        }
        if (progress!=null && sent<data.Length)
            progress(data.ToString(sent,data.Length-sent),sent,timer.ElapsedMilliseconds);
        return data.ToString();
    }

    // Exercise the same receive pump during installer smoke tests without opening a port.
    internal static bool CheckMonitor()
    {
        using var cancel=new CancellationTokenSource();
        int received=0;
        bool ordered=true;
        void Collect(string part,int offset,long elapsed)
        {
            ordered &= offset==received;
            received+=part.Length;
        }
        int Read(byte[] buffer,int start,int count)
        {
            Array.Fill(buffer,(byte)65,start,count);
            return count;
        }
        string full=Pump(Read,10,CancellationToken.None,Collect);
        if (!ordered || received!=32768 || full.Length!=32768) return false;
        received=0;
        string partial=Pump((buffer,start,count)=>{
            buffer[start]=66;
            cancel.Cancel();
            return 1;
        },10,cancel.Token,Collect);
        return ordered && received==1 && partial=="B";
    }

    public async void Handle(object sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (e.Source!="https://omega.invalid/index.html") return;
        string request=e.TryGetWebMessageAsString();
        if (request.StartsWith("watch-stop:",StringComparison.Ordinal))
        {
            if (monitorToken!=null && request[11..]==monitorToken) monitorStop?.Cancel();
            return;
        }
        bool watch=request.StartsWith("watch:",StringComparison.Ordinal);
        if (!watch && !request.StartsWith("listen:",StringComparison.Ordinal)) return;
        var args=request[(watch?6:7)..].Split(':');
        string token=args.Length==4 && Regex.IsMatch(args[3],@"^[a-z0-9-]{1,50}$") ? args[3] : null;
        void Reply(object result) => core.PostWebMessageAsJson(JsonSerializer.Serialize(result));
        void Error(string message) => Reply(new {serialError=message,token});
        if (Busy) { Error("Another capture is in progress."); return; }
        Busy=true;
        try
        {
            int baud=115200, seconds=5;
            if ((watch || args.Length!=1) && (token==null || !int.TryParse(args[1],out baud) || !Rates.Contains(baud)
                || !int.TryParse(args[2],out seconds) || (watch ? seconds is not (10 or 30 or 60) : seconds is not (2 or 5 or 10))))
            {
                Error("Unsupported capture settings.");
                return;
            }
            string name=args[0];
            var ports=Ports();
            if (watch && name=="") { Error("Select an available port."); return; }
            if (name=="")
            {
                var hints=await Task.Run(()=>AdapterHints(ports));
                Reply(new {serialPorts=ports, hints, token});
            }
            else if (ports.Contains(name) && MessageBox.Show(window,
                $"Listen to {name} for up to {seconds} seconds? Opening a port can reset the controller. Use an isolated bench fixture with motors, tools and machine wiring disconnected.",
                $"Receive only · {baud} baud",MessageBoxButton.YesNo,MessageBoxImage.Warning,MessageBoxResult.No)==MessageBoxResult.Yes)
            {
                if (watch)
                {
                    using var cancel=new CancellationTokenSource();
                    monitorToken=token;
                    monitorStop=cancel;
                    try
                    {
                        void Progress(string chunk,int offset,long elapsed) =>
                            window.Dispatcher.Invoke(()=>Reply(new {token,port=name,baud,seconds,chunk,offset,elapsed}));
                        string captured=await Task.Run(()=>Listen(name,baud,seconds,cancel.Token,Progress));
                        string reason=cancel.IsCancellationRequested?"Stopped":captured.Length==32768?"Byte limit":"Time limit";
                        Reply(new {token,port=name,baud,seconds,complete=true,total=captured.Length,reason});
                    }
                    finally { monitorToken=null; monitorStop=null; }
                    return;
                }
                string data=await Task.Run(()=>Listen(name,baud,seconds));
                Reply(new {serialText=data, token, port=name, baud, seconds});
            }
            else Error("Capture cancelled or port unavailable.");
        }
        catch (Exception)
        {
            Error("Cannot read port. Check permissions, device and other applications.");
        }
        finally { Busy=false; }
    }
}
