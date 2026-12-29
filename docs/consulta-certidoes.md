# Consulta de certidões no navegador

## Iniciar localmente

1. Instale as dependências Python com `pip install -e .`.
2. Instale o frontend com `cd frontend; npm install; npm run build`.
3. Instale o browser com `python -m playwright install chromium`.
4. Inicie a API com `python -m uvicorn certhub.web:app --host 127.0.0.1 --port 8001`.
5. Abra `http://127.0.0.1:8001`.

## Fluxo

1. O usuário informa CPF ou CNPJ, marca a fonte desejada e inicia a macro; não é solicitado motivo/finalidade.
2. A API valida os dígitos e grava hash e máscara do documento; o identificador completo segue apenas em memória para as tarefas.
3. O catálogo reúne onze serviços: seis macros visíveis e cinco fluxos manuais. Receita CPF exige data de nascimento; SICAF exige certificado digital/token e Cadin exige certificado digital. Os portais permanecem independentes, então falha de um não impede os demais.
4. O progresso por site é persistido e transmitido em `/api/v1/consultas/{id}/stream`.
5. O backend cria uma pasta de consulta sob `CERTHUB_DOWNLOADS_DIR` (ou a pasta Downloads do usuário que executa o backend) e salva nela os PDFs automáticos. CNDT, CGU e Comprovante CNPJ abrem diretamente em uma nova aba do navegador do usuário, sem automação ou CDP no servidor. O operador preenche os dados no portal, resolve o CAPTCHA, baixa o PDF para o computador e o envia pelo botão no card; a API valida o PDF e o grava com o nome canônico na pasta da consulta. SICAF e Cadin também abrem no navegador local: o operador autentica com certificado digital/token, emite e baixa o PDF e o envia pelo card. O card “Unir PDFs da sessão” também aceita vários PDFs arrastados do computador ou escolhidos pelo seletor, e permite excluir arquivos da sessão. Assim, PDFs automáticos e manuais podem ser unidos no painel. “Baixar ZIP” transfere uma cópia dos PDFs para o computador que está usando o navegador; isso não muda a localização da pasta de trabalho do backend.

## CAPTCHA

CAPTCHAs devem ser concluídos por uma pessoa no portal oficial. Não há OCR, solver externo, token simulado ou injeção de token. CNDT, CGU e Comprovante CNPJ são abertos na aba do navegador do usuário; os campos do site são preenchidos pelo operador, que também baixa e envia o PDF pelo painel. Essa separação é intencional: o navegador bloqueia o painel de preencher formulários de outros domínios. O backend usa o endereço de `CERTHUB_CDP_URL` (padrão `http://127.0.0.1:9222`) para os fluxos VISÍVEIS. SICAF e Cadin são manuais: abrem no navegador local do operador e não retomam automação após autenticação. Se não houver navegador nesse endpoint, o SIGi inicia automaticamente uma janela visível do Edge/Chrome com perfil próprio para os fluxos automatizados; o perfil normal já aberto não é fechado nem reutilizado sem CDP. Para desativar explicitamente a abertura automática, configure `CERTHUB_AUTO_START_BROWSER=false`.

O navegador iniciado pelo backend aparece na mesma sessão interativa do Windows que executa o SIGi. Em um servidor/container sem área de trabalho, não é possível abrir uma janela para o operador: execute o backend na sessão interativa apropriada. Mantenha o endpoint CDP restrito à máquina local.

No Windows, se o Edge estiver usando um perfil padrão que não expõe CDP, é possível usar um perfil separado do SIGi. Isso abre uma sessão nova, sem as abas nem os logins do perfil existente; autentique manualmente nos portais quando necessário:

```powershell
$edge = Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'
$profile = Join-Path $env:LOCALAPPDATA 'SIGi-Certidoes\Edge-CDP-Profile'
Start-Process -FilePath $edge -ArgumentList @(
  '--remote-debugging-port=9223',
  '--remote-debugging-address=127.0.0.1',
  '--remote-allow-origins=*',
  "--user-data-dir=`"$profile`"",
  '--no-first-run',
  '--no-default-browser-check'
)
```

Configure `CERTHUB_CDP_URL=http://127.0.0.1:9223` em `.env` e confirme `http://127.0.0.1:9223/json/version`. Mantenha o endpoint CDP restrito à máquina local.

## Estados

- `pendente`: aguardando vaga no executor local.
- `rodando`: página aberta, formulário em andamento.
- `aguardando_captcha`: depende de ação humana.
- `sucesso`: um PDF real foi recebido do portal, sua assinatura `%PDF-` foi validada e SHA-256 foi calculado.
- `erro`: portal indisponível, seletor alterado ou download não verificável.

## Limites operacionais e LGPD

O executor atual usa `ThreadPoolExecutor` e SQLite local, não Celery/Redis/PostgreSQL. Não há autenticação nem isolamento entre usuários; não exponha a API à rede. O CPF/CNPJ completo fica temporariamente na memória e não é gravado em colunas, resultados ou eventos. O nome da pasta e o caminho absoluto são retornados na API para cumprir o contrato da consulta; mantenha a API local e proteja os registros do operador. Hashes simples de CPF/CNPJ são enumeráveis e continuam sendo dados pessoais; restrinja e retenha o banco conforme a política local.

Os seletores e as etapas dos onze serviços podem mudar sem aviso. Os fluxos automatizados foram cobertos com testes simulados, mas não foram executadas emissões de ponta a ponta nos portais durante a validação. A CGU pode exigir sessão autenticada no portal; nesse caso a automação falha claramente sem solicitar credenciais nem afirmar sucesso. SICAF e Cadin exigem autenticação com certificado/token e emissão manual do PDF pelo operador. Antes de uso real, valide os termos e o conteúdo do PDF diretamente na fonte emissora. Um download válido não comprova sozinho a situação jurídica consultada.