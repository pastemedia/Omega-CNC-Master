using System;
using System.IO;
using System.Windows;
using System.Reflection;
using Microsoft.Web.WebView2.Wpf;
using Microsoft.Web.WebView2.Core;

namespace Omega;
public static class Program
{
    [STAThread]
    public static int Main(string[] args)
    {
        var app = new Application();
        bool smoke=Array.IndexOf(args,"--smoke-test")>=0;
        if(smoke && !Bench.CheckFixtureGuard())return 5;
        if(smoke && !SerialCapture.CheckMonitor())return 6;
        SQLitePCL.raw.SetProvider(new SQLitePCL.SQLite3Provider_winsqlite3());
        var browser = new WebView2();
        var window = new Window { Title="Omega CNC Studio 12.2.0", Width=1320, Height=870, MinWidth=850, MinHeight=600, Content=browser, WindowStartupLocation=WindowStartupLocation.CenterScreen };
        window.Loaded += async (_,_) =>
        {
            try
            {
                string home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"OmegaCNC");
                if(smoke) home=Directory.CreateTempSubdirectory("OmegaSmoke").FullName;
                Directory.CreateDirectory(home);
                using var stream = typeof(Program).Assembly.GetManifestResourceStream("Omega.Omega.html");
                using var reader = new StreamReader(stream);
                string page = reader.ReadToEnd();
                var env = await CoreWebView2Environment.CreateAsync(null,Path.Combine(home,"Profile"));
                await browser.EnsureCoreWebView2Async(env);
                var core = browser.CoreWebView2;
                var inventory=new UsbInventory(core);
                core.WebMessageReceived+=inventory.Handle;
                if(smoke){UsbInventory.Scan();AvrBuild.DetectTools();}
                var bench=new Bench(window);
                var compiler=new AvrBuild(window);
                core.WebMessageReceived+=compiler.Handle;
                var capture=new SerialCapture(window,core);
                core.WebMessageReceived+=(s,e)=>{if(!capture.Busy)bench.Handle(s,e);};
                core.WebMessageReceived+=(s,e)=>{if(!bench.IsBusy)capture.Handle(s,e);};
                core.WebMessageReceived+=new Revisions(home).Handle;
                if(smoke){
                    core.NavigationCompleted+=async (_,nav)=>{
                        if(!nav.IsSuccess){app.Shutdown(2);return;}
                        var result=await core.ExecuteScriptAsync("typeof indCompare==='function' && typeof uwReview==='function' && typeof seqAudit==='function' && typeof fitReview==='function' && typeof journeyReview==='function' && typeof cvReview==='function' && typeof tmInspect==='function' && typeof lcmReview==='function' && typeof mhReport==='function' && typeof mpReview==='function' && typeof hbReview==='function' && typeof vcRecipe==='function' && typeof vpReplay==='function' && typeof ucRun==='function' && typeof pfDesign==='function' && typeof pc11Run==='function' && typeof rbReview==='function' && typeof lbFilterReview==='function' && typeof vxReview==='function' && typeof cwCreate==='function' && typeof uxAudit==='function' && typeof cyRun==='function' && typeof fmRun==='function' && typeof rcStudy==='function' && typeof hwReview==='function' && typeof cdReview==='function' && typeof flReview==='function' && typeof bxStudio==='function' && typeof mvStudio==='function' && typeof bdStudio==='function' && typeof lpWorkspace==='function' && typeof asmStudio==='function' && typeof lbStudio==='function' && typeof vlEditor==='function' && typeof genStudio==='function' && typeof firstAudit==='function' && typeof fdrReview==='function' && typeof pbrFiles==='function' && typeof ipbFiles==='function' && typeof fbcRun==='function' && typeof vtcRun==='function' && typeof bldClean==='function' && typeof fwpClean==='function' && typeof devReview==='function' && typeof cdxParse==='function' && typeof hubReview==='function' && typeof benchRun==='function' && typeof dvtClean==='function' && typeof fioClean==='function' && typeof mdbDecode==='function' && typeof hmiClean==='function' && typeof autoSuite==='function' && typeof setupMachineProject==='function' && typeof diagReview==='function' && typeof mcuReview==='function' && typeof ioReplay==='function' && typeof platformReview==='function' && typeof usbReview==='function' && typeof deployReview==='function' && typeof prodFiles==='function' && typeof fabRoute==='function' && typeof ibReview==='function' && typeof cbLayouts==='function' && typeof assistReport==='function' && typeof linkReview==='function' && typeof dcReview==='function' && typeof cabReview==='function' && typeof dtRun==='function' && typeof ebInspect==='function' && typeof stationFamily==='function' && typeof rigPlan==='function' && typeof engineeringZip==='function' && typeof labRun==='function' && typeof configDiagnostics==='function' && typeof programmingPlan==='function' && typeof studyRoutes==='function' && typeof carrierBudget==='function' && typeof componentReview==='function' && typeof shiftSettings==='function' && typeof linePlan==='function' && typeof finishPlan==='function' && typeof guideReport==='function' && typeof axisTrace==='function' && typeof prepAudit==='function' && typeof auditRack==='function' && typeof layoutPlan==='function' && typeof machineBuilder==='function' && typeof blockEditor==='function' && typeof imageReview==='function' && switchTestHex().includes(':00000001FF') && typeof boardSetup==='function' && cartonBlank(70,110,40,12,20,2).lines.length===13 && library.length===225 && wizardExamples.length===20 && reviewProject(wizardExamples[5]).rows.length>0 && plan(defaults('PAP-001')).n===8 && document.querySelectorAll('.card').length>0");
                        app.Shutdown(result=="true"?0:3);
                    };
                }
                window.Closing+=(_,e)=>e.Cancel=bench.IsBusy || capture.Busy || compiler.Busy;
                const string url = "https://omega.invalid/index.html";
                core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
                core.WebResourceRequested += (_,e) =>
                {
                    if(e.Request.Uri==url)
                        e.Response=env.CreateWebResourceResponse(new MemoryStream(System.Text.Encoding.UTF8.GetBytes(page)),200,"OK","Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store");
                };
                core.NavigationStarting += (_,e)=>e.Cancel=e.Uri!=url && !e.Uri.StartsWith("blob:https://omega.invalid/");
                core.NewWindowRequested += (_,e)=>e.Handled=true;
                core.DownloadStarting += (_,e)=> {
                    var picker=new Microsoft.Win32.SaveFileDialog { FileName=Path.GetFileName(e.ResultFilePath), OverwritePrompt=true };
                    if(picker.ShowDialog(window)==true)e.ResultFilePath=picker.FileName;
                    else e.Cancel=true;
                    e.Handled=true;
                };
                core.Navigate(url);
            }
            catch(Exception ex)
            {
                if(smoke){Console.Error.WriteLine(ex);app.Shutdown(4);return;}
                MessageBox.Show("Omega could not start. Check Microsoft Edge WebView2 Runtime or open Omega.html.\n"+ex.Message,"Omega CNC Studio");
                window.Close();
            }
        };
        window.Closed += (_,_)=>browser.Dispose();
        return app.Run(window);
    }
}
