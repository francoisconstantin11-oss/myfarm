<#
.SYNOPSIS
    Déploie et pilote les environnements Docker Desktop (Production et Recette) de MyFarm Passion.
.DESCRIPTION
    Orchestre Docker Compose pour les stacks myfarm-prod et myfarm-recette sous Windows PowerShell 5.1.
    Résout automatiquement les fichiers .env.<env> (avec repli sur .env.<env>.example) et crée le dossier
    des sauvegardes de production si nécessaire.
.PARAMETER Env
    Environnement cible : prod, recette ou all (par défaut : all).
.PARAMETER Action
    Action Docker Compose : up, down, restart, build, status ou logs (par défaut : up).
.PARAMETER Build
    Force la reconstruction des images lors d'une action up.
.PARAMETER Https
    Active le profil Compose "https" pour l'environnement de production.
.EXAMPLE
    .\deploy\scripts\deploy.ps1 -Env all -Action up -Build
.EXAMPLE
    .\deploy\scripts\deploy.ps1 -Env prod -Action up -Https
.EXAMPLE
    .\deploy\scripts\deploy.ps1 -Env recette -Action logs
#>
[CmdletBinding()]
param(
    [ValidateSet("prod", "recette", "all")]
    [string]$Env = "all",

    [ValidateSet("up", "down", "restart", "build", "status", "logs")]
    [string]$Action = "up",

    [switch]$Build,

    [switch]$Https
)

$ErrorActionPreference = "Stop"

$DeployDir = Split-Path -Parent $PSScriptRoot
$ProjectRoot = Split-Path -Parent $DeployDir
$BaseCompose = Join-Path $DeployDir "docker-compose.base.yml"
$ProdBackupDir = Join-Path $DeployDir "backups\prod"

if (-not (Test-Path -LiteralPath $BaseCompose)) {
    throw "Fichier Compose de base introuvable : $BaseCompose"
}

if (-not (Test-Path -LiteralPath $ProdBackupDir)) {
    New-Item -ItemType Directory -Path $ProdBackupDir -Force | Out-Null
    Write-Host "[INFO] Dossier de sauvegardes créé : $ProdBackupDir" -ForegroundColor Cyan
}

function Get-CargoPackageVersion {
    param(
        [Parameter(Mandatory = $true)]
        [string]$RelativeCargoTomlPath
    )

    $cargoToml = Join-Path $ProjectRoot $RelativeCargoTomlPath
    if (-not (Test-Path -LiteralPath $cargoToml)) {
        throw "Fichier $RelativeCargoTomlPath introuvable : $cargoToml"
    }

    $inPackage = $false
    foreach ($line in (Get-Content -LiteralPath $cargoToml)) {
        if ($line -match '^\s*\[(.+?)\]\s*$') {
            $inPackage = ($Matches[1].Trim() -eq 'package')
            continue
        }
        if ($inPackage -and $line -match '^\s*version\s*=\s*"([^"]+)"') {
            return $Matches[1].Trim()
        }
    }

    throw "Impossible de lire la version [package] dans $cargoToml."
}

function Assert-ImageVersion {
    param(
        [Parameter(Mandatory = $true)]
        [string]$EnvFile,

        [Parameter(Mandatory = $true)]
        [string]$TargetEnv,

        [Parameter(Mandatory = $true)]
        [string]$Key,

        [Parameter(Mandatory = $true)]
        [string]$RelativeCargoTomlPath
    )

    $cargoVersion = Get-CargoPackageVersion -RelativeCargoTomlPath $RelativeCargoTomlPath
    $envVersion = Get-EnvFileValue -EnvFile $EnvFile -Key $Key

    if ([string]::IsNullOrWhiteSpace($envVersion)) {
        throw "$Key absent dans $EnvFile (version $RelativeCargoTomlPath actuelle : $cargoVersion)."
    }
    if ($envVersion.ToLowerInvariant() -eq "latest") {
        throw "Le tag 'latest' est interdit pour $Key dans $EnvFile ; utilisez une version explicite (ex. $cargoVersion)."
    }
    if (($Action -eq "build" -or ($Action -eq "up" -and $Build.IsPresent)) -and $envVersion -ne $cargoVersion) {
        throw "Incohérence de version pour le build de '$TargetEnv' : $Key=$envVersion dans $EnvFile, mais $RelativeCargoTomlPath est en $cargoVersion. Mettez à jour $Key ou lancez sans -Build pour déployer l'image déjà construite."
    }
}

function Get-EnvFileValue {
    param(
        [Parameter(Mandatory = $true)]
        [string]$EnvFile,

        [Parameter(Mandatory = $true)]
        [string]$Key
    )

    foreach ($line in (Get-Content -LiteralPath $EnvFile)) {
        if ($line -match "^\s*$Key\s*=\s*(.+?)\s*$") {
            return $Matches[1].Trim().Trim('"').Trim("'")
        }
    }

    return $null
}

function Resolve-EnvFile {
    param(
        [Parameter(Mandatory = $true)]
        [string]$TargetEnv
    )

    $primary = Join-Path $DeployDir ".env.$TargetEnv"
    $fallback = Join-Path $DeployDir ".env.$TargetEnv.example"

    if (Test-Path -LiteralPath $primary) {
        return $primary
    }
    if (Test-Path -LiteralPath $fallback) {
        Write-Host "[INFO] Fichier .env.$TargetEnv absent ; utilisation de $fallback" -ForegroundColor Yellow
        return $fallback
    }

    throw "Aucun fichier d'environnement trouvé pour '$TargetEnv' ($primary ou $fallback)."
}

function Invoke-ComposeForEnv {
    param(
        [Parameter(Mandatory = $true)]
        [string]$TargetEnv,

        [Parameter(Mandatory = $true)]
        [bool]$MultipleEnvs
    )

    $envCompose = Join-Path $DeployDir "docker-compose.$TargetEnv.yml"
    if (-not (Test-Path -LiteralPath $envCompose)) {
        throw "Fichier Compose introuvable pour '$TargetEnv' : $envCompose"
    }

    $envFile = Resolve-EnvFile -TargetEnv $TargetEnv
    Assert-ImageVersion -EnvFile $envFile -TargetEnv $TargetEnv -Key "BACKEND_VERSION" -RelativeCargoTomlPath "backend\Cargo.toml"
    Assert-ImageVersion -EnvFile $envFile -TargetEnv $TargetEnv -Key "FRONTEND_VERSION" -RelativeCargoTomlPath "app\server\Cargo.toml"

    $projectName = "myfarm-$TargetEnv"

    $composeArgs = New-Object System.Collections.Generic.List[string]
    $composeArgs.Add("compose")
    $composeArgs.Add("-p")
    $composeArgs.Add($projectName)
    $composeArgs.Add("-f")
    $composeArgs.Add($BaseCompose)
    $composeArgs.Add("-f")
    $composeArgs.Add($envCompose)
    $composeArgs.Add("--env-file")
    $composeArgs.Add($envFile)

    if ($TargetEnv -eq "prod" -and $Https.IsPresent) {
        $composeArgs.Add("--profile")
        $composeArgs.Add("https")
    }

    switch ($Action) {
        "up" {
            $composeArgs.Add("up")
            $composeArgs.Add("-d")
            if ($Build.IsPresent) {
                $composeArgs.Add("--build")
            }
        }
        "down" {
            $composeArgs.Add("down")
        }
        "restart" {
            $composeArgs.Add("restart")
        }
        "build" {
            $composeArgs.Add("build")
        }
        "status" {
            $composeArgs.Add("ps")
        }
        "logs" {
            $composeArgs.Add("logs")
            $composeArgs.Add("--tail=100")
            if (-not $MultipleEnvs) {
                $composeArgs.Add("-f")
            }
        }
    }

    Write-Host ""
    Write-Host "=== [$projectName] Action : $Action ===" -ForegroundColor Green
    Write-Host "[CMD] docker $($composeArgs -join ' ')" -ForegroundColor DarkGray

    Push-Location $ProjectRoot
    try {
        & docker @composeArgs
        if ($LASTEXITCODE -ne 0) {
            throw "La commande docker compose a échoué pour '$projectName' (code de sortie : $LASTEXITCODE)."
        }
    }
    finally {
        Pop-Location
    }
}

if ($Env -eq "all") {
    $targets = @("prod", "recette")
    $isMultiple = $true
}
else {
    $targets = @($Env)
    $isMultiple = $false
}

foreach ($target in $targets) {
    Invoke-ComposeForEnv -TargetEnv $target -MultipleEnvs $isMultiple
}

Write-Host ""
Write-Host "[OK] Opération '$Action' terminée avec succès pour : $($targets -join ', ')." -ForegroundColor Green
exit 0
