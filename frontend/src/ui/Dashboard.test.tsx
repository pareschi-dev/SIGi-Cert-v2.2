// Regression tests for the frontend dependency upgrade baseline.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  addRecentCnpj,
  CertidaoItem,
  Dashboard,
  movePdfInOrder,
  manualPdfName,
  maskDocumentForDisplay,
  orderCertificateSites,
  pendingManualUploadSession,
  SelectionActionBar,
  filenameFromDisposition,
} from './Dashboard';

describe('Dashboard rendering', () => {
  it('renders the certificate consultation form without summary metrics', () => {
    const markup = renderToStaticMarkup(<Dashboard />);

    expect(markup).toContain('aria-label="SIGi início"');
    expect(markup).toContain('Sistema Inteligente de Gestão Integrada');
    expect(markup).not.toContain('Consultas externas');
    expect(markup).not.toContain('Central de certidões');
    expect(markup).not.toContain('Selecione uma certidão para abrir o portal');
    expect(markup).not.toContain('Sites no catálogo');
    expect(markup).not.toContain('Fluxos automatizados');
    expect(markup).not.toContain('Solicitações recentes');
    expect(markup).toContain('value="CNPJ"');
    expect(markup).toContain('CPF/CNPJ não é persistido em claro');
    expect(markup).toContain('Unir PDFs');
    expect(markup).toContain('Inicie uma consulta para acompanhar os PDFs.');
    expect(markup).not.toContain('Categorias de certidões');
  });

  it('shows an empty consultation history before data is loaded', () => {
    const markup = renderToStaticMarkup(<Dashboard />);

    expect(markup).toContain('Histórico de consultas');
    expect(markup).toContain('Nenhuma consulta iniciada ainda.');
    expect(markup.indexOf('class="panel history-panel"')).toBeGreaterThan(markup.indexOf('</aside>'));
  });

  it('renders the document input as an accessible recent-entry combobox', () => {
    const markup = renderToStaticMarkup(<Dashboard />);

    expect(markup).toContain('role="combobox"');
    expect(markup).toContain('aria-autocomplete="list"');
  });

});

describe('Certificate selection cards', () => {
  it('shows the canonical CNDT filename for each document type', () => {
    expect(manualPdfName('cndt', 'CNPJ')).toBe('5_cndt.pdf');
    expect(manualPdfName('cndt', 'CPF')).toBe('cndt.pdf');
    expect(manualPdfName('sicaf', 'CNPJ')).toBe('1_compras_gov.pdf');
    expect(manualPdfName('cadin', 'CNPJ')).toBe('2_cadin.pdf');
    expect(manualPdfName('cadin', 'CPF')).toBe('cadin.pdf');
  });

  it('matches the document mask and never selects a different consultation for upload', () => {
    const activeConsultation = {
      id: 'current-cnpj',
      documento_tipo: 'CNPJ',
      documento_mascarado: '**.***.***/****-27',
      iniciado_em: '2026-11-19T13:41:44-03:00',
      sites: [
        { codigo: 'cndt', status: 'aguardando_manual', resultado: null },
        { codigo: 'ceis_cgu', status: 'aguardando_manual', resultado: null },
      ],
    };

    expect(maskDocumentForDisplay('CNPJ', '12.345.678/0001-27'))
      .toBe('**.***.***/****-27');
    expect(maskDocumentForDisplay('CPF', '123.456.789-09'))
      .toBe('***.***.***-09');
    expect(maskDocumentForDisplay('CNPJ', '12.345'))
      .toBeNull();
    expect(pendingManualUploadSession(
      activeConsultation, 'cndt', 'CNPJ', '**.***.***/****-27',
    )?.id).toBe('current-cnpj');
    expect(pendingManualUploadSession(
      activeConsultation, 'cndt', 'CNPJ', '**.***.***/****-96',
    )).toBeNull();
    expect(pendingManualUploadSession(
      activeConsultation, 'ceis_cgu', 'CNPJ', '**.***.***/****-27',
    )?.id).toBe('current-cnpj');
  });

  it('places Cadin directly after SICAF in the certificate sequence', () => {
    const sites = [
      'simples_nacional',
      'tcu_inidoneos',
      'cartao_cnpj',
      'ceis_cgu',
      'inelegibilidade_cnj',
      'cndt',
      'fgts',
      'receita_inss_cpf',
      'receita_inss_cnpj',
      'cadin',
      'sicaf',
    ].map(codigo => ({ codigo }));

    expect(orderCertificateSites(sites).map(site => site.codigo)).toEqual([
      'sicaf',
      'cadin',
      'receita_inss_cnpj',
      'receita_inss_cpf',
      'fgts',
      'cndt',
      'inelegibilidade_cnj',
      'ceis_cgu',
      'cartao_cnpj',
      'tcu_inidoneos',
      'simples_nacional',
    ]);
  });

  it('renders a controlled checkbox and a link to the official portal', () => {
    const markup = renderToStaticMarkup(
      <CertidaoItem
        certidao={{
          codigo: 'receita_inss_cnpj',
          nome: 'Certidão de Pessoa Jurídica (CNPJ)',
          orgao: 'Receita Federal',
          captcha: 'Desafio assistido',
          url: 'https://example.com',
          execution_mode: 'VISÍVEL',
          document_types: ['CNPJ'],
          integration_configured: true,
          manual_only: false,
          manual_mode: null,
        }}
        selecionada
        disabled={false}
        onChange={() => undefined}
      />,
    );

    expect(markup).toContain('<article');
    expect(markup).toContain('type="checkbox"');
    expect(markup).toContain('checked=""');
    expect(markup).toContain('is-selected');
    expect(markup).toContain('href="https://example.com"');
    expect(markup).toContain('target="_blank"');
    expect(markup).toContain('rel="noopener noreferrer"');
    expect(markup).toContain('Abrir portal');
    expect(markup).not.toContain('Consultar');
  });

  it('shows an indeterminate bar only while a portal is running', () => {
    const certidao = {
      codigo: 'receita_inss_cnpj',
      nome: 'Certidão de Pessoa Jurídica (CNPJ)',
      orgao: 'Receita Federal',
      captcha: 'Desafio assistido',
      url: 'https://example.com',
      execution_mode: 'VISÍVEL' as const,
      document_types: ['CNPJ'] as ('CPF' | 'CNPJ')[],
      integration_configured: true,
      manual_only: false,
      manual_mode: null,
    };
    const runningMarkup = renderToStaticMarkup(
      <CertidaoItem
        certidao={certidao}
        selecionada={false}
        disabled={false}
        andamento={{ codigo: certidao.codigo, status: 'rodando', resultado: { detalhe: 'Consultando o portal' } }}
        onChange={() => undefined}
      />,
    );
    expect(runningMarkup).toContain('Em andamento');
    expect(runningMarkup).toContain('Consultando o portal');
    expect(runningMarkup).toContain('role="progressbar"');
    expect(runningMarkup).not.toContain('aria-valuenow');

    const waitingMarkup = renderToStaticMarkup(
      <CertidaoItem
        certidao={certidao}
        selecionada={false}
        disabled={false}
        andamento={{ codigo: certidao.codigo, status: 'aguardando_captcha', resultado: null }}
        mensagemCaptcha="Resolva o CAPTCHA na aba oficial."
        onChange={() => undefined}
      />,
    );
    expect(waitingMarkup).toContain('Aguardando resolução do CAPTCHA');
    expect(waitingMarkup).toContain('Resolva o CAPTCHA na aba oficial.');
    expect(waitingMarkup).not.toContain('role="progressbar"');
  });

  it('does not mark a manual portal complete while waiting for its PDF', () => {
    const markup = renderToStaticMarkup(
      <CertidaoItem
        certidao={{
          codigo: 'cndt',
          nome: 'Certidão Negativa de Débitos Trabalhistas',
          orgao: 'Tribunal Superior do Trabalho',
          captcha: 'Emissão manual',
          url: 'https://example.com',
          execution_mode: 'MANUAL',
          document_types: ['CNPJ'],
          integration_configured: true,
          manual_only: true,
          manual_mode: 'captcha',
        }}
        selecionada={false}
        disabled={false}
        andamento={{ codigo: 'cndt', status: 'aguardando_manual', resultado: null }}
        onChange={() => undefined}
      />,
    );
    expect(markup).toContain('Aguardando emissão e envio do PDF');
    expect(markup).not.toContain('Concluída');
    expect(markup).not.toContain('role="progressbar"');
  });
});

describe('Selection action bar', () => {
  it('stays visible and disables actions when no certificates are selected', () => {
    const emptyMarkup = renderToStaticMarkup(
      <SelectionActionBar
        selectedCount={0}
        disabled={false}
        onClear={() => undefined}
        onConsult={() => undefined}
      />,
    );
    expect(emptyMarkup).toContain('selection-action-bar');
    expect(emptyMarkup).toContain('Nenhuma certidão selecionada');
    expect(emptyMarkup).toContain('disabled=""');

    const markup = renderToStaticMarkup(
      <SelectionActionBar
        selectedCount={2}
        disabled={false}
        onClear={() => undefined}
        onConsult={() => undefined}
      />,
    );
    expect(markup).toContain('selection-action-bar');
    expect(markup).toContain('selection-action-buttons');
    expect(markup).toContain('2 certidões selecionadas');
    expect(markup).toContain('Limpar seleção');
    expect(markup).toContain('Consultar selecionadas');
  });

  it('uses the singular label for one selected certificate', () => {
    const markup = renderToStaticMarkup(
      <SelectionActionBar
        selectedCount={1}
        disabled={false}
        onClear={() => undefined}
        onConsult={() => undefined}
      />,
    );
    expect(markup).toContain('1 certidão selecionada');
  });
});

describe('CNPJ session history', () => {
  it('keeps only the five most recent unique CNPJs, comparing digits only', () => {
    const history = [
      '11.111.111/1111-11',
      '22.222.222/2222-22',
      '33.333.333/3333-33',
      '44.444.444/4444-44',
      '55.555.555/5555-55',
    ];

    expect(addRecentCnpj(history, '11.111.111/1111-11')).toEqual([
      '11.111.111/1111-11',
      '22.222.222/2222-22',
      '33.333.333/3333-33',
      '44.444.444/4444-44',
      '55.555.555/5555-55',
    ]);
    expect(addRecentCnpj(history, '66.666.666/6666-66')).toEqual([
      '66.666.666/6666-66',
      ...history.slice(0, 4),
    ]);
  });

  it('does not add blank values', () => {
    const history = ['11.111.111/1111-11'];

    expect(addRecentCnpj(history, '   ')).toBe(history);
  });
});

describe('PDF merge ordering', () => {
  it('moves a PDF to the requested position without losing other files', () => {
    expect(movePdfInOrder(['a.pdf', 'b.pdf', 'c.pdf'], 'c.pdf', 0)).toEqual([
      'c.pdf', 'a.pdf', 'b.pdf',
    ]);
  });

  it('leaves order unchanged for an unknown file or invalid position', () => {
    const files = ['a.pdf', 'b.pdf'];
    expect(movePdfInOrder(files, 'missing.pdf', 0)).toBe(files);
    expect(movePdfInOrder(files, 'a.pdf', 4)).toBe(files);
  });
});

describe('Download filename from Content-Disposition (ZIP e PDF unificado)', () => {
  it('prefers the UTF-8 filename sent by the API', () => {
    const disposition =
      'attachment; filename="certidoes_SERVICO AUTONOMO.zip"; filename*=UTF-8\'\'certidoes_SERVI%C3%87O%20AUT%C3%94NOMO_20261014_103000.zip';

    expect(filenameFromDisposition(disposition)).toBe(
      'certidoes_SERVIÇO AUTÔNOMO_20261014_103000.zip',
    );
  });

  it("reads the lowercase utf-8'' form emitted by Starlette's FileResponse", () => {
    const disposition =
      "attachment; filename*=utf-8''certidoes_unificadas_SERVI%C3%87O%20AUT%C3%94NOMO.pdf";

    expect(filenameFromDisposition(disposition)).toBe(
      'certidoes_unificadas_SERVIÇO AUTÔNOMO.pdf',
    );
  });

  it('reads plain quoted filenames and tolerates a missing header', () => {
    expect(filenameFromDisposition('attachment; filename="certidoes_20261014_103000.zip"')).toBe(
      'certidoes_20261014_103000.zip',
    );
    expect(filenameFromDisposition('attachment')).toBeNull();
    expect(filenameFromDisposition(null)).toBeNull();
  });
});
