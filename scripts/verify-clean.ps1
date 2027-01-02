# Two disposable source copies based on HEAD plus the explicitly enumerated working tree.
# Does not stage, create commits or contact remotes. Use only on a reviewed tree.
param([switch]$Offline)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$beforeOffline = $env:npm_config_offline
$target = Join-Path $root ('.local/verification-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $target | Out-Null
Push-Location -LiteralPath $root
try {
    if ($Offline) { $env:npm_config_offline = 'true' }
    $files = @(git ls-files --cached --others --exclude-standard)
    if ($LASTEXITCODE -ne 0 -or !$files.Count) { throw 'No source inventory' }
    $manifest = $null
    foreach ($index in 1,2) {
        $path = Join-Path $target ("copy " + $index)
        git clone --local --no-hardlinks --quiet -- . $path
        if ($LASTEXITCODE -ne 0) { throw 'Cannot clone local HEAD' }
        foreach ($file in $files) {
            if ($file -cnotin 'reports/capstone.qmd','reports/capstone.id.qmd','reports/v7.qmd','reports/v7.id.qmd','reports/dory.qmd','reports/dory.id.qmd','reports/v8-gpu.qmd','reports/v8-gpu.id.qmd','reports/v9.qmd','reports/v9.id.qmd' -and $file -match '(^|/)(TEOHE-Codex|AGENTS.md|\.local|\.pixi|node_modules|logs|reports|\.env[^/]*)(/|$)') { throw "Excluded file $file" }
            $from = Join-Path $root $file
            $to = Join-Path $path $file
            if ((Get-Item -LiteralPath $from).LinkType) { throw "Unexpected link $file" }
            [System.IO.Directory]::CreateDirectory((Split-Path -Parent $to)) | Out-Null
            Copy-Item -LiteralPath $from -Destination $to -Force
        }
        Push-Location -LiteralPath $path
        try {
            Write-Output "Copy $index, $($files.Count) source files, $(git rev-parse --short HEAD)"
            pixi install --locked
            if ($LASTEXITCODE -ne 0) { throw "Locked install failed in $path" }
            pixi run --locked reproduce-offline
            if ($LASTEXITCODE -ne 0) { throw "Reproduction failed in $path" }
            $current = Get-Content -Raw -LiteralPath 'data/derived/SHA256SUMS'
            if ($manifest -and $current -ne $manifest) { throw 'Derived artifacts differ' }
            $manifest = $current
            foreach ($output in 'reports/index.html','reports/slides.html') {
                $text = Get-Content -Raw -LiteralPath $output
                if ($text -notmatch 'The End Of Harness Engineering' -or $text -notmatch 'teohe' -or $text -match '\{\{< include') { throw "Check render $output" }
            }
        } finally { Pop-Location }
    }
    Write-Output "PASS two matching clean source copies under $target"
    Write-Output $manifest
} finally {
    Pop-Location
    $env:npm_config_offline = $beforeOffline
}
