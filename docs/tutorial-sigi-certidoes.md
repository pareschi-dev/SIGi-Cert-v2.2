# Tutorial didático do SIGi Certidões

Este guia ensina a usar o SIGi Certidões do primeiro acesso até a entrega dos
PDFs. O objetivo é evitar confusão entre consulta automatizada, consulta
manual, envio de arquivo e conclusão do processo.

> Importante: o SIGi organiza e acompanha as consultas. Os PDFs oficiais sao
> emitidos pelos portais dos respectivos órgãos. Abrir um portal não significa
> que a certidão foi emitida ou enviada.

## 1. Antes de comecar

Tenha em mãos:

- o CPF ou CNPJ que sera consultado;
- a data de nascimento, para a certidão de pessoa física da Receita Federal;
- um navegador permitido a acessar o painel;
- Chrome ou Edge disponivel para os fluxos visiveis;
- certificados ou token, quando o serviço for o SICAF;
- permissão para consultar os dados e guardar os documentos.

Use o sistema em rede confiável. O nome do espaço nao é uma senha: qualquer
pessoa que saiba esse nome pode ver o histórico e os arquivos associados.

## 2. Primeiro acesso ao painel

1. Abra o endereço fornecido pela pessoa responsavel pelo sistema.
2. Na tela inicial, escolha uma opção:
   - **Criar espaço**: cria um espaço novo e guarda o identificador no
     navegador;
   - **Entrar com nome**: acessa um espaço já cadastrado.
3. Informe o nome do espaço e confirme.
4. Use **Trocar usuário** no topo quando quiser sair do identificador atual.
   Essa ação não apaga consultas ou PDFs.

Se apagar os dados do navegador, será necessario entrar novamente pelo nome
do espaço. Isso não recupera uma identidade segura, pois o acesso continua
baseado no conhecimento do nome.

## 3. Conhecer as areas do painel

### Nova consulta

Area principal para informar o documento e escolher os serviços.

### Empresas e pessoas

Lista de apoio para localizar nomes ou documentos cadastrados no diretório do
sistema. Usar um item dessa lista apenas preenche o formulário; não substitui
a conferência do documento.

### Certidoes disponíveis

Lista os serviços compatíveis com CPF ou CNPJ. Cada linha informa:

- o nome da certidão;
- o orgao emissor;
- se o modo é visível ou manual;
- se existe alguma ação humana obrigatória.

### Historico de consultas

Mostra as 25 consultas mais recentes do espaço. O documento é exibido
mascarado. Nesta area é possível baixar o ZIP de consultas que possuem PDFs.

### Unir PDFs

Area lateral que permite visualizar, baixar, ordenar, remover e unir arquivos.
Também oferece o download do ZIP da consulta atual.

## 4. Criar uma consulta

### Passo 1 - Selecionar o tipo

Na aba **Nova consulta**, escolha:

- **CNPJ**, para pessoa juridica; ou
- **CPF**, para pessoa fisica.

Somente o tipo correto libera os serviços correspondentes.

### Passo 2 - Informar o documento

Digite somente os numeros, sem pontos ou barras.

Exemplos didáticos:

- CNPJ: `08037769000196`
- CPF: `06939571744`

O sistema valida o formato e os digitos. Se houver erro, corrija o documento
antes de continuar.

Quando o tipo CPF for escolhido, informe também a data de nascimento
necessária pela certidão da Receita Federal.

### Passo 3 - Conferir os serviços

Marque as certidoes desejadas. Os serviços compatíveis podem ser identificados
pelo modo exibido em cada cartão:

| Modo exibido | Significado |
|---|---|
| Visível | A automação usa uma aba real do Chrome/Edge conectada ao backend. |
| Manual · CAPTCHA | O operador acessa o portal oficial e resolve o desafio humano. |
| Manual · token | O operador autentica no SICAF com certificado/token ou no Cadin com certificado digital. |
| Manual | O operador acessa o portal e envia o PDF emitido pelo painel. |

Use **Limpar seleção** se quiser desfazer as escolhas.

### Passo 4 - Iniciar

Com pelo menos um serviço marcado, clique em **Consultar selecionadas**.

A barra fixa na parte inferior mostra quantas certidoes foram escolhidas.
Cada serviço será acompanhado separadamente, mesmo que os outros falhem ou
aguardem uma ação sua.

## 5. Entender os estados

| Estado | O que fazer |
|---|---|
| Na fila | Aguarde; o serviço ainda não começou. |
| Em andamento | Acompanhe no painel; a consulta está sendo executada. |
| Aguardando resolução do CAPTCHA | Resolva o desafio somente na página oficial. |
| Aguardando emissão e envio do PDF | Emita o documento no portal oficial e envie o PDF ao painel. |
| Aguardando autenticação com certificado digital | Autentique no portal oficial com o certificado/token autorizado. |
| Concluída | O PDF foi recebido e validado pelo sistema. |
| Erro | Leia a mensagem e consulte o operador responsável pelo SIGi. |

Nunca considere um fluxo manual concluído apenas porque a aba foi aberta.
A conclusão exige o recebimento de um PDF oficial válido.

## 6. Serviços automatizados visíveis

Os seis fluxos visíveis abaixo são iniciados pelo painel:

1. Certidão de Pessoa Juridica da Receita Federal;
2. Certidão de Pessoa Fisica da Receita Federal;
3. Certificado de Regularidade do FGTS;
4. Improbidade Administrativa e Inelegibilidade do CNJ;
5. Certidão de Licitantes Inidoneos do TCU;
6. Consulta Optantes pelo Simples Nacional.

O navegador pode aparecer na sessão gráfica da maquina que executa o SIGi.
Se o portal pedir CAPTCHA ou apresentar bloqueio, a automação não deve contornar
a proteção. Resolva apenas a ação exigida pelo próprio portal.

Durante a consulta:

- não feche o navegador visivel sem necessidade;
- não altere os dados dentro da página durante a execução;
- acompanhe o estado no painel;
- não repita muitas vezes a mesma consulta.

Se a Caixa Econômica bloquear uma sessão do FGTS, pare o fluxo e comunique o
bloqueio. Não tente contornar a proteção anti-bot.

## 7. Serviços manuais com envio de PDF

### CNDT - Certidao Negativa de Debitos Trabalhistas

1. Clique em **Abrir site** no cartão CNDT.
2. No portal oficial, informe CPF ou CNPJ.
3. Resolva o CAPTCHA apresentado pelo portal.
4. Emita e baixe o PDF no seu computador.
5. Clique em **Selecionar PDF para enviar** no card da consulta.
6. Confirme o envio.

### CGU - Certidao Negativa Correcional

1. Clique em **Abrir site** no cartão CGU.
2. Selecione **Ente Privado** quando indicado.
3. Marque a Certidao Negativa Correcional.
4. Informe o documento e resolva o reCAPTCHA.
5. Baixe a certidão em PDF.
6. Envie o arquivo pelo botão do painel.

### Comprovante de Inscricao e Situacao Cadastral

1. Clique em **Abrir site** no cartão da Receita.
2. Informe o CNPJ no portal oficial.
3. Resolva o hCaptcha.
4. Gere o comprovante e baixe-o como PDF.
5. Selecione **Selecionar PDF para enviar** no painel.

Para os três serviços:

- o SIGi não preenche formulários;
- o SIGi não resolve CAPTCHA;
- o SIGi não captura arquivos baixados em outros navegadores;
- o arquivo precisa ser enviado pelo painel;
- somente um PDF com assinatura válida muda o estado para Concluída.

## 8. SICAF - fluxo com certificado

O SICAF é tratado como cartão separado.

1. Clique em **Abrir SICAF**.
2. Autentique-se no portal oficial com certificado digital ou token autorizado.
3. Emita ou abra a certidão correspondente ao CNPJ consultado.
4. Salve o PDF no computador.
5. No card do SICAF, use **Selecionar PDF para enviar** para enviar
   `1_compras_gov.pdf`.

O SIGi não acessa, copia ou protege o certificado. Não complete essa etapa por
um operador que não tenha autorização para usar o certificado.

## 9. Cadin - fluxo com certificado

O Cadin é um serviço manual disponível para CPF e CNPJ.

1. Clique em **Abrir Cadin**.
2. Autentique-se no portal oficial da PGFN com o certificado digital autorizado.
3. Consulte as pendências e emita o documento.
4. Baixe o PDF no computador.
5. No card do Cadin, clique em **Selecionar PDF para enviar**.

O SIGi não automatiza a autenticação nem a emissão. O serviço só aparece como
concluído depois que o PDF é enviado e validado.

## 10. Verificar e organizar os PDFs

Depois que um arquivo aparece na area **Unir PDFs**, use os comandos disponíveis:

- **Visualizar**: abre o PDF no painel;
- **Baixar**: salva uma copia no computador usado;
- **setas**: altera a ordem dos arquivos;
- **Excluir**: remove o arquivo da consulta;
- **Unir e baixar PDF único**: junta pelo menos dois PDFs na ordem exibida;
- **Baixar ZIP para este computador**: baixa todos os PDFs válidos da consulta.

No histórico, cada consulta pode oferecer **Baixar ZIP**.

## 11. Pasta e nomes dos PDFs

Todos os PDFs de uma consulta ficam lado a lado em uma única pasta de Downloads.
O nome da pasta segue o documento, a data e a hora:

```text
<documento>_<AAAA-MM-DD>_<HH-MM-SS>
```

Exemplo:

```text
08037769000196_2026-10-02_14-30-45
```

Os nomes dos arquivos seguem a ordem oficial da tabela em consultas de CNPJ:

| Ordem | Arquivo |
|---:|---|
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

Para consultas de CPF, o arquivo da Receita Pessoa Fisica não recebe numero:
`receita_cpf.pdf`.

## 12. Como o sistema valida um PDF

Antes de marcar sucesso, o sistema deve confirmar:

1. que o arquivo existe;
2. que o conteudo começa com `%PDF-`;
3. que o arquivo pode ser identificado como PDF;
4. que o SHA-256 foi calculado.

Essa validação técnica não substitui a conferência dos dados da certidão.
Confira documento, órgão, data, número e situação diretamente no arquivo
e na fonte oficial.

## 13. Problemas comuns

### O portal não abriu

- permita janelas pop-up;
- verifique se existe bloqueador de pop-ups;
- tente novamente apenas uma vez;
- informe a pessoa responsavel caso o portal continue indisponível.

### O cartão continua aguardando PDF

Isso é normal em CNDT, CGU, Comprovante CNPJ e SICAF. Abra o portal, emita a
certidão e use o botão de envio de PDF.

### O portal pediu CAPTCHA

Resolva o desafio pessoalmente na pagina oficial. O SIGi não fornece o codigo,
não usa OCR e não deve contornar a proteção.

### O PDF não foi aceito

Confira se:

- o arquivo é PDF e não uma imagem renomeada;
- ele foi emitido pelo portal oficial;
- o nome corresponde ao serviço;
- o PDF abre normalmente;
- não foi enviado um comprovante ou página HTML no lugar da certidão.

### A consulta terminou com erro

Leia a mensagem exibida no histórico. Se houver problema de seletor, indisponibilidade
ou bloqueio do portal, não insista repetidamente: informe o operador responsável.

### Não consigo entrar no espaço

Confira a grafia do nome e use **Entrar com nome**. Se não souber o nome,
pergunte à pessoa que criou o espaço.

## 14. Checklist antes de usar o documento

Antes de compartilhar ou protocolar uma certidão:

- confirme o CPF/CNPJ exibido;
- confirme o órgão emissor;
- confirme a data de emissão;
- verifique a situação descrita;
- confira a validade e as regras da fonte oficial;
- não compartilhe documentos desnecessariamente;
- use o PDF original recebido ou validado pelo sistema.

## 15. Uso seguro e responsável

- Não use a consulta para finalidade não autorizada.
- Não tente resolver, automatizar ou comercializar soluções de CAPTCHA.
- Não compartilhe nome de espaço em canais públicos.
- Não exponha o painel ou o endpoint CDP à internet.
- Não registre CPF/CNPJ completo em logs ou capturas de tela.
- Consulte o órgão emissor em caso de dúvida sobre validade ou efeito jurídico.
