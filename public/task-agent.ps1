# task-agent: runs this PC's own Claude Code (claude -p) for the "AI studio" of the marketing task tool.
# It asks the task server every 2 seconds for a writing request made by this account, runs Claude Code
# headless with the login already on this PC, and posts the text back. It never reads Claude credentials.
#
# Install (once per PC; the task web page shows this command with your token):
#   & ([scriptblock]::Create((New-Object Net.WebClient).DownloadString('<server>/task/task-agent.ps1'))) -Install -Server '<server>' -Token '<token>'
# Uninstall:
#   Remove-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name TaskAgent; then delete %LOCALAPPDATA%\task-agent
#
# Keep this file ASCII-only: Windows PowerShell 5.1 reads BOM-less scripts as ANSI.
param([switch]$Install, [string]$Server, [string]$Token)

$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:LOCALAPPDATA 'task-agent'
$self = Join-Path $dir 'task-agent.ps1'
$cfgPath = Join-Path $dir 'config.json'
$utf8 = New-Object System.Text.UTF8Encoding($false)
New-Item -ItemType Directory -Force $dir | Out-Null

if ($Install) {
  if (-not $Server -or -not $Token) { throw 'Install needs -Server and -Token' }
  if (-not (Get-Command claude -ErrorAction SilentlyContinue)) { throw 'Claude Code (claude) was not found on this PC. Install it and sign in first.' }
  (New-Object Net.WebClient).DownloadFile("$Server/task/task-agent.ps1", $self)
  [IO.File]::WriteAllText($cfgPath, (@{ server = $Server; token = $Token } | ConvertTo-Json), $utf8)
  # start with Windows
  Set-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name 'TaskAgent' `
    -Value "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$self`""
  # replace a running copy
  Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" |
    Where-Object { $_.CommandLine -like '*-File*task-agent.ps1*' -and $_.ProcessId -ne $PID } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Process powershell.exe -WindowStyle Hidden -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', "`"$self`""
  Write-Host 'Connected. You can close this window. The helper starts automatically with Windows.'
  return
}

if (-not $Server -or -not $Token) {
  $cfg = [IO.File]::ReadAllText($cfgPath, $utf8) | ConvertFrom-Json
  $Server = $cfg.server; $Token = $cfg.token
}

function Send-Agent($path, $obj) {
  $body = $utf8.GetBytes(($obj | ConvertTo-Json -Compress -Depth 5))
  $r = Invoke-WebRequest -UseBasicParsing -Method Post -Uri "$Server/task/api/studio/agent/$path" `
    -Headers @{ Authorization = "Bearer $Token" } -ContentType 'application/json; charset=utf-8' -Body $body -TimeoutSec 30
  # decode as UTF-8 ourselves; 5.1 guesses the charset wrong for Korean
  $utf8.GetString($r.RawContentStream.ToArray()) | ConvertFrom-Json
}

function Invoke-Claude($system, $prompt) {
  $sysFile = Join-Path $dir 'system.txt'
  [IO.File]::WriteAllText($sysFile, $system, $utf8)
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $env:ComSpec   # claude may be claude.cmd (npm) or claude.exe
  # --safe-mode: no CLAUDE.md, hooks, plugins or MCP servers of this PC leak into the copy; login still works
  # --tools "": writing only, no file or shell access
  $psi.Arguments = "/d /c claude -p --safe-mode --tools `"`" --system-prompt-file `"$sysFile`""
  $psi.WorkingDirectory = $dir
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $psi.RedirectStandardInput = $true
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.StandardOutputEncoding = $utf8
  $psi.StandardErrorEncoding = $utf8
  $p = [System.Diagnostics.Process]::Start($psi)
  $out = $p.StandardOutput.ReadToEndAsync()
  $err = $p.StandardError.ReadToEndAsync()
  $bytes = $utf8.GetBytes($prompt)
  $p.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
  $p.StandardInput.Close()
  if (-not $p.WaitForExit(300000)) { $p.Kill(); throw 'Claude Code did not finish within 5 minutes' }
  $text = $out.Result.Trim()
  if ($p.ExitCode -ne 0 -or -not $text) { throw ("claude exit " + $p.ExitCode + ": " + ($err.Result + ' ' + $text).Trim()) }
  $text
}

while ($true) {
  try {
    $job = (Send-Agent 'poll' @{}).data
    if ($job) {
      try { $res = @{ id = $job.id; result = (Invoke-Claude $job.system $job.prompt) } }
      catch { $res = @{ id = $job.id; error = "$_" } }
      Send-Agent 'result' $res | Out-Null
      continue
    }
  } catch {
    # token replaced or connection removed on the web page: stop until installed again
    if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 401) { exit 1 }
    Start-Sleep -Seconds 10
  }
  Start-Sleep -Seconds 2
}
