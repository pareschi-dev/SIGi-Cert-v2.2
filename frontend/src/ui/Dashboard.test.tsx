// Regression tests for the frontend dependency upgrade baseline.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  addRecentCnpj,
  CertidaoItem,
  Dashboard,
  movePdfInOrder,
  SelectionActionBar,
  filenameFromDisposition,
} from './Dashboard';

describe('Dashboard rendering', () => {
  it('renders the certificate consultation form without summary metrics', () => {
    const markup = renderToStaticMarkup(<Dashboard />);

    expect(markup).toContain('Central de certidões');
    expect(markup).toContain('aria-label="SIGi início"');
    expect(markup).toContain('Sistema Inteligente de Gestão Integrada');
    expect(markup).not.toContain('Sites no catálogo');
    expect(markup).not.toContain('Fluxos automatizados');
    expect(markup).not.toContain('Solicitações recentes');
    expect(markup).toContain('value="CNPJ"');
    expect(markup).toContain('CPF/CNPJ não é persistido em claro');
    expect(markup).toContain('Arquivos da consulta');
    expect(markup).toContain('Inicie uma consulta para acompanhar os PDFs.');
  });

  it('shows an empty consultation history before data is loaded', () => {
    const markup = renderToStaticMarkup(<Dashboard />);

    expect(markup).toContain('Histórico de consultas');
    expect(markup).toContain('Nenhuma consulta iniciada ainda.');
  });

  it('renders the document input as an accessible recent-entry combobox', () => {
    const markup = renderToStaticMarkup(<Dashboard />);

    expect(markup).toContain('role="combobox"');
    expect(markup).toContain('aria-autocomplete="list"');
  });
});

describe('Certificate selection cards', () => {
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
          category: 'Automáticas',
        }}
        selecionada
        disabled={false}
        onChange={() => undefined}
      />,
    );

    expect(markup).toContain('<article');
    expect(markup).toContain('type="checkbox"');
    expect(markup).toContain('checked=""');
    expect(markup).toContain('border-blue-500 bg-blue-50/50');
    expect(markup).toContain('href="https://example.com"');
    expect(markup).toContain('target="_blank"');
    expect(markup).toContain('rel="noopener noreferrer"');
    expect(markup).toContain('Abrir portal');
    expect(markup).not.toContain('Consultar');
  });
});

describe('Selection action bar', () => {
  it('renders only while at least one certificate is selected', () => {
    expect(renderToStaticMarkup(
      <SelectionActionBar
        selectedCount={0}
        disabled={false}
        onClear={() => undefined}
        onConsult={() => undefined}
      />,
    )).toBe('');

    const markup = renderToStaticMarkup(
      <SelectionActionBar
        selectedCount={2}
        disabled={false}
        onClear={() => undefined}
        onConsult={() => undefined}
      />,
    );
    expect(markup).toContain('fixed bottom-0 left-0 w-full z-50 bg-white shadow-lg p-4 flex justify-between items-center');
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
