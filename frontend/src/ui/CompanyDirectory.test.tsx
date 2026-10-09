// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Dashboard } from './Dashboard';
import { companyDirectory, filterDirectoryEntries } from './companyDirectory';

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

  it('lets the operator find a record and fill the consultation form', async () => {
    render(<Dashboard />);

    fireEvent.click(await screen.findByRole('button', { name: /Empresas e pessoas/ }));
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

  it('copies the selected document without submitting a consultation', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    render(<Dashboard />);

    fireEvent.click(await screen.findByRole('button', { name: /Empresas e pessoas/ }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar por nome ou documento' }), {
      target: { value: 'ARACRUZ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Copiar' }));

    expect(writeText).toHaveBeenCalledWith('27.108.141/0001-89');
    expect((await screen.findByRole('status')).textContent).toContain('CNPJ copiado para a área de transferência.');
  });
});
