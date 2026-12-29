export type DirectoryDocumentType = 'CPF' | 'CNPJ';

export type DirectoryEntry = {
  name: string;
  document: string;
  type: DirectoryDocumentType;
};

export const companyDirectory: DirectoryEntry[] = [
  { name: 'INSTITUTO ESTADUAL DE MEIO AMBIENTE', document: '05.200.358/0001-81', type: 'CNPJ' },
  { name: 'SERVICO FEDERAL DE PROCESSAMENTO DE DADOS', document: '33.683.111/0008-75', type: 'CNPJ' },
  { name: 'AJP DESINSETIZADORA LTDA - ME', document: '00.776.218/0001-32', type: 'CNPJ' },
  { name: 'HALF BENEFICIOS LTDA', document: '43.091.320/0001-07', type: 'CNPJ' },
  { name: 'SEI VIGILÂNCIA E SEGURANÇA LTDA', document: '10.392.232/0001-96', type: 'CNPJ' },
  { name: 'ELEVADORES MILÊNIO LTDA', document: '03.539.398/0001-27', type: 'CNPJ' },
  { name: 'LINK CARD ADMINISTRADORA BENEFICIOS EIRELLI (COMBUSTÍVEIS)', document: '12.039.966/0001-11', type: 'CNPJ' },
  { name: 'MAXIMA SERVICOS E OBRAS LTDA', document: '08.764.312/0001-83', type: 'CNPJ' },
  { name: 'PGE - PROJETOS, GERENCIAMENTOS E EMPREENDIMENTOS LTDA', document: '06.303.138/0001-46', type: 'CNPJ' },
  { name: 'LOC - SERV ESTACIONAMENTOS COLATINA LTDA', document: '08.037.769/0001-96', type: 'CNPJ' },
  { name: 'FUNDACAO ASSISTENCIAL DOS SERVIDORES', document: '00.628.107/0022-03', type: 'CNPJ' },
  { name: 'SUDESTE SERVIÇOS GERAIS LTDA', document: '22.652.918/0001-58', type: 'CNPJ' },
  { name: 'JAP IMOBILIARIA LTDA', document: '26.459.574/0001-16', type: 'CNPJ' },
  { name: 'RESULT SEGURANÇA DO TRABALHO LTDA', document: '48.417.169/0001-78', type: 'CNPJ' },
  { name: 'DND - Ambiental, Serviços e Mão de Obra LTDA', document: '25.004.074/0001-27', type: 'CNPJ' },
  { name: 'IVANIA GOMES DO ROSARIO', document: '069.395.717-44', type: 'CPF' },
  { name: 'SILVA EDIFICAÇÕES LTDA', document: '44.532.592/0001-68', type: 'CNPJ' },
  { name: 'JCA TECNOLOGIA E TELECOM LTDA', document: '21.055.054/0001-24', type: 'CNPJ' },
  { name: 'AUGUSTO CÉSAR SOARES LEITE', document: '364.140.427-49', type: 'CPF' },
  { name: 'EMPRESA BRASIL DE COMUNICACAO S.A. - EBC', document: '09.168.704/0001-42', type: 'CNPJ' },
  { name: 'TELEFONICA BRASIL S/A', document: '02.558.157/0001-62', type: 'CNPJ' },
  { name: 'AGUIAR & MANTOVANI LTDA', document: '02.786.726/0001-27', type: 'CNPJ' },
  { name: 'ALLGED SOLUCOES DE TI LTDA', document: '23.226.948/0001-65', type: 'CNPJ' },
  { name: 'PREVIEW SOLUCOES EM SEGURANCA ELETRONICA E REDES LTDA', document: '27.162.749/0001-91', type: 'CNPJ' },
  { name: 'EDP ESPIRITO SANTO DISTRIBUICAO DE ENERGIA S.A.', document: '28.152.650/0001-71', type: 'CNPJ' },
  { name: 'JOSIANE DADALTO CIPRIANO DE PAULA', document: '031.620.887-63', type: 'CPF' },
  { name: 'EMPRESA LUZ E FORCA SANTA MARIA S.A.', document: '27.485.069/0001-09', type: 'CNPJ' },
  { name: 'EMPRESA BRASILEIRA DE CORREIOS E TELÉGRAFOS (EBCT)', document: '34.028.316/0012-66', type: 'CNPJ' },
  { name: 'COMPANHIA ESPIRITO SANTENSE DE SANEAMENTO - CESAN', document: '28.151.363/0001-47', type: 'CNPJ' },
  { name: 'BRK AMBIENTAL - CACHOEIRO DE ITAPEMIRIM S.A', document: '02.628.150/0001-70', type: 'CNPJ' },
  { name: 'SERVIÇO AUTÔNOMO DE ÁGUA E ESGOTO - (SAAE) - ARACRUZ', document: '27.108.141/0001-89', type: 'CNPJ' },
  { name: 'SERVIÇO AUTÔNOMO DE ÁGUA E ESGOTO - (SAAE) - LINHARES', document: '27.834.977/0001-60', type: 'CNPJ' },
  { name: 'STAR GREEN GERADORES LTDA', document: '30.647.055/0001-59', type: 'CNPJ' },
  { name: 'SERVIÇO AUTÔNOMO DE ÁGUA E ESGOTO - (SAAE) - ALEGRE', document: '27.069.467/0001-44', type: 'CNPJ' },
  { name: 'SERVIÇO AUTÔNOMO DE ÁGUA E ESGOTO - (SAAE) - SÃO MATEUS', document: '27.998.368/0001-47', type: 'CNPJ' },
];

export function findDirectoryName(document: string, entries: DirectoryEntry[] = companyDirectory): string | undefined {
  const digits = document.replace(/\D/g, '');
  if (!digits) return undefined;
  return entries.find(entry => entry.document.replace(/\D/g, '') === digits)?.name;
}

export function formatDirectoryDocument(document: string, type: DirectoryDocumentType): string {
  const digits = document.replace(/\D/g, '').slice(0, type === 'CPF' ? 11 : 14);
  if (type === 'CPF') {
    return digits
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  }
  return digits
    .replace(/(\d{2})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1/$2')
    .replace(/(\d{4})(\d{1,2})$/, '$1-$2');
}

export function validateDirectoryCpf(document: string): boolean {
  const digits = document.replace(/\D/g, '');
  if (!/^(\d)\1{10}$/.test(digits) && digits.length === 11) {
    let sum = 0;
    for (let index = 0; index < 9; index += 1) sum += Number(digits[index]) * (10 - index);
    let check = (sum * 10) % 11;
    if (check === 10) check = 0;
    if (check !== Number(digits[9])) return false;

    sum = 0;
    for (let index = 0; index < 10; index += 1) sum += Number(digits[index]) * (11 - index);
    check = (sum * 10) % 11;
    if (check === 10) check = 0;
    return check === Number(digits[10]);
  }
  return false;
}

export function validateDirectoryCnpj(document: string): boolean {
  const digits = document.replace(/\D/g, '');
  if (digits.length !== 14 || /^(\d)\1{13}$/.test(digits)) return false;
  const calculateDigit = (base: string, weights: number[]) => {
    const sum = base.split('').reduce((total, digit, index) => total + Number(digit) * weights[index], 0);
    const remainder = sum % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };
  const firstWeights = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const secondWeights = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  if (calculateDigit(digits.slice(0, 12), firstWeights) !== Number(digits[12])) return false;
  return calculateDigit(digits.slice(0, 13), secondWeights) === Number(digits[13]);
}

export function filterDirectoryEntries(entries: DirectoryEntry[], query: string): DirectoryEntry[] {
  const normalizedQuery = query.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
  if (!normalizedQuery) return entries;
  const queryDigits = normalizedQuery.replace(/\D/g, '');

  return entries.filter(entry => {
    const searchableName = entry.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
    return searchableName.includes(normalizedQuery)
      || (queryDigits.length > 0 && entry.document.replace(/\D/g, '').includes(queryDigits));
  });
}
