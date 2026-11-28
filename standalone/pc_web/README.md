# PC exhibition launcher

展示用は `start-exhibition.cmd` をダブルクリック。Edge / Chrome の専用ウィンドウで起動します。音の準備・実機調整・保存・診断については [PCアプリと調整手順](../../docs/shibasai2026/PC_APP.md) を参照してください。Python 3が自動で見つからない場合は `start-exhibition.ps1 -PythonPath 'C:\path\to\python.exe'` を使えます。

`start-ping.ps1` starts the current `web/` implementation on localhost and opens it in the default browser. It does not require internet access.

```powershell
powershell -ExecutionPolicy Bypass -File .\standalone\pc_web\start-ping.ps1
```

Use `-NoBrowser` when a kiosk browser is started separately. Logs are written to `%LOCALAPPDATA%\Ping`.
For diagnostics, `PING_RUNTIME_DIR` can override the log directory.

The first successful page load installs a service worker and caches the application shell plus the approved cleaned PING-PONG recording. This provides recovery when the local server is briefly unavailable, but the launcher remains the normal exhibition startup path.

[`RECOVERY.md`](RECOVERY.md) is the one-page exhibition checklist. `install-autostart.ps1` and `remove-autostart.ps1` prepare an optional Windows log-in startup entry. They are intentionally not run automatically: installing one changes the PC's startup configuration and must be confirmed on the actual exhibition PC.
