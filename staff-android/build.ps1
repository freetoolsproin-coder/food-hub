param(
    [Parameter(Mandatory)][string]$Output,
    [string]$JavaHome = $env:JAVA_HOME,
    [string]$AndroidSdk = $env:ANDROID_HOME,
    [int]$VersionCode = 1,
    [string]$VersionName = '1.0.0'
)

$ErrorActionPreference = 'Stop'
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$apk = [System.IO.Path]::GetFullPath($Output)
if ([IO.Path]::GetExtension($apk) -ne '.apk') { throw 'Choose an .apk output file.' }
if (Test-Path -LiteralPath $apk) { throw 'The output APK already exists.' }
if (!$JavaHome -or !$AndroidSdk) { throw 'Set JAVA_HOME and ANDROID_HOME or pass -JavaHome and -AndroidSdk.' }
$env:JAVA_HOME = $JavaHome
$env:Path = (Join-Path $JavaHome 'bin') + ';' + $env:Path
$tools = Join-Path $AndroidSdk 'build-tools\37.0.0'
$android = Join-Path $AndroidSdk 'platforms\android-37.0\android.jar'
$work = Join-Path ([IO.Path]::GetTempPath()) ('fh-staff-' + [Guid]::NewGuid().ToString('N'))

function Invoke-BuildTool([string]$program, [string[]]$arguments) {
    & $program @arguments
    if ($LASTEXITCODE -ne 0) { throw "$program exited with status $LASTEXITCODE" }
}

$web = Join-Path $work 'web'
$resources = Join-Path $work 'res'
$classes = Join-Path $work 'classes'
$dex = Join-Path $work 'dex'
foreach ($directory in @($work, $resources, $classes, $dex)) { New-Item -ItemType Directory -Path $directory | Out-Null }
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'res\xml') -Destination $resources -Recurse
$icon = Join-Path $resources 'drawable-nodpi'
New-Item -ItemType Directory -Path $icon | Out-Null
Copy-Item -LiteralPath (Join-Path $project 'mobile\assets\icon.png') -Destination (Join-Path $icon 'ic_launcher.png')
Push-Location -LiteralPath (Join-Path $project 'web')
try { Invoke-BuildTool 'node' @((Join-Path $project 'node_modules\vite\bin\vite.js'), 'build', '--configLoader', 'native', '--outDir', $web) }
finally { Pop-Location }

$aapt = Join-Path $tools 'aapt2.exe'
$resZip = Join-Path $work 'resources.zip'
$unsigned = Join-Path $work 'unsigned.apk'
$aligned = Join-Path $work 'aligned.apk'
Invoke-BuildTool $aapt @('compile','--dir',$resources,'-o',$resZip)
Invoke-BuildTool $aapt @('link','-I',$android,'--manifest',(Join-Path $PSScriptRoot 'AndroidManifest.xml'),'--min-sdk-version','24','--target-sdk-version','36','--version-code',"$VersionCode",'--version-name',$VersionName,'-o',$unsigned,$resZip)
Invoke-BuildTool (Join-Path $JavaHome 'bin\javac.exe') @('-source','8','-target','8','-classpath',$android,'-encoding','UTF-8','-d',$classes,(Join-Path $PSScriptRoot 'StaffActivity.java'))
$classFiles = @(Get-ChildItem -LiteralPath $classes -Recurse -File -Filter '*.class' | Select-Object -ExpandProperty FullName)
if (!$classFiles.Count) { throw 'Java compilation produced no classes.' }
Invoke-BuildTool (Join-Path $tools 'd8.bat') (@('--lib',$android,'--min-api','24','--output',$dex) + $classFiles)
$baseArchive = [IO.Compression.ZipFile]::Open($unsigned, [IO.Compression.ZipArchiveMode]::Update)
try {
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($baseArchive, (Join-Path $dex 'classes.dex'), 'classes.dex') | Out-Null
    foreach ($file in Get-ChildItem -LiteralPath $web -File -Recurse) {
        $relative = [IO.Path]::GetRelativePath($web, $file.FullName).Replace('\', '/')
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($baseArchive, $file.FullName, "assets/$relative") | Out-Null
    }
} finally { $baseArchive.Dispose() }
Invoke-BuildTool (Join-Path $tools 'zipalign.exe') @('-f','4',$unsigned,$aligned)

# Keep the local test signature stable so another build can update an installed copy.
$signing = Join-Path $env:LOCALAPPDATA 'FoodHub\staff-signing'
$key = Join-Path $signing 'staff.p12'
$protected = Join-Path $signing 'password.dpapi'
New-Item -ItemType Directory -Path $signing -Force | Out-Null
try {
    if ((Test-Path -LiteralPath $key) -xor (Test-Path -LiteralPath $protected)) { throw 'The staff signing key or its protected password is missing.' }
    if (!(Test-Path -LiteralPath $key)) {
        $env:FOODHUB_STAFF_KEY_PASS = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(24))
        Invoke-BuildTool (Join-Path $JavaHome 'bin\keytool.exe') @('-genkeypair','-alias','foodhub-staff','-keystore',$key,'-storetype','PKCS12','-storepass:env','FOODHUB_STAFF_KEY_PASS','-keyalg','RSA','-keysize','2048','-validity','3650','-dname','CN=FoodHub Staff Test')
        ConvertTo-SecureString $env:FOODHUB_STAFF_KEY_PASS -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $protected
    } else {
        $secret = ConvertTo-SecureString (Get-Content -Raw -LiteralPath $protected).Trim()
        $env:FOODHUB_STAFF_KEY_PASS = [System.Net.NetworkCredential]::new('', $secret).Password
    }
    $signer = Join-Path $tools 'apksigner.bat'
    Invoke-BuildTool $signer @('sign','--ks',$key,'--ks-key-alias','foodhub-staff','--ks-pass','env:FOODHUB_STAFF_KEY_PASS','--v4-signing-enabled','false','--out',$apk,$aligned)
    Invoke-BuildTool $signer @('verify','--verbose',$apk)
} finally {
    Remove-Item Env:\FOODHUB_STAFF_KEY_PASS -ErrorAction SilentlyContinue
}

Invoke-BuildTool (Join-Path $tools 'aapt.exe') @('dump','badging',$apk)
$archive = [IO.Compression.ZipFile]::OpenRead($apk)
try {
    if (!$archive.GetEntry('classes.dex') -or !$archive.GetEntry('assets/index.html')) { throw 'APK is missing the staff app or its bundled web page.' }
    $reader = [IO.StreamReader]::new($archive.GetEntry('assets/index.html').Open())
    try { $index = $reader.ReadToEnd() } finally { $reader.Dispose() }
    $frontEndEntries = [regex]::Matches($index, '"(/assets/[^"\s]+)"')
    if ($frontEndEntries.Count -lt 2) { throw 'Bundled web page is missing its JavaScript and stylesheet.' }
    foreach ($entry in $frontEndEntries) {
        if (!$archive.GetEntry('assets' + $entry.Groups[1].Value)) { throw 'A web asset is missing from the APK.' }
    }
} finally { $archive.Dispose() }
Get-Item -LiteralPath $apk | Select-Object FullName,Length
