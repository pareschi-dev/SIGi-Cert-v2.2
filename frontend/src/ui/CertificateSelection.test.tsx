// @vitest-environment jsdom
import { useState, type ComponentProps } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CertidaoItem, SelectionActionBar } from './Dashboard';

type Certificate = ComponentProps<typeof CertidaoItem>['certidao'];

const certificates: Certificate[] = [
  {
    codigo: 'receita_cnpj',
    nome: 'Certidão de Pessoa Jurídica (CNPJ)',
    orgao: 'Receita Federal',
    captcha: 'Sem CAPTCHA',
    url: 'https://example.com/receita',
    execution_mode: 'INTERNO',
    document_types: ['CNPJ'],
    integration_configured: true,
    manual_only: false,
    manual_mode: null,
  },
  {
    codigo: 'fgts_crf',
    nome: 'Certificado de Regularidade do FGTS',
    orgao: 'Caixa',
    captcha: 'Sem CAPTCHA',
    url: 'https://example.com/fgts',
    execution_mode: 'VISÍVEL',
    document_types: ['CNPJ'],
    integration_configured: true,
    manual_only: false,
    manual_mode: null,
  },
];

function CertificateSelectionHarness() {
  const [selected, setSelected] = useState<string[]>([]);

  function updateSelection(code: string, checked: boolean) {
    setSelected(current => checked
      ? [...current, code]
      : current.filter(selectedCode => selectedCode !== code));
  }

  return (
    <>
      {certificates.map(certificate => (
        <CertidaoItem
          key={certificate.codigo}
          certidao={certificate}
          selecionada={selected.includes(certificate.codigo)}
          disabled={false}
          onChange={updateSelection}
        />
      ))}
      <SelectionActionBar
        selectedCount={selected.length}
        disabled={false}
        onClear={() => setSelected([])}
        onConsult={() => undefined}
      />
    </>
  );
}

describe('Certificate list selection and fixed action bar', () => {
  afterEach(cleanup);

  it('keeps the action bar visible and disables actions when nothing is selected', () => {
    render(<CertificateSelectionHarness />);

    expect(screen.getByText('Nenhuma certidão selecionada')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Limpar seleção' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Consultar selecionadas' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('selects a certificate when its card is clicked and displays the action bar', () => {
    render(<CertificateSelectionHarness />);

    expect(screen.queryByText(/captcha/i)).toBeNull();
    expect(screen.queryByText('Sem CAPTCHA esperado')).toBeNull();

    fireEvent.click(screen.getByText('Certidão de Pessoa Jurídica (CNPJ)'));

    expect(screen.getByRole('checkbox', {
      name: 'Selecionar Certidão de Pessoa Jurídica (CNPJ)',
    }) as HTMLInputElement).toHaveProperty('checked', true);
    expect(screen.getByRole('button', { name: 'Consultar selecionadas' })).toBeTruthy();
  });

  it('shows the singular selected-certificate count', () => {
    render(<CertificateSelectionHarness />);

    fireEvent.click(screen.getByText('Certidão de Pessoa Jurídica (CNPJ)'));

    expect(screen.getByText('1 certidão selecionada')).toBeTruthy();
  });

  it('clears all checkboxes and keeps the disabled action bar visible', () => {
    render(<CertificateSelectionHarness />);

    fireEvent.click(screen.getByText('Certidão de Pessoa Jurídica (CNPJ)'));
    fireEvent.click(screen.getByText('Certificado de Regularidade do FGTS'));
    fireEvent.click(screen.getByRole('button', { name: 'Limpar seleção' }));

    expect(screen.getByRole('checkbox', {
      name: 'Selecionar Certidão de Pessoa Jurídica (CNPJ)',
    }) as HTMLInputElement).toHaveProperty('checked', false);
    expect(screen.getByRole('checkbox', {
      name: 'Selecionar Certificado de Regularidade do FGTS',
    }) as HTMLInputElement).toHaveProperty('checked', false);
    expect(screen.getByText('Nenhuma certidão selecionada')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Limpar seleção' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
