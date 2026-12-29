using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;

namespace Omega;

// Query present USB device nodes only. Instance paths stay in this process.
internal sealed class UsbInventory(CoreWebView2 core)
{
    private const uint PresentUsb = 0x100 | 1; // PRESENT | ENUMERATOR
    [DllImport("cfgmgr32.dll", CharSet=CharSet.Unicode)]
    static extern uint CM_Get_Device_ID_List_SizeW(out uint size, string filter, uint flags);
    [DllImport("cfgmgr32.dll", CharSet=CharSet.Unicode)]
    static extern uint CM_Get_Device_ID_ListW(string filter, [Out] char[] buffer, uint size, uint flags);
    [DllImport("cfgmgr32.dll", CharSet=CharSet.Unicode)]
    static extern uint CM_Locate_DevNodeW(out uint node, string id, uint flags);
    [DllImport("cfgmgr32.dll")]
    static extern uint CM_Get_DevNode_Status(out uint status, out uint problem, uint node, uint flags);

    internal record Device(string id,int problem);
    internal static List<Device> Scan()
    {
        for(int attempt=0;attempt<3;attempt++)
        {
            if(CM_Get_Device_ID_List_SizeW(out uint size,"USB",PresentUsb)!=0 || size>1048576)
                break;
            var buffer=new char[size];
            uint result=CM_Get_Device_ID_ListW("USB",buffer,size,PresentUsb);
            if(result==26)continue; // CR_BUFFER_SMALL during hotplug
            if(result!=0)break;
            var devices=new List<Device>();
            foreach(var path in new string(buffer).Split('\0',StringSplitOptions.RemoveEmptyEntries))
            {
                // Skip MI_xx child interfaces on composite adapters.
                var ids=Regex.Match(path,@"^USB\\VID_([A-F0-9]{4})&PID_([A-F0-9]{4})\\",RegexOptions.IgnoreCase);
                if(!ids.Success)continue;
                int code=-1;
                if(CM_Locate_DevNodeW(out uint node,path,0)==0 &&
                   CM_Get_DevNode_Status(out uint status,out uint problem,node,0)==0)
                    code=(status & 0x400)!=0 ? (int)problem : 0;
                devices.Add(new Device((ids.Groups[1].Value+":"+ids.Groups[2].Value).ToUpperInvariant(),code));
            }
            return devices;
        }
        throw new InvalidOperationException("USB enumeration failed");
    }

    private bool scanning;
    public async void Handle(object sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if(e.Source!="https://omega.invalid/index.html" || scanning)return;
        try
        {
            string request=e.TryGetWebMessageAsString();
            if(!Regex.IsMatch(request,@"^usb-list:[a-f0-9-]{36}$"))return;
            scanning=true;
            try
            {
                List<Device> devices;
                try { devices=await Task.Run(Scan); }
                catch(Exception) { devices=null; }
                core.PostWebMessageAsJson(JsonSerializer.Serialize(new {request,devices}));
            }
            finally { scanning=false; }
        }
        catch(ArgumentException) { } // Other handlers use structured messages.
        catch(InvalidOperationException) { } // Window closed or message was not text.
        catch(COMException) { }
    }
}
