$ErrorActionPreference = 'Stop'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $compiler)) {
    throw '.NET Framework 4 C# compiler was not found.'
}
foreach ($variant in @('JVC-RX330', 'Razer-Series')) {
    $options = @('/nologo', '/target:winexe', '/optimize+', '/codepage:65001', '/reference:System.Windows.Forms.dll', '/reference:System.Drawing.dll', "/out:$PSScriptRoot\$variant-Setup.exe")
    if ($variant -eq 'Razer-Series') { $options += '/define:RAZER' }
    & $compiler @options "$PSScriptRoot\PresetSetup.cs" "$PSScriptRoot\Translations.cs"
    if ($LASTEXITCODE -ne 0) { throw "Compilation failed with exit code $LASTEXITCODE" }
    Write-Output "Built $PSScriptRoot\$variant-Setup.exe"
}
