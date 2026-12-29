# PowerShell 7. Mantenha a chave de assinatura atual para instalar por cima.
param([Parameter(Mandatory)][string]$Sdk, [string]$JavaHome=$env:JAVA_HOME)
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$true
$env:JAVA_HOME=(Resolve-Path -LiteralPath $JavaHome).Path
$env:ANDROID_HOME=(Resolve-Path -LiteralPath $Sdk).Path
$env:ANDROID_SDK_ROOT=$env:ANDROID_HOME
$env:Path="$env:JAVA_HOME\bin;$env:Path"
$env:CI='1'
$env:EXPO_NO_TELEMETRY='1'
$env:EXPO_PUBLIC_MESA_URL='https://a-mesa-familia.discord-scheduler.workers.dev'
$project=$PSScriptRoot
$build=Join-Path $env:TEMP ('mesa-apk-'+[Guid]::NewGuid().ToString('N').Substring(0,7))
if(!(Test-Path "$env:LOCALAPPDATA\AMesa\assinatura\mesa-teste.p12")){throw 'Recupere a chave da versão anterior antes de compilar.'}
New-Item -ItemType Directory -Path "$build/assets"|Out-Null
Copy-Item "$project/assets/*.jpg","$project/assets/chez-*.png" "$build/assets"
Copy-Item -LiteralPath "$project/modules" -Destination "$build/modules" -Recurse
foreach($f in 'App.js','index.js','book.js','device.js','online.js','offline.js','rotating.js','suggest.js','app.json','package.json','package-lock.json'){
  Copy-Item -LiteralPath (Join-Path $project $f) -Destination $build
}
Push-Location $build
try{
  $env:NODE_ENV='development'
  npm.cmd ci --no-audit --no-fund
  npx.cmd --yes @expo/agent-cli@latest prebuild --no-install -p android
  $env:NODE_ENV='production'
  . "$project/assinatura.ps1"
  Set-Location android
  $gradle=Get-Content app/build.gradle -Raw
  $signing=@'
    signingConfigs {
        mesa {
            storeFile file(System.getenv('MESA_SIGN_STORE'))
            storePassword System.getenv('MESA_SIGN_PASSWORD')
            keyAlias 'amesa'
            keyPassword System.getenv('MESA_SIGN_PASSWORD')
        }
'@
  $gradle=$gradle.Replace('    signingConfigs {',$signing).Replace('signingConfig signingConfigs.debug','signingConfig signingConfigs.mesa')
  $gradle=$gradle.Replace('defaultConfig {',"defaultConfig { externalNativeBuild { cmake { arguments '-DCMAKE_OBJECT_PATH_MAX=300' } }")
  if(!$gradle.Contains('signingConfig signingConfigs.mesa')){throw 'Revise a configuração de assinatura do Gradle.'}
  Set-Content app/build.gradle $gradle -Encoding utf8
  ./gradlew.bat :app:assembleRelease '-PreactNativeArchitectures=arm64-v8a,armeabi-v7a,x86_64' '-Pexpo.useLegacyPackaging=true' --no-daemon --max-workers=4 --console=plain '-Dorg.gradle.jvmargs=-Xmx4g -XX:MaxMetaspaceSize=1g -Dfile.encoding=UTF-8'
  $apk='app/build/outputs/apk/release/app-release.apk'
  & "$Sdk/build-tools/37.0.0/apksigner.bat" verify $apk
  $version=(Get-Content ../app.json -Raw|ConvertFrom-Json).expo
  $target=Join-Path $project "Chez-Nous-$($version.version).apk"
  Copy-Item -LiteralPath $apk -Destination $target
  Get-FileHash -LiteralPath $target
}finally{
  $env:MESA_SIGN_PASSWORD=$null
  Pop-Location
}
