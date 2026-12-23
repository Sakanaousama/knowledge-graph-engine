# Run from the project folder in PowerShell. Prefer the bundled runtime in Codex.
param(
    [string]$Source,
    [string]$Out = $PSScriptRoot,
    [switch]$Test
)
$ErrorActionPreference = "Stop"
$runtime = $null
$node = Get-Command node -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
if ($node) {
    $dependencies = Split-Path (Split-Path (Split-Path $node.Source))
    $candidate = Join-Path $dependencies 'python\python.exe'
    if ($dependencies -like '*\CodexPrimaryRuntime*' -or $dependencies -like '*\OpenAI.CodexPrimaryRuntime*') {
        if (Test-Path -LiteralPath $candidate -PathType Leaf) { $runtime = $candidate }
    }
}
if (-not $runtime) {
    $runtime = Get-Command py,python,python3 -CommandType Application -ErrorAction SilentlyContinue |
        Select-Object -First 1 -ExpandProperty Source
}
if (-not $runtime) { throw "Rebuilding requires Python 3.10 or newer." }
$arguments = @('-B', (Join-Path $PSScriptRoot 'build.py'), '--out', $Out)
if ($Source) { $arguments += $Source }
& $runtime @arguments
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }

if ($Test) {
    if ($Source -or $Out -ne $PSScriptRoot) { throw 'Run -Test with the default pilot ZIP and output path.' }
    Push-Location -LiteralPath $PSScriptRoot
    try {
        & $runtime -B -m unittest -v test_build
        if ($LASTEXITCODE -ne 0) { throw 'Import tests failed' }
        if (-not $node) { throw 'Engine tests require Node.js.' }
        & $node.Source --test engine.test.cjs
        if ($LASTEXITCODE -ne 0) { throw 'Engine tests failed' }
    } finally {
        Pop-Location
    }
}
