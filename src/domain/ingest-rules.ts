import {
  AppliedFlag,
  VacancyStatus,
  VacancyTier,
  isActiveSearchAuditStatus,
  type VacancyTierValue,
} from './enums';

export interface RawVacancyInput {
  company?: string;
  title?: string;
  city?: string;
  salary?: string;
  platform?: string;
  datePosted?: string;
  url?: string;
  sourceUrl?: string;
  quickPitch?: string;
  type?: string;
  notes?: string;
}

export interface PreparedVacancyKey {
  item: RawVacancyInput;
  tier: VacancyTierValue;
  company: string;
  title: string;
  rawUrl: string;
  normUrl: string;
  normCT: string;
}

export interface PreparedVacancyInsert {
  tier: VacancyTierValue;
  batchDate: string;
  company: string;
  title: string;
  city: string;
  salary: string;
  platform: string;
  datePosted: string;
  url: string;
  normalizedUrl: string;
  normalizedCompanyTitle: string;
  sourceUrl: string;
  quickPitch: string;
  status: typeof VacancyStatus.Pendiente;
  applied: typeof AppliedFlag.No;
  appliedDate: string;
  feedback: string;
  processStatus: typeof VacancyStatus.Pendiente;
  autoMarkedApplied: false;
}

export interface NormalizerFns {
  normalizeUrl: (raw?: string | null) => string;
  normalizeCompanyTitle: (company?: string | null, title?: string | null) => string;
}

export function collectIngestCandidateKeys(params: {
  top3: RawVacancyInput[];
  alternatives: RawVacancyInput[];
  dateStr: string;
  normalizers: NormalizerFns;
}): {
  candidates: PreparedVacancyKey[];
  batchUrls: Set<string>;
  batchCompanyTitles: Set<string>;
} {
  const candidates: PreparedVacancyKey[] = [];
  const batchUrls = new Set<string>();
  const batchCompanyTitles = new Set<string>();

  const collect = (item: RawVacancyInput, tier: VacancyTierValue) => {
    const rawUrl = String(item.url || '').trim();
    const company = String(item.company || 'Empresa Confidencial').trim();
    const title = String(item.title || 'Vacante').trim();
    const normCT = params.normalizers.normalizeCompanyTitle(company, title);
    const normUrl =
      params.normalizers.normalizeUrl(rawUrl) || `no-url:${normCT}:${params.dateStr}`;
    batchUrls.add(normUrl);
    if (normCT && !normCT.endsWith('|||')) {
      batchCompanyTitles.add(normCT);
    }
    candidates.push({ item, tier, company, title, rawUrl, normUrl, normCT });
  };

  for (const item of params.top3) collect(item, VacancyTier.Top);
  for (const item of params.alternatives) collect(item, VacancyTier.Alternative);

  return { candidates, batchUrls, batchCompanyTitles };
}

export function deduplicateIngestCandidates(params: {
  candidates: PreparedVacancyKey[];
  dateStr: string;
  existingUrls: Iterable<string>;
  existingCompanyTitles: Iterable<string>;
}): {
  itemsToInsert: PreparedVacancyInsert[];
  skippedCount: number;
} {
  const seenUrls = new Set(params.existingUrls);
  const seenCTs = new Set(params.existingCompanyTitles);
  const itemsToInsert: PreparedVacancyInsert[] = [];

  for (const c of params.candidates) {
    if (
      seenUrls.has(c.normUrl) ||
      (c.normCT && !c.normCT.endsWith('|||') && seenCTs.has(c.normCT))
    ) {
      continue;
    }
    seenUrls.add(c.normUrl);
    seenCTs.add(c.normCT);

    itemsToInsert.push({
      tier: c.tier,
      batchDate: params.dateStr,
      company: c.company,
      title: c.title,
      city: String(c.item.city || '').trim(),
      salary: String(c.item.salary || 'A convenir').trim(),
      platform: String(c.item.platform || '').trim(),
      datePosted: String(c.item.datePosted || '').trim(),
      url: c.rawUrl,
      normalizedUrl: c.normUrl,
      normalizedCompanyTitle: c.normCT,
      sourceUrl: String(c.item.sourceUrl || '').trim(),
      quickPitch: String(c.item.quickPitch || '').trim(),
      status: VacancyStatus.Pendiente,
      applied: AppliedFlag.No,
      appliedDate: '',
      feedback: '',
      processStatus: VacancyStatus.Pendiente,
      autoMarkedApplied: false,
    });
  }

  return {
    itemsToInsert,
    skippedCount: params.candidates.length - itemsToInsert.length,
  };
}

export function countActiveSearchAuditPortals(searchAudit: unknown[]): number {
  return searchAudit.filter((entry) => {
    if (!entry || typeof entry !== 'object') return false;
    const status = String((entry as Record<string, unknown>).status || '');
    return isActiveSearchAuditStatus(status);
  }).length;
}
