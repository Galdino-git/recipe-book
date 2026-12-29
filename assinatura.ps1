$ErrorActionPreference='Stop'
$signDir = Join-Path $env:LOCALAPPDATA 'AMesa\assinatura'
New-Item -ItemType Directory -Force -Path $signDir | Out-Null
$env:MESA_SIGN_STORE=Join-Path $signDir 'mesa-teste.p12'
$protected=Join-Path $signDir 'senha.dpapi'
if(!(Test-Path $protected)){
 if(Test-Path $env:MESA_SIGN_STORE){throw 'Chave existente sem senha disponível. Não foi substituída.'}
 $secret=[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(36))
 ConvertFrom-SecureString (ConvertTo-SecureString $secret -AsPlainText -Force) | Set-Content $protected
}
$env:MESA_SIGN_PASSWORD=[Net.NetworkCredential]::new('',(Get-Content $protected -Raw | ForEach-Object {ConvertTo-SecureString $_.Trim()})).Password
if(!(Test-Path $env:MESA_SIGN_STORE)){
 & "$env:JAVA_HOME/bin/keytool.exe" -genkeypair -alias amesa -keystore $env:MESA_SIGN_STORE -storetype PKCS12 -storepass:env MESA_SIGN_PASSWORD -keypass:env MESA_SIGN_PASSWORD -dname 'CN=A Mesa Familiar' -keyalg RSA -keysize 3072 -validity 10000
 if($LASTEXITCODE -ne 0){throw 'Falha ao gerar chave de teste'}
}
