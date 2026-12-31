<#
.SYNOPSIS
    Restaure la base SQLite de production MyFarm Passion depuis un fichier de sauvegarde.
.DESCRIPTION
    1. Vérifie que le fichier de sauvegarde existe et n'est pas vide.
    2. Demande une confirmation interactive (sauf si -Force est spécifié).
    3. Réalise une sauvegarde de sécurité préalable de la production si une base existe déjà.
    4. Arrête `myfarm-prod-backend`, remplace `/app/data/serre.db` dans `myfarm_prod_data`
       et supprime les anciens fichiers `-wal` et `-shm`.
    5. Redémarre la stack de production et vérifie que `/api/occupation` répond HTTP 200.
.PARAMETER BackupFile
    Chemin vers le fichier `.db` à restaurer.
.PARAMETER Force
    Ignore la demande de confirmation interactive.
.EXAMPLE
    .\deploy\scripts\restore-prod.ps1 -BackupFile .\deploy\backups\prod\serre-2026-01-15-030000.db
.EXAMPLE
    .\deploy\scripts\restore-prod.ps1 -BackupFile .\deploy\backups\prod\serre-2026-01-15-030000.db -Force
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$BackupFile,

    [switch]$Force
)

$ErrorActionPreference = "Stop"

$DeployDir = Split-Path -Parent $PSScriptRoot
$BackupScript = Join-Path $PSScriptRoot "backup-prod.ps1"
$DeployScript = Join-Path $PSScriptRoot "deploy.ps1"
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

if (-not (Test-Path -LiteralPath $BackupFile -PathType Leaf)) {
    throw "Fichier de sauvegarde introuvable : $BackupFile"
}

$ResolvedBackupFile = (Resolve-Path -LiteralPath $BackupFile).Path
$backupItem = Get-Item -LiteralPath $ResolvedBackupFile
if ($backupItem.Length -le 0) {
    throw "Le fichier de sauvegarde est vide : $ResolvedBackupFile"
}

$sizeKb = [math]::Round(($backupItem.Length / 1KB), 2)
Write-Host "[INFO] Fichier à restaurer : $ResolvedBackupFile ($sizeKb Ko)" -ForegroundColor Cyan

if (-not $Force.IsPresent) {
    Write-Host "[ATTENTION] Cette opération va REMPLACER la base de données de PRODUCTION ($ProdVolume)." -ForegroundColor Yellow
    $confirmation = Read-Host "Confirmer la restauration de la production ? (oui/non)"
    $normalized = ($confirmation -as [string]).Trim().ToLowerInvariant()
    if ($normalized -ne "oui" -and $normalized -ne "o" -and $normalized -ne "yes" -and $normalized -ne "y") {
        Write-Host "[ANNULÉ] Restauration annulée par l'utilisateur." -ForegroundColor Yellow
        exit 0
    }
}

function Test-VolumeExists {
    param([string]$VolumeName)

    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & docker volume inspect $VolumeName 1>$null 2>$null
        $code = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $prevEap
    }
    return ($code -eq 0)
}

function Test-ProdDbExistsInVolume {
    param([string]$VolumeName)

    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & docker run --rm `
            -v "${VolumeName}:/app/data:ro" `
            -e "DATABASE_PATH=/app/data/serre.db" `
            $BackendImage db-exists 1>$null 2>$null
        $code = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $prevEap
    }
    return ($code -eq 0)
}

function Test-ContainerRunning {
    param([string]$ContainerName)

    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $state = & docker inspect -f "{{.State.Running}}" $ContainerName 2>$null
        $code = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $prevEap
    }
    return ($code -eq 0 -and ($state -as [string]).Trim().ToLowerInvariant() -eq "true")
}

function Get-AppPort {
    param(
        [string]$TargetEnv,
        [int]$DefaultPort
    )

    $envFile = Join-Path $DeployDir ".env.$TargetEnv"
    if (-not (Test-Path -LiteralPath $envFile)) {
        $envFile = Join-Path $DeployDir ".env.$TargetEnv.example"
    }

    if (Test-Path -LiteralPath $envFile) {
        $lines = Get-Content -LiteralPath $envFile
        foreach ($line in $lines) {
            if ($line -match '^\s*APP_PORT\s*=\s*(.+?)\s*$') {
                $raw = $Matches[1].Trim().Trim('"').Trim("'")
                $parsed = 0
                if ([int]::TryParse($raw, [ref]$parsed) -and $parsed -gt 0) {
                    return $parsed
                }
            }
        }
    }

    return $DefaultPort
}

# 1. Sauvegarde de sécurité préalable si le volume prod contient déjà serre.db
if ((Test-VolumeExists -VolumeName $ProdVolume) -and (Test-ProdDbExistsInVolume -VolumeName $ProdVolume)) {
    Write-Host "[INFO] Sauvegarde de sécurité préalable de la production actuelle..." -ForegroundColor Cyan
    $safetyBackup = & $BackupScript
    if ($LASTEXITCODE -ne 0) {
        throw "Échec de la sauvegarde de sécurité préalable. Restauration interrompue."
    }
    Write-Host "[INFO] Sauvegarde de sécurité enregistrée : $safetyBackup" -ForegroundColor Green
}
else {
    Write-Host "[INFO] Aucune base existante détectée dans '$ProdVolume' : sauvegarde préalable ignorée." -ForegroundColor Yellow
}

# 2. Arrêt du conteneur backend prod s'il tourne
if (Test-ContainerRunning -ContainerName $ProdContainer) {
    Write-Host "[INFO] Arrêt du conteneur '$ProdContainer'..." -ForegroundColor Cyan
    & docker stop $ProdContainer | Out-Host
    if ($LASTEXITCODE -ne 0) {
        throw "Impossible d'arrêter le conteneur '$ProdContainer' (code : $LASTEXITCODE)."
    }
}

# 3. S'assurer que le volume existe
if (-not (Test-VolumeExists -VolumeName $ProdVolume)) {
    Write-Host "[INFO] Création du volume '$ProdVolume'..." -ForegroundColor Cyan
    & docker volume create $ProdVolume | Out-Host
    if ($LASTEXITCODE -ne 0) {
        throw "Impossible de créer le volume '$ProdVolume' (code : $LASTEXITCODE)."
    }
}

# 4. Copie du fichier de sauvegarde dans le volume et nettoyage des fichiers WAL/SHM
$backupSourceDir = Split-Path -Parent $ResolvedBackupFile
$backupFileName = Split-Path -Leaf $ResolvedBackupFile

Write-Host "[INFO] Copie de '$backupFileName' vers ${ProdVolume}:/app/data/serre.db..." -ForegroundColor Cyan
& docker run --rm `
    -v "${ProdVolume}:/app/data" `
    -v "${backupSourceDir}:/restore:ro" `
    -e "DATABASE_PATH=/app/data/serre.db" `
    $BackendImage restore "/restore/$backupFileName" | Out-Host

if ($LASTEXITCODE -ne 0) {
    throw "Échec de la copie de la base restaurée dans '$ProdVolume' (code : $LASTEXITCODE)."
}

# 5. Redémarrage de la stack de production
Write-Host "[INFO] Redémarrage de l'environnement de production..." -ForegroundColor Cyan
& $DeployScript -Env prod -Action up
if ($LASTEXITCODE -ne 0) {
    throw "Échec du redémarrage de l'environnement de production (code : $LASTEXITCODE)."
}

# 6. Vérification HTTP 200 sur /api/occupation
$prodPort = Get-AppPort -TargetEnv "prod" -DefaultPort 3000
$healthUrl = "http://127.0.0.1:$prodPort/api/occupation"
Write-Host "[INFO] Vérification de disponibilité sur $healthUrl (jusqu'à 30 s)..." -ForegroundColor Cyan

$isHealthy = $false
$deadline = (Get-Date).AddSeconds(30)
while ((Get-Date) -lt $deadline) {
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & curl.exe -fsS -o NUL $healthUrl 2>$null
        $curlCode = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $prevEap
    }

    if ($curlCode -eq 0) {
        $isHealthy = $true
        break
    }
    Start-Sleep -Seconds 1
}

if (-not $isHealthy) {
    throw "La production a redémarré mais $healthUrl n'a pas répondu HTTP 200 dans les 30 secondes."
}

Write-Host ""
Write-Host "[OK] Restauration de la production terminée et vérifiée !" -ForegroundColor Green
Write-Host "     Source restaurée : $ResolvedBackupFile"
Write-Host "     Vérification API : $healthUrl -> HTTP 200"
exit 0
