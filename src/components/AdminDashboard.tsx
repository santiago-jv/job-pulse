'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowUp,
  Award,
  Bell,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  MousePointerClick,
  RefreshCw,
  RotateCw,
  Search,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { VacancyDocumentType, VacancyFilter } from '@/domain/enums';
import { formatDateSpanishShort } from '@/lib/normalize';
import { BrandLogo } from './BrandLogo';
import { AdminVacancyRowSkeleton } from './Skeletons';

interface CandidateOverview {
  slug: string;
  name: string;
  shortName: string;
  email: string;
  profileTitle: string;
  role: string;
  activated: boolean;
  lastSeenAt: string | null;
  totalSent: number;
  pendiente: number;
  applied: number;
  noAplico: number;
  entrevista: number;
  ofertas: number;
  descartadoInaccion: number;
  withFeedback: number;
  autoMarkedCount: number;
  clickThroughCount: number;
  adoptionRate: number;
  score: number;
  lastVacancyDate: string | null;
  pushDevicesCount?: number;
}

interface OverviewTotals {
  totalCandidates: number;
  activatedCandidates: number;
  totalSent: number;
  totalApplied: number;
  totalPendiente: number;
  totalEntrevista: number;
  totalAutoMarked: number;
  avgAdoptionRate: number;
}

interface CandidateDetail {
  candidate: {
    slug: string;
    fullName: string;
    shortName: string;
    email: string;
    profileTitle: string;
  };
  metrics: CandidateOverview;
  vacancies: Array<{
    id: number;
    tier: string;
    batchDate: string;
    company: string;
    title: string;
    platform: string;
    url: string;
    status: string;
    appliedDate: string;
    feedback: string;
    autoMarkedApplied: boolean;
    clickCount: number;
    documents?: Array<{
      id: number;
      docType: string;
      fileName: string;
    }>;
  }>;
  nextCursor: string | null;
  hasMore: boolean;
  filteredTotal: number;
  runs: Array<{
    runDate: string;
    topCount: number;
    alternativesCount: number;
    exploredCount: number;
    portalsCheckedCount: number;
    searchAudit: Array<{
      platform?: string;
      portal?: string;
      name?: string;
      status?: string;
      approvedCount?: number;
      rawFound?: number;
      foundCount?: number;
      notes?: string;
    }>;
  }>;
}

const ADMIN_PAGE_SIZE = 25;

export function AdminDashboard({
  initialTotals,
  initialCandidates,
}: {
  initialTotals: OverviewTotals;
  initialCandidates: CandidateOverview[];
}) {
  const router = useRouter();
  const inspectorRef = useRef<HTMLDivElement | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const inspectorSentinelRef = useRef<HTMLDivElement | null>(null);
  const fetchCtrlRef = useRef<AbortController | null>(null);
  const loadingMoreRef = useRef(false);

  const [totals, setTotals] = useState<OverviewTotals>(initialTotals);
  const [candidates, setCandidates] = useState<CandidateOverview[]>(initialCandidates);
  const [selectedSlug, setSelectedSlug] = useState<string>(
    initialCandidates[0]?.slug || ''
  );
  const [detail, setDetail] = useState<CandidateDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);
  const [inspectorScrolled, setInspectorScrolled] = useState(false);

  const [inspectorStatus, setInspectorStatus] = useState('all');
  const [inspectorSearch, setInspectorSearch] = useState('');

  const [linkStatus, setLinkStatus] = useState<string>('');
  const [copiedLinkSlug, setCopiedLinkSlug] = useState<string>('');
  const [sendingReminders, setSendingReminders] = useState(false);

  useEffect(() => {
    fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' }).catch(() => {});
  }, []);

  const loadCandidatePage = useCallback(
    async (slug: string, status: string, q: string) => {
      if (!slug) return;
      fetchCtrlRef.current?.abort();
      const ctrl = new AbortController();
      fetchCtrlRef.current = ctrl;
      setLoadingDetail(true);
      setLoadMoreError(false);

      try {
        const sp = new URLSearchParams({
          limit: String(ADMIN_PAGE_SIZE),
          status,
          includeMeta: '1',
        });
        if (q.trim()) sp.set('q', q.trim());

        const res = await fetch(`/api/admin/candidates/${slug}?${sp.toString()}`, {
          credentials: 'include',
          signal: ctrl.signal,
        });
        if (res.ok) {
          const data = await res.json();
          setDetail(data);
          if (listContainerRef.current) {
            listContainerRef.current.scrollTop = 0;
            setInspectorScrolled(false);
          }
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          // ignore
        }
      } finally {
        if (!ctrl.signal.aborted) {
          setLoadingDetail(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    setInspectorStatus('all');
    setInspectorSearch('');
    setLinkStatus('');
  }, [selectedSlug]);

  useEffect(() => {
    if (!selectedSlug) return;
    const t = setTimeout(
      () => {
        loadCandidatePage(selectedSlug, inspectorStatus, inspectorSearch);
      },
      inspectorSearch ? 280 : 0
    );
    return () => clearTimeout(t);
  }, [selectedSlug, inspectorStatus, inspectorSearch, loadCandidatePage]);

  const loadMoreCandidateVacancies = useCallback(async () => {
    if (
      !detail?.hasMore ||
      !detail?.nextCursor ||
      loadingMoreRef.current ||
      loadingDetail
    ) {
      return;
    }
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setLoadMoreError(false);
    try {
      const sp = new URLSearchParams({
        limit: String(ADMIN_PAGE_SIZE),
        cursor: detail.nextCursor,
        status: inspectorStatus,
        includeMeta: '0',
      });
      if (inspectorSearch.trim()) sp.set('q', inspectorSearch.trim());

      const res = await fetch(
        `/api/admin/candidates/${selectedSlug}?${sp.toString()}`,
        { credentials: 'include' }
      );
      if (!res.ok) {
        setLoadMoreError(true);
        return;
      }
      const data = await res.json();
      const incoming = Array.isArray(data.vacancies) ? data.vacancies : [];
      setDetail((prev) => {
        if (!prev) return prev;
        const seen = new Set(prev.vacancies.map((v) => v.id));
        return {
          ...prev,
          vacancies: [
            ...prev.vacancies,
            ...incoming.filter((v: { id: number }) => !seen.has(v.id)),
          ],
          nextCursor: data.nextCursor ?? null,
          hasMore: Boolean(data.hasMore),
          filteredTotal: Number(data.filteredTotal ?? prev.filteredTotal),
        };
      });
    } catch {
      setLoadMoreError(true);
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [detail?.hasMore, detail?.nextCursor, loadingDetail, inspectorStatus, inspectorSearch, selectedSlug]);

  // Container-scoped IntersectionObserver inside Inspector scroll box
  useEffect(() => {
    const rootNode = listContainerRef.current;
    const sentinel = inspectorSentinelRef.current;
    if (!rootNode || !sentinel || !detail?.hasMore || loadMoreError) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMoreCandidateVacancies();
        }
      },
      { root: rootNode, rootMargin: '180px 0px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [detail?.hasMore, loadMoreError, loadMoreCandidateVacancies]);

  function handleSelectCandidate(slug: string) {
    setSelectedSlug(slug);
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && inspectorRef.current) {
      setTimeout(() => {
        inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  }

  async function reloadOverview() {
    const res = await fetch('/api/admin/overview', { credentials: 'include' });
    if (res.ok) {
      const data = await res.json();
      setTotals(data.totals);
      setCandidates(data.candidates);
    }
    if (selectedSlug) {
      loadCandidatePage(selectedSlug, inspectorStatus, inspectorSearch);
    }
  }

  async function generateActivationLink(slug: string, sendEmail: boolean) {
    setLinkStatus(sendEmail ? 'Enviando correo con enlace...' : 'Generando enlace...');
    const res = await fetch(`/api/admin/candidates/${slug}/activation-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ sendEmail }),
    });
    const data = await res.json();
    if (!res.ok) {
      setLinkStatus(data.error || 'Error generando enlace');
      return;
    }

    try {
      await navigator.clipboard.writeText(data.activationUrl);
      setCopiedLinkSlug(slug);
      setTimeout(() => setCopiedLinkSlug(''), 3000);
    } catch {
      // ignore clipboard errors
    }

    setLinkStatus(
      sendEmail
        ? `✓ Enlace enviado a ${data.email} y copiado al portapapeles.`
        : `✓ Enlace generado y copiado al portapapeles (${data.email}).`
    );
  }

  async function sendManualReminders(slug?: string) {
    setSendingReminders(true);
    setLinkStatus(
      slug
        ? 'Enviando recordatorio al candidato...'
        : 'Enviando recordatorios a candidatos con vacantes pendientes...'
    );
    try {
      const res = await fetch('/api/admin/reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ slug, sendEmailFallback: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLinkStatus(data.error || 'Error enviando recordatorios');
        return;
      }
      setLinkStatus(
        `✓ Recordatorios procesados (${data.processedUsers} candidato(s)): ${data.totalPushSent} push enviado(s) y ${data.totalEmailFallbackSent} correo(s) respaldo.`
      );
    } finally {
      setSendingReminders(false);
    }
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    router.replace('/login');
  }

  const isSwitchingCandidate = Boolean(detail && detail.candidate.slug !== selectedSlug);
  const loadedCount = detail?.vacancies.length ?? 0;
  const filteredTotal = detail?.filteredTotal ?? 0;
  const inspectorPct =
    filteredTotal > 0 ? Math.min(100, Math.round((loadedCount / filteredTotal) * 100)) : 100;

  return (
    <div className="min-h-screen bg-[#f5f5f7] pb-14 overflow-x-hidden apple-fade-in">
      {/* Apple Frosted Translucent Header */}
      <header className="sticky top-0 z-30 apple-glass border-b border-black/[0.08]">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <BrandLogo size="sm" />
            <div className="min-w-0">
              <h1 className="font-semibold tracking-[-0.02em] text-[15px] sm:text-[16px] text-[#111113] leading-tight truncate">
                JobPulse<span className="hidden sm:inline"> · Mentor</span>
              </h1>
              <p className="sm:hidden text-[11px] font-medium text-[#6e6e73] leading-tight truncate">
                Mentor
              </p>
              <p className="hidden sm:block text-[11.5px] text-[#86868b] truncate">
                Métricas globales, adopción y enlaces de activación
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={sendingReminders}
              onClick={() => sendManualReminders()}
              className="w-8 h-8 sm:w-auto sm:h-9 sm:px-3.5 inline-flex items-center justify-center gap-1.5 text-[12px] font-medium bg-[#fff8ec] hover:bg-[#fef3c7] border border-[#fde6c4] text-[#b45309] rounded-full transition disabled:opacity-60"
              title="Enviar recordatorio Push (+ correo respaldo) a quienes tienen pendientes"
              aria-label="Recordar pendientes"
            >
              {sendingReminders ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Bell className="w-3.5 h-3.5" strokeWidth={1.75} />
              )}
              <span className="hidden sm:inline">Recordar pendientes</span>
            </button>
            <Link
              href="/"
              className="text-[12px] sm:text-[12.5px] font-medium bg-[#1d1d1f] hover:bg-[#333336] text-white px-3 sm:px-4 h-8 sm:h-9 flex items-center rounded-full whitespace-nowrap transition"
            >
              <span className="sm:hidden">Vacantes</span>
              <span className="hidden sm:inline">Mis Vacantes</span>
            </Link>
            <button
              type="button"
              onClick={reloadOverview}
              className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-full bg-[#f5f5f7] hover:bg-[#e8e8ed] border border-[#e5e5ea] text-[#6e6e73] hover:text-[#1d1d1f] transition"
              title="Actualizar métricas"
              aria-label="Actualizar métricas"
            >
              <RefreshCw className="w-4 h-4" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-full bg-[#f5f5f7] hover:bg-[#e8e8ed] border border-[#e5e5ea] text-[#6e6e73] hover:text-[#1d1d1f] transition"
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Global KPIs */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="apple-card rounded-[18px] p-4">
            <div className="flex items-center gap-1.5 text-[11.5px] text-[#86868b] font-medium">
              <Users className="w-3.5 h-3.5" strokeWidth={1.75} /> Candidatos
            </div>
            <div className="text-[24px] font-semibold tracking-[-0.024em] tabular-nums text-[#1d1d1f] mt-1">
              {totals.activatedCandidates}/{totals.totalCandidates}
            </div>
            <div className="text-[11px] text-[#86868b]">cuentas activadas</div>
          </div>

          <div className="apple-card rounded-[18px] p-4">
            <div className="text-[11.5px] text-[#86868b] font-medium">Vacantes enviadas</div>
            <div className="text-[24px] font-semibold tracking-[-0.024em] tabular-nums text-[#0071e3] mt-1">
              {totals.totalSent}
            </div>
            <div className="text-[11px] text-[#86868b]">histórico migrado</div>
          </div>

          <div className="apple-card rounded-[18px] p-4">
            <div className="text-[11.5px] text-[#86868b] font-medium">Aplicadas</div>
            <div className="text-[24px] font-semibold tracking-[-0.024em] tabular-nums text-[#15803d] mt-1">
              {totals.totalApplied}
            </div>
            <div className="text-[11px] text-[#86868b]">
              {totals.totalPendiente} pendientes (&le;14d)
            </div>
          </div>

          <div className="apple-card rounded-[18px] p-4">
            <div className="flex items-center gap-1 text-[11.5px] text-[#86868b] font-medium">
              <MousePointerClick className="w-3.5 h-3.5" strokeWidth={1.75} /> Auto-marcadas
            </div>
            <div className="text-[24px] font-semibold tracking-[-0.024em] tabular-nums text-[#0071e3] mt-1">
              {totals.totalAutoMarked}
            </div>
            <div className="text-[11px] text-[#86868b]">al tocar el link</div>
          </div>

          <div className="apple-card rounded-[18px] p-4">
            <div className="text-[11.5px] text-[#86868b] font-medium">Entrevistas</div>
            <div className="text-[24px] font-semibold tracking-[-0.024em] tabular-nums text-[#7e22ce] mt-1">
              {totals.totalEntrevista}
            </div>
            <div className="text-[11px] text-[#86868b]">en proceso</div>
          </div>

          <div className="apple-card rounded-[18px] p-4">
            <div className="flex items-center gap-1 text-[11.5px] text-[#86868b] font-medium">
              <Award className="w-3.5 h-3.5" strokeWidth={1.75} /> Adopción prom.
            </div>
            <div className="text-[24px] font-semibold tracking-[-0.024em] tabular-nums text-[#1d1d1f] mt-1">
              {totals.avgAdoptionRate}%
            </div>
            <div className="text-[11px] text-[#86868b]">gestión / enviadas</div>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Candidate Ranking List */}
          <section className="lg:col-span-5 space-y-2.5 min-w-0">
            <h2 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#86868b] px-1">
              Ranking de Candidatos ({candidates.length})
            </h2>
            <div className="space-y-2.5">
              {candidates.map((c, idx) => {
                const isSelected = c.slug === selectedSlug;
                return (
                  <button
                    key={c.slug}
                    type="button"
                    onClick={() => handleSelectCandidate(c.slug)}
                    className={`w-full text-left apple-card rounded-[20px] p-4 transition ${
                      isSelected
                        ? 'ring-2 ring-[#0071e3] border-transparent'
                        : 'hover:border-[#d2d2d7]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                              isSelected
                                ? 'bg-[#0071e3] text-white'
                                : 'bg-[#f5f5f7] text-[#6e6e73]'
                            }`}
                          >
                            #{idx + 1}
                          </span>
                          <span className="font-semibold tracking-[-0.015em] text-[14.5px] text-[#1d1d1f] truncate">
                            {c.name}
                          </span>
                        </div>
                        <p className="text-[12px] text-[#6e6e73] mt-0.5 truncate">
                          {c.profileTitle}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 text-[10.5px] font-medium px-2 py-0.5 rounded-full border ${
                            (c.pushDevicesCount ?? 0) > 0
                              ? 'bg-[#eff6ff] text-[#0071e3] border-[#bfdbfe]'
                              : 'bg-[#f5f5f7] text-[#86868b] border-[#e5e5ea]'
                          }`}
                          title="Dispositivos con notificaciones push activas"
                        >
                          <Bell className="w-2.5 h-2.5" strokeWidth={2} />
                          <span>{c.pushDevicesCount ?? 0}</span>
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shrink-0 ${
                            c.activated
                              ? 'bg-[#eefbf1] text-[#15803d] border-[#ccefd5]'
                              : 'bg-[#fff8ec] text-[#b45309] border-[#fde6c4]'
                          }`}
                        >
                          {c.activated ? 'Activada' : 'Sin clave'}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-2 mt-3 pt-3 border-t border-[#f0f0f5] text-[12px]">
                      <div>
                        <div className="text-[#86868b] text-[10.5px]">Enviadas</div>
                        <div className="font-semibold tabular-nums text-[#1d1d1f]">{c.totalSent}</div>
                      </div>
                      <div>
                        <div className="text-[#86868b] text-[10.5px]">Aplicadas</div>
                        <div className="font-semibold tabular-nums text-[#15803d]">{c.applied}</div>
                      </div>
                      <div>
                        <div className="text-[#86868b] text-[10.5px]">Adopción</div>
                        <div className="font-semibold tabular-nums text-[#0071e3]">{c.adoptionRate}%</div>
                      </div>
                      <div>
                        <div className="text-[#86868b] text-[10.5px]">Score</div>
                        <div className="font-semibold tabular-nums text-[#1d1d1f]">{c.score}</div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Candidate Inspector Card */}
          <section ref={inspectorRef} className="lg:col-span-7 min-w-0 scroll-mt-20">
            <div className="apple-card rounded-[22px] p-5 sm:p-6 space-y-5">
              {!detail && loadingDetail ? (
                <div className="space-y-4">
                  <div className="h-6 w-48 rounded-lg apple-shimmer" />
                  <div className="border border-[#e5e5ea] rounded-[16px] overflow-hidden divide-y divide-[#f0f0f5]">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <AdminVacancyRowSkeleton key={i} />
                    ))}
                  </div>
                </div>
              ) : !detail ? (
                <div className="py-12 text-center text-[13.5px] text-[#86868b]">
                  Selecciona un candidato para ver sus detalles.
                </div>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[#f0f0f5] pb-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-[19px] font-semibold tracking-[-0.02em] text-[#1d1d1f] break-words">
                          {detail.candidate.fullName}
                        </h3>
                        <UserCheck className="w-4 h-4 text-[#15803d] shrink-0" strokeWidth={1.75} />
                      </div>
                      <p className="text-[12.5px] text-[#6e6e73] mt-0.5 break-words">
                        {detail.candidate.email} · {detail.candidate.profileTitle}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => generateActivationLink(detail.candidate.slug, false)}
                        className="h-9 inline-flex items-center gap-1.5 text-[12px] font-medium bg-[#f5f5f7] hover:bg-[#e8e8ed] border border-[#e5e5ea] text-[#1d1d1f] px-3.5 rounded-full transition"
                      >
                        {copiedLinkSlug === detail.candidate.slug ? (
                          <Check className="w-3.5 h-3.5 text-[#15803d]" strokeWidth={2} />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-[#6e6e73]" strokeWidth={1.75} />
                        )}
                        <KeyRound className="w-3 h-3 text-[#6e6e73]" strokeWidth={1.75} />
                        <span>Copiar enlace</span>
                      </button>
                      <button
                        type="button"
                        disabled={sendingReminders}
                        onClick={() => sendManualReminders(detail.candidate.slug)}
                        className="h-9 inline-flex items-center gap-1.5 text-[12px] font-medium bg-[#fff8ec] hover:bg-[#fef3c7] border border-[#fde6c4] text-[#b45309] px-3.5 rounded-full transition disabled:opacity-60"
                      >
                        <Bell className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>Recordar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => generateActivationLink(detail.candidate.slug, true)}
                        className="h-9 inline-flex items-center gap-1.5 text-[12px] font-medium bg-[#0071e3] hover:bg-[#0077ed] text-white px-4 rounded-full transition"
                      >
                        <Mail className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>Enviar por correo</span>
                      </button>
                    </div>
                  </div>

                  {linkStatus && (
                    <div className="rounded-[14px] bg-[#eefbf1] border border-[#ccefd5] text-[#15803d] text-[12.5px] px-3.5 py-2.5">
                      {linkStatus}
                    </div>
                  )}

                  {detail.runs?.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868b]">
                        Auditoría de cobertura ({formatDateSpanishShort(detail.runs[0].runDate)})
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {(detail.runs[0].searchAudit || []).map((a, i) => {
                          const label = a.platform || a.portal || a.name || 'Portal';
                          const count =
                            typeof a.approvedCount === 'number'
                              ? a.approvedCount
                              : typeof a.foundCount === 'number'
                              ? a.foundCount
                              : (a.rawFound ?? 0);
                          const st = String(a.status || '').toLowerCase();
                          const dotColor =
                            st === 'blocked' || st === 'error'
                              ? 'bg-[#c81e1e]'
                              : st === 'login_required'
                              ? 'bg-[#b45309]'
                              : st === 'ok' || count > 0
                              ? 'bg-[#15803d]'
                              : 'bg-[#86868b]';

                          return (
                            <span
                              key={i}
                              title={a.notes || a.status || ''}
                              className="inline-flex items-center gap-1.5 text-[11.5px] bg-[#fbfbfd] border border-[#e5e5ea] text-[#1d1d1f] px-2.5 py-1 rounded-full"
                            >
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />
                              <span>{label}:</span>
                              <strong className="font-semibold tabular-nums">{count}</strong>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Paginated & Infinite-Scroll Inspector */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <h4 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868b]">
                          Vacantes ({loadedCount} de {filteredTotal})
                        </h4>
                        {filteredTotal > 0 && (
                          <div className="h-1 w-20 rounded-full bg-[#e5e5ea] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#0071e3] transition-all duration-300"
                              style={{ width: `${inspectorPct}%` }}
                            />
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {inspectorScrolled && (
                          <button
                            type="button"
                            onClick={() =>
                              listContainerRef.current?.scrollTo({
                                top: 0,
                                behavior: 'smooth',
                              })
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-medium bg-[#f5f5f7] hover:bg-[#e8e8ed] border border-[#e5e5ea] text-[#1d1d1f] px-2.5 py-1 rounded-full transition"
                          >
                            <ArrowUp className="w-3 h-3 text-[#0071e3]" strokeWidth={2} />
                            <span>Subir</span>
                          </button>
                        )}
                        {loadingDetail && (
                          <Loader2 className="w-3.5 h-3.5 text-[#0071e3] animate-spin" />
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { k: VacancyFilter.All, l: 'Todas' },
                        { k: VacancyFilter.Pendiente, l: 'Pendientes' },
                        { k: VacancyFilter.Aplicadas, l: 'Aplicadas' },
                        { k: VacancyFilter.Entrevista, l: 'Entrevistas' },
                        { k: VacancyFilter.NoAplico, l: 'No aplicó' },
                      ].map((f) => (
                        <button
                          key={f.k}
                          type="button"
                          onClick={() => setInspectorStatus(f.k)}
                          className={`px-3 py-1 rounded-full text-[11.5px] font-medium border transition ${
                            inspectorStatus === f.k
                              ? 'bg-[#1d1d1f] text-white border-[#1d1d1f]'
                              : 'bg-[#fbfbfd] text-[#6e6e73] border-[#e5e5ea] hover:text-[#1d1d1f]'
                          }`}
                        >
                          {f.l}
                        </button>
                      ))}
                    </div>

                    <div className="relative">
                      <Search
                        className="w-3.5 h-3.5 text-[#86868b] absolute left-3.5 top-1/2 -translate-y-1/2"
                        strokeWidth={1.75}
                      />
                      <input
                        type="search"
                        value={inspectorSearch}
                        onChange={(e) => setInspectorSearch(e.target.value)}
                        placeholder="Filtrar vacantes de este candidato..."
                        className="w-full h-9 pl-9 pr-9 rounded-full bg-[#fbfbfd] border border-[#e5e5ea] text-[12.5px] text-[#1d1d1f] placeholder:text-[#86868b] focus:outline-none focus:bg-white focus:border-[#0071e3] focus:ring-4 focus:ring-[#0071e3]/15"
                      />
                      {inspectorSearch.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setInspectorSearch('')}
                          aria-label="Limpiar búsqueda"
                          className="w-5 h-5 rounded-full bg-[#e5e5ea] hover:bg-[#d2d2d7] text-[#6e6e73] hover:text-[#1d1d1f] flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2 transition"
                        >
                          <X className="w-3 h-3" strokeWidth={2} />
                        </button>
                      )}
                    </div>

                    <div
                      ref={listContainerRef}
                      onScroll={(e) =>
                        setInspectorScrolled(e.currentTarget.scrollTop > 200)
                      }
                      className="max-h-[540px] overflow-y-auto overscroll-contain divide-y divide-[#f0f0f5] border border-[#e5e5ea] rounded-[16px] bg-[#fbfbfd]"
                    >
                      {loadingDetail && (isSwitchingCandidate || detail.vacancies.length === 0) ? (
                        Array.from({ length: 5 }).map((_, i) => (
                          <AdminVacancyRowSkeleton key={i} />
                        ))
                      ) : detail.vacancies.length === 0 ? (
                        <div className="p-6 text-center text-[12.5px] text-[#86868b]">
                          No hay vacantes con ese filtro.
                        </div>
                      ) : (
                        <>
                          {detail.vacancies.map((v) => (
                            <div
                              key={v.id}
                              className="p-3.5 flex items-start justify-between gap-3 bg-white"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="text-[11px] text-[#86868b] font-medium">
                                    {formatDateSpanishShort(v.batchDate)}
                                  </span>
                                  <span className="text-[13px] font-semibold text-[#1d1d1f] break-words">
                                    {v.title}
                                  </span>
                                </div>
                                <div className="text-[12px] text-[#6e6e73] mt-0.5 break-words">
                                  {v.company} {v.platform ? `· ${v.platform}` : ''}
                                </div>
                                {v.documents && v.documents.length > 0 && (
                                  <div className="flex flex-wrap gap-1 mt-1.5">
                                    {v.documents.map((d) => {
                                      const isDocx = d.docType === VacancyDocumentType.CvDocx;
                                      const label =
                                        d.docType === VacancyDocumentType.CvPdf
                                          ? 'CV'
                                          : d.docType === VacancyDocumentType.CoverLetterPdf
                                            ? 'Carta'
                                            : 'Word';
                                      return (
                                        <a
                                          key={d.id}
                                          href={`/api/vacancies/${v.id}/documents/${d.id}${isDocx ? '?download=1' : ''}`}
                                          target={isDocx ? undefined : '_blank'}
                                          rel={isDocx ? undefined : 'noopener noreferrer'}
                                          className="inline-flex items-center gap-1 text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-[#f5f5f7] hover:bg-[#111113] hover:text-white border border-[#e5e5ea] text-[#111113] transition"
                                        >
                                          <FileText className="w-2.5 h-2.5" strokeWidth={1.75} />
                                          {label}
                                        </a>
                                      );
                                    })}
                                  </div>
                                )}
                                {v.feedback && (
                                  <div className="text-[11.5px] text-[#0071e3] bg-[#eff6ff] border border-[#bfdbfe] rounded-[10px] px-2.5 py-1 mt-1.5 break-words">
                                    {v.feedback}
                                  </div>
                                )}
                              </div>
                              <div className="flex flex-col items-end gap-1 shrink-0">
                                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#f5f5f7] border border-[#e5e5ea] text-[#1d1d1f]">
                                  {v.status}
                                </span>
                                {v.url && (
                                  <a
                                    href={v.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[11.5px] font-medium text-[#0071e3] hover:underline inline-flex items-center gap-0.5"
                                  >
                                    Abrir <ExternalLink className="w-3 h-3" strokeWidth={1.75} />
                                  </a>
                                )}
                              </div>
                            </div>
                          ))}

                          {loadingMore && (
                            <>
                              <AdminVacancyRowSkeleton />
                              <AdminVacancyRowSkeleton />
                            </>
                          )}
                        </>
                      )}

                      {/* Container-scoped sentinel & status row */}
                      <div
                        ref={inspectorSentinelRef}
                        className="p-3 flex justify-center bg-[#fbfbfd]"
                      >
                        {loadMoreError ? (
                          <button
                            type="button"
                            onClick={loadMoreCandidateVacancies}
                            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#c81e1e] bg-[#fff2f2] border border-[#ffd5d5] px-4 py-1.5 rounded-full"
                          >
                            <RotateCw className="w-3 h-3" />
                            <span>Reintentar</span>
                          </button>
                        ) : detail.hasMore ? (
                          <button
                            type="button"
                            onClick={loadMoreCandidateVacancies}
                            disabled={loadingMore}
                            className="inline-flex items-center gap-2 bg-white hover:bg-[#f5f5f7] border border-[#e5e5ea] text-[#1d1d1f] text-[12px] font-medium px-4 h-8 rounded-full transition disabled:opacity-60"
                          >
                            {loadingMore ? (
                              <>
                                <Loader2 className="w-3 h-3 animate-spin text-[#0071e3]" />
                                <span>Cargando más...</span>
                              </>
                            ) : (
                              <span>
                                Cargar más ({filteredTotal - loadedCount} restantes)
                              </span>
                            )}
                          </button>
                        ) : detail.vacancies.length > 0 ? (
                          <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#86868b]">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#15803d]" strokeWidth={1.75} />
                            <span>Todas las {filteredTotal} vacantes cargadas</span>
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
