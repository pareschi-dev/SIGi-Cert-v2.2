$ErrorActionPreference = "Stop"

$ProjectRoot = $PSScriptRoot
$VenvPython = Join-Path $ProjectRoot ".venv\Scripts\python.exe"
$FrontendDir = Join-Path $ProjectRoot "frontend"
$FrontendModules = Join-Path $FrontendDir "node_modules"
$FrontendDist = Join-Path $FrontendDir "dist"
$SiteUrl = "http://127.0.0.1:8000"
$LanAddresses = @(
    Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
        Where-Object {
            $_.AddressState -eq "Preferred" -and
            $_.IPAddress -notlike "127.*" -and
            $_.IPAddress -notlike "169.254.*"
        } |
        Select-Object -ExpandProperty IPAddress -Unique
)
if (-not $LanAddresses.Count) {
    throw "Nenhum endereço IPv4 de rede local foi detectado. Conecte este computador à rede e tente novamente."
}
$FirewallRuleName = "SIGi-Certidoes-LAN-8000"

function Invoke-CheckedCommand {
    param(
        [Parameter(Mandatory = $true)][string]$Command,
        [Parameter(Mandatory = $true)][string[]]$Arguments,
        [Parameter(Mandatory = $true)][string]$WorkingDirectory
    )

    Push-Location $WorkingDirectory
    try {
        & $Command @Arguments
        if ($LASTEXITCODE -ne 0) {
            throw "O comando '$Command $($Arguments -join ' ')' falhou com código $LASTEXITCODE."
        }
    }
    finally {
        Pop-Location
    }
}

Write-Host "=== Iniciando SIGi Certidões ===" -ForegroundColor Cyan

if (-not (Test-Path $VenvPython)) {
    Write-Host "Criando ambiente Python..." -ForegroundColor Yellow
    if (Get-Command py -ErrorAction SilentlyContinue) {
        Invoke-CheckedCommand -Command "py" -Arguments @("-3.11", "-m", "venv", ".venv") -WorkingDirectory $ProjectRoot
    }
    elseif (Get-Command python -ErrorAction SilentlyContinue) {
        Invoke-CheckedCommand -Command "python" -Arguments @("-m", "venv", ".venv") -WorkingDirectory $ProjectRoot
    }
    else {
        throw "Python 3.11 ou superior não foi encontrado. Instale Python e tente novamente."
    }

    Write-Host "Instalando dependências Python..." -ForegroundColor Yellow
    Invoke-CheckedCommand -Command $VenvPython -Arguments @("-m", "pip", "install", "--upgrade", "pip") -WorkingDirectory $ProjectRoot
    Invoke-CheckedCommand -Command $VenvPython -Arguments @("-m", "pip", "install", "-e", ".") -WorkingDirectory $ProjectRoot
}

Push-Location $ProjectRoot
$PreviousErrorActionPreference = $ErrorActionPreference
try {
    $ErrorActionPreference = "Continue"
    & $VenvPython -c "import sys; sys.path.insert(0, 'src'); import certhub.web" 2>$null
    $PythonDependenciesReady = $LASTEXITCODE -eq 0
}
finally {
    $ErrorActionPreference = $PreviousErrorActionPreference
    Pop-Location
}
if (-not $PythonDependenciesReady) {
    Write-Host "Instalando/atualizando dependências Python..." -ForegroundColor Yellow
    Invoke-CheckedCommand -Command $VenvPython -Arguments @("-m", "pip", "install", "-e", ".") -WorkingDirectory $ProjectRoot
}

if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    throw "Node.js/npm não foi encontrado. Instale a versão LTS do Node.js e tente novamente."
}

if (-not (Test-Path $FrontendModules)) {
    Write-Host "Instalando dependências do frontend..." -ForegroundColor Yellow
    if (Test-Path (Join-Path $FrontendDir "package-lock.json")) {
        Invoke-CheckedCommand -Command "npm" -Arguments @("ci") -WorkingDirectory $FrontendDir
    }
    else {
        Invoke-CheckedCommand -Command "npm" -Arguments @("install") -WorkingDirectory $FrontendDir
    }
}

Write-Host "Compilando o frontend..." -ForegroundColor Yellow
Invoke-CheckedCommand -Command "npm" -Arguments @("run", "build") -WorkingDirectory $FrontendDir

if (-not (Test-Path $FrontendDist)) {
    throw "A compilação terminou sem gerar frontend/dist. Verifique os erros acima."
}

Write-Host "Verificando/instalando Chromium do Playwright..." -ForegroundColor Yellow
Invoke-CheckedCommand -Command $VenvPython -Arguments @("-m", "playwright", "install", "chromium") -WorkingDirectory $ProjectRoot

$FirewallRule = Get-NetFirewallRule -DisplayName $FirewallRuleName -ErrorAction SilentlyContinue |
    Select-Object -First 1
$FirewallRuleIsValid = $false
if ($FirewallRule -and $FirewallRule.Enabled -eq "True") {
    $AddressFilter = $FirewallRule | Get-NetFirewallAddressFilter -ErrorAction SilentlyContinue
    $PortFilter = $FirewallRule | Get-NetFirewallPortFilter -ErrorAction SilentlyContinue
    $FirewallRuleIsValid = (
        $FirewallRule.Direction -eq "Inbound" -and
        $FirewallRule.Action -eq "Allow" -and
        $AddressFilter.RemoteAddress.Count -eq 1 -and
        $AddressFilter.RemoteAddress -contains "LocalSubnet" -and
        $PortFilter.Protocol -eq "TCP" -and
        $PortFilter.LocalPort -contains "8000"
    )
}

if (-not $FirewallRuleIsValid) {
    try {
        $Principal = New-Object Security.Principal.WindowsPrincipal(
            [Security.Principal.WindowsIdentity]::GetCurrent()
        )
        $IsAdministrator = $Principal.IsInRole(
            [Security.Principal.WindowsBuiltInRole]::Administrator
        )
        if ($IsAdministrator) {
            if ($FirewallRule) {
                Set-NetFirewallRule -DisplayName $FirewallRuleName `
                    -Enabled True -Direction Inbound -Action Allow -Profile Any `
                    -ErrorAction Stop | Out-Null
                $FirewallRule | Set-NetFirewallAddressFilter `
                    -RemoteAddress LocalSubnet -ErrorAction Stop | Out-Null
                $FirewallRule | Set-NetFirewallPortFilter `
                    -Protocol TCP -LocalPort 8000 -ErrorAction Stop | Out-Null
            }
            else {
                New-NetFirewallRule `
                    -DisplayName $FirewallRuleName `
                    -Direction Inbound `
                    -Action Allow `
                    -Protocol TCP `
                    -LocalPort 8000 `
                    -RemoteAddress LocalSubnet `
                    -Profile Any `
                    -ErrorAction Stop | Out-Null
            }
        }
        else {
            $FirewallArguments = @(
                "advfirewall", "firewall",
                $(if ($FirewallRule) { "set" } else { "add" }), "rule",
                "name=$FirewallRuleName"
            )
            if ($FirewallRule) {
                $FirewallArguments += @(
                    "new", "enable=yes", "dir=in", "action=allow",
                    "protocol=TCP", "localport=8000", "remoteip=LocalSubnet", "profile=any"
                )
            }
            else {
                $FirewallArguments += @(
                    "dir=in", "action=allow", "protocol=TCP", "localport=8000",
                    "remoteip=LocalSubnet", "profile=any", "enable=yes"
                )
            }
            $FirewallCommand = Start-Process `
                -FilePath (Join-Path $env:WINDIR "System32\netsh.exe") `
                -Verb RunAs `
                -ArgumentList $FirewallArguments `
                -Wait -PassThru -ErrorAction Stop
            if ($FirewallCommand.ExitCode -ne 0) {
                throw "O Windows não criou a regra restrita do Firewall (código $($FirewallCommand.ExitCode))."
            }
        }
    }
    catch {
        throw "Não foi possível configurar o Firewall para acesso pela sub-rede local. O SIGi não será iniciado apenas em localhost. Detalhe: $($_.Exception.Message)"
    }
}

$FirewallRule = Get-NetFirewallRule -DisplayName $FirewallRuleName -ErrorAction SilentlyContinue |
    Select-Object -First 1
$AddressFilter = $FirewallRule | Get-NetFirewallAddressFilter -ErrorAction SilentlyContinue
$PortFilter = $FirewallRule | Get-NetFirewallPortFilter -ErrorAction SilentlyContinue
if (
    -not $FirewallRule -or $FirewallRule.Enabled -ne "True" -or
    $FirewallRule.Direction -ne "Inbound" -or $FirewallRule.Action -ne "Allow" -or
    $AddressFilter.RemoteAddress.Count -ne 1 -or
    $AddressFilter.RemoteAddress -notcontains "LocalSubnet" -or
    $PortFilter.Protocol -ne "TCP" -or $PortFilter.LocalPort -notcontains "8000"
) {
    throw "A regra de Firewall da porta 8000 não está habilitada e restrita à sub-rede local."
}

$ListenHost = "0.0.0.0"
$ExistingListener = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue |
    Select-Object -First 1
if ($ExistingListener) {
    $ListenerIsNetworkBound = (
        $ExistingListener.LocalAddress -eq "0.0.0.0" -or
        $LanAddresses -contains $ExistingListener.LocalAddress
    )
    if (-not $ListenerIsNetworkBound) {
        $ExistingProcess = Get-CimInstance Win32_Process `
            -Filter "ProcessId = $($ExistingListener.OwningProcess)" `
            -ErrorAction SilentlyContinue
        $ExpectedPython = [System.IO.Path]::GetFullPath($VenvPython)
        $ExpectedCommand = $ExistingProcess.CommandLine
        $IsThisSigi = (
            $ExistingProcess -and
            [string]::Equals(
                [System.IO.Path]::GetFullPath($ExistingProcess.ExecutablePath),
                $ExpectedPython,
                [System.StringComparison]::OrdinalIgnoreCase
            ) -and
            $ExpectedCommand -match "certhub\.web:app" -and
            $ExpectedCommand -match [regex]::Escape($ProjectRoot)
        )
        if (-not $IsThisSigi) {
            throw "A porta 8000 está vinculada a $($ExistingListener.LocalAddress) pelo PID $($ExistingListener.OwningProcess), que não foi reconhecido como esta instalação do SIGi. Libere a porta antes de continuar."
        }
        Write-Host "Reiniciando o SIGi que estava restrito a localhost para habilitar a rede..." -ForegroundColor Yellow
        Stop-Process -Id $ExistingListener.OwningProcess -Force
        Start-Sleep -Seconds 2
        $ExistingListener = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue |
            Select-Object -First 1
        if ($ExistingListener) {
            throw "A porta 8000 continua ocupada pelo PID $($ExistingListener.OwningProcess) após encerrar a instância local."
        }
    }
}

if ($ExistingListener) {
    try {
        $ExistingCatalog = Invoke-RestMethod -Uri "$SiteUrl/api/v1/sites/catalogo" -TimeoutSec 5
        $ExistingOpenApi = Invoke-RestMethod -Uri "$SiteUrl/openapi.json" -TimeoutSec 5
    }
    catch {
        throw "A porta 8000 já está ocupada pelo processo $($ExistingListener.OwningProcess), mas ele não respondeu como SIGi."
    }
    if ($ExistingCatalog.sites.Count -ne 10) {
        throw "A porta 8000 está respondendo, mas não parece ser uma instância válida do SIGi."
    }
    if ($ExistingOpenApi.paths.PSObject.Properties.Name -notcontains "/api/v1/workspaces/login") {
        throw "A instância SIGi na porta 8000 está desatualizada. Encerre-a e execute iniciar-sigi.ps1 novamente para carregar as rotas atuais."
    }
    $ExistingListener = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue |
        Select-Object -First 1
    if (
        -not $ExistingListener -or
        ($ExistingListener.LocalAddress -ne "0.0.0.0" -and
         $LanAddresses -notcontains $ExistingListener.LocalAddress)
    ) {
        throw "A instância SIGi respondeu localmente, mas não está vinculada à rede. Reinicie-a com iniciar-sigi.ps1."
    }
    Write-Host "SIGi já está em execução na porta 8000; usando a instância existente." -ForegroundColor Green
    foreach ($Address in $LanAddresses) {
        Write-Host "Acesso na rede local: http://${Address}:8000" -ForegroundColor Green
    }
    Start-Process $SiteUrl
    return
}

Write-Host "Iniciando a API em $ListenHost (porta 8000) ..." -ForegroundColor Yellow
$Server = Start-Process -FilePath $VenvPython `
    -ArgumentList @("-m", "uvicorn", "certhub.web:app", "--app-dir", "src", "--host", $ListenHost, "--port", "8000") `
    -WorkingDirectory $ProjectRoot -NoNewWindow -PassThru

try {
    $Ready = $false
    for ($Attempt = 0; $Attempt -lt 60; $Attempt++) {
        if ($Server.HasExited) {
            throw "A API encerrou antes de ficar disponível. Verifique se a porta 8000 está livre."
        }
        try {
            $Response = Invoke-WebRequest -Uri $SiteUrl -TimeoutSec 2 -UseBasicParsing
            if ($Response.StatusCode -ge 200 -and $Response.StatusCode -lt 500) {
                $Ready = $true
                break
            }
        }
        catch {
            Start-Sleep -Milliseconds 500
        }
    }
    if (-not $Ready) {
        throw "A API não respondeu em até 30 segundos."
    }

    $NetworkListener = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue |
        Where-Object {
            $_.LocalAddress -eq "0.0.0.0" -or $LanAddresses -contains $_.LocalAddress
        } |
        Select-Object -First 1
    if (-not $NetworkListener) {
        throw "O SIGi iniciou, mas não vinculou a porta 8000 a uma interface de rede local."
    }

    Write-Host "Sistema pronto: $SiteUrl" -ForegroundColor Green
    foreach ($Address in $LanAddresses) {
        Write-Host "Acesso na rede local: http://${Address}:8000" -ForegroundColor Green
    }
    Write-Host "O Firewall aceita conexões somente da sub-rede local." -ForegroundColor Green
    Write-Host "O acesso aos espaços é feito pelo nome cadastrado e não exige senha." -ForegroundColor Yellow
    Write-Host "Qualquer pessoa que conheça o nome pode acessar o histórico desse espaço." -ForegroundColor Yellow
    Write-Host "Use apenas em rede confiável: HTTP não cifra esse identificador. Não exponha a porta à internet." -ForegroundColor Yellow
    Start-Process $SiteUrl
    Write-Host "Mantenha esta janela aberta; pressione Ctrl+C para encerrar o sistema." -ForegroundColor Green
    $Server.WaitForExit()
    if ($Server.ExitCode -ne 0) {
        throw "O servidor SIGi terminou com código $($Server.ExitCode)."
    }
}
finally {
    if (-not $Server.HasExited) {
        Stop-Process -Id $Server.Id -Force
    }
}
