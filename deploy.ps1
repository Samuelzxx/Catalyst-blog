param(
  [string]$ProjectDir = 'C:\apps\catalyst-blog',
  [string]$ServiceName = 'catalyst-blog-api',
  [int]$Port = 3003,
  [string]$Domain = 'https://catalyst-blog.top',
  [switch]$Backup
)

$ErrorActionPreference = 'Stop'

function Exec([string]$cmd) {
  Write-Host ""
  Write-Host "> $cmd"
  $global:LASTEXITCODE = 0
  Invoke-Expression $cmd
  if ($LASTEXITCODE -ne 0) { throw "Command failed: $cmd" }
}

function Wait-ServiceState([string]$name, [string]$state, [int]$timeoutSec = 60) {
  $deadline = (Get-Date).AddSeconds($timeoutSec)
  while ((Get-Date) -lt $deadline) {
    $out = sc.exe query $name 2>$null | Out-String
    if ($out -match "STATE\s+:\s+\d+\s+$state") { return }
    Start-Sleep -Seconds 2
  }
  throw "Service $name did not reach state $state within ${timeoutSec}s"
}

if (!(Test-Path $ProjectDir)) { throw "ProjectDir not found: $ProjectDir" }

if ($Backup) {
  $time = Get-Date -Format 'yyyy-MM-dd_HH-mm-ss'
  $backupDir = "C:\backup\blog\$time"
  New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
  if (Test-Path "$ProjectDir\data") { Copy-Item "$ProjectDir\data" -Destination "$backupDir\data" -Recurse }
  if (Test-Path "$ProjectDir\.env") { Copy-Item "$ProjectDir\.env" -Destination "$backupDir\.env" }
  Write-Host "Backup saved: $backupDir"
}

Set-Location $ProjectDir

Exec "git pull"
Exec "npm install"
Exec "npm run build"

Write-Host ""
Write-Host "> sc.exe stop $ServiceName"
sc.exe stop $ServiceName | Out-String | Write-Host
Wait-ServiceState $ServiceName "STOPPED" 90

Write-Host ""
Write-Host "> sc.exe start $ServiceName"
sc.exe start $ServiceName | Out-String | Write-Host
Wait-ServiceState $ServiceName "RUNNING" 90

Write-Host ""
Write-Host "> Check dist\web.config"
if (!(Test-Path "$ProjectDir\dist\web.config")) {
  throw "Missing dist\web.config. IIS reverse proxy may break after build."
}

Write-Host ""
Write-Host "> Health checks"
Exec "curl.exe http://127.0.0.1:$Port/api/v1/posts"
Exec "curl.exe $($Domain.TrimEnd('/'))/api/v1/posts"

Write-Host ""
Write-Host "Done."
