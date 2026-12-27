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
    public static void Main()
    {
        var app = new Application();
        var browser = new WebView2();
        var window = new Window { Title="Omega CNC Studio", Width=1320, Height=870, MinWidth=850, MinHeight=600, Content=browser, WindowStartupLocation=WindowStartupLocation.CenterScreen };
        window.Loaded += async (_,_) =>
        {
            try
            {
                string home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"OmegaCNC");
                Directory.CreateDirectory(home);
                using var stream = typeof(Program).Assembly.GetManifestResourceStream("Omega.Omega.html");
                using var reader = new StreamReader(stream);
                string page = reader.ReadToEnd();
                var env = await CoreWebView2Environment.CreateAsync(null,Path.Combine(home,"Profile"));
                await browser.EnsureCoreWebView2Async(env);
                var core = browser.CoreWebView2;
                var bench=new Bench(window);
                core.WebMessageReceived+=bench.Handle;
                window.Closing+=(_,e)=>e.Cancel=bench.IsBusy;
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
                MessageBox.Show("Omega could not start. Check Microsoft Edge WebView2 Runtime or open Omega.html.\n"+ex.Message,"Omega CNC Studio");
                window.Close();
            }
        };
        window.Closed += (_,_)=>browser.Dispose();
        app.Run(window);
    }
}
