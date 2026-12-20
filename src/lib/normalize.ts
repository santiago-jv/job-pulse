import {
  VACANCY_STATUSES,
  type AppliedFlagValue,
  type VacancyStatusField,
} from '@/domain/enums';
import {
  isAppliedVacancyStatus,
  mapStatusToAppliedFlagValue,
} from '@/domain/vacancy-rules';

export { VACANCY_STATUSES };
export type VacancyStatus = VacancyStatusField;

export const DAYS_INACTIVE_ARCHIVE = 14;

export function getColombiaDateStr(now = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

const SPANISH_MONTHS: Record<string, string> = {
  enero: '01',
  ene: '01',
  febrero: '02',
  feb: '02',
  marzo: '03',
  mar: '03',
  abril: '04',
  abr: '04',
  mayo: '05',
  may: '05',
  junio: '06',
  jun: '06',
  julio: '07',
  jul: '07',
  agosto: '08',
  ago: '08',
  septiembre: '09',
  setiembre: '09',
  sep: '09',
  octubre: '10',
  oct: '10',
  noviembre: '11',
  nov: '11',
  diciembre: '12',
  dic: '12',
};

const SHORT_MONTHS_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

export function normalizeDateToIso(raw?: string | null): string {
  const str = String(raw || '').trim();
  if (!str) return getColombiaDateStr();

  // Already YYYY-MM-DD (or starts with it)
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  // Spanish formats like "27 de noviembre de 2026" or "2 de diciembre de 2026 (Tarde)"
  const lower = str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const esMatch = lower.match(/(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})/);
  if (esMatch) {
    const day = esMatch[1].padStart(2, '0');
    const monthNum = SPANISH_MONTHS[esMatch[2]];
    const year = esMatch[3];
    if (monthNum) {
      return `${year}-${monthNum}-${day}`;
    }
  }

  // DD/MM/YYYY
  const dmyMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }

  return str;
}

export function formatDateSpanishShort(isoOrRaw?: string | null): string {
  const iso = normalizeDateToIso(isoOrRaw);
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(isoOrRaw || '').trim();

  const todayIso = getColombiaDateStr();
  if (iso === todayIso) return 'Hoy';

  const todayDate = new Date(`${todayIso}T12:00:00Z`);
  const itemDate = new Date(`${iso}T12:00:00Z`);
  const diffDays = Math.round((todayDate.getTime() - itemDate.getTime()) / (24 * 60 * 60 * 1000));
  if (diffDays === 1) return 'Ayer';

  const dayNum = Number(m[3]);
  const monthIdx = Number(m[2]) - 1;
  const monthLabel = SHORT_MONTHS_ES[monthIdx] || m[2];
  return `${dayNum} ${monthLabel} ${m[1]}`;
}

export function normalizeUrl(urlStr?: string | null): string {
  if (!urlStr) return '';
  const trimmed = String(urlStr).trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const trackingParams = [
      'utm_source',
      'utm_medium',
      'utm_campaign',
      'utm_term',
      'utm_content',
      'ref',
      'trk',
      'trackingId',
      'currentJobId',
      'eBP',
      'recommendedFlavor',
      'position',
      'pageNum',
      'refId',
    ];
    for (const p of trackingParams) {
      parsed.searchParams.delete(p);
    }
    const entries = Array.from(parsed.searchParams.entries()).sort((a, b) =>
      a[0].localeCompare(b[0])
    );
    const qs =
      entries.length > 0
        ? '?' + entries.map(([k, v]) => `${k}=${v}`).join('&')
        : '';
    return `${parsed.origin.toLowerCase()}${parsed.pathname.replace(/\/+$/, '')}${qs}`;
  } catch {
    return trimmed.toLowerCase().replace(/\/+$/, '');
  }
}

export function cleanCompany(c?: string | null): string {
  return String(c || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(
      /\b(s\.a\.s\.?|s\.a\.?|ltda\.?|inc\.?|llc\.?|corp\.?|gmbh|s\.l\.?|s\.a|sas|colombia|group)\b/g,
      ' '
    )
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanTitleTokens(t?: string | null): string[] {
  const stopWords = new Set([
    'de',
    'en',
    'para',
    'y',
    'con',
    'el',
    'la',
    'los',
    'las',
    'un',
    'una',
    'del',
    'al',
    'o',
    'and',
    'or',
    'the',
    'in',
    'for',
    'with',
    'at',
    'barranquilla',
    'santa',
    'marta',
    'soledad',
    'malambo',
    'cali',
    'bogota',
    'medellin',
    'colombia',
    'remoto',
    'remote',
    'hibrido',
    'presencial',
    'urgente',
    'importante',
    'empresa',
    'sector',
    'se',
    'requiere',
    'busca',
    'solicita',
  ]);
  const clean = String(t || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean
    .split(' ')
    .filter((w) => w.length > 1 && !stopWords.has(w));
}

export function normalizeCompanyTitle(
  company?: string | null,
  title?: string | null
): string {
  const cleanComp = cleanCompany(company);
  const titleWords = cleanTitleTokens(title).sort().join(' ');
  return `${cleanComp}|||${titleWords}`;
}

export function isAppliedStatus(status?: string | null, applied?: string | null): boolean {
  return isAppliedVacancyStatus(status, applied);
}

export function mapStatusToAppliedFlag(status: string): AppliedFlagValue {
  return mapStatusToAppliedFlagValue(status);
}
