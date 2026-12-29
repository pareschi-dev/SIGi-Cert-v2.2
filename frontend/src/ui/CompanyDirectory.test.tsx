// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Dashboard } from './Dashboard';
import {
  companyDirectory,
  filterDirectoryEntries,
  findDirectoryName,
  formatDirectoryDocument,
  validateDirectoryCnpj,
  validateDirectoryCpf,
} from './companyDirectory';

const siteFixture = {
  codigo: 'receita_inss_cnpj',
  nome: 'Certidão de Pessoa Jurídica (CNPJ)',
  orgao: 'Receita Federal',
  captcha: 'Desafio assistido se aparecer',
  url: 'https://example.com',
  execution_mode: 'VISÍVEL' as const,
  document_types: ['CNPJ'] as ('CPF' | 'CNPJ')[],
  integration_configured: true,
  manual_only: false,
  manual_mode: null,
};

function jsonResponse(value: unknown): Response {
  return new Response(JSON.stringify(value), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Company directory', () => {
  beforeEach(() => {
    window.localStorage.setItem('sigi-certidoes-workspace', JSON.stringify({ id: 'workspace-id', name: 'Teste' }));
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/v1/workspaces/me')) return jsonResponse({ nome: 'Teste' });
      if (url.endsWith('/api/v1/sites/catalogo')) return jsonResponse({ sites: [] });
      if (url.endsWith('/api/v1/consultas')) return jsonResponse({ consultas: [] });
      return jsonResponse({});
    }));
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('contains 35 unique entries, including the three CPF records', () => {
    expect(companyDirectory).toHaveLength(35);
    expect(companyDirectory.filter(entry => entry.type === 'CPF')).toHaveLength(3);
    expect(new Set(companyDirectory.map(entry => entry.document)).size).toBe(35);
  });

  it('searches names without accent sensitivity and searches partial document digits', () => {
    expect(filterDirectoryEntries(companyDirectory, 'sao mateus')).toHaveLength(1);
    expect(filterDirectoryEntries(companyDirectory, '069395')).toMatchObject([
      { name: 'IVANIA GOMES DO ROSARIO', type: 'CPF' },
    ]);
  });

  it('formats and validates CPF and CNPJ documents', () => {
    expect(formatDirectoryDocument('06939571744', 'CPF')).toBe('069.395.717-44');
    expect(formatDirectoryDocument('08037769000196', 'CNPJ')).toBe('08.037.769/0001-96');
    expect(validateDirectoryCpf('069.395.717-44')).toBe(true);
    expect(validateDirectoryCpf('111.111.111-11')).toBe(false);
    expect(validateDirectoryCnpj('08.037.769/0001-96')).toBe(true);
    expect(validateDirectoryCnpj('00.000.000/0000-00')).toBe(false);
  });

  it('lets the operator find a record and fill the consultation form', async () => {
    render(<Dashboard />);

    fireEvent.click(await screen.findByRole('tab', { name: /Empresas e pessoas/ }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar por nome ou documento' }), {
      target: { value: '069395' },
    });

    const record = screen.getByRole('listitem');
    expect(within(record).getByText('IVANIA GOMES DO ROSARIO')).toBeTruthy();
    expect(within(record).getByText('069.395.717-44')).toBeTruthy();
    fireEvent.click(within(record).getByRole('button', { name: 'Usar na consulta' }));

    expect(screen.getByLabelText('Tipo')).toHaveProperty('value', 'CPF');
    expect(screen.getByLabelText('Documento', { selector: '#documento' })).toHaveProperty('value', '069.395.717-44');
    await waitFor(() => expect(screen.queryByRole('searchbox', { name: 'Buscar por nome ou documento' })).toBeNull());
  });

  it('registers a CNPJ or CPF in the current workspace directory', async () => {
    render(<Dashboard />);

    fireEvent.click(await screen.findByRole('tab', { name: /Empresas e pessoas/ }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'EMPRESA TESTE LTDA' } });
    fireEvent.change(screen.getByLabelText('Documento'), { target: { value: '11222333000181' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar' }));

    expect(await screen.findByText('EMPRESA TESTE LTDA')).toBeTruthy();
    expect(screen.getByText('11.222.333/0001-81')).toBeTruthy();
    expect(JSON.parse(window.localStorage.getItem('sigi-certidoes-directory:workspace-id') ?? '[]')).toMatchObject([
      { name: 'EMPRESA TESTE LTDA', document: '11.222.333/0001-81', type: 'CNPJ' },
    ]);
  });

  it('copies the selected document without submitting a consultation', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    render(<Dashboard />);

    fireEvent.click(await screen.findByRole('tab', { name: /Empresas e pessoas/ }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar por nome ou documento' }), {
      target: { value: 'ARACRUZ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Copiar' }));

    expect(writeText).toHaveBeenCalledWith('27.108.141/0001-89');
    expect((await screen.findByRole('status')).textContent).toContain('CNPJ copiado para a área de transferência.');
  });

  it('resolves the directory name for a formatted or raw document', () => {
    expect(findDirectoryName('08.037.769/0001-96')).toBe('LOC - SERV ESTACIONAMENTOS COLATINA LTDA');
    expect(findDirectoryName('08037769000196')).toBe('LOC - SERV ESTACIONAMENTOS COLATINA LTDA');
    expect(findDirectoryName('00.000.000/0001-00')).toBeUndefined();
    expect(findDirectoryName('   ')).toBeUndefined();
  });

  it('sends the company name when a consultation starts from the directory', async () => {
    const postedBodies: { nome?: string }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/api/v1/workspaces/me')) return jsonResponse({ nome: 'Teste' });
      if (url.endsWith('/api/v1/sites/catalogo')) return jsonResponse({ sites: [siteFixture] });
      if (url.endsWith('/api/v1/consultas') && init?.method === 'POST') {
        postedBodies.push(JSON.parse(String(init.body)) as { nome?: string });
        return jsonResponse({ consulta_id: 'consulta-1', status: 'em_andamento', pasta_destino: '/tmp/consulta' });
      }
      if (url.endsWith('/api/v1/consultas')) return jsonResponse({ consultas: [] });
      return jsonResponse({});
    }));
    vi.stubGlobal('WebSocket', class FakeWebSocket {
      onmessage: unknown = null;

      close() {}
    });

    render(<Dashboard />);
    fireEvent.click(await screen.findByRole('tab', { name: /Empresas e pessoas/ }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar por nome ou documento' }), {
      target: { value: 'ARACRUZ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Usar na consulta' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Selecionar Certidão de Pessoa Jurídica (CNPJ)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Consultar selecionadas' }));

    await waitFor(() => expect(postedBodies).toHaveLength(1));
    expect(postedBodies[0]?.nome).toBe('SERVIÇO AUTÔNOMO DE ÁGUA E ESGOTO - (SAAE) - ARACRUZ');
  });
});
