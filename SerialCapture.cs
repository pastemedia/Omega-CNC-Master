using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO.Ports;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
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

    static string Listen(string name, int baud, int seconds)
    {
        using var port = new SerialPort(name, baud, Parity.None, 8, StopBits.One)
        {
            DtrEnable=false, RtsEnable=false, Handshake=Handshake.None, ReadTimeout=200
        };
        port.Open();
        var buffer = new byte[512];
        var data = new StringBuilder();
        var timer = Stopwatch.StartNew();
        while (timer.ElapsedMilliseconds < seconds*1000 && data.Length < 32768)
        {
            try
            {
                int n=port.Read(buffer,0,Math.Min(buffer.Length,32768-data.Length));
                data.Append(Encoding.ASCII.GetString(buffer,0,n));
            }
            catch (TimeoutException) { }
        }
        return data.ToString();
    }

    public async void Handle(object sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (e.Source!="https://omega.invalid/index.html") return;
        string request=e.TryGetWebMessageAsString();
        if (!request.StartsWith("listen:")) return;
        var args=request[7..].Split(':');
        string token=args.Length==4 && Regex.IsMatch(args[3],@"^[a-z0-9-]{1,50}$") ? args[3] : null;
        void Reply(object result) => core.PostWebMessageAsJson(JsonSerializer.Serialize(result));
        void Error(string message) => Reply(new {serialError=message,token});
        if (Busy) { Error("Another capture is in progress."); return; }
        Busy=true;
        try
        {
            int baud=115200, seconds=5;
            if (args.Length!=1 && (token==null || !int.TryParse(args[1],out baud) || !Rates.Contains(baud)
                || !int.TryParse(args[2],out seconds) || seconds is not (2 or 5 or 10)))
            {
                Error("Unsupported capture settings.");
                return;
            }
            string name=args[0];
            var ports=Ports();
            if (name=="")
            {
                var hints=await Task.Run(()=>AdapterHints(ports));
                Reply(new {serialPorts=ports, hints, token});
            }
            else if (ports.Contains(name) && MessageBox.Show(window,
                $"Listen to {name} for up to {seconds} seconds? Opening a port can reset the controller. Use an isolated bench fixture with motors, tools and machine wiring disconnected.",
                $"Receive only · {baud} baud",MessageBoxButton.YesNo,MessageBoxImage.Warning,MessageBoxResult.No)==MessageBoxResult.Yes)
            {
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
