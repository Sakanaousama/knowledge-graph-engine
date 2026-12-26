# Use the Python bundled with the Codex runtime when Windows has only a Store alias.
$ErrorActionPreference = 'Stop'
$node = Get-Command node -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
$python = $null
if ($node -and $node.Source -like '*\OpenAI.CodexPrimaryRuntime*') {
    $candidate = Join-Path (Split-Path (Split-Path (Split-Path $node.Source))) 'python\python.exe'
    if (Test-Path -LiteralPath $candidate) { $python = $candidate }
}
if (-not $python) {
    $python = Get-Command py,python,python3 -CommandType Application -ErrorAction SilentlyContinue |
        Select-Object -First 1 -ExpandProperty Source
}
if (-not $python) { throw 'Install Python 3.10 or newer to build knowledge graphs.' }
& $python -B -X utf8 (Join-Path $PSScriptRoot 'kge.py') @args
exit $LASTEXITCODE
