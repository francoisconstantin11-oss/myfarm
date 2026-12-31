<#
.SYNOPSIS
    Effectue une sauvegarde à chaud de la base SQLite de production MyFarm Passion.
.DESCRIPTION
    Utilise l'utilitaire intégré `/usr/local/bin/serre-backend backup --keep <Keep>` (sauvegarde SQLite
    à chaud via rusqlite::backup::Backup, 100 % compatible WAL).
    Si le conteneur `myfarm-prod-backend` est actif, exécute la sauvegarde via `docker exec`.
    Sinon, démarre un conteneur éphémère branché sur le volume `myfarm_prod_data`.
    Retourne le chemin complet du fichier de sauvegarde créé.
.PARAMETER Keep
    Nombre de sauvegardes récentes à conserver dans deploy/backups/prod (par défaut : 30).
.EXAMPLE
    .\deploy\scripts\backup-prod.ps1 -Keep 30
#>
[CmdletBinding()]
param(
    [ValidateRange(1, 3650)]
    [int]$Keep = 30
)

$ErrorActionPreference = "Stop"

$DeployDir = Split-Path -Parent $PSScriptRoot
$BackupDir = Join-Path $DeployDir "backups\prod"
$ProdContainer = "myfarm-prod-backend"
$ProdVolume = "myfarm_prod_data"

function Get-BackendImageForEnv {
    param([string]$TargetEnv)

    $envFile = Join-Path $DeployDir ".env.$TargetEnv"
    if (-not (Test-Path -LiteralPath $envFile)) {
        $envFile = Join-Path $DeployDir ".env.$TargetEnv.example"
    }
    if (Test-Path -LiteralPath $envFile) {
        foreach ($line in (Get-Content -LiteralPath $envFile)) {
            if ($line -match '^\s*BACKEND_VERSION\s*=\s*(.+?)\s*$') {
                $ver = $Matches[1].Trim().Trim('"').Trim("'")
                if (-not [string]::IsNullOrWhiteSpace($ver) -and $ver.ToLowerInvariant() -ne "latest") {
                    return "myfarm-serre-backend:$ver"
                }
            }
        }
    }
    throw "BACKEND_VERSION introuvable ou invalide dans $envFile."
}

$BackendImage = Get-BackendImageForEnv -TargetEnv "prod"

if (-not (Test-Path -LiteralPath $BackupDir)) {
    New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
    Write-Host "[INFO] Dossier de sauvegardes créé : $BackupDir" -ForegroundColor Cyan
}
$ResolvedBackupDir = (Resolve-Path -LiteralPath $BackupDir).Path

function Test-ContainerRunning {
    param(
        [Parameter(Mandatory = $true)]
        [string]$ContainerName
    )

    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $state = & docker inspect -f "{{.State.Running}}" $ContainerName 2>$null
        $code = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $prevEap
    }

    if ($code -eq 0 -and ($state -as [string]).Trim().ToLowerInvariant() -eq "true") {
        return $true
    }
    return $false
}

$isRunning = Test-ContainerRunning -ContainerName $ProdContainer

if ($isRunning) {
    Write-Host "[INFO] Conteneur '$ProdContainer' actif : lancement de la sauvegarde à chaud via docker exec..." -ForegroundColor Cyan
    & docker exec $ProdContainer /usr/local/bin/serre-backend backup --keep $Keep | Out-Host
    if ($LASTEXITCODE -ne 0) {
        throw "La sauvegarde via docker exec a échoué (code de sortie : $LASTEXITCODE)."
    }
}
else {
    Write-Host "[INFO] Conteneur '$ProdContainer' arrêté : lancement d'un conteneur éphémère sur '$ProdVolume'..." -ForegroundColor Yellow
    $volumeMountData = "${ProdVolume}:/app/data"
    $volumeMountBackup = "${ResolvedBackupDir}:/app/backups"

    & docker run --rm `
        -v $volumeMountData `
        -v $volumeMountBackup `
        -e "DATABASE_PATH=/app/data/serre.db" `
        -e "BACKUP_DIR=/app/backups" `
        $BackendImage backup --keep $Keep | Out-Host

    if ($LASTEXITCODE -ne 0) {
        throw "La sauvegarde via conteneur éphémère a échoué (code de sortie : $LASTEXITCODE)."
    }
}

$allBackups = @(
    Get-ChildItem -LiteralPath $ResolvedBackupDir -Filter "serre-*.db" -File |
        Sort-Object -Property LastWriteTime, Name -Descending
)

if ($allBackups.Count -eq 0) {
    throw "Aucun fichier de sauvegarde 'serre-*.db' trouvé dans $ResolvedBackupDir après exécution."
}

$latestBackup = $allBackups[0]
if ($latestBackup.Length -le 0) {
    throw "Le fichier de sauvegarde le plus récent est vide : $($latestBackup.FullName)"
}

$sizeKb = [math]::Round(($latestBackup.Length / 1KB), 2)

Write-Host "[OK] Sauvegarde de production réussie." -ForegroundColor Green
Write-Host "     Fichier             : $($latestBackup.FullName)"
Write-Host "     Taille              : $sizeKb Ko"
Write-Host "     Sauvegardes gardées : $($allBackups.Count) (rétention demandée : $Keep)"

Write-Output $latestBackup.FullName
exit 0
