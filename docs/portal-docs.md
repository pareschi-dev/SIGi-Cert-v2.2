# Estado das integrações de portais

O catálogo reúne onze serviços: seis macros visíveis, quatro portais manuais e o Cadin manual com certificado digital. Macros só retornam sucesso depois de obter e validar o PDF; os portais manuais só concluem após o upload validado. Os seletores são sujeitos a mudanças e devem ser verificados no portal oficial antes de uso real.

| Portal | Modo definido | Estado da integração |
|---|---|---|
| SICAF | TOKEN/manual | O painel abre o portal no navegador local. O operador autentica com certificado/token, emite e baixa o PDF e o envia pelo card; o SIGi não retoma automação após autenticação. |
| Cadin/PGFN | TOKEN/manual | Abre `https://cadin.pgfn.gov.br/#/home` no navegador local. Disponível para CPF e CNPJ; o operador autentica com certificado digital, emite e baixa o PDF e o envia pelo card. |
| Receita CNPJ | VISÍVEL | Usa o Edge/Chrome do operador via CDP. A macro preenche o CNPJ, clica em “Consultar Certidão” nas duas etapas sem alterar as datas e baixa a segunda via mais recente. Se o portal retornar erro e não avançar, a macro tenta novamente dentro do limite configurado; antes de falhar por falta do campo, atualiza a página uma vez. Diálogos nativos que bloqueiem Receita CNPJ ou CNJ são fechados automaticamente. |
| FGTS/CRF | VISÍVEL | Abre `/consulta-crf`, seleciona CNPJ ou CPF no campo de tipo, preenche a inscrição separada e consulta; abre o link do CRF e clica em “Visualizar”. O SIGi grava o PDF oficial na pasta da consulta sem deixar a impressão nativa bloquear a automação. |
| CNJ | VISÍVEL | Preenche CPF/CNPJ, clica em “Pesquisar” e aguarda a tabela de resultados, que libera “Gerar Certidão Negativa”. Salva o PDF baixado ou imprime a página oficial da certidão, mesmo quando o portal usa outra URL/janela; a alternativa só é aceita quando o conteúdo contém o identificador do CNJ, “Certidão Negativa” e o documento consultado. |
| Receita CPF | VISÍVEL | Solicita CPF e data de nascimento, percorre consulta/resultado e baixa segunda via. |
| CNDT | MANUAL/CAPTCHA | O painel abre `/gerarCertidao` em uma nova aba do navegador do próprio usuário (sem CDP/Playwright no servidor). O usuário preenche o documento, resolve o CAPTCHA, baixa o PDF e usa o botão de envio no card; o backend valida e grava o arquivo na pasta da consulta. |
| CGU | MANUAL/CAPTCHA | O painel abre o site oficial em uma nova aba do navegador do próprio usuário (sem CDP/Playwright no servidor). O usuário preenche o formulário, resolve o reCAPTCHA, baixa o PDF e usa o botão de envio no card; o backend valida e grava o arquivo numerado na pasta da consulta. |
| Simples Nacional | VISÍVEL | Se o portal indicar “Erro na validação do Token” do CAPTCHA, clica em “Consultar” novamente uma vez; não resolve nem contorna o CAPTCHA automaticamente. |
| Comprovante CNPJ | MANUAL/CAPTCHA | O painel abre o site oficial em uma nova aba do navegador do próprio usuário (sem CDP/Playwright no servidor). O usuário preenche o CNPJ, resolve o hCaptcha, baixa o comprovante e usa o botão de envio no card; o backend valida e grava o arquivo numerado na pasta da consulta. |
| TCU | VISÍVEL | Alterna para CPF quando necessário, emite, aguarda e baixa a certidão. |
| Simples Nacional | VISÍVEL | Consulta CNPJ, aguarda Situação Atual, abre “Mais informações”, espera pelo menos 3 segundos e até o indicador de carregamento desaparecer antes de gerar o PDF. |

## Regras de CAPTCHA

- Não usar OCR, serviços pagos de resolução, tokens simulados ou injeção de token.
- O CAPTCHA deve ser resolvido por uma pessoa no portal oficial.
- CNDT, CGU e Comprovante CNPJ são acessados no navegador local de cada usuário. Como são domínios externos, o SIGi não preenche seus campos; após a emissão e o download local, o usuário envia o PDF pelo painel para a pasta da consulta no servidor.
- Macros VISÍVEIS usam o navegador conectado por CDP (`CERTHUB_CDP_URL`, padrão `http://127.0.0.1:9222`). SICAF e Cadin abrem no navegador local do operador para autenticação manual; os portais com CAPTCHA também não usam o Chrome do backend.
- As macros no modo VISÍVEL são executadas uma por vez porque compartilham a mesma sessão Chrome/CDP; isso evita concorrência entre abas e downloads de portais distintos.
- Se o seletor, o fluxo ou o download esperado não existir, marcar erro; não declarar sucesso por abrir o portal.
- Macros automáticos aguardam 2 segundos após cada clique bem-sucedido. Se um clique falhar antes de a página avançar, aguardam 2 segundos e tentam novamente uma única vez; não repetem quando URL, conteúdo ou visibilidade indicarem avanço.

## Arquivos

Cada consulta cria uma pasta `{documento}_{YYYY-MM-DD}_{HH-MM-SS}` em Downloads. Os PDFs usam o ID do portal como nome e ficam diretamente nessa pasta. Nenhum wrapper legado pode fabricar PDF ou retornar sucesso sem obter o arquivo oficial, validar `%PDF-` e calcular SHA-256.

Quando o documento é reconhecido na aba “Empresas e pessoas”, o nome da empresa (ou da pessoa) vai junto na consulta e aparece no “Baixar ZIP”: o arquivo baixa como `certidoes_{nome}_{AAAAMMDD_HHMMSS}.zip` e as certidões dentro dele ficam `{nome} - {arquivo}`. O PDF unificado (“Unir PDFs”) também leva o nome no download: `certidoes_unificadas_{nome}.pdf`. O nome é validado na API (somente letras, dígitos e pontuação segura para arquivo) e sanitizado de novo ao montar o ZIP; os PDFs na pasta de trabalho continuam com o nome canônico `{arquivo}`. Sem nome reconhecido, o ZIP mantém o formato antigo `certidoes_{AAAAMMDD_HHMMSS}.zip`.

### Número de ordem nas certidões de CNPJ

Em consultas de CNPJ, cada PDF ganha o número da ordem oficial na frente do nome, seguindo a tabela de referência do operador (SICAF → Receita CNPJ → FGTS → CNDT → CNJ → CGU → Cartão CNPJ → TCU → Simples Nacional); a certidão de CPF fica de fora da numeração:

| Ordem | Arquivo |
|---|---|
| 1 | `1_compras_gov.pdf` |
| 2 | `2_cadin.pdf` |
| 3 | `3_receita_cnpj.pdf` |
| 4 | `4_fgts_crf.pdf` |
| 5 | `5_cndt.pdf` |
| 6 | `6_cnj_improbidade.pdf` |
| 7 | `7_cgu_certidoes.pdf` |
| 8 | `8_receita_cnpj_comprovante.pdf` |
| 9 | `9_tcu_licitantes.pdf` |
| 10 | `10_simples_nacional.pdf` |
| — | `receita_cpf.pdf` (sem número) |

O número é o que ordena os arquivos no painel, no ZIP e no PDF unificado, mesmo que os portais terminem fora de ordem. Consultas de CPF mantêm os nomes sem número (`{site_id}.pdf`). Pastas antigas continuam legíveis: a API aceita o nome numerado e o `{site_id}.pdf` legado ao localizar o PDF de cada portal.
