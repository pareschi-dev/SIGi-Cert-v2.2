// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Dashboard } from './Dashboard';

const consultation = {
  id: 'consultation-1',
  documento_tipo: 'CNPJ',
  documento_mascarado: '**.***.***/****-95',
  nome: null,
  iniciado_em: '2026-11-24T10:00:00-03:00',
  status: 'concluida',
  pasta_disponivel: true,
  pasta_destino: 'C:\\Downloads\\consultation',
  arquivos_pdf: [
    { nome: '2_receita_cnpj.pdf', tamanho: 1024, valido: true, sha256: 'hash', modificado_em: '2026-11-24' },
    { nome: '3_fgts_crf.pdf', tamanho: 2048, valido: true, sha256: 'hash-2', modificado_em: '2026-11-24' },
    { nome: 'invalido.pdf', tamanho: 64, valido: false, sha256: '', modificado_em: '2026-11-24' },
  ],
  sites: [],
};

let previewWorkspaceHeader: string | null = null;

beforeEach(() => {
  previewWorkspaceHeader = null;
  window.localStorage.setItem(
    'sigi-certidoes-workspace',
    JSON.stringify({ id: 'workspace-id', name: 'Teste' }),
  );
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: vi.fn(() => 'blob:consultation-preview'),
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    value: vi.fn(),
  });
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/api/v1/workspaces/me')) {
      return new Response(JSON.stringify({ nome: 'Teste' }), { status: 200 });
    }
    if (url.endsWith('/api/v1/sites/catalogo')) {
      return new Response(JSON.stringify({ sites: [] }), { status: 200 });
    }
    if (url.endsWith('/api/v1/consultas')) {
      return new Response(JSON.stringify({ consultas: [consultation] }), { status: 200 });
    }
    if (url.endsWith('/visualizar')) {
      previewWorkspaceHeader = new Headers(init?.headers).get('X-Workspace-ID');
      return new Response(
        new Blob(['%PDF-1.7'], { type: 'application/pdf' }),
        { headers: { 'Content-Type': 'application/pdf' } },
      );
    }
    return new Response('{}', { status: 200 });
  }));
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Consultation PDF viewer', () => {
  it('keeps the opened manual portal tab when refreshing dashboard data fails', async () => {
    const portalTab = {
      opener: null,
      location: { href: 'about:blank' },
      close: vi.fn(),
    };
    vi.spyOn(window, 'open').mockReturnValue(portalTab as unknown as Window);
    let catalogRequests = 0;
    let resolveManualResponse: ((response: Response) => void) | undefined;
    vi.mocked(fetch).mockImplementation(async input => {
      const url = String(input);
      if (url.endsWith('/api/v1/workspaces/me')) {
        return new Response(JSON.stringify({ nome: 'Teste' }), { status: 200 });
      }
      if (url.endsWith('/api/v1/sites/catalogo')) {
        catalogRequests += 1;
        if (catalogRequests > 1) return new Response('{}', { status: 503 });
        return new Response(JSON.stringify({
          sites: [{
            codigo: 'cndt',
            nome: 'Certidão Negativa de Débitos Trabalhistas',
            orgao: 'Tribunal Superior do Trabalho',
            captcha: 'CAPTCHA',
            url: 'https://cndt-certidao.tst.jus.br/gerarCertidao',
            execution_mode: 'MANUAL',
            document_types: ['CPF', 'CNPJ'],
            integration_configured: false,
            manual_only: true,
            manual_mode: 'captcha',
          }],
        }), { status: 200 });
      }
      if (url.endsWith('/api/v1/consultas/manual')) {
        return new Promise<Response>(resolve => {
          resolveManualResponse = resolve;
        });
      }
      if (url.endsWith('/api/v1/consultas')) {
        return new Response(JSON.stringify({ consultas: [] }), { status: 200 });
      }
      return new Response('{}', { status: 200 });
    });

    render(<Dashboard />);
    fireEvent.change(await screen.findByPlaceholderText('00.000.000/0000-00'), {
      target: { value: '12.345.678/0001-95' },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Abrir site' }));

    expect(portalTab.location.href).toBe('https://cndt-certidao.tst.jus.br/gerarCertidao');
    expect(resolveManualResponse).toBeTypeOf('function');
    resolveManualResponse!(new Response(JSON.stringify({
      consulta_id: 'manual-consultation',
      url: 'https://cndt-certidao.tst.jus.br/gerarCertidao',
      nome_pdf: '5_cndt.pdf',
    }), { status: 201 }));
    expect(await screen.findByText(/O portal foi aberto, mas não foi possível atualizar o painel/)).toBeTruthy();
    expect(portalTab.location.href).toBe('https://cndt-certidao.tst.jus.br/gerarCertidao');
    expect(portalTab.close).not.toHaveBeenCalled();
  });

  it('keeps the manual fallback tab open when refreshing dashboard data fails', async () => {
    const portalTab = {
      opener: null,
      location: { href: 'about:blank' },
      close: vi.fn(),
    };
    vi.spyOn(window, 'open').mockReturnValue(portalTab as unknown as Window);
    let catalogRequests = 0;
    vi.mocked(fetch).mockImplementation(async input => {
      const url = String(input);
      if (url.endsWith('/api/v1/workspaces/me')) {
        return new Response(JSON.stringify({ nome: 'Teste' }), { status: 200 });
      }
      if (url.endsWith('/api/v1/sites/catalogo')) {
        catalogRequests += 1;
        if (catalogRequests > 1) return new Response('{}', { status: 503 });
        return new Response(JSON.stringify({
          sites: [{
            codigo: 'simples_nacional',
            nome: 'Consulta Optantes pelo Simples Nacional',
            orgao: 'Receita Federal',
            captcha: 'hCaptcha',
            url: 'https://www8.receita.fazenda.gov.br/simplesnacional/aplicacoes.aspx?id=21',
            execution_mode: 'VISÍVEL',
            document_types: ['CNPJ'],
            integration_configured: true,
            manual_only: false,
            manual_mode: null,
          }],
        }), { status: 200 });
      }
      if (url.endsWith('/sites/simples_nacional/manual')) {
        return new Response(JSON.stringify({
          url: 'https://www8.receita.fazenda.gov.br/simplesnacional/aplicacoes.aspx?id=21',
          nome_pdf: '10_simples_nacional.pdf',
        }), { status: 200 });
      }
      if (url.endsWith('/api/v1/consultas')) {
        return new Response(JSON.stringify({
          consultas: [{
            ...consultation,
            status: 'erro',
            sites: [{
              codigo: 'simples_nacional',
              status: 'erro',
              resultado: { erro: 'A automação foi interrompida.' },
            }],
          }],
        }), { status: 200 });
      }
      return new Response('{}', { status: 200 });
    });

    render(<Dashboard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Continuar manualmente nesta sessão' }));

    expect(await screen.findByText(/O portal foi aberto, mas não foi possível atualizar o painel/)).toBeTruthy();
    expect(portalTab.location.href).toBe('https://www8.receita.fazenda.gov.br/simplesnacional/aplicacoes.aspx?id=21');
    expect(portalTab.close).not.toHaveBeenCalled();
  });

  it('shows equal file actions and opens the selected PDF below the action card', async () => {
    render(<Dashboard />);

    fireEvent.click(await screen.findByRole('button', { name: 'Visualizar 2_receita_cnpj.pdf' }));

    const viewer = await screen.findByTitle('Visualização de 2_receita_cnpj.pdf');
    expect(viewer.getAttribute('src')).toBe('blob:consultation-preview');
    const previewPanel = viewer.closest('.pdf-preview-panel');
    expect(previewPanel).not.toBeNull();
    expect(previewPanel?.previousElementSibling?.classList.contains('session-files')).toBe(true);
    expect(screen.getByText('Unir PDFs')).toBeTruthy();
    expect(screen.queryByText('Arquivos da consulta')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Visualizar invalido.pdf' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Excluir 2_receita_cnpj.pdf' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Baixar 2_receita_cnpj.pdf' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mover 2_receita_cnpj.pdf para cima' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mover 2_receita_cnpj.pdf para baixo' })).toBeTruthy();
    expect(previewWorkspaceHeader).toBe('workspace-id');
  });

  it('downloads the selected file using the workspace-authenticated PDF request', async () => {
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    render(<Dashboard />);

    fireEvent.click(await screen.findByRole('button', { name: 'Baixar 2_receita_cnpj.pdf' }));

    expect(await screen.findByText('2_receita_cnpj.pdf baixado neste computador.')).toBeTruthy();
    expect(anchorClick).toHaveBeenCalledOnce();
    expect(previewWorkspaceHeader).toBe('workspace-id');
  });
});
