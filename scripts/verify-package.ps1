# Reconstruct the source ZIP in a new directory without an enclosing Git checkout.
param([switch]$Offline, [ValidateSet('v6','v7')][string]$Edition='v6')
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$version = (Get-Content -Raw -LiteralPath (Join-Path $root 'package.json') | ConvertFrom-Json).version
if ($version -notmatch '^[0-9]+\.[0-9]+\.[0-9]+$') { throw 'Invalid release version' }
$base = Join-Path $root "reports/TEOHE-$version-$Edition"
$directory = Join-Path $root ('.local/package check ' + [guid]::NewGuid().ToString('N'))
$priorNpm = $env:npm_config_offline
$priorGit = $env:GIT_CEILING_DIRECTORIES
foreach ($kind in 'source','submission') {
    $zip = "$base-$kind.zip"
    $expected = (Get-Content -LiteralPath "$zip.sha256" -Raw).Split(' ')[0]
    if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $expected) {
        throw "Checksum failed for $kind"
    }
    $archive = [System.IO.Compression.ZipFile]::OpenRead($zip)
    try {
        foreach ($entry in $archive.Entries) {
            $name = $entry.FullName
            if (!$name.StartsWith('TEOHE/') -or $name -match '\\|:|//|(^|/)(\.|\.\.|\.git|\.pixi|\.local|node_modules|logs|TEOHE-Codex|AGENTS\.md|\.env[^/]*)(/|$)|\.(safetensors|gguf|log)$') {
                throw "Unexpected archive path $name"
            }
            if ($name -match '\.jsonl(\.sha256)?$' -and $name -notmatch '^TEOHE/data/(raw|fresh|v6|supplement)/[a-z0-9-]+\.jsonl(\.sha256)?$') {
                throw "Unexpected experiment log $name"
            }
        }
        if ($Edition -eq 'v7') {
            foreach ($required in 'reports/v7.qmd','data/v7/smoke.json','live/v7.py') {
                if (!$archive.GetEntry("TEOHE/$required")) { throw "Missing $required in $kind" }
            }
            $report = $archive.GetEntry('TEOHE/reports/v7.html')
            if ($kind -eq 'submission' -and (!$report -or $report.Length -eq 0)) {
                throw 'Missing V7 CPU report'
            }
        }
    } finally {
        $archive.Dispose()
    }
}
$expectedFiles = Get-Content -Raw -LiteralPath (Join-Path $root 'data/derived/SHA256SUMS')
[System.IO.Compression.ZipFile]::ExtractToDirectory("$base-source.zip", $directory)
Push-Location (Join-Path $directory 'TEOHE')
try {
    $env:GIT_CEILING_DIRECTORIES = $directory
    if ($Offline) { $env:npm_config_offline = 'true' }
    foreach ($item in '.git','.pixi','node_modules','reports/index.html','reports/capstone.html','reports/slides.html','reports/v7.html','data/derived','TEOHE-Codex','AGENTS.md') {
        if (Test-Path -LiteralPath $item) { throw "Unexpected input $item" }
    }
    pixi install --locked
    if ($LASTEXITCODE -ne 0) { throw 'Locked installation failed' }
    pixi run --locked reproduce-offline
    if ($LASTEXITCODE -ne 0) { throw 'Reproduction failed' }
    if ((Get-Content -Raw -LiteralPath 'data/derived/SHA256SUMS') -ne $expectedFiles) {
        throw 'Derived hashes differ'
    }
    foreach ($item in 'reports/index.html','reports/slides.html') {
        $html = Get-Content -LiteralPath $item -Raw
        if (!$html.Contains('TEOHE v3') -or !$html.Contains('TEOHE v4') -or !$html.Contains('TEOHE v5') -or
            !$html.Contains('TEOHE v6') -or
            !$html.Contains('Qwen') -or !$html.Contains('Nanbeige4.3-3B') -or $html.Contains('{{< include')) {
            throw "Incomplete HTML $item"
        }
    }
    Write-Output "PASS source ZIP reproduced in $directory ($Edition offline analysis, no live inference)"
    Write-Output $expectedFiles
} finally {
    $env:npm_config_offline = $priorNpm
    $env:GIT_CEILING_DIRECTORIES = $priorGit
    Pop-Location
}
