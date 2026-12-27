using System;
using System.IO.Ports;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Diagnostics;
using System.Windows;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;

namespace Omega;

// Explicitly initiated capture from an isolated, already-streaming test fixture.
internal sealed class SerialCapture(Window window, CoreWebView2 core)
{
    public bool Busy { get; private set; }
    static string[] Ports() => SerialPort.GetPortNames()
        .Where(p => System.Text.RegularExpressions.Regex.IsMatch(p, @"^COM[1-9][0-9]{0,3}$"))
        .OrderBy(p => p).ToArray();

    private static string Listen(string name)
    {
        using var port = new SerialPort(name, 115200, Parity.None, 8, StopBits.One)
        {
            DtrEnable=false, RtsEnable=false, Handshake=Handshake.None, ReadTimeout=200
        };
        port.Open();
        var buffer = new byte[512];
        var data = new StringBuilder();
        var timer = Stopwatch.StartNew();
        while (timer.ElapsedMilliseconds < 5000 && data.Length < 32768)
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
        if (Busy || e.Source!="https://omega.invalid/index.html") return;
        string request=e.TryGetWebMessageAsString();
        if (!request.StartsWith("listen:")) return;
        Busy=true;
        try
        {
            string name=request[7..];
            var ports=Ports();
            if (name=="")
                core.PostWebMessageAsJson(JsonSerializer.Serialize(new { serialPorts=ports }));
            else if (ports.Contains(name) && MessageBox.Show(window,
                $"Listen to {name} for up to five seconds? Opening a port can reset the controller. Use an isolated bench fixture with motors, tools and machine wiring disconnected.",
                "Receive only · 115200 baud",MessageBoxButton.YesNo,MessageBoxImage.Warning,MessageBoxResult.No)==MessageBoxResult.Yes)
            {
                string data=await Task.Run(()=>Listen(name));
                core.PostWebMessageAsJson(JsonSerializer.Serialize(new { serialText=data }));
            }
            else core.PostWebMessageAsJson("{\"serialError\":\"Capture cancelled or port unavailable.\"}");
        }
        catch (Exception)
        {
            core.PostWebMessageAsJson("{\"serialError\":\"Cannot read port. Check permissions, device and other applications.\"}");
        }
        finally { Busy=false; }
    }
}
