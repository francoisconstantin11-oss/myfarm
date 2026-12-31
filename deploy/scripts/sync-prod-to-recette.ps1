<#
.SYNOPSIS
    Recopie de manière sécurisée la base de données de Production vers l'environnement de Recette.
.DESCRIPTION
    1. Si aucun -SnapshotFile n'est fourni, déclenche une sauvegarde à chaud cohérente de la production
       via backup-prod.ps1 et sélectionne le snapshot `serre-*.db` le plus récent.
    2. Demande une confirmation interactive (sauf si -Force est passé).
    3. Arrête `myfarm-recette-backend`, crée le volume `myfarm_recette_data` si absent, copie le snapshot
       vers `/app/data/serre.db` et supprime les éventuels fichiers `-wal` et `-shm`.
    4. Démarre (ou redémarre) la stack Recette et vérifie que `/api/occupation` répond HTTP 200.
.PARAMETER SnapshotFile
    Chemin optionnel vers un fichier snapshot `.db` existant. Si vide, crée un nouveau snapshot à chaud de la prod.
.PARAMETER Keep
    Nombre de sauvegardes à conserver lors de la création automatique du snapshot prod (par défaut : 30).
.PARAMETER Force
    Ignore la demande de confirmation interactive.
.EXAMPLE
    .\deploy\scripts\sync-prod-to-recette.ps1
.EXAMPLE
    .\deploy\scripts\sync-prod-to-recette.ps1 -Force
.EXAMPLE
    .\deploy\scripts\sync-prod-to-recette.ps1 -SnapshotFile .\deploy\backups\prod\serre-2026-01-15-030000.db -Force
#>
[CmdletBinding()]
param(
    [string]$SnapshotFile = "",

    [ValidateRange(1, 3650)]
    [int]$Keep = 30,

    [switch]$Force
)

$ErrorActionPreference = "Stop"

$DeployDir = Split-Path -Parent $PSScriptRoot
$ProdBackupDir = Join-Path $DeployDir "backups\prod"
$BackupScript = Join-Path $PSScriptRoot "backup-prod.ps1"
$DeployScript = Join-Path $PSScriptRoot "deploy.ps1"
$RecetteContainer = "myfarm-recette-backend"
$RecetteVolume = "myfarm_recette_data"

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

$BackendImage = Get-BackendImageForEnv -TargetEnv "recette"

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

# 1. Obtention du snapshot cohérent de production
if ([string]::IsNullOrWhiteSpace($SnapshotFile)) {
    Write-Host "[INFO] Aucun snapshot spécifié : création d'une sauvegarde à chaud de la production..." -ForegroundColor Cyan
    $null = & $BackupScript -Keep $Keep
    if ($LASTEXITCODE -ne 0) {
        throw "Échec de la sauvegarde de production préalable (code : $LASTEXITCODE)."
    }

    $latest = Get-ChildItem -LiteralPath $ProdBackupDir -Filter "serre-*.db" -File |
        Sort-Object -Property LastWriteTime, Name -Descending |
        Select-Object -First 1

    if ($null -eq $latest) {
        throw "Aucun fichier 'serre-*.db' trouvé dans $ProdBackupDir."
    }

    $ResolvedSnapshot = $latest.FullName
}
else {
    if (-not (Test-Path -LiteralPath $SnapshotFile -PathType Leaf)) {
        throw "Fichier snapshot introuvable : $SnapshotFile"
    }
    $ResolvedSnapshot = (Resolve-Path -LiteralPath $SnapshotFile).Path
}

$snapshotItem = Get-Item -LiteralPath $ResolvedSnapshot
if ($snapshotItem.Length -le 0) {
    throw "Le fichier snapshot est vide : $ResolvedSnapshot"
}

$sizeKb = [math]::Round(($snapshotItem.Length / 1KB), 2)
Write-Host "[INFO] Snapshot sélectionné : $ResolvedSnapshot ($sizeKb Ko)" -ForegroundColor Cyan

# 2. Confirmation interactive sauf si -Force
if (-not $Force.IsPresent) {
    Write-Host "[ATTENTION] Cette opération va ÉCRASER la base de données de RECETTE ($RecetteVolume)." -ForegroundColor Yellow
    $confirmation = Read-Host "Confirmer la recopie Production -> Recette ? (oui/non)"
    $normalized = ($confirmation -as [string]).Trim().ToLowerInvariant()
    if ($normalized -ne "oui" -and $normalized -ne "o" -and $normalized -ne "yes" -and $normalized -ne "y") {
        Write-Host "[ANNULÉ] Recopie vers la recette annulée par l'utilisateur." -ForegroundColor Yellow
        exit 0
    }
}

# 3. Arrêt du conteneur backend recette s'il tourne
if (Test-ContainerRunning -ContainerName $RecetteContainer) {
    Write-Host "[INFO] Arrêt du conteneur '$RecetteContainer'..." -ForegroundColor Cyan
    & docker stop $RecetteContainer | Out-Host
    if ($LASTEXITCODE -ne 0) {
        throw "Impossible d'arrêter le conteneur '$RecetteContainer' (code : $LASTEXITCODE)."
    }
}

# 4. Création du volume de recette s'il n'existe pas encore
Write-Host "[INFO] Vérification / création du volume '$RecetteVolume'..." -ForegroundColor Cyan
& docker volume create $RecetteVolume | Out-Null
if ($LASTEXITCODE -ne 0) {
    throw "Impossible de créer le volume '$RecetteVolume' (code : $LASTEXITCODE)."
}

# 5. Copie du snapshot dans le volume de recette et nettoyage WAL/SHM
$snapshotDir = Split-Path -Parent $ResolvedSnapshot
$snapshotName = Split-Path -Leaf $ResolvedSnapshot

Write-Host "[INFO] Copie de '$snapshotName' vers ${RecetteVolume}:/app/data/serre.db..." -ForegroundColor Cyan
& docker run --rm `
    -v "${RecetteVolume}:/app/data" `
    -v "${snapshotDir}:/snapshots:ro" `
    -e "DATABASE_PATH=/app/data/serre.db" `
    $BackendImage restore "/snapshots/$snapshotName" | Out-Host

if ($LASTEXITCODE -ne 0) {
    throw "Échec de la copie du snapshot vers '$RecetteVolume' (code : $LASTEXITCODE)."
}

# 6. Démarrage / redémarrage de la stack Recette
Write-Host "[INFO] Démarrage de l'environnement de recette..." -ForegroundColor Cyan
& $DeployScript -Env recette -Action up
if ($LASTEXITCODE -ne 0) {
    throw "Échec du démarrage de l'environnement de recette (code : $LASTEXITCODE)."
}

# 7. Attente de la disponibilité HTTP 200 (jusqu'à 30 s)
$recettePort = Get-AppPort -TargetEnv "recette" -DefaultPort 3001
$healthUrl = "http://127.0.0.1:$recettePort/api/occupation"
Write-Host "[INFO] Attente de la réponse HTTP 200 sur $healthUrl (jusqu'à 30 s)..." -ForegroundColor Cyan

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
    throw "La recette a démarré mais $healthUrl n'a pas répondu HTTP 200 dans les 30 secondes."
}

Write-Host ""
Write-Host "[OK] Recopie Production -> Recette terminée avec succès !" -ForegroundColor Green
Write-Host "     Snapshot appliqué : $ResolvedSnapshot ($sizeKb Ko)"
Write-Host "     Volume cible      : $RecetteVolume"
Write-Host "     URL de recette    : http://127.0.0.1:$recettePort"
Write-Host "     Vérification API  : $healthUrl -> HTTP 200"
exit 0
