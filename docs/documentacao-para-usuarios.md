# Documentação para usuários do SIGi Certidões

Esta documentação explica, sem termos técnicos desnecessários, para que serve cada parte do SIGi Certidões, como interpretar os resultados e quais ações dependem de você. Para conhecer a instalação e os detalhes internos, consulte o [manual técnico completo](manual-completo.md).

## 1. Sobre o SIGi Certidões

O SIGi reúne, em um só painel, consultas a serviços públicos que emitem certidões ou comprovantes. Ele organiza os pedidos por documento, mostra o andamento de cada serviço e guarda os PDFs juntos na consulta correspondente.

O SIGi não é o órgão emissor e não decide se uma pessoa ou empresa está regular. A certidão é emitida pelo portal oficial de cada órgão. Confira sempre o documento, o conteúdo e a validade diretamente na certidão e na fonte emissora.

## 2. Conceitos importantes

**Espaço de trabalho**
É a área onde ficam o histórico e os arquivos. O nome do espaço não tem senha: qualquer pessoa que saiba o nome pode entrar. Quem usa o mesmo espaço compartilha as consultas e os PDFs.

**Consulta**
É o conjunto de certidões solicitado para um CPF ou CNPJ. Cada serviço tem seu próprio andamento: alguns podem concluir enquanto outros aguardam sua ação ou apresentam erro.

**Portal oficial**
É o site do órgão público que emite a certidão. Nos serviços manuais, você preenche os dados diretamente nesse site.

**PDF da consulta**
É o arquivo da certidão ou outro PDF que foi enviado para a consulta. O arquivo fica guardado no sistema; quando você baixa um ZIP ou um PDF individual, recebe uma cópia no computador que está usando.

## 3. As áreas do painel

### Nova consulta

É a área principal para escolher o tipo de documento e os serviços. O painel aceita CPF ou CNPJ. O número deve estar correto; a aplicação verifica o formato e os dígitos de validação antes de enviar o pedido.

Ao escolher CPF, aparece o campo de data de nascimento. Ele é necessário quando você seleciona a certidão de pessoa física da Receita Federal; para os demais serviços, não é usado.

### Empresas e pessoas

Esta área permite procurar cadastros disponíveis pelo nome ou pelo documento. Você pode copiar o número ou escolher **Usar na consulta** para preencher os dados no formulário.

A lista serve como apoio para preencher o painel, não como confirmação oficial de que o cadastro ou o documento continua atualizado. Confira o que foi preenchido antes de consultar. O conteúdo desta área fica visível para qualquer pessoa que consiga entrar no espaço de trabalho.

### Certidões disponíveis

Cada serviço informa o órgão emissor e como deve ser usado:

- Serviços com caixa de seleção podem ser incluídos em **Consultar selecionadas**.
- Serviços manuais têm um botão **Abrir site**, **Abrir SICAF** ou **Abrir Cadin**. Eles não são iniciados pela seleção automática.
- Os serviços exibidos dependem do tipo de documento escolhido. Alguns aceitam somente CNPJ ou somente CPF.

### Histórico de consultas

Mostra as consultas recentes e o estado de cada serviço. Os números de CPF/CNPJ são apresentados parcialmente ocultos. Quando existem PDFs válidos, o histórico pode oferecer **Baixar ZIP** para aquela consulta.

O painel apresenta até 25 consultas recentes por espaço de trabalho. O histórico é compartilhado por todos que acessam o mesmo espaço.

### Unir PDFs

Esta área reúne os PDFs da consulta que está aberta no painel. Ela permite visualizar, baixar, remover, acrescentar e ordenar arquivos, além de criar um PDF único ou baixar um ZIP.

## 4. Serviços disponíveis

O caminho de cada serviço pode mudar conforme o tipo de documento. “Automático” significa que o SIGi conduz a consulta e acompanha o resultado; “manual” significa que você precisa usar o portal oficial e enviar o PDF ao painel.

| Serviço | Documento aceito | Como funciona no painel |
|---|---|---|
| Receita Federal — certidão de pessoa jurídica | CNPJ | Automático |
| Receita Federal — certidão de pessoa física | CPF | Automático; exige data de nascimento |
| FGTS/CRF | CPF ou CNPJ | Automático |
| CNDT — Débitos Trabalhistas | CPF ou CNPJ | Manual; emissão e envio do PDF |
| CNJ — improbidade e inelegibilidade | CPF ou CNPJ | Automático |
| CGU — certidões correcionais | CPF ou CNPJ | Manual; emissão e envio do PDF |
| Comprovante de Inscrição e Situação Cadastral | CNPJ | Manual; emissão e envio do PDF |
| TCU — licitantes inidôneos | CPF ou CNPJ | Automático |
| Simples Nacional | CNPJ | Automático; pode oferecer continuação manual se houver falha |
| SICAF / Compras.gov.br | CNPJ | Manual; exige autenticação do operador no portal |
| Cadin / PGFN | CPF ou CNPJ | Manual; exige certificado digital e envio do PDF |

O catálogo do painel mostra os serviços disponíveis para o tipo de documento selecionado. Se um serviço não aparecer ou não puder ser selecionado, confira o tipo de documento e peça orientação à pessoa responsável pelo sistema.

## 5. Como funcionam os caminhos automático e manual

### Serviços automáticos

Você informa o documento, seleciona um ou mais serviços automáticos e escolhe **Consultar selecionadas**. O painel passa a mostrar o andamento de cada um.

A consulta automática usa o navegador do computador onde o SIGi está sendo executado. Se você estiver acessando o painel de outro computador, talvez não veja a janela usada pela automação; acompanhe o andamento no próprio painel.

Alguns portais podem exigir uma ação humana, como resolver um CAPTCHA. Se o painel pedir, faça isso somente na página oficial e depois volte ao SIGi para confirmar a ação. O SIGi não deve contornar CAPTCHAs nem emitir certidões em seu nome sem a etapa exigida pelo portal.

### Serviços manuais

Ao escolher **Abrir site**, o portal oficial abre no navegador que você está usando. Você preenche os dados no portal, conclui a emissão e baixa o PDF para o seu computador. Depois, use **Selecionar PDF para enviar** no cartão do serviço, ou siga a indicação do painel para enviá-lo pelo histórico.

No SICAF, autentique-se com o certificado digital ou token autorizado; no Cadin, use o certificado digital. Emita e baixe o PDF e use o botão **Selecionar PDF para enviar** no cartão do serviço. O SIGi não substitui essa autenticação.

O Simples Nacional é normalmente iniciado como serviço automático. Se a tentativa falhar, o histórico pode mostrar **Continuar manualmente nesta sessão**. Nesse caso, siga a instrução apresentada pelo painel e envie o PDF emitido.

**Abrir um portal não conclui uma certidão.** Para um serviço manual aparecer como concluído, o PDF precisa ser enviado e aceito pelo sistema.

## 6. Entendendo os estados

Os nomes podem aparecer no cartão do serviço ou no histórico:

| Estado mostrado | O que significa |
|---|---|
| Na fila | O serviço ainda está aguardando para começar. |
| Em andamento | A consulta está sendo realizada. |
| Aguardando resolução do CAPTCHA | É necessária uma ação humana na página oficial. |
| Aguardando emissão e envio do PDF | Você precisa terminar a emissão no portal e enviar o arquivo. |
| Concluída | O sistema recebeu e reconheceu um PDF para o serviço. Confira o conteúdo na fonte oficial. |
| Erro | A consulta não terminou como esperado. Leia a mensagem exibida. |

Os serviços são independentes. Por exemplo, uma consulta pode ter duas certidões concluídas e outra aguardando um PDF. Um erro em um serviço não apaga automaticamente os resultados dos demais.

Uma verificação de arquivo confirma que ele é reconhecido como PDF; ela não confirma que o documento seja juridicamente válido, esteja atualizado ou pertença ao CPF/CNPJ correto. Confira essas informações antes de usar a certidão.

## 7. Arquivos: visualizar, enviar, baixar e organizar

### PDFs recebidos

Os PDFs automáticos e os enviados manualmente ficam associados à mesma consulta. Um arquivo enviado manualmente sai do seu computador e é armazenado no sistema para que apareça no painel e no histórico daquela consulta.

### Visualizar e baixar

- **Visualizar** abre o arquivo dentro do painel.
- **Baixar** salva uma cópia individual no computador que está usando o painel.
- **Baixar ZIP para este computador** reúne os PDFs válidos da consulta em um arquivo compactado.

### Acrescentar e ordenar PDFs

Você pode acrescentar PDFs complementares na área de arquivos. As setas ao lado dos arquivos mudam a ordem; em computadores compatíveis, também é possível arrastá-los. A ordem exibida será usada ao criar o PDF único.

### Unir PDFs

**Unir e baixar PDF único** junta dois ou mais arquivos na ordem mostrada e baixa o resultado. O PDF unificado não substitui os arquivos originais da consulta.

### Excluir

**Excluir** remove o arquivo da consulta. Confira o nome antes de confirmar. Se o arquivo removido era a certidão de um serviço concluído, o painel pode voltar a mostrar erro para aquele serviço.

## 8. Acesso, compartilhamento e privacidade

- O nome do espaço não é senha. Qualquer pessoa que conheça o nome pode entrar e consultar os arquivos daquele espaço.
- Pessoas que compartilham um espaço também compartilham o histórico e os PDFs. Use espaços distintos quando os dados não devam ser compartilhados.
- **Trocar usuário** sai do espaço no navegador atual, mas não apaga o espaço ou os arquivos.
- Se perder o acesso salvo no navegador, é possível entrar de novo pelo nome do espaço. Como não há senha, isso não funciona como recuperação segura de identidade.
- Evite colocar CPF/CNPJ completos em capturas de tela, mensagens ou pedidos de suporte.
- O SIGi deve ser usado apenas em uma rede confiável e não deve ser exposto publicamente.

## 9. Dúvidas e situações comuns

**O portal não abriu.**
Permita janelas pop-up para o painel e tente novamente. Se continuar sem abrir, informe a mensagem à pessoa responsável pelo sistema.

**O serviço está aguardando um PDF.**
Isso é esperado nos caminhos manuais. Baixe o PDF no portal oficial e envie-o no cartão ou pelo histórico, conforme indicado.

**A automação está demorando ou aparece erro de conexão.**
Leia a mensagem e avise a pessoa responsável pelo SIGi. O navegador usado pela automação pode estar indisponível no computador que executa o serviço. Evite iniciar repetidas tentativas em sequência.

**O portal pediu CAPTCHA.**
Resolva o desafio na página oficial, se ela estiver disponível para você. Não use serviços para resolver CAPTCHA nem copie tokens ou respostas.

**O PDF não foi aceito.**
Confira se escolheu o PDF original baixado do portal e se ele abre normalmente. Não envie uma captura de tela em lugar do arquivo oficial.

**O resultado diz “Concluída”, mas tenho dúvida sobre a certidão.**
Abra ou baixe o PDF e confira os dados, o órgão emissor e a validade diretamente na fonte oficial.

**Não consigo entrar no espaço.**
Confira a grafia do nome cadastrado e tente a opção **Entrar com nome**. Se não souber o nome, peça ajuda à pessoa que criou o espaço.

## 10. Uso responsável

Confira CPF/CNPJ e data de nascimento antes de iniciar uma consulta. Use os documentos apenas para finalidades autorizadas, respeite as etapas de autenticação dos portais e não tente contornar bloqueios ou CAPTCHAs. Em caso de dúvida sobre a validade ou o significado de uma certidão, consulte o órgão emissor ou um profissional habilitado.
