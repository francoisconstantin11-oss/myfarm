<#
.SYNOPSIS
  Sauvegarde à chaud de la base SQLite MyFarm Passion (mode WAL via better-sqlite3).
.EXAMPLE
  .\scripts\backup-sqlite.ps1
  .\scripts\backup-sqlite.ps1 --keep 30
#>
[CmdletBinding()]
param(
  [Parameter(ValueFromRemainingArguments = $true)]
  [string[]]$ForwardArgs
)

$ErrorActionPreference = "Stop"
$appDir = Split-Path -Parent $PSScriptRoot

Push-Location $appDir
try {
  & node (Join-Path $PSScriptRoot "backup-sqlite.mjs") @ForwardArgs
  exit $LASTEXITCODE
}
finally {
  Pop-Location
}
