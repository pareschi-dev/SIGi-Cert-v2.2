# SIGi Certidões — manual técnico e operacional completo

> **Escopo:** este manual descreve o comportamento encontrado no código do repositório, e não presume que os portais externos permaneçam estáveis. As rotas, seletores e respostas dos órgãos podem mudar. A execução real deve ser conferida na fonte emissora.
>
> **Fonte de verdade:** para o comportamento atual, considere primeiro `src/certhub/web.py`, `src/certhub/site_automation.py`, `certidoes.yaml` e o frontend. Alguns textos em `README.md`, `docs/architecture.md`, `docs/consulta-certidoes.md` e `docs/portal-docs.md` foram escritos para versões ou modos diferentes e podem divergir do código.

## 1. O que é o SIGi Certidões

O SIGi Certidões é uma aplicação web local/de rede confiável para organizar consultas de certidões públicas brasileiras. O painel permite:

- criar ou acessar um espaço de trabalho;
- informar CPF/CNPJ e escolher serviços compatíveis;
- iniciar consultas automatizadas elegíveis;
- abrir os portais que exigem emissão manual;
- acompanhar estados por portal;
- enviar PDFs emitidos manualmente;
- visualizar, baixar, excluir, ordenar e unir PDFs;
- baixar os arquivos de uma consulta em um ZIP.

O nome do pacote Python continua sendo `certhub`. A interface apresenta o nome **SIGi Certidões**. A aplicação web e a CLI reutilizam parte da automação, mas não oferecem exatamente os mesmos caminhos de execução.

### 1.1 Visão resumida

```text
Navegador do usuário
  React / TypeScript
    ├── HTTP com X-Workspace-ID ─────┐
    └── WebSocket por consulta ──────┤
                                     v
Backend FastAPI (web.py)       SQLite compartilhado
    ├── histórico/estados       └── workspace_id por consulta
    ├── 3 workers em memória
    ├── diretório de PDFs por espaço/consulta
    └── Playwright → endpoint CDP configurado → Chrome do servidor

Portais manuais:
Navegador do usuário → portal oficial → upload do PDF → pasta da consulta no servidor
```

O Chrome/CDP utilizado pelos fluxos automatizados fica na máquina/sessão do backend. Ele não é criado automaticamente um por usuário ou por espaço de trabalho.

## 2. Componentes e responsabilidades

| Componente | Responsabilidade |
|---|---|
| `frontend/src/ui/Dashboard.tsx` | Interface, cadastro/acesso ao espaço, seleção de portais, envio de PDFs, histórico e acompanhamento. |
| `frontend/src/ui/companyDirectory.ts` | Diretório estático de pessoas/empresas apresentado no painel. |
| `src/certhub/web.py` | API FastAPI, espaços, SQLite, consultas, eventos, uploads, downloads ZIP, pré-visualização e união de PDFs. |
| `src/certhub/site_automation.py` | Catálogo de fluxos Playwright, CDP, seletores, macros de portais, captura e validação de PDFs. |
| `certidoes.yaml` | Configuração carregada para modos, IDs, URLs, sinalização de implementação e seletores. Os seletores desta configuração são combinados com os padrões do código. |
| `src/certhub/config.py` | Resolução de caminhos, configuração YAML/ambiente e diretórios de consulta. |
| `src/certhub/main.py` | CLI Typer e catálogo do comando de linha de comando. |
| `src/certhub/core/` | Modelos e utilitários de compatibilidade: navegador, validação, PDFs, logs, CAPTCHA, proxy e retry. |
| `src/certhub/portals/` | Adaptadores legados com contrato `BasePortal`. Seus métodos `emit()` atualmente falham de forma segura e não são a implementação das macros web. |
| `src/certhub/solvers/` | Compatibilidade de OCR/hCaptcha; não resolve CAPTCHAs automaticamente. |
| `tests/` | Testes unitários e simulados de API, CLI, macros e frontend. Não substituem validação ao vivo nos portais. |

### 2.1 Qual código realmente executa uma consulta

Na aplicação web, o caminho automatizado é:

1. `POST /api/v1/consultas` valida a requisição e grava o registro da consulta.
2. O endpoint envia uma tarefa por portal ao `SITE_EXECUTOR`.
3. `_run_site_task()` chama `run_site()`.
4. `run_site()` escolhe a macro pelo código do portal e pelo modo carregado em `SITE_FLOWS`.
5. A macro captura/gera o PDF, valida a assinatura `%PDF-` e calcula SHA-256.

As classes de `src/certhub/portals/` são adaptadores de compatibilidade. Embora tenham nomes e URLs, os `emit()` dessas classes chamam `unimplemented_result()`. O comando CLI `emitir` valida a instância, mas executa a emissão por `run_site()` diretamente.

## 3. Instalação, início e encerramento

### 3.1 Requisitos

- Python 3.11 ou superior;
- Node.js/npm compatíveis com o frontend;
- dependências de `pyproject.toml`;
- Playwright e o Chromium instalado para a execução configurada;
- Chrome ou Edge disponível quando o fluxo exigir CDP;
- sessão gráfica/interativa na máquina do backend para abrir o Chrome visível.

O uso de automação visível em servidor sem sessão gráfica pode falhar ao tentar abrir o navegador.

### 3.2 Inicialização recomendada no Windows

Na raiz do repositório:

```powershell
.\iniciar-sigi.ps1
```

O script `iniciar-sigi.ps1`:

1. cria `.venv` se não existir;
2. instala dependências Python se necessário;
3. verifica Node/npm e instala dependências do frontend se `node_modules` não existir;
4. executa `npm run build`;
5. verifica/instala o Chromium do Playwright;
6. verifica a regra de Firewall da porta 8000, restrita à sub-rede local;
7. inicia a API em `0.0.0.0:8000` se não houver uma instância válida;
8. abre `http://127.0.0.1:8000` e mantém a janela do script aguardando o servidor.

Se já houver uma instância válida na porta 8000, o script pode reutilizá-la em vez de reiniciar o processo. Para uma reinicialização completa, encerre antes os processos identificados como pertencentes a esta instalação e, então, execute o script novamente.

O backend serve o frontend compilado de `frontend/dist`. O script mostra também o endereço IPv4 para acesso pela rede local. A aplicação utiliza HTTP; não redirecione a porta para a internet.

### 3.3 Inicialização manual para desenvolvimento

Exemplo a partir da raiz:

```powershell
.\.venv\Scripts\python.exe -m uvicorn certhub.web:app --app-dir src --host 127.0.0.1 --port 8000
```

Antes disso, compile o painel:

```powershell
Set-Location frontend
npm ci
npm run build
Set-Location ..
```

O frontend também possui `npm run dev`, mas o servidor Vite de desenvolvimento não é o mesmo que servir `frontend/dist` pelo FastAPI.

### 3.4 Docker

O `Dockerfile` e o `docker-compose.yml` atuais são exemplos/compatibilidade para a CLI. O comando configurado no Compose é `certhub listar-portais`; ele **não inicia o painel web** e não configura um Chrome visível/CDP. Não trate esse Compose como implantação web pronta.

### 3.5 Encerramento

No modo de inicialização recomendado, encerre o SIGi pelo mecanismo da janela que o iniciou (por exemplo, Ctrl+C na janela do script). Evite finalizar processos genéricos `python.exe` ou `chrome.exe`: pode haver outras aplicações e perfis do operador. Os diretórios de consulta e o SQLite permanecem após encerrar o servidor.

## 4. Configuração

### 4.1 Variáveis de ambiente

`.env.example` documenta:

| Variável | Uso observado |
|---|---|
| `CERTHUB_ENV` | Ambiente nominal de configuração; não determina, por si só, a disponibilidade dos portais. |
| `CERTHUB_DB_PATH` | Caminho SQLite. Em `web.py`, `_database_path()` consulta `os.getenv()` e usa `data/consultas_demo.sqlite3` como padrão. Para garantir um caminho diferente, defina a variável no ambiente do processo. |
| `CERTHUB_DOWNLOADS_DIR` | Raiz de saída. Quando vazia, `downloads_directory()` usa `Path.home() / "Downloads"`. Caminhos relativos são resolvidos a partir da raiz do projeto. |
| `CERTHUB_CDP_URL` | Endpoint CDP. O padrão do código é `http://127.0.0.1:9222`; a instância pode ser configurada em outra porta, por exemplo 9223. |
| `CERTHUB_AUTO_START_BROWSER` | Permite ao código tentar iniciar Chrome/Edge quando o CDP local não responde. O padrão do código é habilitado. |
| `CERTHUB_BROWSER_PATH` | Caminho explícito para o executável do navegador, se a detecção automática não o encontrar. |

`get_env_var()` prioriza variáveis do processo e depois lê o `.env` do projeto. Há uma exceção importante: `_database_path()` usa diretamente `os.getenv()`, portanto não se deve presumir que apenas escrever `CERTHUB_DB_PATH` no arquivo `.env` mudará o banco usado pelo processo.

Não publique o identificador do espaço, documentos, PDFs, caminhos ou credenciais de portais em logs, capturas de tela ou tickets sem necessidade.

### 4.2 `certidoes.yaml`

Esse arquivo declara portais, IDs externos, URLs, modo, sinalizador `implementado` e seletores. `_apply_certidoes_rules()`:

- converte IDs de configuração para os códigos internos;
- aplica modos aceitos (`INTERNO`, `VISÍVEL`, `VISÍVEL/CAPTCHA`, `TOKEN`);
- substitui URLs quando configuradas;
- combina seletores YAML com os seletores padrão da macro.

O catálogo HTTP aplica ainda regras da API: alguns portais são expostos como manuais e excluídos da rota automatizada, mesmo que haja um fluxo Playwright de compatibilidade no módulo.

### 4.3 `config/config.yaml`

É lido por `get_setting()` e contém principalmente valores legados de aplicação/navegador e `captcha.require_human`. Não é a fonte única dos fluxos do painel; para estes, consulte também `certidoes.yaml` e `site_automation.py`.

## 5. Espaços de trabalho, identidade e privacidade

### 5.1 Cadastro e acesso

- O nome tem entre 1 e 40 caracteres e aceita letras, números, espaços, ponto, hífen e apóstrofo.
- O nome é único sem diferenciar maiúsculas/minúsculas.
- No cadastro, o backend gera um `workspace_id` aleatório com `secrets.token_urlsafe(32)`.
- O frontend guarda `{id, name}` em `localStorage` sob a chave `sigi-certidoes-workspace`.
- Requisições HTTP enviam o ID em `X-Workspace-ID`.
- O WebSocket envia o ID no subprotocolo `sigi.workspace.<id>`.
- A opção “Trocar usuário” remove o identificador do navegador; não apaga o espaço nem suas consultas.

O nome não é senha nem prova de identidade. Qualquer pessoa que conheça o nome pode entrar pelo endpoint de login e receber o identificador portador do espaço. Se duas pessoas usam o mesmo espaço, compartilham seu histórico e seus arquivos.

### 5.2 O que é separado e o que é compartilhado

O banco e as rotas associam consultas a um `workspace_id`; o frontend e a API filtram as consultas/arquivos por esse ID. O diretório de saída também inclui o ID do espaço.

Isso separa os **dados do painel**, não o Chrome/CDP. Os fluxos automatizados conectam ao endpoint CDP único configurado no backend, com um perfil comum do SIGi. Não há associação de navegador ou perfil por espaço.

### 5.3 Dados armazenados

O banco guarda, entre outros:

- IDs de espaço e nome de exibição;
- ID e espaço da consulta;
- tipo do documento, máscara, hash SHA-256 do documento, nome opcional, estado e horário;
- estado e resultado por portal;
- eventos de progresso;
- metadados de CAPTCHA pendente;
- registros de auditoria encadeados por hash.

O CPF/CNPJ completo é necessário em memória para enviar a consulta e aparece nos nomes das pastas (`{documento_dígitos}_...`). A API também devolve `pasta_destino`. Portanto, **não gravar os dígitos em uma coluna do banco não significa anonimização completa**: o caminho no sistema de arquivos contém o documento, e hash simples de CPF/CNPJ não é anonimização forte.

O arquivo `.env` e os nomes exibidos não alteram essas características.

### 5.4 Banco de dados

Por padrão, o SQLite fica em `data/consultas_demo.sqlite3`. `_connect()` cria as tabelas se necessário e habilita chaves estrangeiras:

| Tabela | Finalidade |
|---|---|
| `workspaces` | ID opaco, nome de exibição, chave normalizada do nome e criação. |
| `consultas` | Consulta, espaço, tipo, hash e máscara do documento, estado e horário de início. |
| `consulta_sites` | Um registro de estado/resultado por portal selecionado. |
| `consulta_eventos` | Eventos para o histórico e o WebSocket. |
| `captchas_pendentes` | Referência do desafio humano, portal, estado e expiração. |
| `consulta_auditoria` | Ações, documentos mascarados e cadeia de hash anterior/atual. |

Conexões SQLite usam timeout de 30 segundos. A cadeia de auditoria é uma verificação de encadeamento de hashes da aplicação, não uma assinatura digital independente nem garantia de inviolabilidade.

## 6. Validação de documentos e requisições

O sistema aceita somente CPF/CNPJ com dígitos verificadores válidos:

- CPF: 11 dígitos;
- CNPJ: 14 dígitos;
- pontuação pode ser enviada, mas o backend normaliza para dígitos antes da validação e do uso na macro;
- sequências repetidas são rejeitadas.

A rota automatizada exige tipo (`CPF` ou `CNPJ`), documento e lista não vazia de portais conhecidos e sem duplicatas. Também verifica:

- compatibilidade do documento com cada portal;
- se o fluxo está habilitado para execução automatizada na API;
- data de nascimento em `AAAA-MM-DD` quando Receita CPF foi selecionada;
- nome opcional com caracteres permitidos.

A data de nascimento é necessária apenas para Receita CPF. O fluxo converte o valor conforme o tipo real do campo do portal e confere o valor preenchido antes de prosseguir.

## 7. Organização das consultas e PDFs

### 7.1 Caminho efetivo da aplicação web

`downloads_directory()` determina a raiz. Na aplicação web, `_workspace_output_root(workspace_id)` acrescenta o ID do espaço e cada consulta cria uma pasta exclusiva:

```text
<raiz de Downloads>/<workspace_id>/<documento_dígitos>_<AAAA-MM-DD>_<HH-MM-SS>/
```

Exemplo estrutural (valores fictícios):

```text
Downloads/<id-opaco-do-espaço>/<documento>_2026-11-27_09-30-00/
```

Este caminho efetivo inclui um nível de espaço de trabalho; não é simplesmente `Downloads/{documento}_{data}_{hora}`. Consultas com o mesmo documento e horário até o segundo tentam o segundo seguinte até encontrar uma pasta livre.

A CLI que chama `run_site()` sem diretório de espaço usa `downloads_directory()` diretamente e não reproduz o isolamento de pastas da API web.

### 7.2 Nomes canônicos

Na consulta CNPJ, os dez serviços com ordem recebem prefixo oficial. Na consulta CPF não há prefixo:

| Ordem CNPJ | ID do portal | Nome CNPJ | Nome CPF |
|---:|---|---|---|
| 1 | `sicaf` | `1_compras_gov.pdf` | `compras_gov.pdf` |
| 2 | `cadin` | `2_cadin.pdf` | `cadin.pdf` |
| 3 | `receita_inss_cnpj` | `3_receita_cnpj.pdf` | `receita_cnpj.pdf` |
| — | `receita_inss_cpf` | Não aplicável | `receita_cpf.pdf` |
| 4 | `fgts` | `4_fgts_crf.pdf` | `fgts_crf.pdf` |
| 5 | `cndt` | `5_cndt.pdf` | `cndt.pdf` |
| 6 | `inelegibilidade_cnj` | `6_cnj_improbidade.pdf` | `cnj_improbidade.pdf` |
| 7 | `ceis_cgu` | `7_cgu_certidoes.pdf` | `cgu_certidoes.pdf` |
| 8 | `cartao_cnpj` | `8_receita_cnpj_comprovante.pdf` | `receita_cnpj_comprovante.pdf` |
| 9 | `tcu_inidoneos` | `9_tcu_licitantes.pdf` | `tcu_licitantes.pdf` |
| 10 | `simples_nacional` | `10_simples_nacional.pdf` | `simples_nacional.pdf` |

`output_pdf_name()` produz o nome; `resolve_site_pdf()` aceita o nome canônico, o nome legado sem prefixo e nomes compatíveis antigos.

### 7.3 Validação e hash

Para registrar sucesso automatizado, o código exige arquivo real, tamanho mínimo de 8 bytes e cabeçalho `%PDF-`. `_build_pdf_result()` calcula SHA-256 e registra nome, URL e caminho em memória; ao persistir resultado no banco, `_set_site_status()` remove o `pdf_path`.

O painel também calcula/mostra tamanho, validade estrutural, horário de alteração e hash de PDFs listados. Validar o formato PDF **não prova** que o conteúdo é a certidão correta nem confirma validade jurídica perante o órgão.

Uploads manuais e de PDFs complementares:

- limitados a 50 MiB;
- exigem `Content-Type: application/pdf` e assinatura `%PDF-`;
- passam por leitura estrita do `pypdf`;
- rejeitam PDF criptografado ou sem páginas;
- recebem SHA-256 após validação.

### 7.4 Local versus navegador remoto

Os PDFs automáticos são gravados no servidor. “Baixar ZIP” envia uma cópia para o computador do navegador que solicitou o download. “Abrir pasta” abre a pasta no sistema operacional do **backend**, não no computador remoto do navegador.

## 8. Catálogo e modos no painel web

Os códigos abaixo são os códigos internos usados pela API. Os IDs em `certidoes.yaml` podem usar aliases históricos.

| Serviço | Código interno | Documento aceito | Caminho exposto no painel |
|---|---|---|---|
| SICAF / Compras.gov.br | `sicaf` | CNPJ | Manual/token; abrir portal e enviar PDF. |
| Cadin / PGFN | `cadin` | CPF/CNPJ | Manual/token; autenticar com certificado digital, abrir portal e enviar PDF. |
| Receita — certidão CNPJ | `receita_inss_cnpj` | CNPJ | Automatizado em Chrome/CDP. |
| Receita — certidão CPF | `receita_inss_cpf` | CPF | Automatizado em Chrome/CDP; exige nascimento. |
| FGTS/CRF | `fgts` | CPF/CNPJ | Automatizado em Chrome/CDP. |
| CNDT | `cndt` | CPF/CNPJ | Manual: abrir site, emitir/baixar no navegador do usuário e enviar PDF. |
| CNJ — improbidade/inelegibilidade | `inelegibilidade_cnj` | CPF/CNPJ | Automatizado em Chrome/CDP. |
| CGU — certidões | `ceis_cgu` | CPF/CNPJ | Manual: abrir site e enviar PDF. |
| Comprovante CNPJ | `cartao_cnpj` | CNPJ | Manual: abrir site e enviar PDF. |
| TCU — licitantes inidôneos | `tcu_inidoneos` | CPF/CNPJ | Automatizado em Chrome/CDP. |
| Simples Nacional | `simples_nacional` | CNPJ | Automatizado em Chrome/CDP; pode oferecer contingência manual após erro. |

Na interface web, `cndt`, `ceis_cgu`, `cartao_cnpj`, `sicaf` e `cadin` são tratados como manuais pela API. Os códigos são excluídos da lista elegível a `POST /api/v1/consultas`; o painel abre o portal ou aguarda o PDF. Simples Nacional continua automatizado, com rota de contingência manual após erro.

**Diferença importante:** `site_automation.py` também contém macros Playwright para alguns desses portais manuais. Isso não significa que a rota normal do painel os submeta ao executor automático. A CLI e chamadas diretas a `run_site()` podem seguir um caminho diferente do painel. Consulte a seção sobre CLI.

## 9. Fluxo detalhado no painel

### 9.1 Espaço de trabalho

1. O navegador tenta recuperar o identificador salvo em `localStorage`.
2. Se o ID ainda for válido, a API retorna o nome do espaço.
3. Caso contrário, o operador cria um espaço ou entra pelo nome.
4. O painel carrega catálogo e as últimas 25 consultas do espaço.
5. O painel atualiza dados a cada 2 segundos e mantém WebSockets para consultas ativas.

### 9.2 Iniciar consulta automatizada

1. Escolhe CPF ou CNPJ e informa o documento.
2. Se Receita CPF estiver selecionada, informa data de nascimento.
3. Seleciona portais elegíveis e envia `POST /api/v1/consultas`.
4. O backend valida documento, modo, compatibilidade e data.
5. Gera `consulta_id`, cria a pasta e grava consulta, portais pendentes, evento e auditoria.
6. Envia uma tarefa por portal ao executor local e responde HTTP 202.
7. O painel recebe eventos e consulta o histórico atualizado.
8. Cada portal termina independentemente em sucesso ou erro; falha de um não cancela os demais.

Se o painel envia `consulta_id` para reaproveitar a sessão do mesmo documento, a API verifica propriedade do espaço/documento e adiciona sites ainda não executados. Repetir um portal cujo estado não seja `erro` retorna HTTP 409. Um portal em erro pode ser reiniciado nessa sessão.

### 9.3 Portais manuais

`openManualPortal()` abre uma aba vazia no navegador do usuário e chama `POST /api/v1/consultas/manual`. O backend cria ou reutiliza a consulta, marca o portal como `aguardando_manual` e devolve a URL e o nome canônico do arquivo. O navegador local navega para o portal.

O painel não preenche domínios externos. O usuário completa o formulário, resolve o CAPTCHA quando solicitado, baixa o PDF e faz upload. A aba aberta não é sucesso: só o PDF recebido e validado conclui a etapa.

### 9.4 Contingência manual do Simples

Após erro da macro do Simples, o histórico oferece “Continuar manualmente nesta sessão”. A rota `POST /api/v1/consultas/{id}/sites/simples_nacional/manual` só aceita a transição se o portal estiver em erro; altera o estado para `aguardando_manual` e retorna URL/nome de destino.

### 9.5 Painel de PDFs

Na consulta selecionada, o operador pode:

- visualizar PDF válido no iframe do painel;
- baixar um PDF individual;
- excluir arquivo (a exclusão de um PDF de portal concluído altera o estado do portal para erro);
- arrastar ou selecionar PDFs complementares para upload;
- reordenar arquivos que participarão da união;
- gerar/baixar um PDF unificado;
- baixar ZIP com PDFs válidos.

O PDF unificado fica na pasta da consulta como `certidoes_unificadas.pdf`; ele não pode ser usado como entrada para outra união. A ordem enviada pelo painel define a ordem das páginas no arquivo unificado.

## 10. Estados, eventos e recuperação

### 10.1 Estados por portal

| Estado | Significado |
|---|---|
| `pendente` | Aguardando worker/tarefa. |
| `rodando` | Macro em execução. |
| `aguardando_captcha` | Requer confirmação/ação humana em um fluxo que usa essa mediação. |
| `aguardando_manual` | Portal aberto/aguardando PDF manual; abrir a aba sozinho não é sucesso. |
| `sucesso` | PDF validado e hash calculado, ou PDF manual validado. |
| `erro` | Falha do portal, seletor, conexão, timeout, arquivo inválido ou tentativa manual inválida. |
| `cancelada` | Considerado estado terminal no cálculo do status geral; não há rota pública de cancelamento implementada. |

O estado geral prioriza, nesta ordem: conclusão terminal de todos os sites, CAPTCHA pendente, tarefas pendentes/rodando, espera manual e estado em andamento.

### 10.2 Eventos

Eventos como `consulta_iniciada`, `site_iniciado`, `site_status`, `captcha_necessario`, `site_concluido`, `site_erro`, `sites_adicionados`, `arquivo_excluido` e `consulta_atualizada` são gravados em `consulta_eventos`.

O WebSocket `/api/v1/consultas/{consulta_id}/stream`:

- valida que a consulta pertence ao espaço do subprotocolo;
- consulta novos eventos a cada 0,5 segundo;
- envia até 100 eventos por busca;
- encerra quando o cliente desconecta.

O frontend ainda faz polling HTTP de dados a cada 2 segundos; WebSocket não é a única via de atualização.

### 10.3 Reinício do serviço

Ao iniciar a aplicação, o `lifespan` chama `_recover_interrupted_site_tasks()`. Sites que ficaram `pendente`, `rodando` ou `aguardando_captcha` são marcados como erro com mensagem de interrupção; a execução não é retomada automaticamente. Consultas e PDFs já persistidos permanecem no banco/disco.

O executor e os eventos de sincronização ficam em memória do processo. Não há fila persistente como Redis/Celery nem lock distribuído entre processos.

## 11. Concorrência e navegador

### 11.1 Executor

`SITE_EXECUTOR` é um `ThreadPoolExecutor` global com três workers. Cada site selecionado vira uma tarefa, não cada consulta. Até três tarefas de site podem ocupar workers; tarefas adicionais ficam na fila em memória.

### 11.2 Travas de navegador

- `VISÍVEL`: adquire `_VISIBLE_AUTOMATION_LOCK`, que serializa macros deste modo. A espera máxima configurada é 300 segundos.
- `VISÍVEL`, `VISÍVEL/CAPTCHA` e `TOKEN`: também adquirem uma trava por código de portal, evitando duas tarefas simultâneas na mesma aba lógica.
- `_new_visible_page()` tenta reutilizar uma aba marcada por `window.name = sigi-certidoes:<site_code>`; a aba é por portal, não por usuário/espaço.
- `_CDP_CONNECT_LOCK` serializa apenas o início/conexão CDP. Não fica travada durante toda a macro.

Consequência: dois trabalhos `VISÍVEL` aguardam um ao outro. `VISÍVEL/CAPTCHA` ou `TOKEN` de portais diferentes não passam pela trava global e podem operar ao mesmo tempo no mesmo Chrome/contexto. A separação por espaço não isola cookies, perfil nem abas de automação. A ordem de aquisição de `threading.Lock` não é uma fila FIFO garantida.

### 11.3 Inicialização e conexão CDP

`run_site()` obtém `CERTHUB_CDP_URL` (padrão do código `http://127.0.0.1:9222`). `_connect_with_cdp_fallback()` verifica `/json/version`, tenta iniciar Chrome/Edge quando permitido e conecta por `connect_over_cdp`.

O perfil criado automaticamente é derivado do nome do navegador e da porta, sob `data/browser-profiles/`; não inclui `workspace_id`. `CERTHUB_AUTO_START_BROWSER=false` desativa a tentativa automática. CDP deve ficar restrito a localhost; não exponha a porta à rede.

### 11.4 Clique e retry

`_click_with_retry()` tenta o clique até duas vezes quando recebe timeout; antes da segunda tentativa aguarda 2 segundos e só continua se URL, conteúdo do body e visibilidade indicarem que a página não avançou. Depois de clique bem-sucedido também aguarda 2 segundos. Retries adicionais específicos são limitados e descritos no fluxo do portal; o código deve parar quando o estado não é reconhecido.

## 12. CAPTCHA e intervenção humana

O sistema não deve resolver CAPTCHA automaticamente, gerar token, usar serviço externo de solving ou injetar resposta.

Nos fluxos Playwright que detectam um desafio:

1. `_captcha_kind()` procura seletor de CAPTCHA de imagem, reCAPTCHA ou hCaptcha configurado para o portal.
2. `_wait_for_human_captcha()` cria ID aleatório, grava estado/expiração e mantém um `threading.Event` por até cinco minutos.
3. O backend grava `captcha_necessario` e publica instruções no WebSocket.
4. O operador resolve no portal oficial e confirma no painel.
5. A API verifica consulta, portal, espaço e estado do desafio.
6. A macro aguarda o campo de resposta aparecer preenchido pelo próprio portal; não injeta tokens.

Para CAPTCHA de imagem, o fluxo verifica o campo depois da confirmação. Para reCAPTCHA/hCaptcha, o fluxo aguarda a resposta do desafio no contexto da página. Um CAPTCHA não resolvido dentro do prazo vira erro.

CNDT, CGU e comprovante CNPJ são apresentados no painel como portais manuais; nesse caminho, a pessoa resolve o CAPTCHA no navegador local e envia o PDF. A confirmação de CAPTCHA não substitui o envio/validação do PDF.

`CaptchaSolver`, `OCRSolver` e `HCaptchaSolver` são compatibilidades fail-closed; não são resolvedores ativos.

## 13. Fluxos atuais por portal

Esta tabela descreve principalmente o caminho da aplicação web. “PDF esperado” é o nome canônico, sujeito à regra de ordem para CNPJ.

| Portal | Caminho web | Etapas principais no código | PDF |
|---|---|---|---|
| Receita CNPJ | `VISÍVEL` | Preenche CNPJ; clica Consultar Certidão na primeira tela; espera a etapa do período; clica novamente sem alterar datas; espera resultados e baixa a 2ª via mais recente. Trata erros/retries explícitos dentro dos limites configurados. | `3_receita_cnpj.pdf` (CNPJ) |
| Receita CPF | `VISÍVEL` | Preenche CPF e data de nascimento; verifica que a data ficou no formato aceito pelo input; consulta; espera `/cpf/consultar`; consulta o período sem editar datas; espera resultado e baixa a 2ª via mais recente. | `receita_cpf.pdf` |
| FGTS/CRF | `VISÍVEL` | Abre `/consulta-crf`, define CPF/CNPJ no controle `#dsc-isf-0`, informa o documento no campo `#dsc-itf-0` e consulta. No resultado, abre `a.caixa-link` e clica em `button.btn-visualizar`; o SIGi gera e valida o PDF sem depender da caixa nativa de impressão. Erros de bloqueio/indisponibilidade são reportados. | `4_fgts_crf.pdf` (CNPJ), `fgts_crf.pdf` (CPF) |
| CNJ | `VISÍVEL` | Escolhe tipo de pessoa, preenche CPF/CNPJ, pesquisa, aguarda a tabela e o botão de certidão; captura download/resposta ou abre página oficial de certidão para impressão se verificar o conteúdo e documento. | `6_cnj_improbidade.pdf` (CNPJ) |
| TCU | `VISÍVEL` | Ativa CPF se necessário, preenche documento, solicita emissão, espera confirmação e baixa a certidão. | `9_tcu_licitantes.pdf` (CNPJ) ou sem prefixo (CPF) |
| Simples Nacional | `VISÍVEL` | Preenche CNPJ, consulta, acompanha resultado; pode pedir intervenção humana; trata rejeição temporária do token sem contornar CAPTCHA; abre Mais informações e aguarda carregamento antes de obter/gerar PDF. Pode ser continuado manualmente após erro. | `10_simples_nacional.pdf` (CNPJ) |
| CNDT | Manual no painel | Abre portal no navegador local; operador preenche, resolve CAPTCHA, emite, baixa e envia o PDF. A API valida e grava na consulta. | `5_cndt.pdf` (CNPJ) |
| CGU | Manual no painel | Abre portal no navegador local; operador preenche/resolve desafio, baixa e envia o PDF. | `7_cgu_certidoes.pdf` (CNPJ) |
| Comprovante CNPJ | Manual no painel | Abre portal da Receita no navegador local; operador preenche, resolve hCaptcha, baixa e envia. | `8_receita_cnpj_comprovante.pdf` (CNPJ) |
| SICAF | Manual/token no painel | Abre o portal localmente; operador autentica com certificado/token, emite/salva a certidão e envia o PDF pelo painel/histórico. | `1_compras_gov.pdf` (CNPJ) |
| Cadin | Manual/token no painel | Abre o portal da PGFN localmente para CPF/CNPJ; operador autentica com certificado digital, emite/baixa e envia o PDF pelo card. | `2_cadin.pdf` (CNPJ), `cadin.pdf` (CPF) |

### 13.1 Diferença entre macro disponível e portal habilitado na API web

`SITE_FLOWS` contém funções Playwright para mais sites do que a rota automatizada da web expõe. `MANUAL_ONLY_SITE_CODES` exclui `cndt`, `ceis_cgu`, `cartao_cnpj`, `sicaf` e `cadin` de `IMPLEMENTED_SITE_CODES`; o endpoint de catálogo os apresenta como manuais e `POST /api/v1/consultas` rejeita esses códigos para execução automática.

A CLI e uma chamada direta a `run_site()` podem invocar esses fluxos de maneira diferente. Antes de assumir que “implementado” significa “automatizado pelo painel”, confira as regras em `web.py`.

## 14. Referência da API HTTP/WebSocket

As rotas com dados de espaço exigem `X-Workspace-ID`, exceto cadastro/login e catálogo público. Os IDs abaixo são internos e não devem ser confundidos com IDs de `certidoes.yaml`.

### 14.1 Espaços e catálogo

| Método e rota | Função |
|---|---|
| `POST /api/v1/workspaces` | Cria espaço a partir de `{ "nome": "..." }`; retorna ID opaco e nome. Nome duplicado sem diferenciar caixa retorna 409. |
| `POST /api/v1/workspaces/login` | Acessa espaço pelo nome, sem senha; retorna o ID portador. |
| `GET /api/v1/workspaces/me` | Confirma o ID do cabeçalho e retorna nome/ID. |
| `GET /api/v1/sites/catalogo` | Retorna serviços, URL, modo de exibição, tipos de documento e flags do painel. |

### 14.2 Consultas e progresso

| Método e rota | Função |
|---|---|
| `POST /api/v1/consultas` | Valida e inicia sites automatizados; retorna HTTP 202, `consulta_id`, consulta e pasta. Aceita CPF/CNPJ, tipo, sites, data de nascimento opcional, nome e `consulta_id` para acrescentar/repetir portal elegível. |
| `POST /api/v1/consultas/manual` | Cria/reusa consulta manual e retorna URL oficial e nome esperado do PDF. |
| `POST /api/v1/consultas/{id}/sites/simples_nacional/manual` | Abre contingência manual somente após erro do Simples. |
| `GET /api/v1/consultas` | Lista até 25 consultas do espaço. |
| `GET /api/v1/consultas/{id}` | Retorna consulta, sites, estados, metadados de PDFs e resultados consolidados. |
| `POST /api/v1/consultas/{id}/captcha/{captcha_id}` | Recebe confirmação humana `{ "resposta": "concluido" }`, após validar espaço e desafio pendente. |
| `WS /api/v1/consultas/{id}/stream` | Envia eventos daquela consulta se o subprotocolo `sigi.workspace.<id>` pertencer ao mesmo espaço. |

### 14.3 Arquivos

| Método e rota | Função |
|---|---|
| `GET /api/v1/consultas/{id}/sites/{site}/pdf` | Baixa PDF de portal apenas quando o estado é sucesso. |
| `POST /api/v1/consultas/{id}/sites/{site}/upload` | Envia PDF para portal manual permitido e em estado `aguardando_manual`/`erro`; valida e grava nome canônico. |
| `POST /api/v1/consultas/{id}/pdf?filename=...` | Adiciona PDF complementar com nome informado, sem sobrescrever arquivos. |
| `GET /api/v1/consultas/{id}/download.zip` | Cria ZIP em memória com PDFs legíveis e válidos da consulta. |
| `GET /api/v1/consultas/{id}/arquivos/{filename}/visualizar` | Serve PDF para visualização inline, após verificar caminho e assinatura. |
| `DELETE /api/v1/consultas/{id}/arquivos/{filename}` | Exclui PDF; não permite apagar PDF de portal ainda em execução. |
| `POST /api/v1/consultas/{id}/pdf/unir` | Une lista ordenada de PDFs da pasta; salva `certidoes_unificadas.pdf` e devolve o arquivo. |
| `POST /api/v1/consultas/{id}/abrir-pasta` | Abre a pasta no sistema operacional do backend. |

Erros de domínio usam status HTTP apropriados, incluindo 401 (espaço), 404 (consulta/arquivo), 409 (conflito de estado/arquivo), 413 (maior que 50 MiB), 415 (tipo de conteúdo) e 422 (entrada/documento/PDF inválido).

## 15. União, ZIP e integridade de arquivos

- ZIP inclui PDFs que começam com `%PDF-`, podem ser lidos pelo `pypdf`, não estão criptografados e contêm páginas.
- Se não houver PDFs válidos, a rota ZIP retorna 404.
- Upload complementar exige nome PDF simples, sem caminho e sem nome reservado `certidoes_unificadas.pdf`.
- A união aceita lista única de até 50 nomes; nomes repetidos, caminho externo, PDF criptografado, vazio ou com assinatura errada são rejeitados.
- O arquivo unificado é escrito temporariamente e substitui `certidoes_unificadas.pdf` quando validado.
- A ordem do ZIP é alfabética pelo nome do arquivo. A ordem da união vem da lista enviada pelo painel.
- A função de exclusão impede remover um PDF mapeado enquanto a macro está pendente/rodando/aguardando CAPTCHA. Se o arquivo oficial de um portal concluído for removido, o estado do portal passa a erro.

## 16. Interface de linha de comando (CLI)

O ponto de entrada Typer é `python -m certhub.main` ou o script `certhub`.

```powershell
python -m certhub.main --version
python -m certhub.main listar-portais
python -m certhub.main validar-config
python -m certhub.main emitir --portal receita_cpf --documento <CPF> --data-nascimento AAAA-MM-DD
```

`emitir` aceita opções `--portal`, `--documento`, `--data-nascimento`, `--debug` e `--hitl`. `--hitl` solicita confirmação humana no console; `--debug` altera a opção `headless` fornecida à chamada. Na implementação atual, `run_site()` decide o navegador pelo `execution_mode` do fluxo; portanto, não interprete `--debug` como garantia de modo diferente para cada portal.

A CLI aceita aliases registrados em `PORTAL_REGISTRY` e converte para os códigos usados em `SITE_FLOWS`. A saída bem-sucedida imprime arquivo, pasta, caminho e SHA-256. A CLI não utiliza `workspace_id`; seu diretório padrão não ganha o subdiretório do espaço usado pela API.

## 17. Catálogo de funções e símbolos principais

Esta seção é um índice funcional dos símbolos que compõem a execução e os módulos de suporte. Rotas são descritas na seção 14.

### 17.1 `config.py`

| Símbolo | Responsabilidade |
|---|---|
| `resolve_project_path()` | Resolve caminhos relativos à raiz do projeto. |
| `downloads_directory()` | Escolhe `CERTHUB_DOWNLOADS_DIR` ou Downloads do usuário do backend. |
| `create_consultation_directory()` | Cria pasta exclusiva documento/data/hora, avançando segundos em caso de colisão. |
| `find_consultation_directory()` | Localiza pasta pela data/hora e compara o hash do documento do nome da pasta. |
| `load_yaml_config()` / `load_certidoes_config()` | Lê configuração geral e catálogo de portais. |
| `load_env()` / `get_env_var()` | Lê `.env` e combina com variáveis do processo. |
| `get_setting()` | Obtém uma chave aninhada do `config/config.yaml`. |

### 17.2 `web.py`: ciclo de consulta

| Símbolo | Responsabilidade |
|---|---|
| `_database_path()` / `_connect()` | Selecionam e inicializam o SQLite, tabelas, índices e compatibilidade de colunas. |
| `_mask_document()` | Gera a máscara salva no histórico. |
| `_file_label()`, `_ascii_filename()`, `_attachment_disposition()` | Sanitizam nome para arquivos e cabeçalho HTTP. |
| `ConsultationRequest` | Valida documento, sites, compatibilidade, data de nascimento e nome. |
| `ManualPortalRequest` | Valida abertura de portal manual e documento associado. |
| `WorkspaceRegistration` | Normaliza e valida nome do espaço. |
| `MergePdfsRequest` | Valida lista única de nomes PDF para união. |
| `lifespan()` | Executa recuperação de tarefas interrompidas no startup. |
| `_workspace_output_root()` / `require_workspace()` | Define pasta e valida cabeçalho de espaço. |
| `_record_event()` | Grava evento de consulta. |
| `_overall_consultation_status()` | Calcula o estado agregado a partir dos estados por portal. |
| `_recover_interrupted_site_tasks()` | Marca tarefas em andamento antes de reinício como erro. |
| `_set_site_status()` | Persiste estado/resultado por portal, recalcula consulta e grava evento. |
| `_wait_for_human_captcha()` | Cria desafio pendente, espera confirmação até cinco minutos e atualiza estado. |
| `_run_site_task()` | Invoca `run_site()` no worker e registra sucesso/erro. |
| `_serialize_consultation()` | Monta resposta pública, lista PDFs e consolida resultados. Também reconhece PDF manual válido já salvo. |
| `_open_directory()` | Abre pasta conforme Windows/macOS/Linux. |
| `run()` | Inicializa Uvicorn local na porta 8000 quando o módulo é executado diretamente. |

As funções de rota (cadastro, consultas, CAPTCHA, upload, download, preview, união e pasta) estão descritas na seção 14; elas são as operações públicas do `web.py`.

### 17.3 `site_automation.py`: configuração e auxiliares

| Símbolo | Responsabilidade |
|---|---|
| `SITE_FLOWS` | Define aliases, URLs, seletores, modos e parâmetros de cada macro. |
| `_apply_certidoes_rules()` | Incorpora modos, URLs e seletores do YAML aos fluxos. |
| `_flow_code_for()` | Converte alias público/configurado para código interno. |
| `output_pdf_name()` / `resolve_site_pdf()` | Calcula nome canônico e localiza nomes novos/legados. |
| `_safe_error_detail()` | Sanitiza CPF/CNPJ de mensagens de erro antes de retornar detalhes. |
| `_is_cdp_available()` | Consulta `/json/version`. |
| `_candidate_browser_paths()` | Procura executáveis de Chrome/Edge. |
| `_start_visible_browser_for_cdp()` | Inicia navegador visível com perfil isolado do perfil normal, se permitido. |
| `_connect_with_cdp_fallback()` | Serializa a conexão inicial, tenta iniciar navegador e conecta via Playwright CDP. |
| `_visible_tab_lock()` | Obtém lock em memória por portal. |
| `_mark_visible_page()` / `_new_visible_page()` | Marca/reutiliza uma página CDP por portal. |
| `_visible_locator()` / `_wait_for_visible_locator()` | Busca seletor visível na página e frames; aguarda até o timeout. |
| `_captcha_kind()` / `_has_hcaptcha_frame()` | Detecta desafios configurados e frame hCaptcha. |
| `_formatted_document()` | Formata CPF/CNPJ para campos dos portais. |
| `_wait_for_receita_state()` | Aguarda aviso/resultado Receita e media CAPTCHA quando aplicável. |
| `_prepare_site_entry()` | Clica no link de entrada configurado, quando houver. |
| `_wait_for_locator_after_refresh()` | Tenta localizar campo e recarrega uma vez se não aparecer. |
| `_dismiss_cookie_consent()` | Dispensa consentimento de cookies reconhecido. |
| `_route_matches_url_fragment()` / `_wait_for_url_fragment()` | Compara/aguarda etapa de rota do portal. |
| `_click_with_retry()` | Faz clique com retry limitado e pausa de 2 segundos. |
| `_install_portal_dialog_handler()` | Fecha diálogo nativo bloqueador em portais configurados e informa estado. |
| `_validate_pdf_file()` / `_write_pdf_response()` / `_download_from_click()` | Captura e valida download/resposta PDF. |
| `_save_page_as_pdf()` | Gera PDF da página oficial com `page.pdf()` e valida. |
| `_wait_for_manual_pdf()` | Espera arquivo salvo manualmente no destino até cinco minutos. |
| `_is_cnj_certificate_page()` | Confirma indícios de conteúdo de certidão CNJ e documento antes de imprimir popup/página. |
| `_prepare_site_submission()` | Prepara submissão genérica; no CNJ realiza pesquisa antes de aguardar botão de certidão. |
| `_handle_human_captcha()` | Espera a intervenção humana; não resolve nem injeta token. |
| `run_site()` | Orquestra browser, página, macro específica, captura, erro e liberação das locks. |
| `_build_pdf_result()` | Revalida o arquivo e constrói resultado com URL, nome, caminho e SHA-256. |

### 17.4 Macros Playwright

| Macro | Função |
|---|---|
| `_run_receita_cnpj_macro()` | Fluxo de consulta por período e segunda via mais recente; tem tratamento limitado para erros oficiais. |
| `_run_receita_cpf_macro()` | Consulta CPF com data, duas etapas de consulta e download da segunda via mais recente. |
| `_run_fgts_macro()` | Consulta CRF, abre/visualiza certificado e gera PDF da impressão oficial. |
| `_run_cnj_macro()` | Pesquisa documento, gera certidão e aceita download ou página oficial validada para impressão. |
| `_run_tcu_macro()` | Emite e baixa certidão para CPF/CNPJ. |
| `_run_simples_nacional_macro()` | Consulta CNPJ, aguarda dados adicionais e gera/baixa PDF; reconhece CAPTCHA e erro de token com retry limitado. |
| `_run_cndt_macro()` | Caminho de compatibilidade Playwright: aguarda download após ação humana; não é usado pela rota automatizada normal da web. |
| `_run_cgu_macro()` | Caminho de compatibilidade: interage com formulário/espera desafio e PDF manual; não é usado pela rota automatizada normal da web. |
| `_run_cartao_cnpj_macro()` | Caminho de compatibilidade: espera CAPTCHA/resultado e PDF manual; não é usado pela rota automatizada normal da web. |
| `_run_sicaf_token_flow()` | Caminho de compatibilidade token: valida que a página contém certidão e o documento antes de imprimir. A rota web normal trata SICAF como manual. |
| `_run_receita_cnpj_macro()` helpers internos | Aguarda estados, identifica erros temporários, aplica retries configurados e preserva datas padrão. |
| `_run_cnj_macro()` helpers internos | Captura downloads, respostas e popups, removendo listeners ao terminar. |

### 17.5 CLI e validação

| Símbolo | Responsabilidade |
|---|---|
| `main()` | Exibe ajuda ou versão. |
| `emitir_documento()` | Valida alias/documento, cria pasta e chama `run_site()`. |
| `listar_portais()` | Mostra catálogo CLI, modo e flag configurada. |
| `validar_config()` | Lê a seção `certhub` de `config/config.yaml`. |
| `validate_cpf()` / `validate_cnpj()` | Validação de dígitos verificadores usada pelo backend. |
| `mask_document()` / `guess_document_type()` | Formatação mascarada e inferência do tipo em helpers de core. |
| `limpar_documento()` / `validar_cpf()` / `validar_cnpj()` | Versões em português no módulo `utils`, mantidas para compatibilidade. |

### 17.6 `core/`, `solvers/` e `portals/`

| Módulo/símbolo | Responsabilidade atual |
|---|---|
| `EmissionRequest`, `EmissionResult` | Dataclasses de solicitação/resultado da interface legada de portal. |
| `BasePortal.validate()` / `_result()` | Validação e construção de resultado legado. |
| `BasePortal.open_browser()` / `navigate()` / `wait_for_selector()` / `fill_field()` / `click()` / `close_browser()` | Helpers de BrowserSession para adaptadores legados. |
| `BasePortal.detect_captcha()` / `solve_captcha()` | Detecta o tipo; solver de compatibilidade retorna revisão manual. |
| `BasePortal.unimplemented_result()` | Falha fechada quando um adaptador não implementa emissão real. |
| `BrowserManager.start()` / `close()` | Gerencia Playwright Chromium legado; em contexto assíncrono de teste pode usar página fallback. |
| `_FallbackPage`, `_FallbackLocator` | Substitutos simples usados por testes/compatibilidade quando não se pode iniciar Playwright sync. |
| `PDFHandler.is_valid_pdf()` / `calculate_sha256()` / `save_pdf()` | Helpers legados de PDF; o layout de `PDFHandler` não é o layout por espaço da API web. |
| `detect_captcha_type()` | Classifica indícios por texto/atributos HTML. |
| `CaptchaSolver.solve()` | Sempre retorna `MANUAL_REVIEW`; não resolve CAPTCHA. |
| `OCRSolver` | Métodos de preprocessamento/resolução lançam erro pedindo ação humana. |
| `HCaptchaSolver.resolver()` | Lança erro; nenhum token externo é gerado. |
| `retry()` | Decorador genérico com tentativas/intervalo/backoff; não substitui políticas por portal. |
| `get_logger()` / `setup_logger()` | Configura logger em `logs/certhub.log`. |
| `ProxyManager` | Mantém lista/rotação opcional de proxies; não é usado para contornar bloqueios dos portais. |
| Classes em `portals/*.py` | `emit()` valida e retorna `unimplemented_result()`; servem como adaptadores/contratos, não como macro web real. |

### 17.7 Frontend

| Símbolo | Responsabilidade |
|---|---|
| `Dashboard()` | Estado da aplicação, autenticação por espaço, formulário, catálogo, histórico, uploads, WebSocket e ações de PDF. |
| `CertidaoItem()` | Renderiza portal selecionável, estado e link oficial. |
| `SiteProgress()` / `getSiteProgressPresentation()` | Converte estado interno em rótulo, tom, mensagem e indicador visual. |
| `ExecutionModeBadge()` | Exibe modo de execução/manual. |
| `SelectionActionBar()` | Ações para limpar/consultar seleção. |
| `ManualPdfUpload()` | Seletor de arquivo PDF manual. |
| `pendingManualUploadSession()` | Seleciona sessão compatível com documento/portal aguardando upload. |
| `maskDocumentForDisplay()` | Gera máscara visual do documento digitado. |
| `manualPdfName()` | Resolve nome de upload manual, incluindo ordem de CNDT CNPJ. |
| `orderCertificateSites()` / `movePdfInOrder()` | Ordena portais e arquivos para apresentação/união. |
| `addRecentCnpj()` | Mantém até cinco CNPJs recentes no estado da sessão do painel. |
| `filenameFromDisposition()` | Lê nome de download em cabeçalho HTTP. |
| `companyDirectory`, `findDirectoryName()`, `filterDirectoryEntries()` | Diretório estático, busca por nome/documento e vínculo de nome conhecido à consulta. |

## 18. Segurança, privacidade e limitações operacionais

1. **Acesso por nome não é autenticação:** qualquer pessoa que saiba o nome do espaço pode entrar. O ID aleatório no navegador é credencial portadora.
2. **Rede:** o script publica a API em interface de rede e abre regra de Firewall para a sub-rede local. O tráfego é HTTP, sem TLS. Use somente rede confiável; não exponha ao público.
3. **CDP:** mantenha CDP em loopback/local; não o exponha à rede. É um endpoint de controle do navegador.
4. **Navegador compartilhado:** perfis/abas CDP são do serviço, não dos usuários. Espaços diferentes não criam perfis isolados.
5. **Documento no caminho:** CPF/CNPJ não é armazenado em claro nas colunas documentais da consulta, mas aparece no caminho da pasta e é retornado em `pasta_destino`.
6. **Diretório estático no frontend:** `companyDirectory.ts` contém documentos e nomes embutidos no bundle web. Não trate essa lista como segredo nem como armazenamento privado por espaço.
7. **CAPTCHA/token:** não contorne proteção anti-bot e não copie/injete token. Bloqueio do portal deve ser reportado, não contornado por troca de proxy.
8. **PDF:** assinatura `%PDF-`, leitura estrutural e SHA-256 não confirmam autenticidade jurídica, assinatura do órgão ou situação atual.
9. **Fila:** executor/locks são locais ao processo e em memória; reinício marca trabalhos ativos como erro. Não há escalabilidade distribuída ou cancelamento de tarefa pela API.
10. **Portais externos:** URLs, páginas, seletores, mensagens, disponibilidade, login e regras de emissão mudam sem aviso. Resultado deve ser conferido no portal emissor.

## 19. Testes e validação

### Backend

```powershell
python -m pytest
```

### Frontend

```powershell
Set-Location frontend
npm test
npm run build
```

Testes de `site_automation.py` simulam páginas, seletores, downloads e respostas; testes de `web.py` exercitam API/banco/arquivos. Eles não emitem certidões reais nos onze serviços nem comprovam que seletores seguem atuais.

Para validar operação real com autorização:

1. confirme que o portal está acessível no navegador;
2. confirme CDP local se o fluxo web for `VISÍVEL`;
3. use documento autorizado e válido;
4. observe estado por site;
5. confirme a existência do PDF e seu conteúdo oficial;
6. confira o SHA-256 apresentado;
7. em manual, confirme sucesso somente depois do upload validado.

## 20. Discrepâncias conhecidas entre textos e execução atual

Este repositório contém documentos escritos em momentos diferentes. Entre as diferenças verificadas:

- algumas páginas descrevem certos portais como headless, enquanto seus fluxos atuais estão configurados como `VISÍVEL`;
- a API web trata CNDT, CGU, comprovante CNPJ, SICAF e Cadin como manuais, embora `site_automation.py` mantenha macros de compatibilidade para alguns;
- o caminho da API web inclui `workspace_id` entre a raiz Downloads e a pasta da consulta;
- a trava global de automação é aplicada ao modo exatamente `VISÍVEL`, enquanto os locks de `VISÍVEL/CAPTCHA` e `TOKEN` são por portal;
- o container Compose atual executa `listar-portais`, não a aplicação web.

Ao mudar o código, atualize este manual e os documentos operacionais afetados. Não altere um fluxo de portal apenas para fazer o texto antigo parecer consistente; primeiro valide a intenção e o comportamento autorizado.

## 21. Arquivos de referência

- [API e orquestração](../src/certhub/web.py)
- [Macros, CDP e PDFs](../src/certhub/site_automation.py)
- [Configuração de portais](../certidoes.yaml)
- [Resolução de caminhos](../src/certhub/config.py)
- [CLI](../src/certhub/main.py)
- [Painel](../frontend/src/ui/Dashboard.tsx)
- [Diretório local do painel](../frontend/src/ui/companyDirectory.ts)
- [Inicializador Windows](../iniciar-sigi.ps1)
- [Configuração Python](../pyproject.toml)
