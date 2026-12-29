# Run on a controlled Windows packaging host after preparing dist as in windows.yml.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^[a-fA-F0-9]{40}$')][string]$Thumbprint,
    [Parameter(Mandatory)][ValidatePattern('^https://')][string]$TimestampServer
)
$ErrorActionPreference = 'Stop'
$cert = Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert |
    Where-Object { $_.Thumbprint -eq $Thumbprint -and $_.HasPrivateKey }
if (!$cert -or $cert.NotAfter -le (Get-Date) -or $cert.NotBefore -gt (Get-Date)) {
    throw 'A currently valid code signing certificate with its private key is required.'
}
function Set-VerifiedSignature([string]$Path) {
    & signtool.exe sign /sha1 $Thumbprint /fd SHA256 /tr $TimestampServer /td SHA256 $Path
    if ($LASTEXITCODE -ne 0) { throw "Signing failed for $Path" }
    $check = Get-AuthenticodeSignature -FilePath $Path
    if ($check.Status -ne 'Valid' -or $check.SignerCertificate.Thumbprint -ne $Thumbprint -or !$check.TimeStamperCertificate) {
        throw "Signed file or timestamp verification failed for $Path"
    }
}
Push-Location (Join-Path $PSScriptRoot '..')
try {
    if (Test-Path 'signed') { throw 'Use a clean staging directory. Archive previous signed output first.' }
    New-Item -ItemType Directory 'signed' | Out-Null
    Copy-Item Omega.iss,READINESS.md,Upgrade.txt signed/
    Copy-Item dist signed/ -Recurse
    Set-Location signed
    Set-VerifiedSignature 'dist\OmegaCNC.exe'
    & (Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Inno Setup 6\ISCC.exe') Omega.iss
    if ($LASTEXITCODE -ne 0) { throw 'Installer failed' }
    Set-VerifiedSignature 'installer\Omega-Setup-x64.exe'
    Compress-Archive -Path dist/OmegaCNC.exe,dist/Omega.html,dist/READINESS.md,dist/Upgrade.txt,dist/README.md,dist/Machines.csv,dist/tag.csv,dist/Notices,dist/examples -DestinationPath installer/Omega-Portable-x64.zip
    Get-FileHash installer/* -Algorithm SHA256 | ForEach-Object { "$($_.Hash)  $(Split-Path $_.Path -Leaf)" } | Set-Content installer/SHA256SUMS.txt
} finally {
    Pop-Location
}
