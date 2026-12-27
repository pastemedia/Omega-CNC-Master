using System;
using System.Collections.Generic;
using System.IO;
using System.Text.Json;
using Microsoft.Data.Sqlite;
using Microsoft.Web.WebView2.Core;

namespace Omega;

// Keep a second, bounded copy of explicit desktop saves outside the WebView profile.
internal sealed class Revisions(string home)
{
    public void Handle(object sender, CoreWebView2WebMessageReceivedEventArgs args)
    {
        if(args.Source!="https://omega.invalid/index.html")return;
        var core=(CoreWebView2)sender;
        try
        {
            string msg=args.TryGetWebMessageAsString();
            if(!msg.StartsWith("history:") || msg.Length>2_000_000)return;
            using var request=JsonDocument.Parse(msg[8..]);
            var root=request.RootElement;
            string op=root.GetProperty("op").GetString();
            string key=Guid.Parse(root.GetProperty("key").GetString()).ToString();
            var builder=new SqliteConnectionStringBuilder{DataSource=Path.Combine(home,"projects.db")};
            using var db=new SqliteConnection(builder.ConnectionString);
            db.Open();
            using var cmd=db.CreateCommand();
            cmd.CommandText="CREATE TABLE IF NOT EXISTS revisions(id INTEGER PRIMARY KEY, project TEXT NOT NULL, saved TEXT NOT NULL, body TEXT NOT NULL)";
            cmd.ExecuteNonQuery();
            cmd.Parameters.AddWithValue("$key",key);
            switch(op)
            {
                case "save":
                    using(var tx=db.BeginTransaction()){
                        cmd.Transaction=tx;
                        cmd.CommandText="""
                          INSERT INTO revisions(project,saved,body) VALUES ($key,$stamp,$json);
                          DELETE FROM revisions WHERE project=$key AND id NOT IN
                            (SELECT id FROM revisions WHERE project=$key ORDER BY id DESC LIMIT 12);
                          """;
                        cmd.Parameters.AddWithValue("$stamp",DateTime.UtcNow.ToString("O"));
                        cmd.Parameters.AddWithValue("$json",root.GetProperty("p").GetRawText());
                        cmd.ExecuteNonQuery();
                        tx.Commit();
                    }
                    break;
                case "remove":
                    cmd.CommandText="DELETE FROM revisions WHERE project=$key";
                    cmd.ExecuteNonQuery();
                    break;
                case "list":
                    cmd.CommandText="SELECT saved,body FROM revisions WHERE project=$key ORDER BY id DESC LIMIT 12";
                    using(var rows=cmd.ExecuteReader()){
                        var result=new List<object>();
                        while(rows.Read())result.Add(new {stamp=rows.GetString(0),json=rows.GetString(1)});
                        core.PostWebMessageAsJson(JsonSerializer.Serialize(new {key,history=result}));
                    }
                    break;
            }
        }
        catch(Exception) {core.PostWebMessageAsJson("{\"historyError\":true}");}
    }
}
