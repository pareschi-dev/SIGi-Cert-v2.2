import { useEffect, useState } from 'react';
import {
  companyDirectory,
  filterDirectoryEntries,
  findDirectoryName,
  formatDirectoryDocument,
  validateDirectoryCnpj,
  validateDirectoryCpf,
  type DirectoryEntry,
  type DirectoryDocumentType,
} from './companyDirectory';

const sigiLogo = '/sigi-certidoes.svg';

type Site = {
  codigo: string;
  nome: string;
  orgao: string;
  captcha: string;
  url: string;
  execution_mode: 'INTERNO' | 'VISÍVEL' | 'VISÍVEL/CAPTCHA' | 'TOKEN' | 'MANUAL';
  document_types: ('CPF' | 'CNPJ')[];
  integration_configured: boolean;
  manual_only: boolean;
  manual_mode: 'captcha' | 'token' | null;
};

type ConsultationSite = {
  codigo: string;
  status: string;
  resultado: { erro?: string; detalhe?: string; arquivo?: string; pdf_sha256?: string; pdf_path?: string } | null;
};

type SiteProgressPresentation = {
  label: string;
  tone: 'pending' | 'active' | 'waiting' | 'success' | 'error' | 'neutral';
  detail?: string;
  indeterminate?: boolean;
};

function getSiteProgressPresentation(
  site: Site,
  siteConsultation: ConsultationSite,
): SiteProgressPresentation | null {
  switch (siteConsultation.status) {
    case 'pendente':
      return { label: 'Na fila', tone: 'pending' };
    case 'rodando':
    case 'em_andamento':
      return {
        label: 'Em andamento',
        tone: 'active',
        detail: siteConsultation.resultado?.detalhe,
        indeterminate: true,
      };
    case 'aguardando_captcha':
      return {
        label: site.manual_mode === 'token' ? 'Aguardando autenticação com certificado digital' : 'Aguardando resolução do CAPTCHA',
        tone: 'waiting',
        detail: siteConsultation.resultado?.detalhe,
      };
    case 'aguardando_manual':
      return {
        label: 'Aguardando emissão e envio do PDF',
        tone: 'waiting',
        detail: siteConsultation.resultado?.detalhe,
      };
    case 'sucesso':
      return {
        label: 'Concluída',
        tone: 'success',
        detail: siteConsultation.resultado?.detalhe,
      };
    case 'erro':
      return {
        label: 'Erro',
        tone: 'error',
        detail: siteConsultation.resultado?.erro,
      };
    case 'cancelada':
      return { label: 'Cancelada', tone: 'neutral' };
    default:
      return null;
  }
}

export interface CertidaoProps {
  certidao: Site;
  selecionada: boolean;
  disabled: boolean;
  andamento?: ConsultationSite;
  mensagemCaptcha?: string;
  onChange: (codigo: string, selecionada: boolean) => void;
}

function SiteProgress({
  certidao,
  andamento,
  mensagemCaptcha,
}: {
  certidao: Site;
  andamento?: ConsultationSite;
  mensagemCaptcha?: string;
}) {
  if (!andamento) return null;
  const progress = getSiteProgressPresentation(certidao, andamento);
  if (!progress) return null;
  const detail = andamento.status === 'aguardando_captcha'
    ? mensagemCaptcha || progress.detail
    : progress.detail;

  return (
    <div className={`certificate-progress tone-${progress.tone}`} aria-live="polite">
      <span className="certificate-progress-label">{progress.label}</span>
      {detail && <span className="certificate-progress-detail">{detail}</span>}
      {progress.indeterminate && (
        <div
          className="certificate-progress-track"
          role="progressbar"
          aria-label={`Andamento de ${certidao.nome}`}
          aria-valuetext={detail || progress.label}
        >
          <span />
        </div>
      )}
    </div>
  );
}

function ManualPdfUpload({
  filename,
  disabled,
  prominent = false,
  onSelect,
}: {
  filename: string;
  disabled: boolean;
  prominent?: boolean;
  onSelect: (file: File) => void;
}) {
  return (
    <label className={`text-button manual-upload${prominent ? ' manual-upload-prominent' : ''}${disabled ? ' is-uploading' : ''}`}>
      {prominent ? (
        <>
          <span className="manual-upload-label">
            {disabled ? 'Enviando PDF…' : 'Selecionar PDF para enviar'}
          </span>
          <span className="manual-upload-filename">{filename}</span>
        </>
      ) : disabled ? 'Enviando PDF…' : `Enviar ${filename}`}
      <input
        type="file"
        accept="application/pdf,.pdf"
        aria-label={`Enviar ${filename}`}
        disabled={disabled}
        onChange={event => {
          const file = event.target.files?.[0];
          if (file) onSelect(file);
          event.target.value = '';
        }}
      />
    </label>
  );
}

function ExecutionModeBadge({ mode }: { mode: Site['execution_mode'] }) {
  const isAutomated = mode === 'VISÍVEL' || mode === 'INTERNO';
  return (
    <span className={`execution-mode-badge${isAutomated ? ' is-automated' : ' is-manual'}`}>
      {isAutomated ? 'Automática' : 'Manual'}
    </span>
  );
}

const pdfBaseNames: Record<string, string> = {
  sicaf: 'compras_gov',
  cadin: 'cadin',
  receita_inss_cnpj: 'receita_cnpj',
  receita_inss_cpf: 'receita_cpf',
  fgts: 'fgts_crf',
  cndt: 'cndt',
  inelegibilidade_cnj: 'cnj_improbidade',
  ceis_cgu: 'cgu_certidoes',
  cartao_cnpj: 'receita_cnpj_comprovante',
  tcu_inidoneos: 'tcu_licitantes',
  simples_nacional: 'simples_nacional',
};

const cnpjCertificateCatalog = [
  { file: '1_compras_gov.pdf', base: 'compras_gov', label: 'SICAF — Compras.gov.br' },
  { file: '2_cadin.pdf', base: 'cadin', label: 'Cadin — Cadastro Informativo de Créditos não Quitados do Setor Público Federal' },
  { file: '3_receita_cnpj.pdf', base: 'receita_cnpj', label: 'Certidão de Pessoa Jurídica (CNPJ)' },
  { file: '4_fgts_crf.pdf', base: 'fgts_crf', label: 'Certificado de Regularidade do FGTS' },
  { file: '5_cndt.pdf', base: 'cndt', label: 'Certidão Negativa de Débitos Trabalhistas' },
  { file: '6_cnj_improbidade.pdf', base: 'cnj_improbidade', label: 'Certidão de Improbidade e Inelegibilidade (CNJ)' },
  { file: '7_cgu_certidoes.pdf', base: 'cgu_certidoes', label: 'Certidão Correcional (CGU)' },
  { file: '8_receita_cnpj_comprovante.pdf', base: 'receita_cnpj_comprovante', label: 'Comprovante de Inscrição e Situação Cadastral' },
  { file: '9_tcu_licitantes.pdf', base: 'tcu_licitantes', label: 'Certidão de Licitantes Inidôneos (TCU)' },
  { file: '10_simples_nacional.pdf', base: 'simples_nacional', label: 'Consulta Optantes pelo Simples Nacional' },
];

function pdfBaseName(filename: string): string {
  return filename.replace(/^\d+_/, '').replace(/\.pdf$/i, '').toLocaleLowerCase();
}

function friendlyPdfName(filename: string): string {
  const base = pdfBaseName(filename);
  return cnpjCertificateCatalog.find(item => item.base === base)?.label
    ?? (base === 'receita_cpf' ? 'Certidão de Pessoa Física (CPF)' : 'PDF enviado');
}

export function CertidaoItem({
  certidao,
  selecionada,
  disabled,
  andamento,
  mensagemCaptcha,
  onChange,
}: CertidaoProps) {
  const unavailable = !certidao.integration_configured;

  return (
    <article
      className={`portal-row certificate-option${selecionada ? ' is-selected' : ''}${disabled ? ' is-disabled' : ''}`}
    >
      <label className="certificate-option-label">
        <input
          className="portal-select"
          type="checkbox"
          checked={selecionada}
          disabled={disabled}
          aria-label={`Selecionar ${certidao.nome}`}
          onChange={event => onChange(certidao.codigo, event.target.checked)}
        />
        <span className="portal-details">
          <strong>{certidao.nome}</strong>
          <span className="portal-card-meta">
            <span className="site-org">{certidao.orgao}</span>
            <ExecutionModeBadge mode={certidao.execution_mode} />
            {unavailable && <span className="portal-meta">Fluxo ainda em implementação.</span>}
          </span>
          <SiteProgress certidao={certidao} andamento={andamento} mensagemCaptcha={mensagemCaptcha} />
        </span>
      </label>
      <a
        className="integration-link portal-button"
        href={certidao.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Abrir portal oficial: ${certidao.nome}`}
      >
        Abrir portal
      </a>
    </article>
  );
}

interface SelectionActionBarProps {
  selectedCount: number;
  disabled: boolean;
  onClear: () => void;
  onConsult: () => void;
}

export function SelectionActionBar({
  selectedCount,
  disabled,
  onClear,
  onConsult,
}: SelectionActionBarProps) {
  return (
    <div className="selection-action-bar">
      <span className="selection-action-summary" aria-live="polite">
        {selectedCount
          ? `${selectedCount} ${selectedCount === 1 ? 'certidão selecionada' : 'certidões selecionadas'}`
          : 'Nenhuma certidão selecionada'}
      </span>
      <div className="selection-action-buttons">
        <button className="outline-button" type="button" disabled={disabled || selectedCount === 0} onClick={onClear}>
          Limpar seleção
        </button>
        <button className="primary" type="button" aria-label="Consultar selecionadas" disabled={disabled || selectedCount === 0} onClick={onConsult}>
          Consultar selecionadas <span className="action-count">{selectedCount}</span>
        </button>
      </div>
    </div>
  );
}

type Consultation = {
  id: string;
  documento_tipo: string;
  documento_mascarado: string;
  nome: string | null;
  iniciado_em: string;
  status: string;
  pasta_disponivel: boolean;
  pasta_destino: string | null;
  arquivos_pdf: { nome: string; tamanho: number; valido: boolean; sha256: string; modificado_em: string }[];
  sites: ConsultationSite[];
};

type ManualUploadSession = Pick<
  Consultation,
  'id' | 'documento_tipo' | 'documento_mascarado' | 'iniciado_em' | 'sites'
>;

export function pendingManualUploadSession<T extends ManualUploadSession>(
  consultation: T | null,
  siteCode: string,
  documentType: string,
  maskedDocument: string | null,
): T | null {
  if (
    !consultation
    || !maskedDocument
    || consultation.documento_tipo !== documentType
    || consultation.documento_mascarado !== maskedDocument
    || !consultation.sites.some(site =>
      site.codigo === siteCode && ['aguardando_manual', 'erro'].includes(site.status),
    )
  ) return null;
  return consultation;
}

export function maskDocumentForDisplay(documentType: string, document: string): string | null {
  const digits = document.replace(/\D/g, '');
  if (documentType === 'CNPJ' && digits.length === 14) {
    return `**.***.***/****-${digits.slice(-2)}`;
  }
  if (documentType === 'CPF' && digits.length === 11) {
    return `***.***.***-${digits.slice(-2)}`;
  }
  return null;
}

function getDocumentError(type: 'CPF' | 'CNPJ', value: string, showIncomplete = false): string {
  const digits = value.replace(/\D/g, '');
  if (!digits) return showIncomplete ? `Informe o ${type}.` : '';
  const expectedLength = type === 'CPF' ? 11 : 14;
  if (digits.length < expectedLength) {
    return showIncomplete ? `${type} deve conter ${expectedLength} dígitos.` : '';
  }
  const valid = type === 'CPF' ? validateDirectoryCpf(digits) : validateDirectoryCnpj(digits);
  return valid ? '' : `${type} inválido. Confira os dígitos verificadores.`;
}

type CaptchaPrompt = {
  captcha_id: string;
  site_codigo: string;
  consulta_id: string;
  tipo:
    | 'imagem'
    | 'recaptcha'
    | 'hcaptcha'
    | 'token';
  mensagem?: string;
};

type WorkspaceIdentity = { id: string; name: string };
const workspaceStorageKey = 'sigi-certidoes-workspace';

function readSavedWorkspace(): WorkspaceIdentity | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = window.localStorage.getItem(workspaceStorageKey);
    if (!saved) return null;
    const parsed = JSON.parse(saved) as Partial<WorkspaceIdentity>;
    return typeof parsed.id === 'string' && typeof parsed.name === 'string'
      ? { id: parsed.id, name: parsed.name }
      : null;
  } catch {
    return null;
  }
}

const manualPdfNames: Record<string, string> = {
  cndt: 'cndt',
  ceis_cgu: 'cgu_certidoes',
  cartao_cnpj: 'receita_cnpj_comprovante',
  sicaf: 'compras_gov',
  cadin: 'cadin',
  simples_nacional: 'simples_nacional',
};

export function manualPdfName(siteCode: string, documentType: string): string | undefined {
  const fileId = manualPdfNames[siteCode];
  if (!fileId) return undefined;
  if (documentType === 'CNPJ') {
    return cnpjCertificateCatalog.find(item => item.base === fileId)?.file ?? `${fileId}.pdf`;
  }
  return `${fileId}.pdf`;
}

const certificateDisplayOrder = [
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
];

export function orderCertificateSites<T extends { codigo: string }>(sites: T[]): T[] {
  const order = new Map(certificateDisplayOrder.map((code, index) => [code, index]));
  return [...sites].sort((left, right) =>
    (order.get(left.codigo) ?? Number.MAX_SAFE_INTEGER)
    - (order.get(right.codigo) ?? Number.MAX_SAFE_INTEGER),
  );
}

export function addRecentCnpj(history: string[], cnpj: string): string[] {
  const normalized = cnpj.trim();
  const digits = normalized.replace(/\D/g, '');
  if (!digits) return history;
  return [normalized, ...history.filter(item => item.replace(/\D/g, '') !== digits)].slice(0, 5);
}

export function filenameFromDisposition(disposition: string | null): string | null {
  if (!disposition) return null;
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  if (encoded) {
    try {
      return decodeURIComponent(encoded[1]);
    } catch {
      // malformed percent-encoding: fall back to the plain filename below
    }
  }
  const quoted = /filename="([^"]+)"/i.exec(disposition);
  if (quoted) return quoted[1];
  const bare = /filename=([^;\s]+)/i.exec(disposition);
  return bare ? bare[1] : null;
}

export function movePdfInOrder(files: string[], filename: string, targetIndex: number): string[] {
  const sourceIndex = files.indexOf(filename);
  if (sourceIndex < 0 || targetIndex < 0 || targetIndex >= files.length || sourceIndex === targetIndex) return files;
  const reordered = [...files];
  reordered.splice(sourceIndex, 1);
  reordered.splice(targetIndex, 0, filename);
  return reordered;
}

export function Dashboard() {
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<'consultation' | 'directory'>('consultation');
  const [savedWorkspace, setSavedWorkspace] = useState<WorkspaceIdentity | null>(readSavedWorkspace);
  const [workspaceId, setWorkspaceId] = useState(savedWorkspace?.id ?? '');
  const [workspaceName, setWorkspaceName] = useState(savedWorkspace?.name ?? '');
  const [workspaceNameInput, setWorkspaceNameInput] = useState('');
  const [workspaceFlow, setWorkspaceFlow] = useState<'register' | 'login'>('register');
  const [workspaceSubmitting, setWorkspaceSubmitting] = useState(false);
  const [workspaceStatus, setWorkspaceStatus] = useState<'checking' | 'registering' | 'ready' | 'error'>(
    typeof window === 'undefined' ? 'ready' : savedWorkspace ? 'checking' : 'registering',
  );
  const [sites, setSites] = useState<Site[]>([]);
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [selectedSites, setSelectedSites] = useState<string[]>([]);
  const [documentType, setDocumentType] = useState<'CPF' | 'CNPJ'>('CNPJ');
  const [document, setDocument] = useState('');
  const [documentError, setDocumentError] = useState('');
  const [recentCnpjs, setRecentCnpjs] = useState<string[]>([]);
  const [showCnpjHistory, setShowCnpjHistory] = useState(false);
  const [birthDate, setBirthDate] = useState('');
  const [notice, setNotice] = useState('');
  const [directoryQuery, setDirectoryQuery] = useState('');
  const [customDirectory, setCustomDirectory] = useState<DirectoryEntry[]>([]);
  const [directoryNameInput, setDirectoryNameInput] = useState('');
  const [directoryTypeInput, setDirectoryTypeInput] = useState<DirectoryDocumentType>('CNPJ');
  const [directoryDocumentInput, setDirectoryDocumentInput] = useState('');
  const [copiedDirectoryDocument, setCopiedDirectoryDocument] = useState('');
  const [busySite, setBusySite] = useState('');
  const [activeConsultationIds, setActiveConsultationIds] = useState<string[]>([]);
  const [activeConsultationId, setActiveConsultationId] = useState('');
  const [activeSessionDocumentKey, setActiveSessionDocumentKey] = useState('');
  const [mergeOrder, setMergeOrder] = useState<string[]>([]);
  const [draggedPdf, setDraggedPdf] = useState<string | null>(null);
  const [pdfPreview, setPdfPreview] = useState<{ consultationId: string; filename: string; url: string } | null>(null);
  const [pdfViewerOpen, setPdfViewerOpen] = useState(false);
  const [pdfPreviewLoading, setPdfPreviewLoading] = useState('');
  const [pdfPreviewError, setPdfPreviewError] = useState('');
  const [pdfDownloadLoading, setPdfDownloadLoading] = useState('');
  const [confirmDeleteFilename, setConfirmDeleteFilename] = useState('');
  const [pdfDropActive, setPdfDropActive] = useState(false);
  const [uploadingPdfs, setUploadingPdfs] = useState(false);
  const [uploadingManualPdf, setUploadingManualPdf] = useState('');
  const [merging, setMerging] = useState(false);
  const [captchaPrompts, setCaptchaPrompts] = useState<CaptchaPrompt[]>([]);
  const captcha = captchaPrompts[0] ?? null;
  const currentSession = consultations.find(consultation => consultation.id === activeConsultationId)
    ?? consultations[0]
    ?? null;
  const currentMaskedDocument = maskDocumentForDisplay(documentType, document);
  const currentDocumentKey = `${documentType}:${document.replace(/\D/g, '')}`;
  const progressSession = document.replace(/\D/g, '')
    && activeSessionDocumentKey === currentDocumentKey
    ? currentSession
    : null;
  const eligibleSites = sites.filter(site => site.document_types.includes(documentType));
  const orderedEligibleSites = orderCertificateSites(eligibleSites);
  const manualEligibleSites = orderedEligibleSites.filter(site => Boolean(site.manual_mode));
  const automatedEligibleSites = orderedEligibleSites.filter(site => !site.manual_mode);
  const selectableSites = eligibleSites.filter(
    site => !site.manual_mode && site.integration_configured,
  );
  const allDirectoryEntries = [...customDirectory, ...companyDirectory];
  const filteredDirectory = filterDirectoryEntries(allDirectoryEntries, directoryQuery);

  const availableMergeFiles = (currentSession?.arquivos_pdf ?? [])
    .filter(file => file.valido && file.nome.toLowerCase() !== 'certidoes_unificadas.pdf')
    .map(file => file.nome);
  const orderedMergeFiles = [
    ...mergeOrder.filter(filename => availableMergeFiles.includes(filename)),
    ...availableMergeFiles.filter(filename => !mergeOrder.includes(filename)),
  ];
  const displayedPdfFiles = [
    ...orderedMergeFiles,
    ...(currentSession?.arquivos_pdf ?? [])
      .map(file => file.nome)
      .filter(filename => !orderedMergeFiles.includes(filename)),
  ].flatMap(filename => {
    const file = currentSession?.arquivos_pdf.find(item => item.nome === filename);
    return file ? [file] : [];
  });
  const validPdfBases = new Set(
    (currentSession?.arquivos_pdf ?? [])
      .filter(file => file.valido)
      .map(file => pdfBaseName(file.nome)),
  );
  const missingManualPdfCount = manualEligibleSites.filter(site => {
    const fileBase = pdfBaseNames[site.codigo];
    return fileBase ? !validPdfBases.has(fileBase) : false;
  }).length;
  const missingCnpjCertificates = currentSession?.documento_tipo === 'CNPJ'
    ? cnpjCertificateCatalog.filter(item => !validPdfBases.has(item.base))
    : [];
  const cnpjCertificatesPresent = currentSession?.documento_tipo === 'CNPJ'
    ? cnpjCertificateCatalog.length - missingCnpjCertificates.length
    : 0;

  useEffect(() => {
    if (!pdfPreview) return undefined;
    return () => URL.revokeObjectURL(pdfPreview.url);
  }, [pdfPreview?.url]);

  useEffect(() => {
    if (pdfPreview && (
      !currentSession
      || currentSession.id !== pdfPreview.consultationId
      || !currentSession.arquivos_pdf.some(file => file.nome === pdfPreview.filename && file.valido)
    )) {
      setPdfPreview(null);
      setPdfViewerOpen(false);
    }
  }, [currentSession?.id, currentSession?.arquivos_pdf, pdfPreview]);

  function apiFetch(input: RequestInfo | URL, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    if (workspaceId) headers.set('X-Workspace-ID', workspaceId);
    return fetch(input, { ...init, headers });
  }

  async function fetchSessionPdf(consultationId: string, filename: string) {
    const response = await apiFetch(
      `/api/v1/consultas/${consultationId}/arquivos/${encodeURIComponent(filename)}/visualizar`,
    );
    if (!response.ok) {
      const payload = await response.json() as { detail?: string };
      throw new Error(payload.detail || 'Não foi possível acessar o PDF.');
    }
    const pdf = await response.blob();
    if (!pdf.type.toLowerCase().includes('pdf')) {
      throw new Error('O servidor não retornou um PDF válido.');
    }
    return pdf;
  }

  async function previewSessionPdf(consultationId: string, filename: string) {
    setPdfPreviewLoading(filename);
    setPdfPreviewError('');
    try {
      setPdfPreview({
        consultationId,
        filename,
        url: URL.createObjectURL(await fetchSessionPdf(consultationId, filename)),
      });
      setPdfViewerOpen(true);
    } catch (previewError) {
      setPdfPreviewError(
        previewError instanceof Error ? previewError.message : 'Não foi possível abrir o PDF.',
      );
    } finally {
      setPdfPreviewLoading('');
    }
  }

  async function downloadSessionPdf(consultationId: string, filename: string) {
    setPdfDownloadLoading(filename);
    try {
      const url = URL.createObjectURL(await fetchSessionPdf(consultationId, filename));
      const link = window.document.createElement('a');
      link.href = url;
      link.download = filename;
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(`${filename} baixado neste computador.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Não foi possível baixar o PDF.');
    } finally {
      setPdfDownloadLoading('');
    }
  }

  useEffect(() => {
    setSelectedSites(current => current.filter(siteCode => {
      const site = sites.find(item => item.codigo === siteCode);
      return !site || site.document_types.includes(documentType);
    }));
  }, [documentType, sites]);

  async function loadData() {
    if (!workspaceId || workspaceStatus !== 'ready') return;
    const [catalogResponse, consultationsResponse] = await Promise.all([
      fetch('/api/v1/sites/catalogo'),
      apiFetch('/api/v1/consultas'),
    ]);
    if (!catalogResponse.ok || !consultationsResponse.ok) {
      throw new Error('Não foi possível carregar os dados locais.');
    }
    const catalog = await catalogResponse.json() as { sites: Site[] };
    const history = await consultationsResponse.json() as { consultas: Consultation[] };
    setSites(catalog.sites);
    setConsultations(history.consultas);
  }

  useEffect(() => {
    if (!workspaceId) {
      setWorkspaceStatus('registering');
      return;
    }
    if (workspaceStatus !== 'checking') return;
    fetch('/api/v1/workspaces/me', { headers: { 'X-Workspace-ID': workspaceId } })
      .then(async response => {
        if (response.ok) {
          const payload = await response.json() as { nome: string };
          setWorkspaceName(payload.nome);
          setWorkspaceStatus('ready');
          return;
        }
        if (response.status !== 401) throw new Error('Não foi possível validar este espaço de trabalho.');
        window.localStorage.removeItem(workspaceStorageKey);
        setSavedWorkspace(null);
        setWorkspaceId('');
        setWorkspaceName('');
        setWorkspaceStatus('registering');
      })
      .catch(error => {
        setNotice(error instanceof Error ? error.message : 'Não foi possível conectar ao SIGi.');
        setWorkspaceStatus('error');
      });
  }, [workspaceId, workspaceStatus]);

  useEffect(() => {
    if (workspaceStatus !== 'ready') return;
    loadData().catch(error => setNotice(error.message));
    const poll = window.setInterval(() => loadData().catch(() => undefined), 2000);
    return () => window.clearInterval(poll);
  }, [workspaceId, workspaceStatus]);

  useEffect(() => {
    if (!workspaceId) {
      setCustomDirectory([]);
      return;
    }
    try {
      const stored = window.localStorage.getItem(`sigi-certidoes-directory:${workspaceId}`);
      const entries = stored ? JSON.parse(stored) as DirectoryEntry[] : [];
      setCustomDirectory(entries.filter(entry =>
        (entry.type === 'CPF' || entry.type === 'CNPJ')
        && typeof entry.name === 'string'
        && typeof entry.document === 'string',
      ));
    } catch {
      setCustomDirectory([]);
    }
  }, [workspaceId]);

  async function registerWorkspace(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (workspaceSubmitting) return;
    setWorkspaceSubmitting(true);
    try {
      const response = await fetch(
        workspaceFlow === 'login' ? '/api/v1/workspaces/login' : '/api/v1/workspaces',
        {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nome: workspaceNameInput }),
        },
      );
      const payload = await response.json() as { workspace_id?: string; nome?: string; detail?: string };
      if (!response.ok) throw new Error(payload.detail || 'Não foi possível acessar o espaço de trabalho.');
      const identity = { id: payload.workspace_id!, name: payload.nome! };
      window.localStorage.setItem(workspaceStorageKey, JSON.stringify(identity));
      setSavedWorkspace(identity);
      setWorkspaceId(identity.id);
      setWorkspaceName(identity.name);
      setWorkspaceNameInput('');
      setWorkspaceStatus('ready');
      setNotice('');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Não foi possível criar o espaço de trabalho.');
    } finally {
      setWorkspaceSubmitting(false);
    }
  }

  async function copyDirectoryDocument(entry: DirectoryEntry) {
    try {
      await navigator.clipboard.writeText(entry.document);
      setCopiedDirectoryDocument(entry.document);
      setNotice(`${entry.type} copiado para a área de transferência.`);
    } catch {
      setCopiedDirectoryDocument('');
      setNotice('Não foi possível copiar o documento. Verifique a permissão de área de transferência do navegador.');
    }
  }

  function registerDirectoryEntry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = directoryNameInput.trim();
    const document = formatDirectoryDocument(directoryDocumentInput, directoryTypeInput);
    const digits = document.replace(/\D/g, '');
    const valid = directoryTypeInput === 'CPF'
      ? validateDirectoryCpf(document)
      : validateDirectoryCnpj(document);

    if (!name) {
      setNotice('Informe o nome da empresa ou pessoa.');
      return;
    }
    if (!valid) {
      setNotice(`${directoryTypeInput} inválido. Confira os dígitos verificadores.`);
      return;
    }
    if (allDirectoryEntries.some(entry => entry.document.replace(/\D/g, '') === digits)) {
      setNotice('Este CPF/CNPJ já está cadastrado na lista.');
      return;
    }
    if (!workspaceId) {
      setNotice('Entre em um espaço de trabalho antes de cadastrar.');
      return;
    }

    const entry: DirectoryEntry = { name, document, type: directoryTypeInput };
    const updated = [entry, ...customDirectory];
    try {
      window.localStorage.setItem(
        `sigi-certidoes-directory:${workspaceId}`,
        JSON.stringify(updated),
      );
      setCustomDirectory(updated);
      setDirectoryNameInput('');
      setDirectoryDocumentInput('');
      setDirectoryTypeInput('CNPJ');
      setDirectoryQuery('');
      setNotice(`${directoryTypeInput} cadastrado em Empresas e pessoas.`);
    } catch {
      setNotice('Não foi possível salvar o cadastro neste navegador.');
    }
  }

  function useDirectoryEntry(entry: DirectoryEntry) {
    setDocumentType(entry.type);
    setDocument(entry.document);
    setDocumentError('');
    setBirthDate('');
    setShowCnpjHistory(false);
    setNotice(`${entry.type} de ${entry.name} preenchido. Selecione as certidões para iniciar a consulta.`);
    setActiveWorkspaceTab('consultation');
  }

  function forgetWorkspace() {
    window.localStorage.removeItem(workspaceStorageKey);
    setSavedWorkspace(null);
    setWorkspaceId('');
    setWorkspaceName('');
    setConsultations([]);
    setActiveConsultationIds([]);
    setActiveConsultationId('');
    setCaptchaPrompts([]);
    setWorkspaceStatus('registering');
  }

  useEffect(() => {
    setMergeOrder(current => [
      ...current.filter(filename => availableMergeFiles.includes(filename)),
      ...availableMergeFiles.filter(filename => !current.includes(filename)),
    ]);
  }, [currentSession?.id, availableMergeFiles.join('|')]);

  useEffect(() => {
    if (!activeConsultationIds.length) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const sockets = activeConsultationIds.map(consultationId => {
      const socket = new WebSocket(
        `${protocol}//${window.location.host}/api/v1/consultas/${consultationId}/stream`,
        [`sigi.workspace.${workspaceId}`],
      );
      socket.onmessage = event => {
        const message = JSON.parse(event.data);
        if (message.evento === 'captcha_necessario') {
          const prompt = { ...message, consulta_id: consultationId } as CaptchaPrompt;
          setCaptchaPrompts(current => current.some(item => item.captcha_id === prompt.captcha_id)
            ? current
            : [...current, prompt]);
        }
        if (message.evento === 'site_concluido' && message.status === 'sucesso') {
          setNotice(`Certidão ${message.site_codigo} salva na pasta única da consulta.`);
        }
        loadData().catch(error => setNotice(error.message));
      };
      return socket;
    });
    return () => {
      sockets.forEach(socket => socket.close());
    };
  }, [activeConsultationIds, workspaceId]);

  async function startConsultation(siteCodes: string[]) {
    const validationError = getDocumentError(documentType, document, true);
    if (validationError) {
      setDocumentError(validationError);
      return;
    }
    if (!siteCodes.length) {
      setNotice('Marque ao menos uma certidão para iniciar.');
      return;
    }
    setBusySite(siteCodes.length === 1 ? siteCodes[0] : 'selected');
    setNotice('');
    try {
      const documentKey = `${documentType}:${document.replace(/\D/g, '')}`;
      const reuseActiveSession = activeConsultationId && activeSessionDocumentKey === documentKey;
      const nomeDocumento = findDirectoryName(document, allDirectoryEntries);
      const response = await apiFetch('/api/v1/consultas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documento: document,
          tipo: documentType,
          sites: siteCodes,
          ...(nomeDocumento ? { nome: nomeDocumento } : {}),
          ...(documentType === 'CPF' && siteCodes.includes('receita_inss_cpf') ? { data_nascimento: birthDate } : {}),
          ...(reuseActiveSession ? { consulta_id: activeConsultationId } : {}),
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        const detail = Array.isArray(payload.detail) ? payload.detail.map((item: { msg: string }) => item.msg).join(' ') : payload.detail;
        throw new Error(detail || 'Não foi possível iniciar a consulta.');
      }
      if (documentType === 'CNPJ') setRecentCnpjs(current => addRecentCnpj(current, document));
      setActiveConsultationIds(current => [...new Set([...current, payload.consulta_id])]);
      setActiveConsultationId(payload.consulta_id);
      setActiveSessionDocumentKey(documentKey);
      setNotice(`Consulta iniciada. A pasta foi criada no servidor; os PDFs automáticos e os enviados manualmente ficarão juntos nela.`);
      await loadData();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Erro ao iniciar consulta.');
    } finally {
      setBusySite('');
    }
  }

  async function openManualPortal(site: Site) {
    const validationError = getDocumentError(documentType, document, true);
    if (validationError) {
      setDocumentError(validationError);
      return;
    }
    const portalTab = window.open('about:blank', '_blank');
    if (!portalTab) {
      setNotice('O navegador bloqueou a nova aba. Permita pop-ups para este painel e tente novamente.');
      return;
    }
    portalTab.opener = null;
    portalTab.location.href = site.url;
    setBusySite(site.codigo);
    setNotice('Preparando a pasta da consulta e abrindo o portal oficial…');
    try {
      const documentKey = `${documentType}:${document.replace(/\D/g, '')}`;
      const reuseActiveSession = activeConsultationId && activeSessionDocumentKey === documentKey;
      const nomeDocumento = findDirectoryName(document, allDirectoryEntries);
      const response = await apiFetch('/api/v1/consultas/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documento: document,
          tipo: documentType,
          site: site.codigo,
          ...(nomeDocumento ? { nome: nomeDocumento } : {}),
          ...(reuseActiveSession ? { consulta_id: activeConsultationId } : {}),
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.detail || 'Não foi possível abrir a sessão manual.');
      if (documentType === 'CNPJ') setRecentCnpjs(current => addRecentCnpj(current, document));
      setActiveConsultationId(payload.consulta_id);
      setActiveSessionDocumentKey(documentKey);
      try {
        await loadData();
      } catch (error) {
        const detail = error instanceof Error ? `: ${error.message}` : '.';
        setNotice(`O portal foi aberto, mas não foi possível atualizar o painel${detail}`);
        return;
      }
      const manualInstructions = site.manual_mode === 'token'
        ? 'autentique com certificado digital, emita e baixe o PDF'
        : 'preencha o documento, resolva o CAPTCHA e baixe o PDF';
      setNotice(`Portal aberto no navegador deste computador. ${manualInstructions}; depois use “Enviar ${payload.nome_pdf}” neste card para salvá-lo na pasta da consulta no servidor.`);
    } catch (error) {
      portalTab?.close();
      setNotice(error instanceof Error ? error.message : 'Erro ao abrir o portal oficial.');
    } finally {
      setBusySite('');
    }
  }

  async function continueSimpleManually(consultationId: string, site: Site) {
    const portalTab = window.open('about:blank', '_blank');
    if (!portalTab) {
      setNotice('O navegador bloqueou a nova aba. Permita pop-ups para este painel e tente novamente.');
      return;
    }
    portalTab.location.href = site.url;
    try {
      const consultation = consultations.find(item => item.id === consultationId);
      if (!consultation) throw new Error('Não foi possível localizar a pasta desta consulta.');
      const response = await apiFetch(`/api/v1/consultas/${consultationId}/sites/simples_nacional/manual`, { method: 'POST' });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.detail || 'Não foi possível abrir a contingência manual.');
      setActiveConsultationId(consultationId);
      try {
        await loadData();
      } catch (error) {
        const detail = error instanceof Error ? `: ${error.message}` : '.';
        setNotice(`O portal foi aberto, mas não foi possível atualizar o painel${detail}`);
        return;
      }
      setNotice(`Portal aberto. Emita o PDF oficial e envie ${payload.nome_pdf} pelo histórico; ele será colocado na pasta desta consulta no servidor.`);
    } catch (error) {
      portalTab.close();
      setNotice(error instanceof Error ? error.message : 'Erro ao abrir o portal Simples Nacional.');
    }
  }

  async function consultSelectedSites() {
    const selectedAutomatedSites = selectedSites.filter(siteCode =>
      selectableSites.some(site => site.codigo === siteCode),
    );
    if (selectedAutomatedSites.length) await startConsultation(selectedAutomatedSites);
  }

  function updateSelectedSite(siteCode: string, checked: boolean) {
    setSelectedSites(current => checked
      ? [...new Set([...current, siteCode])]
      : current.filter(code => code !== siteCode));
  }

  function toggleAllEligible() {
    const selectableCodes = selectableSites.map(site => site.codigo);
    const allSelected = selectableCodes.length > 0
      && selectableCodes.every(code => selectedSites.includes(code));
    setSelectedSites(current => allSelected
      ? current.filter(code => !selectableCodes.includes(code))
      : [...new Set([...current, ...selectableCodes])]);
  }

  async function downloadConsultationZip(consultationId: string) {
    try {
      const response = await apiFetch(`/api/v1/consultas/${consultationId}/download.zip`);
      if (!response.ok) {
        const payload = await response.json();
        throw new Error(payload.detail || 'Não foi possível baixar os PDFs.');
      }
      const disposition = response.headers.get('content-disposition');
      const url = URL.createObjectURL(await response.blob());
      const link = window.document.createElement('a');
      link.href = url;
      link.download = filenameFromDisposition(disposition) ?? `certidoes_${consultationId.slice(0, 8)}.zip`;
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice('ZIP da consulta baixado neste computador.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Erro ao baixar os PDFs.');
    }
  }

  async function uploadManualPdf(consultationId: string, siteCode: string, file: File) {
    const uploadKey = `${consultationId}:${siteCode}`;
    if (uploadingManualPdf) return;
    setUploadingManualPdf(uploadKey);
    try {
      const response = await apiFetch(
        `/api/v1/consultas/${consultationId}/sites/${siteCode}/upload`,
        { method: 'POST', headers: { 'Content-Type': 'application/pdf' }, body: file },
      );
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.detail || 'Não foi possível validar o PDF enviado.');
      setNotice(`${payload.arquivo} validado e adicionado à pasta desta consulta no servidor.`);
      await loadData();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Erro ao enviar o PDF.');
    } finally {
      setUploadingManualPdf('');
    }
  }

  async function uploadSessionPdfs(files: FileList | File[]) {
    if (!currentSession || uploadingPdfs) return;
    const selectedFiles = Array.from(files);
    if (!selectedFiles.length) return;
    setUploadingPdfs(true);
    const failures: string[] = [];
    let uploaded = 0;
    try {
      for (const file of selectedFiles) {
        if (!file.name.toLowerCase().endsWith('.pdf')) {
          failures.push(`${file.name}: somente PDF é permitido`);
          continue;
        }
        try {
          const query = new URLSearchParams({ filename: file.name });
          const response = await apiFetch(
            `/api/v1/consultas/${currentSession.id}/pdf?${query.toString()}`,
            { method: 'POST', headers: { 'Content-Type': 'application/pdf' }, body: file },
          );
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.detail || 'não foi possível adicionar o arquivo');
          uploaded += 1;
        } catch (error) {
          failures.push(`${file.name}: ${error instanceof Error ? error.message : 'falha no envio'}`);
        }
      }
      if (uploaded) await loadData();
      setNotice([
        uploaded ? `${uploaded} PDF(s) adicionado(s) à pasta da consulta.` : '',
        ...failures,
      ].filter(Boolean).join(' '));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Não foi possível atualizar os PDFs da consulta.');
    } finally {
      setUploadingPdfs(false);
    }
  }

  async function deleteSessionPdf(consultationId: string, filename: string) {
    try {
      const response = await apiFetch(
        `/api/v1/consultas/${consultationId}/arquivos/${encodeURIComponent(filename)}`,
        { method: 'DELETE' },
      );
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.detail || 'Não foi possível excluir o PDF.');
      setConfirmDeleteFilename('');
      setNotice(`${filename} excluído da pasta da consulta.`);
      await loadData();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Erro ao excluir o PDF.');
    }
  }

  async function resolveCaptcha(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!captcha) return;
    try {
      const response = await apiFetch(`/api/v1/consultas/${captcha.consulta_id}/captcha/${captcha.captcha_id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resposta: 'concluido' }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.detail || 'Não foi possível enviar a resposta.');
      setCaptchaPrompts(current => current.filter(item => item.captcha_id !== captcha.captcha_id));
      setNotice(captcha.site_codigo === 'cndt'
        ? 'Confirmação recebida. Aguardando o PDF emitido no portal do TST.'
        : 'Confirmação recebida. A consulta continuará automaticamente.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Erro ao enviar resposta.');
    }
  }

  async function mergeSessionPdfs() {
    if (!currentSession || orderedMergeFiles.length < 2 || merging) return;
    setMerging(true);
    try {
      const response = await apiFetch(`/api/v1/consultas/${currentSession.id}/pdf/unir`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ arquivos: orderedMergeFiles }),
      });
      if (!response.ok) {
        const payload = await response.json();
        throw new Error(payload.detail || 'Não foi possível unir os PDFs.');
      }
      const disposition = response.headers.get('content-disposition');
      const url = URL.createObjectURL(await response.blob());
      const link = window.document.createElement('a');
      link.href = url;
      link.download = filenameFromDisposition(disposition) ?? 'certidoes_unificadas.pdf';
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setNotice('PDFs unidos na ordem exibida e baixados neste computador.');
      await loadData();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Erro ao unir PDFs.');
    } finally {
      setMerging(false);
    }
  }

  function dropPdfOn(filename: string) {
    if (!draggedPdf || draggedPdf === filename) return;
    setMergeOrder(movePdfInOrder(orderedMergeFiles, draggedPdf, orderedMergeFiles.indexOf(filename)));
    setDraggedPdf(null);
  }

  if (workspaceStatus === 'checking') {
    return <main className="workspace-onboarding"><section className="panel"><h1>Conectando ao SIGi Certidões…</h1></section></main>;
  }
  if (workspaceStatus === 'error') {
    return <main className="workspace-onboarding"><section className="panel">
      <h1>Não foi possível conectar</h1>
      <p role="status">{notice}</p>
      <button className="primary" type="button" onClick={() => setWorkspaceStatus('checking')}>Tentar novamente</button>
    </section></main>;
  }
  if (workspaceStatus === 'registering') {
    return <main className="workspace-onboarding"><section className="panel" aria-labelledby="workspace-title">
      <div className="panel-body">
        <img className="workspace-logo" src={sigiLogo} alt="SIGi Certidões" />
        <h1 id="workspace-title">Espaço de trabalho</h1>
        <div className="workspace-tabs" role="tablist" aria-label="Ação do espaço">
          <button
            id="workspace-register-tab"
            className={workspaceFlow === 'register' ? 'is-active' : ''}
            type="button"
            role="tab"
            aria-selected={workspaceFlow === 'register'}
            aria-controls="workspace-form"
            onClick={() => {
              setWorkspaceFlow('register');
              setWorkspaceNameInput('');
              setNotice('');
            }}
          >
            Criar espaço
          </button>
          <button
            id="workspace-login-tab"
            className={workspaceFlow === 'login' ? 'is-active' : ''}
            type="button"
            role="tab"
            aria-selected={workspaceFlow === 'login'}
            aria-controls="workspace-form"
            onClick={() => {
              setWorkspaceFlow('login');
              setWorkspaceNameInput('');
              setNotice('');
            }}
          >
            Entrar com nome
          </button>
        </div>
        <p className="workspace-description">
          {workspaceFlow === 'login'
            ? 'Informe o nome do espaço que deseja acessar.'
            : 'Informe um nome para criar o seu espaço.'}
        </p>
        <form id="workspace-form" role="tabpanel" aria-labelledby={workspaceFlow === 'login' ? 'workspace-login-tab' : 'workspace-register-tab'} onSubmit={event => void registerWorkspace(event)}>
          <div className="field">
            <label htmlFor="workspace-name">Nome do espaço</label>
            <input
              id="workspace-name"
              value={workspaceNameInput}
              onChange={event => setWorkspaceNameInput(event.target.value)}
              maxLength={40}
              required
              autoComplete="nickname"
              placeholder="Ex.: Financeiro"
            />
          </div>
          {notice && <div className="notice" role="status">{notice}</div>}
          <button className="primary workspace-submit" type="submit" disabled={workspaceSubmitting}>
            {workspaceSubmitting ? 'Acessando…' : workspaceFlow === 'login' ? 'Entrar' : 'Criar espaço'}
          </button>
        </form>
        <p className="workspace-security">O nome identifica o espaço e não funciona como autenticação.</p>
      </div>
    </section></main>;
  }

  return (
    <>
      <header className="topbar">
        <a className="brand" href="/" aria-label="SIGi início">
          <img className="brand-logo" src={sigiLogo} alt="SIGi Certidões — Sistema Inteligente de Gestão Integrada" />
        </a>
        <div className="top-actions">
          <span className="environment"><i className="dot" /> SIGi Certidões · espaço individual</span>
          <span className="avatar" aria-label={`Usuário ${workspaceName}`}>{workspaceName.slice(0, 2).toUpperCase()}</span>
          <button className="text-button" type="button" onClick={forgetWorkspace}>Trocar usuário</button>
        </div>
      </header>
      <main className={`layout${selectedSites.length ? ' has-selection' : ''}`}>
        <section className="main-column">
          <nav className="directory-tabs" role="tablist" aria-label="Seções do painel">
            <button
              className={activeWorkspaceTab === 'consultation' ? 'is-active' : ''}
              type="button"
              role="tab"
              aria-selected={activeWorkspaceTab === 'consultation'}
              aria-current={activeWorkspaceTab === 'consultation' ? 'page' : undefined}
              onClick={() => setActiveWorkspaceTab('consultation')}
            >
              Nova consulta
            </button>
            <button
              className={activeWorkspaceTab === 'directory' ? 'is-active' : ''}
              type="button"
              role="tab"
              aria-selected={activeWorkspaceTab === 'directory'}
              aria-current={activeWorkspaceTab === 'directory' ? 'page' : undefined}
              onClick={() => setActiveWorkspaceTab('directory')}
            >
              Empresas e pessoas
              <span>{allDirectoryEntries.length}</span>
            </button>
          </nav>
          {activeWorkspaceTab === 'directory' ? (
            <section className="panel directory-panel" aria-labelledby="directory-title">
              <div className="panel-head">
                <div>
                  <h2 id="directory-title">Empresas e pessoas</h2>
                  <p className="directory-summary">{filteredDirectory.length} de {allDirectoryEntries.length} cadastros · {allDirectoryEntries.filter(entry => entry.type === 'CNPJ').length} CNPJs · {allDirectoryEntries.filter(entry => entry.type === 'CPF').length} CPFs</p>
                </div>
              </div>
              <section className="directory-register" aria-labelledby="directory-register-title">
                <div className="directory-register-heading">
                  <h3 id="directory-register-title">Cadastrar documento</h3>
                  <span>Disponível neste espaço</span>
                </div>
                <form className="directory-register-form" onSubmit={registerDirectoryEntry}>
                  <div className="field">
                    <label htmlFor="directory-name">Nome</label>
                    <input
                      id="directory-name"
                      value={directoryNameInput}
                      onChange={event => setDirectoryNameInput(event.target.value)}
                      maxLength={120}
                      required
                      autoComplete="organization"
                      placeholder="Nome da empresa ou pessoa"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="directory-type">Tipo</label>
                    <select
                      id="directory-type"
                      value={directoryTypeInput}
                      onChange={event => {
                        setDirectoryTypeInput(event.target.value as DirectoryDocumentType);
                        setDirectoryDocumentInput('');
                      }}
                    >
                      <option value="CNPJ">CNPJ</option>
                      <option value="CPF">CPF</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="directory-document">Documento</label>
                    <input
                      id="directory-document"
                      value={directoryDocumentInput}
                      onChange={event => setDirectoryDocumentInput(formatDirectoryDocument(event.target.value, directoryTypeInput))}
                      inputMode="numeric"
                      required
                      placeholder={directoryTypeInput === 'CPF' ? '000.000.000-00' : '00.000.000/0000-00'}
                    />
                  </div>
                  <button className="primary directory-register-button" type="submit">Cadastrar</button>
                </form>
              </section>
              {notice && <div className="notice directory-feedback" role="status">{notice}</div>}
              <div className="directory-search">
                <label htmlFor="directory-search">Buscar por nome ou documento</label>
                <input
                  id="directory-search"
                  type="search"
                  value={directoryQuery}
                  onChange={event => setDirectoryQuery(event.target.value)}
                  placeholder="Digite parte do nome, CPF ou CNPJ"
                />
              </div>
              <div className="directory-list" role="list" aria-label="Empresas e pessoas cadastradas">
                {filteredDirectory.map(entry => (
                  <article className="directory-entry" key={entry.document} role="listitem">
                    <div className="directory-entry-main">
                      <span className={`directory-type directory-type-${entry.type.toLowerCase()}`}>{entry.type}</span>
                      <strong>{entry.name}</strong>
                      <code>{entry.document}</code>
                    </div>
                    <div className="directory-entry-actions">
                      <button
                        className="text-button"
                        type="button"
                        onClick={() => void copyDirectoryDocument(entry)}
                      >
                        {copiedDirectoryDocument === entry.document ? 'Copiado' : 'Copiar'}
                      </button>
                      <button className="outline-button small-button" type="button" onClick={() => useDirectoryEntry(entry)}>
                        Usar na consulta
                      </button>
                    </div>
                  </article>
                ))}
                {!filteredDirectory.length && (
                  <div className="recent-empty">Nenhuma empresa ou pessoa encontrada.</div>
                )}
              </div>
            </section>
          ) : (
          <div className="workspace">
            <section className="panel" aria-labelledby="form-title">
              <div className="panel-head"><h2 id="form-title">Documento</h2><span>CPF/CNPJ não é persistido em claro</span></div>
              <div className="panel-body">
                <div className="field-row">
                  <div className="field"><label htmlFor="tipo">Tipo</label><select id="tipo" value={documentType} onChange={event => { setDocumentType(event.target.value as 'CPF' | 'CNPJ'); setDocument(''); setDocumentError(''); setBirthDate(''); }}><option value="CNPJ">CNPJ</option><option value="CPF">CPF</option></select></div>
                  <div className={`field document-field${showCnpjHistory && documentType === 'CNPJ' && recentCnpjs.length ? ' history-open' : ''}`}>
                    <label htmlFor="documento">Documento</label>
                    <input
                      id="documento"
                      value={document}
                      onChange={event => {
                        const formatted = formatDirectoryDocument(event.target.value, documentType);
                        setDocument(formatted);
                        setDocumentError(getDocumentError(documentType, formatted));
                      }}
                      onFocus={() => setShowCnpjHistory(documentType === 'CNPJ' && recentCnpjs.length > 0)}
                      onBlur={() => {
                        setShowCnpjHistory(false);
                        setDocumentError(getDocumentError(documentType, document, true));
                      }}
                      onKeyDown={event => { if (event.key === 'Escape') setShowCnpjHistory(false); }}
                      autoComplete="off"
                      inputMode="numeric"
                      placeholder={documentType === 'CPF' ? '000.000.000-00' : '00.000.000/0000-00'}
                      aria-invalid={Boolean(documentError)}
                      aria-describedby={documentError ? 'documento-error' : undefined}
                      role="combobox"
                      aria-autocomplete="list"
                      aria-expanded={showCnpjHistory && documentType === 'CNPJ' && recentCnpjs.length > 0}
                      aria-controls="recent-cnpj-list"
                    />
                    {showCnpjHistory && documentType === 'CNPJ' && recentCnpjs.length > 0 && (
                      <div className="recent-cnpj-dropdown" id="recent-cnpj-list" role="listbox" aria-label="Últimos 5 CNPJs desta sessão">
                        <div className="recent-cnpj-heading">Últimos CNPJs desta sessão</div>
                        {recentCnpjs.map(cnpj => (
                          <button
                            className="recent-cnpj-option"
                            key={cnpj.replace(/\D/g, '')}
                            type="button"
                            role="option"
                            aria-selected={document === cnpj}
                            onMouseDown={event => event.preventDefault()}
                            onClick={() => { setDocument(cnpj); setDocumentError(''); setShowCnpjHistory(false); }}
                          >
                            {cnpj}
                          </button>
                        ))}
                      </div>
                    )}
                    {documentError && <p className="field-error" id="documento-error" role="alert">{documentError}</p>}
                  </div>
                </div>
                <div className="field-hint">Digite o documento; ele será enviado somente aos portais selecionados.</div>
                {documentType === 'CPF' && <div className="field"><label htmlFor="data-nascimento">Data de nascimento (necessária para Receita CPF)</label><input id="data-nascimento" type="date" value={birthDate} onChange={event => setBirthDate(event.target.value)} /></div>}
                {notice && <div className="notice" role="status">{notice}</div>}
              </div>
            </section>
            <section className="panel" aria-labelledby="sites-title">
              <div className="panel-head">
                <h2 id="sites-title">Certidões disponíveis</h2>
                <button
                  className="text-button"
                  type="button"
                  disabled={!selectableSites.length}
                  onClick={toggleAllEligible}
                >
                  {selectableSites.length > 0 && selectableSites.every(site => selectedSites.includes(site.codigo))
                    ? 'Desmarcar automáticas'
                    : 'Selecionar automáticas'}
                </button>
              </div>
              <div className="portal-list" aria-label="Certidões em ordem de emissão">
                {manualEligibleSites.length > 0 && (
                  <section className="portal-group" aria-labelledby="manual-sites-title">
                    <div className="portal-group-heading portal-group-heading-manual">
                      <h3 id="manual-sites-title">Manuais (você envia o PDF)</h3>
                      <span className="portal-group-count">{missingManualPdfCount} PDFs faltando</span>
                    </div>
                    {manualEligibleSites.map(site => {
                  const andamento = progressSession?.sites.find(item => item.codigo === site.codigo);
                  const mensagemCaptcha = captchaPrompts.find(prompt =>
                    prompt.consulta_id === progressSession?.id
                    && prompt.site_codigo === site.codigo,
                  )?.mensagem;
                  const isToken = site.manual_mode === 'token';
                  const manualFilename = manualPdfName(site.codigo, documentType);
                  const manualUploadSession = site.manual_mode && manualFilename
                    ? pendingManualUploadSession(
                      progressSession,
                      site.codigo,
                      documentType,
                      currentMaskedDocument,
                    )
                    : null;
                  return (
                    <article className="portal-row manual-certificate-option" key={site.codigo}>
                      <span className={`manual-site-icon${isToken ? ' token-site-icon' : ''}`} aria-hidden="true">
                        <svg viewBox="0 0 24 24" focusable="false">
                          {isToken
                            ? <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 1 1 8 0v3M12 14v3" /></>
                            : <><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" /></>}
                        </svg>
                      </span>
                      <div className="portal-details">
                        <strong>{site.nome}</strong>
                        <span className="portal-card-meta">
                          <span className="site-org">{site.orgao}</span>
                          <ExecutionModeBadge mode={site.execution_mode} />
                          {isToken && <span className="portal-meta">Certificado digital</span>}
                        </span>
                        <SiteProgress certidao={site} andamento={andamento} mensagemCaptcha={mensagemCaptcha} />
                        {manualUploadSession && manualFilename && (
                          <div className="manual-upload-session" key={manualUploadSession.id}>
                            <span className="manual-upload-session-label">
                              {manualUploadSession.documento_mascarado} · {new Date(manualUploadSession.iniciado_em).toLocaleString('pt-BR')}
                            </span>
                            <ManualPdfUpload
                              filename={manualFilename}
                              disabled={uploadingManualPdf === `${manualUploadSession.id}:${site.codigo}`}
                              prominent
                              onSelect={file => void uploadManualPdf(manualUploadSession.id, site.codigo, file)}
                            />
                          </div>
                        )}
                      </div>
                      <div className="portal-actions">
                        <button
                          className="integration-link portal-button small-button"
                          type="button"
                          disabled={Boolean(busySite)}
                          onClick={() => void openManualPortal(site)}
                        >
                          {isToken ? (site.codigo === 'sicaf' ? 'Abrir SICAF' : 'Abrir Cadin') : 'Abrir site'}
                        </button>
                      </div>
                    </article>
                  );
                    })}
                  </section>
                )}
                {automatedEligibleSites.length > 0 && (
                  <section className="portal-group" aria-labelledby="automated-sites-title">
                    <div className="portal-group-heading portal-group-heading-automatic">
                      <h3 id="automated-sites-title">Automáticas</h3>
                    </div>
                    {automatedEligibleSites.map(site => {
                      const andamento = progressSession?.sites.find(item => item.codigo === site.codigo);
                      const mensagemCaptcha = captchaPrompts.find(prompt =>
                        prompt.consulta_id === progressSession?.id
                        && prompt.site_codigo === site.codigo,
                      )?.mensagem;
                      return (
                        <CertidaoItem
                          key={site.codigo}
                          certidao={site}
                          selecionada={selectedSites.includes(site.codigo)}
                          disabled={Boolean(busySite) || !site.integration_configured}
                          andamento={andamento}
                          mensagemCaptcha={mensagemCaptcha}
                          onChange={updateSelectedSite}
                        />
                      );
                    })}
                  </section>
                )}
                {!orderedEligibleSites.length && (
                  <div className="recent-empty">Nenhuma certidão disponível para {documentType}.</div>
                )}
              </div>
            </section>
          </div>
          )}
        </section>
        <aside className="sidebar" aria-label="Informações">
          <section className="side-callout session-files" aria-live="polite" aria-labelledby="session-files-title">
            <strong id="session-files-title">Unir PDFs</strong>
            {!currentSession && <p>Inicie uma consulta para acompanhar os PDFs.</p>}
            {currentSession && <>
              <p>Visualize ou baixe os PDFs, use as setas para organizar e exclua arquivos inválidos ou desnecessários.</p>
              <div className="pdf-merge">
                <p>Adicione outros PDFs arrastando-os para a área abaixo ou clicando nela.</p>
                {currentSession.documento_tipo === 'CNPJ' && (
                  <section className="cnpj-pdf-summary" aria-label="Resumo das certidões de CNPJ">
                    <strong>{cnpjCertificatesPresent} de 10 certidões</strong>
                    {missingCnpjCertificates.length > 0 && (
                      <div>
                        <span>Ausentes:</span>
                        <ul>
                          {missingCnpjCertificates.map(item => <li key={item.file}>{item.label}</li>)}
                        </ul>
                      </div>
                    )}
                  </section>
                )}
                <label
                  className={`pdf-dropzone${pdfDropActive ? ' is-active' : ''}`}
                  onDragEnter={event => { event.preventDefault(); setPdfDropActive(true); }}
                  onDragOver={event => { event.preventDefault(); setPdfDropActive(true); }}
                  onDragLeave={event => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                      setPdfDropActive(false);
                    }
                  }}
                  onDrop={event => {
                    event.preventDefault();
                    setPdfDropActive(false);
                    void uploadSessionPdfs(event.dataTransfer.files);
                  }}
                >
                  <span>{uploadingPdfs ? 'Enviando PDFs…' : 'Solte PDFs aqui ou clique para escolher arquivos'}</span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    multiple
                    aria-label="Adicionar PDFs à sessão"
                    disabled={uploadingPdfs}
                    onChange={event => {
                      if (event.target.files) void uploadSessionPdfs(event.target.files);
                      event.target.value = '';
                    }}
                  />
                </label>
                {displayedPdfFiles.length > 0
                  ? <ol className="pdf-merge-list">{displayedPdfFiles.map(file => {
                    const index = orderedMergeFiles.indexOf(file.nome);
                    const canReorder = index !== -1;
                    return <li
                      key={file.nome}
                      draggable={canReorder}
                      onDragStart={canReorder ? event => { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', file.nome); setDraggedPdf(file.nome); } : undefined}
                      onDragOver={canReorder ? event => { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; } : undefined}
                      onDrop={canReorder ? event => { event.preventDefault(); dropPdfOn(file.nome); } : undefined}
                      onDragEnd={canReorder ? () => setDraggedPdf(null) : undefined}
                      className={`${canReorder ? 'is-orderable ' : ''}${draggedPdf === file.nome ? 'is-dragged' : ''}`}
                    >
                      <span className="pdf-merge-grip" aria-hidden="true">{canReorder ? '⠿' : ''}</span>
                      <span className="pdf-merge-number">{canReorder ? `${index + 1}.` : '—'}</span>
                      <span className="pdf-merge-entry">
                        <strong className="pdf-friendly-name">{friendlyPdfName(file.nome)}</strong>
                        <span className="pdf-merge-filename">{file.nome}</span>
                        <small>{file.valido ? `${(file.tamanho / 1024).toFixed(1)} KB` : 'PDF inválido'}</small>
                      </span>
                      <span className="pdf-file-actions">
                        {canReorder && <span className="pdf-merge-move">
                          <button type="button" aria-label={`Mover ${file.nome} para cima`} disabled={index === 0} onClick={() => setMergeOrder(movePdfInOrder(orderedMergeFiles, file.nome, index - 1))}>↑</button>
                          <button type="button" aria-label={`Mover ${file.nome} para baixo`} disabled={index === orderedMergeFiles.length - 1} onClick={() => setMergeOrder(movePdfInOrder(orderedMergeFiles, file.nome, index + 1))}>↓</button>
                        </span>}
                        {file.valido && <button
                          className={`pdf-file-action-button${pdfPreview?.consultationId === currentSession.id && pdfPreview.filename === file.nome ? ' is-selected' : ''}`}
                          type="button"
                          aria-label={`Visualizar ${file.nome}`}
                          aria-pressed={pdfPreview?.consultationId === currentSession.id && pdfPreview.filename === file.nome}
                          disabled={Boolean(pdfPreviewLoading)}
                          onClick={() => void previewSessionPdf(currentSession.id, file.nome)}
                        >
                          Visualizar
                        </button>}
                        <button
                          className="pdf-file-action-button pdf-delete-button"
                          type="button"
                          aria-label={`Excluir ${file.nome}`}
                          aria-expanded={confirmDeleteFilename === file.nome}
                          onClick={() => setConfirmDeleteFilename(current =>
                            current === file.nome ? '' : file.nome,
                          )}
                        >
                          Excluir
                        </button>
                        {file.valido && <button
                          className="pdf-file-action-button"
                          type="button"
                          aria-label={`Baixar ${file.nome}`}
                          disabled={pdfDownloadLoading === file.nome}
                          onClick={() => void downloadSessionPdf(currentSession.id, file.nome)}
                        >
                          {pdfDownloadLoading === file.nome ? 'Baixando…' : 'Baixar'}
                        </button>}
                        {confirmDeleteFilename === file.nome && (
                          <span className="pdf-delete-confirmation" role="group" aria-label={`Confirmar exclusão de ${file.nome}`}>
                            <span>Excluir este PDF?</span>
                            <button
                              className="pdf-delete-confirm"
                              type="button"
                              disabled={Boolean(busySite)}
                              onClick={() => void deleteSessionPdf(currentSession.id, file.nome)}
                            >
                              Confirmar
                            </button>
                            <button
                              className="pdf-delete-cancel"
                              type="button"
                              onClick={() => setConfirmDeleteFilename('')}
                            >
                              Cancelar
                            </button>
                          </span>
                        )}
                      </span>
                    </li>;
                  })}</ol>
                  : <p className="session-files-empty">Ainda não há PDFs nesta consulta.</p>}
                <div className="session-download-actions">
                  <button className="primary small-button pdf-merge-button" type="button" disabled={orderedMergeFiles.length < 2 || merging} onClick={() => void mergeSessionPdfs()}>
                    {merging ? 'Unindo PDFs…' : 'Unir e baixar PDF único'}
                  </button>
                  <button className="small-button session-zip-button" type="button" disabled={!currentSession.arquivos_pdf.some(file => file.valido)} onClick={() => void downloadConsultationZip(currentSession.id)}>Baixar ZIP para este computador</button>
                </div>
              </div>
            </>}
          </section>
          {currentSession && (
            <details
              className="pdf-preview-panel"
              open={pdfViewerOpen}
              onToggle={event => setPdfViewerOpen(event.currentTarget.open)}
            >
              <summary id="pdf-preview-title">Visualizador de PDF</summary>
              {pdfPreviewLoading && <p className="pdf-viewer-status" role="status">Abrindo {pdfPreviewLoading}…</p>}
              {pdfPreviewError && <p className="pdf-viewer-error" role="alert">{pdfPreviewError}</p>}
              {pdfPreview?.consultationId === currentSession.id ? (
                <iframe
                  className="pdf-viewer-frame"
                  src={pdfPreview.url}
                  title={`Visualização de ${pdfPreview.filename}`}
                />
              ) : !pdfPreviewLoading && !pdfPreviewError && (
                <p className="pdf-viewer-placeholder">Selecione “Visualizar” em um PDF para abri-lo neste painel.</p>
              )}
            </details>
          )}
        </aside>
        {activeWorkspaceTab === 'consultation' && (
          <section className="panel history-panel" aria-labelledby="recent-title">
            <div className="panel-head"><h2 id="recent-title">Histórico de consultas</h2><span>Últimas 25</span></div>
            <div className="recent-list">
              {!consultations.length && <div className="recent-empty">Nenhuma consulta iniciada ainda.</div>}
              {consultations.map(consultation => (
                <article className="recent-item" key={consultation.id}>
                  <div className="recent-top">
                    <div>
                      <div className="recent-doc">{consultation.documento_tipo} · {consultation.documento_mascarado}{consultation.nome ? ` · ${consultation.nome}` : ''}</div>
                      <div className="recent-time">{new Date(consultation.iniciado_em).toLocaleString('pt-BR')} · {consultation.status}</div>
                    </div>
                    {consultation.arquivos_pdf.some(file => file.valido) && <button className="text-button" type="button" onClick={() => void downloadConsultationZip(consultation.id)}>Baixar ZIP</button>}
                  </div>
                  {consultation.sites.map(site => {
                    const manualSimpleFallback = site.codigo === 'simples_nacional' && site.status === 'erro';
                    const simplePortal = manualSimpleFallback ? sites.find(item => item.codigo === site.codigo) : undefined;
                    return <div className="recent-site" key={site.codigo}>
                      <span>{sites.find(item => item.codigo === site.codigo)?.nome || site.codigo}</span>
                      <span className={`site-state state-${site.status}`}>{site.status}</span>
                      {site.resultado?.detalhe && <span className="recent-time">{site.resultado.detalhe}</span>}
                      {site.resultado?.pdf_sha256 && <span className="recent-time">SHA-256: {site.resultado.pdf_sha256}</span>}
                      {site.resultado?.erro && <span className="site-error">{site.resultado.erro}</span>}
                      {simplePortal && <button className="text-button" type="button" onClick={() => void continueSimpleManually(consultation.id, simplePortal)}>Continuar manualmente nesta sessão</button>}
                    </div>;
                  })}
                </article>
              ))}
            </div>
          </section>
        )}
      </main>
      {activeWorkspaceTab === 'consultation' && (
        <SelectionActionBar
          selectedCount={selectedSites.length}
          disabled={Boolean(busySite)}
          onClear={() => setSelectedSites([])}
          onConsult={() => void consultSelectedSites()}
        />
      )}
      <footer className="footer">SIGi Certidões · o CPF/CNPJ completo não é persistido no banco; arquivos e histórico são separados por espaço de trabalho.</footer>
      {captcha && <div className="modal-backdrop"><form className="captcha-modal" role="dialog" aria-modal="true" aria-labelledby="captcha-title" onSubmit={event => void resolveCaptcha(event)}><h2 id="captcha-title">{captcha.tipo === 'token' ? 'Autenticação necessária' : 'CAPTCHA necessário'} · {captcha.site_codigo}{captchaPrompts.length > 1 ? ` · ${captchaPrompts.length} pendentes` : ''}</h2><p>{captcha.mensagem || (captcha.tipo === 'token' ? 'Autentique com seu certificado digital/token na aba do SICAF e navegue até a certidão oficial que deseja imprimir. Confirme aqui quando a página da certidão estiver pronta.' : 'Resolva o desafio diretamente na aba oficial do portal aberta no navegador. Depois volte aqui e confirme. Não copie, envie ou automatize respostas/tokens do CAPTCHA.')}</p><div className="modal-actions"><button className="primary" type="submit">{captcha.tipo === 'token' ? 'Certidão pronta' : captcha.site_codigo === 'cndt' ? 'Já emiti no portal' : 'Já resolvi'}</button></div></form></div>}
    </>
  );
}