'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowUp,
  Bell,
  BellOff,
  BellRing,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FileText,
  HelpCircle,
  Loader2,
  LogOut,
  MapPin,
  MessageSquarePlus,
  RotateCw,
  Search,
  Shield,
  Sparkles,
  Undo2,
  Wallet,
  X,
} from 'lucide-react';
import {
  AppliedFlag,
  VacancyDocumentType,
  VacancyFilter,
  VacancyStatus,
  VacancyTier,
  isAdminRole,
  isPendingStatus,
  type VacancyDocumentTypeValue,
  type VacancyFilterValue,
} from '@/domain/enums';
import {
  formatDateSpanishShort,
  getColombiaDateStr,
  isAppliedStatus,
  VACANCY_STATUSES,
} from '@/lib/normalize';
import { BrandLogo } from './BrandLogo';
import { VacancyCardSkeleton } from './Skeletons';
import { getTourStorageKey, VacancyTour } from './VacancyTour';

export interface DashboardUser {
  id: number;
  slug: string;
  fullName: string;
  shortName: string;
  email: string;
  profileTitle: string;
  role: string;
}

export interface VacancyDocItem {
  id: number;
  vacancyId: number;
  docType: VacancyDocumentTypeValue;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  tailoredHeadline: string;
  strategySummary: string;
  studyBeforeInterview: string;
}

export interface VacancyItem {
  id: number;
  tier: string;
  batchDate: string;
  company: string;
  title: string;
  city: string;
  salary: string;
  platform: string;
  datePosted: string;
  url: string;
  quickPitch: string;
  status: string;
  applied: string;
  appliedDate: string;
  feedback: string;
  processStatus: string;
  autoMarkedApplied: boolean;
  clickCount: number;
  documents?: VacancyDocItem[];
}

export interface SearchAuditEntry {
  platform?: string;
  portal?: string;
  name?: string;
  status?: string;
  approvedCount?: number;
  rawFound?: number;
  foundCount?: number;
  notes?: string;
}

export interface LatestRunItem {
  runDate: string;
  topCount: number;
  alternativesCount: number;
  exploredCount: number;
  portalsCheckedCount: number;
  searchAudit: SearchAuditEntry[];
  roadmap: Record<string, unknown>;
}

export interface CandidateStats {
  totalSent: number;
  pendiente: number;
  applied: number;
  entrevista: number;
  noAplico: number;
  other: number;
  adoptionRate: number;
}

type FilterKey = VacancyFilterValue;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}

const PAGE_SIZE = 20;

const FEEDBACK_CHIPS = [
  'Ya envié hoja de vida',
  'Pide inglés / más experiencia',
  'Salario muy bajo',
  'Enlace caído o expirado',
  'Me llamaron a entrevista',
];

function getStatusBadgeStyle(status: string, applied: string) {
  const s = status.toLowerCase();
  if (s.includes('oferta') || s.includes('contratad')) {
    return 'bg-[#15803d] text-white border-[#15803d]';
  }
  if (s.includes('entrevista')) {
    return 'bg-[#f8f0fc] text-[#7e22ce] border-[#ead3f8]';
  }
  if (isAppliedStatus(status, applied)) {
    return 'bg-[#eefbf1] text-[#15803d] border-[#ccefd5]';
  }
  if (s.includes('no aplic')) {
    return 'bg-[#f5f5f7] text-[#6e6e73] border-[#e5e5ea]';
  }
  if (
    s.includes('cerrada') ||
    s.includes('expirada') ||
    s.includes('inacción') ||
    s.includes('inaccion') ||
    s.includes('rechaz')
  ) {
    return 'bg-[#fff2f2] text-[#c81e1e] border-[#ffd5d5]';
  }
  return 'bg-[#fff8ec] text-[#b45309] border-[#fde6c4]';
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function VacancyDashboard({
  initialUser,
  initialVacancies,
  initialNextCursor,
  initialHasMore,
  initialFilteredTotal,
  initialFilter = 'all',
  initialMetrics,
  initialLatestRun,
}: {
  initialUser: DashboardUser;
  initialVacancies: VacancyItem[];
  initialNextCursor: string | null;
  initialHasMore: boolean;
  initialFilteredTotal: number;
  initialFilter?: FilterKey;
  initialMetrics: CandidateStats;
  initialLatestRun: LatestRunItem | null;
}) {
  const router = useRouter();
  const [vacancies, setVacancies] = useState<VacancyItem[]>(initialVacancies);
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor);
  const [hasMore, setHasMore] = useState<boolean>(initialHasMore);
  const [filteredTotal, setFilteredTotal] = useState<number>(initialFilteredTotal);
  const [metrics, setMetrics] = useState<CandidateStats>(initialMetrics);
  const [latestRun, setLatestRun] = useState<LatestRunItem | null>(initialLatestRun);

  const [filter, setFilter] = useState<FilterKey>(initialFilter);
  const [search, setSearch] = useState('');
  const [loadingList, setLoadingList] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const [tourOpen, setTourOpen] = useState(false);
  const [showCoverage, setShowCoverage] = useState(false);
  const [expandedFeedbackId, setExpandedFeedbackId] = useState<number | null>(null);
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<number, string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [toast, setToast] = useState<{
    id: number;
    message: string;
    undoVacancyId?: number;
  } | null>(null);

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIosHint, setIsIosHint] = useState(false);
  const [dismissInstall, setDismissInstall] = useState(false);

  const [pushSupported, setPushSupported] = useState(false);
  const [pushConfigured, setPushConfigured] = useState(false);
  const [pushPublicKey, setPushPublicKey] = useState('');
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushChecked, setPushChecked] = useState(false);
  const [dismissPushBanner, setDismissPushBanner] = useState(false);

  const didMountFilterRef = useRef(false);
  const activeFetchCtrlRef = useRef<AbortController | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const loadingMoreRef = useRef(false);

  // Silent auth refresh + lightweight metrics sync (preserves user scroll & pages)
  const silentAuthAndStatsSync = useCallback(async () => {
    try {
      await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
      const res = await fetch('/api/vacancies?limit=1&includeMeta=1', {
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        if (data.metrics) setMetrics(data.metrics);
        if (data.latestRun !== undefined) setLatestRun(data.latestRun);
      }
    } catch {
      // ignore background network errors
    }
  }, []);

  useEffect(() => {
    fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' }).catch(() => {});

    // Auto-start guided tour once per user if not previously completed
    let tourTimer: ReturnType<typeof setTimeout> | null = null;
    try {
      if (localStorage.getItem(getTourStorageKey(initialUser.slug)) !== '1') {
        tourTimer = setTimeout(() => setTourOpen(true), 450);
      }
    } catch {
      // ignore storage access issues
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        silentAuthAndStatsSync();
      }
    };
    const onScroll = () => {
      setShowBackToTop(window.scrollY > 520);
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('scroll', onScroll, { passive: true });
    const interval = setInterval(silentAuthAndStatsSync, 20 * 60 * 1000);

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    const ua = window.navigator.userAgent.toLowerCase();
    if (!isStandalone && /iphone|ipad|ipod/.test(ua)) {
      setIsIosHint(true);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    // Check Web Push capability & current subscription state
    (async () => {
      try {
        const canPush =
          'serviceWorker' in navigator &&
          'PushManager' in window &&
          'Notification' in window;
        setPushSupported(canPush);

        const cfgRes = await fetch('/api/push/subscribe', { credentials: 'include' });
        if (cfgRes.ok) {
          const cfg = await cfgRes.json();
          setPushConfigured(Boolean(cfg.configured));
          setPushPublicKey(String(cfg.publicKey || ''));
          if (canPush && cfg.configured && Notification.permission === 'granted') {
            const reg = await navigator.serviceWorker.ready;
            const existingSub = await reg.pushManager.getSubscription();
            if (existingSub) {
              setPushSubscribed(true);
              const endpoints: string[] = Array.isArray(cfg.endpoints) ? cfg.endpoints : [];
              if (!endpoints.includes(existingSub.endpoint)) {
                await fetch('/api/push/subscribe', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  credentials: 'include',
                  body: JSON.stringify(existingSub.toJSON()),
                }).catch(() => {});
              }
            }
          }
        }
      } catch {
        // ignore push detection errors
      } finally {
        setPushChecked(true);
      }
    })();

    return () => {
      if (tourTimer) clearTimeout(tourTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      clearInterval(interval);
    };
  }, [initialUser.slug, silentAuthAndStatsSync]);

  // Debounced server-side query whenever filter or search changes
  useEffect(() => {
    if (!didMountFilterRef.current) {
      didMountFilterRef.current = true;
      return;
    }

    const timer = setTimeout(async () => {
      activeFetchCtrlRef.current?.abort();
      const ctrl = new AbortController();
      activeFetchCtrlRef.current = ctrl;
      setLoadingList(true);
      setLoadMoreError(false);

      try {
        const sp = new URLSearchParams({
          limit: String(PAGE_SIZE),
          status: filter,
          includeMeta: '0',
        });
        if (search.trim()) {
          sp.set('q', search.trim());
        }
        const res = await fetch(`/api/vacancies?${sp.toString()}`, {
          credentials: 'include',
          signal: ctrl.signal,
        });
        if (res.ok) {
          const data = await res.json();
          setVacancies(data.vacancies || []);
          setNextCursor(data.nextCursor ?? null);
          setHasMore(Boolean(data.hasMore));
          setFilteredTotal(Number(data.filteredTotal ?? 0));
          if (data.metrics) setMetrics(data.metrics);
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          // ignore transient network errors
        }
      } finally {
        if (!ctrl.signal.aborted) {
          setLoadingList(false);
        }
      }
    }, search ? 280 : 0);

    return () => clearTimeout(timer);
  }, [filter, search]);

  const loadMore = useCallback(async () => {
    if (!hasMore || !nextCursor || loadingMoreRef.current || loadingList) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setLoadMoreError(false);
    try {
      const sp = new URLSearchParams({
        limit: String(PAGE_SIZE),
        cursor: nextCursor,
        status: filter,
        includeMeta: '0',
      });
      if (search.trim()) {
        sp.set('q', search.trim());
      }
      const res = await fetch(`/api/vacancies?${sp.toString()}`, {
        credentials: 'include',
      });
      if (!res.ok) {
        setLoadMoreError(true);
        return;
      }
      const data = await res.json();
      const incoming: VacancyItem[] = Array.isArray(data.vacancies) ? data.vacancies : [];
      setVacancies((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...incoming.filter((x) => !seen.has(x.id))];
      });
      setNextCursor(data.nextCursor ?? null);
      setHasMore(Boolean(data.hasMore));
      setFilteredTotal(Number(data.filteredTotal ?? 0));
      if (data.metrics) setMetrics(data.metrics);
    } catch {
      setLoadMoreError(true);
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [hasMore, nextCursor, loadingList, filter, search]);

  // Proactive Infinite Scroll prefetch 450px before bottom
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || loadMoreError) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: '450px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loadMoreError, loadMore]);

  function showToast(message: string, undoVacancyId?: number) {
    const id = Date.now();
    setToast({ id, message, undoVacancyId });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 6500);
  }

  function handleVacancyClick(v: VacancyItem) {
    const wasPending =
      !isAppliedStatus(v.status, v.applied) && isPendingStatus(v.status);
    const today = getColombiaDateStr();

    if (wasPending) {
      setVacancies((prev) =>
        prev.map((item) =>
          item.id === v.id
            ? {
                ...item,
                status: VacancyStatus.ProcesoIniciado,
                applied: AppliedFlag.Yes,
                appliedDate: item.appliedDate || today,
                processStatus: VacancyStatus.ProcesoIniciado,
                autoMarkedApplied: true,
                clickCount: item.clickCount + 1,
              }
            : item
        )
      );
      showToast(`Marcamos "${v.title}" como Proceso iniciado`, v.id);
    }

    fetch(`/api/vacancies/${v.id}/click`, {
      method: 'POST',
      credentials: 'include',
      keepalive: true,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.vacancy) {
          setVacancies((prev) =>
            prev.map((item) => (item.id === v.id ? data.vacancy : item))
          );
        }
        if (data?.metrics) setMetrics(data.metrics);
      })
      .catch(() => {});
  }

  async function patchVacancy(
    vacancyId: number,
    payload: { status?: string; feedback?: string; undoAutoApply?: boolean },
    toastMsg?: string
  ) {
    setSavingId(vacancyId);
    try {
      const res = await fetch(`/api/vacancies/${vacancyId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.vacancy) {
        setVacancies((prev) =>
          prev.map((item) => (item.id === vacancyId ? data.vacancy : item))
        );
        if (data.metrics) setMetrics(data.metrics);
        if (toastMsg) showToast(toastMsg);
      }
    } finally {
      setSavingId(null);
    }
  }

  async function handleCopyPitch(v: VacancyItem) {
    try {
      await navigator.clipboard.writeText(v.quickPitch);
      setCopiedId(v.id);
      setTimeout(() => setCopiedId((c) => (c === v.id ? null : c)), 2000);
    } catch {
      showToast('No se pudo copiar al portapapeles.');
    }
  }

  async function handleInstallPwa() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
        setDismissInstall(true);
      }
    }
  }

  async function handleEnablePush() {
    if (isIosHint) {
      showToast('En iPhone: toca Compartir ↑ → "Agregar a inicio" y ábrela desde ahí.');
      return;
    }
    if (!pushSupported || !pushConfigured || !pushPublicKey) {
      showToast('Tu navegador no admite notificaciones push o faltan claves VAPID.');
      return;
    }
    setPushBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        showToast('Permiso de notificaciones denegado en tu navegador.');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(pushPublicKey) as BufferSource,
        });
      }
      const saveRes = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(sub.toJSON()),
      });
      if (!saveRes.ok) {
        showToast('No se pudo guardar la suscripción de alertas.');
        return;
      }
      setPushSubscribed(true);
      setDismissPushBanner(true);
      await fetch('/api/push/test', { method: 'POST', credentials: 'include' }).catch(() => {});
      showToast('🔔 Alertas push activadas para nuevas vacantes y recordatorios.');
    } catch {
      showToast('Error activando notificaciones push.');
    } finally {
      setPushBusy(false);
    }
  }

  async function handleDisableOrTestPush() {
    if (!pushSubscribed) {
      await handleEnablePush();
      return;
    }
    setPushBusy(true);
    try {
      const res = await fetch('/api/push/test', {
        method: 'POST',
        credentials: 'include',
      });
      if (res.ok) {
        showToast('🔔 Notificación de prueba enviada a este dispositivo.');
      } else {
        showToast('Alertas activas en este dispositivo.');
      }
    } finally {
      setPushBusy(false);
    }
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    router.replace('/login');
  }

  function scrollToTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const progressPct =
    filteredTotal > 0 ? Math.min(100, Math.round((vacancies.length / filteredTotal) * 100)) : 100;

  return (
    <div className="min-h-screen bg-[#f5f5f7] pb-safe overflow-x-hidden apple-fade-in">
      {/* Apple Frosted Translucent Header */}
      <header className="sticky top-0 z-30 apple-glass border-b border-black/[0.08]">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 lg:px-8 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <BrandLogo size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold tracking-[-0.02em] text-[15.5px] sm:text-[17px] leading-tight text-[#111113]">
                  JobPulse
                </span>
                <span className="hidden sm:inline-block text-[11px] font-medium bg-[#f5f5f7] text-[#111113] border border-[#e5e5ea] px-2.5 py-0.5 rounded-full truncate">
                  {initialUser.shortName}
                </span>
              </div>
              <p className="sm:hidden text-[11px] font-medium text-[#0071e3] leading-tight truncate">
                {initialUser.shortName}
              </p>
              <p className="hidden sm:block text-[11.5px] text-[#86868b] truncate">
                {initialUser.profileTitle || initialUser.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAdminRole(initialUser.role) && (
              <Link
                href="/admin"
                className="flex items-center gap-1.5 bg-[#0071e3] hover:bg-[#0077ed] text-white text-[11.5px] sm:text-[12px] font-medium px-2.5 sm:px-3.5 h-8 sm:h-9 rounded-full whitespace-nowrap transition"
              >
                <Shield className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Mentor</span>
              </Link>
            )}
            <button
              type="button"
              disabled={pushBusy}
              onClick={handleDisableOrTestPush}
              title={
                pushSubscribed
                  ? 'Alertas push activas (toca para probar)'
                  : 'Activar notificaciones push'
              }
              aria-label="Notificaciones push"
              className={`w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-full border transition ${
                pushSubscribed
                  ? 'bg-[#eefbf1] border-[#ccefd5] text-[#15803d] hover:bg-[#dcfce7]'
                  : 'bg-[#f5f5f7] hover:bg-[#e8e8ed] border-[#e5e5ea] text-[#6e6e73] hover:text-[#1d1d1f]'
              }`}
            >
              {pushBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : pushSubscribed ? (
                <BellRing className="w-4 h-4" strokeWidth={1.75} />
              ) : typeof window !== 'undefined' &&
                'Notification' in window &&
                Notification.permission === 'denied' ? (
                <BellOff className="w-4 h-4 text-[#c81e1e]" strokeWidth={1.75} />
              ) : (
                <Bell className="w-4 h-4" strokeWidth={1.75} />
              )}
            </button>
            <button
              type="button"
              onClick={() => setTourOpen(true)}
              title="Ver guía rápida"
              aria-label="Ver guía rápida"
              className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-full bg-[#f5f5f7] hover:bg-[#e8e8ed] border border-[#e5e5ea] text-[#6e6e73] hover:text-[#1d1d1f] transition"
            >
              <HelpCircle className="w-4 h-4" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-full bg-[#f5f5f7] hover:bg-[#e8e8ed] border border-[#e5e5ea] text-[#6e6e73] hover:text-[#1d1d1f] transition"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 space-y-5">
        {/* Subtle Apple PWA Install Banner */}
        {!dismissInstall && (deferredPrompt || isIosHint) && (
          <div className="apple-card rounded-[18px] px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#eff6ff] border border-[#bfdbfe] flex items-center justify-center shrink-0">
                <Download className="w-4 h-4 text-[#0071e3]" strokeWidth={1.75} />
              </div>
              <div className="text-[13px] text-[#6e6e73] leading-snug">
                {deferredPrompt ? (
                  <span>
                    <strong className="text-[#1d1d1f] font-semibold">Instala JobPulse en tu celular</strong>{' '}
                    para entrar con un toque desde tu pantalla de inicio.
                  </span>
                ) : (
                  <span>
                    <strong className="text-[#1d1d1f] font-semibold">Instala JobPulse en iPhone:</strong> toca{' '}
                    <strong className="text-[#1d1d1f]">Compartir ↑</strong> y elige{' '}
                    <em>&ldquo;Agregar a inicio&rdquo;</em>.
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {deferredPrompt && (
                <button
                  type="button"
                  onClick={handleInstallPwa}
                  className="bg-[#0071e3] hover:bg-[#0077ed] text-white font-medium text-[12px] px-3.5 py-1.5 rounded-full transition"
                >
                  Instalar
                </button>
              )}
              <button
                type="button"
                onClick={() => setDismissInstall(true)}
                className="text-[#86868b] hover:text-[#1d1d1f] text-[13px] px-1.5 py-1"
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* Web Push Alerts Banner */}
        {pushChecked && !dismissPushBanner && !pushSubscribed && (pushSupported && pushConfigured || isIosHint) && (
          <div className="apple-card rounded-[18px] px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#fff8ec] border border-[#fde6c4] flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4 text-[#b45309]" strokeWidth={1.75} />
              </div>
              <div className="text-[13px] text-[#6e6e73] leading-snug">
                {isIosHint ? (
                  <span>
                    <strong className="text-[#1d1d1f] font-semibold">Alertas en iPhone:</strong>{' '}
                    agrega JobPulse a inicio (<strong>Compartir ↑ → Agregar a inicio</strong>) y ábrela desde ahí para activar notificaciones push.
                  </span>
                ) : (
                  <span>
                    <strong className="text-[#1d1d1f] font-semibold">Activa alertas en tiempo real</strong>{' '}
                    para enterarte apenas lleguen nuevas vacantes y recordatorios para aplicar.
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!isIosHint && (
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={handleEnablePush}
                  className="bg-[#0071e3] hover:bg-[#0077ed] text-white font-medium text-[12px] px-3.5 py-1.5 rounded-full transition disabled:opacity-60"
                >
                  {pushBusy ? 'Activando...' : 'Activar alertas'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setDismissPushBanner(true)}
                className="text-[#86868b] hover:text-[#1d1d1f] text-[13px] px-1.5 py-1"
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* Crisp Apple KPI Cards */}
        <section
          data-tour="kpis"
          className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3.5"
        >
          {[
            {
              key: VacancyFilter.Pendiente,
              label: 'Pendientes',
              val: metrics.pendiente,
              sub: 'por revisar',
              color: 'text-[#b45309]',
            },
            {
              key: VacancyFilter.Aplicadas,
              label: 'Aplicadas',
              val: metrics.applied,
              sub: 'en marcha',
              color: 'text-[#15803d]',
            },
            {
              key: VacancyFilter.Entrevista,
              label: 'Entrevistas',
              val: metrics.entrevista,
              sub: 'en curso',
              color: 'text-[#7e22ce]',
            },
            {
              key: 'all',
              label: 'Gestión',
              val: `${metrics.adoptionRate}%`,
              sub: `de ${metrics.totalSent} enviadas`,
              color: 'text-[#0071e3]',
            },
          ].map((kpi) => {
            const active = filter === kpi.key;
            return (
              <button
                key={kpi.key}
                type="button"
                onClick={() => setFilter(kpi.key as FilterKey)}
                className={`apple-card rounded-[18px] p-4 text-left transition ${
                  active ? 'ring-2 ring-[#0071e3] border-transparent' : 'hover:border-[#d2d2d7]'
                }`}
              >
                <div className="text-[11.5px] font-medium text-[#86868b] tracking-[-0.01em]">
                  {kpi.label}
                </div>
                <div
                  className={`text-[24px] sm:text-[26px] font-semibold tracking-[-0.024em] tabular-nums mt-0.5 leading-tight ${kpi.color}`}
                >
                  {kpi.val}
                </div>
                <div className="text-[11px] text-[#86868b] mt-0.5">{kpi.sub}</div>
              </button>
            );
          })}
        </section>

        {/* Collapsible Top 10 Coverage & Daily Advice */}
        {latestRun && (
          <section data-tour="coverage" className="apple-card rounded-[18px] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowCoverage((v) => !v)}
              className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between text-left hover:bg-[#fbfbfd] transition"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Sparkles className="w-4 h-4 text-[#0071e3] shrink-0" strokeWidth={1.75} />
                <span className="text-[13px] sm:text-[13.5px] font-medium text-[#1d1d1f] truncate">
                  Última búsqueda ({formatDateSpanishShort(latestRun.runDate)}) ·{' '}
                  <span className="text-[#6e6e73]">
                    {latestRun.portalsCheckedCount || latestRun.searchAudit?.length || 0} portales auditados
                  </span>
                </span>
              </div>
              {showCoverage ? (
                <ChevronUp className="w-4 h-4 text-[#86868b] shrink-0" strokeWidth={1.75} />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#86868b] shrink-0" strokeWidth={1.75} />
              )}
            </button>
            {showCoverage && (
              <div className="px-4 sm:px-5 pb-4 pt-2 border-t border-[#f0f0f5] space-y-3">
                {Array.isArray(latestRun.searchAudit) && latestRun.searchAudit.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {latestRun.searchAudit.map((p, idx) => {
                      const label = p.platform || p.portal || p.name || 'Portal';
                      const count =
                        typeof p.approvedCount === 'number'
                          ? p.approvedCount
                          : typeof p.foundCount === 'number'
                          ? p.foundCount
                          : p.rawFound;
                      const st = String(p.status || '').toLowerCase();
                      const dotColor =
                        st === 'blocked' || st === 'error'
                          ? 'bg-[#c81e1e]'
                          : st === 'login_required'
                          ? 'bg-[#b45309]'
                          : st === 'ok' || (typeof count === 'number' && count > 0)
                          ? 'bg-[#15803d]'
                          : 'bg-[#86868b]';

                      return (
                        <span
                          key={idx}
                          title={p.notes || p.status || ''}
                          className="inline-flex items-center gap-1.5 text-[11.5px] px-2.5 py-1 rounded-full bg-[#f5f5f7] border border-[#e5e5ea] text-[#1d1d1f]"
                        >
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />
                          <span className="font-medium">{label}</span>
                          {typeof count === 'number' && (
                            <span className="text-[#86868b] tabular-nums">({count})</span>
                          )}
                        </span>
                      );
                    })}
                  </div>
                )}
                {latestRun.roadmap && (() => {
                  const rm = latestRun.roadmap as {
                    tip?: string;
                    dailyTip?: string;
                    marketTrend?: string;
                    dailyTopic?: string;
                    cvInterviewTip?: string;
                  };
                  const trend = rm.marketTrend;
                  const advice = rm.tip || rm.dailyTip || rm.cvInterviewTip || rm.dailyTopic;
                  if (!trend && !advice) return null;
                  return (
                    <div className="rounded-[14px] bg-[#fbfbfd] border border-[#e5e5ea] p-3.5 text-[12.5px] text-[#6e6e73] leading-relaxed space-y-1.5">
                      {trend && (
                        <div>
                          <strong className="text-[#1d1d1f] font-semibold">
                            Tendencia del mercado:{' '}
                          </strong>
                          {trend}
                        </div>
                      )}
                      {advice && (
                        <div>
                          <strong className="text-[#1d1d1f] font-semibold">
                            Consejo del día:{' '}
                          </strong>
                          {advice}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </section>
        )}

        {/* Filter Chips & Server-Side Debounced Search */}
        <section data-tour="filters" className="space-y-3">
          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar -mx-1 px-1">
            {[
              { key: VacancyFilter.All, label: `Todas (${metrics.totalSent})` },
              { key: VacancyFilter.Pendiente, label: `Pendientes (${metrics.pendiente})` },
              { key: VacancyFilter.Aplicadas, label: `Aplicadas (${metrics.applied})` },
              { key: VacancyFilter.Entrevista, label: `Entrevistas (${metrics.entrevista})` },
              { key: VacancyFilter.NoAplico, label: `No aplicó (${metrics.noAplico})` },
              ...(metrics.other > 0
                ? [{ key: VacancyFilter.Other, label: `Cerradas / Otras (${metrics.other})` }]
                : []),
            ].map((tab) => {
              const active = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key as FilterKey)}
                  className={`px-4 h-9 rounded-full text-[12.5px] font-medium whitespace-nowrap transition border ${
                    active
                      ? 'bg-[#1d1d1f] text-white border-[#1d1d1f]'
                      : 'bg-white text-[#6e6e73] border-[#e5e5ea] hover:text-[#1d1d1f] hover:border-[#d2d2d7]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative">
            <Search
              className="w-4 h-4 text-[#86868b] absolute left-4 top-1/2 -translate-y-1/2"
              strokeWidth={1.75}
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar cargo, empresa, ciudad o nota..."
              className="w-full h-11 pl-10 pr-10 rounded-full bg-white border border-[#e5e5ea] text-[14px] text-[#1d1d1f] placeholder:text-[#86868b] transition focus:outline-none focus:border-[#0071e3] focus:ring-4 focus:ring-[#0071e3]/15"
            />
            {loadingList ? (
              <Loader2 className="w-4 h-4 text-[#0071e3] animate-spin absolute right-4 top-1/2 -translate-y-1/2" />
            ) : (
              search.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Limpiar búsqueda"
                  className="w-6 h-6 rounded-full bg-[#f5f5f7] hover:bg-[#e5e5ea] text-[#6e6e73] hover:text-[#1d1d1f] flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2 transition"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={2} />
                </button>
              )
            )}
          </div>
        </section>

        {/* Helper & Live Progress Bar */}
        <div className="space-y-2 px-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#6e6e73]">
            <div className="flex items-start sm:items-center gap-1.5">
              <CheckCircle2
                className="w-3.5 h-3.5 text-[#15803d] shrink-0 mt-0.5 sm:mt-0"
                strokeWidth={1.75}
              />
              <span>
                Al tocar{' '}
                <strong className="text-[#1d1d1f] font-medium">&ldquo;Postularme ahora&rdquo;</strong> se
                marcará automáticamente como aplicada con la fecha de hoy.
              </span>
            </div>
            <div className="flex items-center gap-2.5 shrink-0" aria-live="polite">
              <span className="text-[11.5px] text-[#86868b] tabular-nums">
                Mostrando {vacancies.length} de {filteredTotal}
              </span>
              {filteredTotal > 0 && (
                <div className="h-1 w-20 sm:w-24 rounded-full bg-[#e5e5ea] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0071e3] transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              )}
            </div>
          </div>

          {loadingList && vacancies.length > 0 && (
            <div className="h-[2px] w-full rounded-full overflow-hidden apple-shimmer" />
          )}
        </div>

        {/* Vacancy Cards + Apple Shimmer Skeletons */}
        {loadingList && vacancies.length === 0 ? (
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <VacancyCardSkeleton key={i} />
            ))}
          </section>
        ) : vacancies.length === 0 ? (
          <div className="apple-card rounded-[20px] p-10 text-center space-y-3">
            <p className="text-[#6e6e73] text-[14px]">
              No hay vacantes en este filtro todavía.
            </p>
            {(filter !== 'all' || search.trim() !== '') && (
              <button
                type="button"
                onClick={() => {
                  setFilter('all');
                  setSearch('');
                }}
                className="text-[13px] font-medium text-[#0071e3] hover:underline"
              >
                Ver todas las vacantes
              </button>
            )}
          </div>
        ) : (
          <>
            <section
              className={`grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 transition-opacity ${
                loadingList ? 'opacity-60' : 'opacity-100'
              }`}
            >
              {vacancies.map((v, cardIdx) => {
                const isFeedbackOpen = expandedFeedbackId === v.id;
                const draftText =
                  feedbackDrafts[v.id] !== undefined ? feedbackDrafts[v.id] : v.feedback;
                const isApplied = isAppliedStatus(v.status, v.applied);

                return (
                  <article
                    key={v.id}
                    className="apple-card rounded-[20px] p-5 sm:p-6 flex flex-col justify-between gap-4 min-w-0"
                  >
                    <div className="space-y-3 min-w-0">
                      {/* Badges */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span
                            className={`text-[11px] font-semibold uppercase tracking-[0.04em] px-2.5 py-0.5 rounded-full border ${
                              v.tier === VacancyTier.Top
                                ? 'bg-[#eff6ff] text-[#0071e3] border-[#bfdbfe]'
                                : 'bg-[#f5f5f7] text-[#6e6e73] border-[#e5e5ea]'
                            }`}
                          >
                            {v.tier === VacancyTier.Top ? '⭐ Top' : 'Alternativa'}
                          </span>
                          <span className="text-[11px] font-medium text-[#6e6e73] bg-[#f5f5f7] border border-[#e5e5ea] px-2.5 py-0.5 rounded-full">
                            {formatDateSpanishShort(v.batchDate)}
                          </span>
                          {v.platform && (
                            <span className="text-[11px] font-medium text-[#1d1d1f] bg-[#f5f5f7] border border-[#e5e5ea] px-2.5 py-0.5 rounded-full">
                              {v.platform}
                            </span>
                          )}
                        </div>

                        <span
                          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shrink-0 ${getStatusBadgeStyle(
                            v.status,
                            v.applied
                          )}`}
                        >
                          {v.status}
                        </span>
                      </div>

                      {/* Title & Company */}
                      <div className="min-w-0">
                        <h3 className="text-[18px] font-semibold tracking-[-0.02em] text-[#1d1d1f] leading-snug break-words">
                          {v.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] text-[#6e6e73] mt-1.5">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#1d1d1f]">
                            <Briefcase className="w-3.5 h-3.5 text-[#86868b] shrink-0" strokeWidth={1.75} />
                            <span>{v.company}</span>
                          </span>
                          {v.city && (
                            <span className="inline-flex items-center gap-1 text-[#6e6e73]">
                              <span className="text-[#d2d2d7]">·</span>
                              <MapPin className="w-3.5 h-3.5 text-[#86868b] shrink-0" strokeWidth={1.75} />
                              <span>{v.city}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Salary & Applied Metadata Pills */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {v.salary && (
                          <span className="inline-flex items-start gap-1.5 max-w-full text-[12px] font-semibold px-3 py-1 rounded-[14px] sm:rounded-full bg-[#eefbf1] text-[#15803d] border border-[#ccefd5] leading-snug">
                            <Wallet className="w-3.5 h-3.5 shrink-0 mt-0.5" strokeWidth={1.75} />
                            <span className="break-words">{v.salary}</span>
                          </span>
                        )}
                        {v.appliedDate && (
                          <span className="text-[11.5px] font-medium text-[#15803d] bg-[#eefbf1] border border-[#ccefd5] px-2.5 py-1 rounded-full">
                            Aplicada: {formatDateSpanishShort(v.appliedDate)}
                          </span>
                        )}
                        {v.autoMarkedApplied && (
                          <span className="text-[11px] font-medium text-[#0071e3] bg-[#eff6ff] border border-[#bfdbfe] px-2.5 py-1 rounded-full">
                            Auto-marcada al abrir
                          </span>
                        )}
                      </div>

                      {v.feedback && !isFeedbackOpen && (
                        <div className="rounded-[14px] bg-[#fbfbfd] border border-[#e5e5ea] px-3.5 py-2.5 text-[12.5px] text-[#6e6e73] leading-relaxed break-words">
                          <strong className="text-[#111113] font-medium">Tu nota: </strong>
                          {v.feedback}
                        </div>
                      )}

                      {v.documents && v.documents.length > 0 && (() => {
                        const order: Record<VacancyDocumentTypeValue, number> = {
                          [VacancyDocumentType.CvPdf]: 0,
                          [VacancyDocumentType.CoverLetterPdf]: 1,
                          [VacancyDocumentType.CvDocx]: 2,
                        };
                        const sortedDocs = [...v.documents].sort(
                          (a, b) => (order[a.docType] ?? 9) - (order[b.docType] ?? 9)
                        );
                        const interviewTip = sortedDocs.find(
                          (d) => d.studyBeforeInterview
                        )?.studyBeforeInterview;

                        return (
                          <div className="rounded-[14px] bg-[#fbfbfd] border border-[#e5e5ea] p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#111113]">
                                <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />
                                Kit ATS listo
                              </span>
                              <span className="text-[11px] text-[#86868b] tabular-nums">
                                {sortedDocs.length} doc{sortedDocs.length === 1 ? '' : 's'}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {sortedDocs.map((doc) => {
                                const isDocx = doc.docType === VacancyDocumentType.CvDocx;
                                const href = isDocx
                                  ? `/api/vacancies/${v.id}/documents/${doc.id}?download=1`
                                  : `/api/vacancies/${v.id}/documents/${doc.id}`;
                                const label =
                                  doc.docType === VacancyDocumentType.CvPdf
                                    ? 'CV (PDF)'
                                    : doc.docType === VacancyDocumentType.CoverLetterPdf
                                      ? 'Carta (PDF)'
                                      : 'CV (Word)';
                                return (
                                  <a
                                    key={doc.id}
                                    href={href}
                                    target={isDocx ? undefined : '_blank'}
                                    rel={isDocx ? undefined : 'noopener noreferrer'}
                                    download={isDocx ? doc.fileName : undefined}
                                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-white hover:bg-[#111113] hover:text-white hover:border-[#111113] border border-[#d2d2d7] text-[#111113] text-[11.5px] font-medium transition"
                                  >
                                    {isDocx ? (
                                      <Download className="w-3 h-3" strokeWidth={1.75} />
                                    ) : (
                                      <FileText className="w-3 h-3" strokeWidth={1.75} />
                                    )}
                                    <span>{label}</span>
                                  </a>
                                );
                              })}
                            </div>
                            {interviewTip && (
                              <p className="text-[11.5px] text-[#6e6e73] leading-snug">
                                <strong className="text-[#111113] font-medium">Tip entrevista: </strong>
                                {interviewTip}
                              </p>
                            )}
                          </div>
                        );
                      })()}
                    </div>

                    {/* Action Controls */}
                    <div className="space-y-2.5 pt-4 mt-1 border-t border-[#f0f0f5]">
                      <div
                        data-tour={cardIdx === 0 ? 'apply-cta' : undefined}
                        className="flex items-center gap-2"
                      >
                        <a
                          href={v.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => handleVacancyClick(v)}
                          className={`flex-1 h-11 flex items-center justify-center gap-2 font-medium text-[14px] tracking-[-0.01em] px-4 rounded-full transition ${
                            isApplied
                              ? 'bg-[#1d1d1f] hover:bg-[#333336] text-white'
                              : 'bg-[#0071e3] hover:bg-[#0077ed] text-white shadow-[0_1px_2px_rgba(0,113,227,0.22)]'
                          }`}
                        >
                          <span>{isApplied ? 'Abrir vacante de nuevo' : 'Postularme ahora'}</span>
                          <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.75} />
                        </a>

                        {v.quickPitch && (
                          <button
                            type="button"
                            onClick={() => handleCopyPitch(v)}
                            title="Copiar mensaje rápido"
                            className="shrink-0 h-11 flex items-center gap-1.5 px-3.5 rounded-full border border-[#e5e5ea] bg-[#fbfbfd] hover:bg-[#f5f5f7] text-[#1d1d1f] text-[12.5px] font-medium transition"
                          >
                            {copiedId === v.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-[#15803d]" strokeWidth={2} />
                                <span>Copiado</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 text-[#6e6e73]" strokeWidth={1.75} />
                                <span className="hidden sm:inline">Pitch</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      <div
                        data-tour={cardIdx === 0 ? 'status-feedback' : undefined}
                        className="flex flex-col sm:flex-row sm:items-center gap-2"
                      >
                        <div className="relative flex-1 min-w-0">
                          <select
                            value={v.status}
                            disabled={savingId === v.id}
                            onChange={(e) =>
                              patchVacancy(
                                v.id,
                                { status: e.target.value },
                                `Estado actualizado: ${e.target.value}`
                              )
                            }
                            aria-label="Cambiar estado de vacante"
                            className="appearance-none w-full h-10 pl-4 pr-9 rounded-full bg-[#f5f5f7] border border-[#e5e5ea] text-[13px] font-medium text-[#1d1d1f] transition focus:outline-none focus:bg-white focus:border-[#0071e3] focus:ring-4 focus:ring-[#0071e3]/15"
                          >
                            {VACANCY_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                            {!VACANCY_STATUSES.includes(
                              v.status as (typeof VACANCY_STATUSES)[number]
                            ) && <option value={v.status}>{v.status}</option>}
                          </select>
                          <ChevronDown
                            className="w-4 h-4 text-[#6e6e73] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
                            strokeWidth={1.75}
                          />
                        </div>

                        <div
                          className={`grid gap-2 sm:flex sm:items-center ${
                            isPendingStatus(v.status) ? 'grid-cols-2' : 'grid-cols-1'
                          }`}
                        >
                          {isPendingStatus(v.status) && (
                            <button
                              type="button"
                              disabled={savingId === v.id}
                              onClick={() =>
                                patchVacancy(
                                  v.id,
                                  { status: VacancyStatus.NoAplico },
                                  'Marcada como No aplicó'
                                )
                              }
                              className="h-10 text-[12.5px] font-medium px-3.5 rounded-full border border-[#e5e5ea] bg-white text-[#6e6e73] hover:text-[#1d1d1f] hover:bg-[#f5f5f7] transition whitespace-nowrap"
                            >
                              No apliqué
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedFeedbackId(isFeedbackOpen ? null : v.id)
                            }
                            className="h-10 inline-flex items-center justify-center gap-1.5 text-[12.5px] font-medium px-3.5 rounded-full border border-[#e5e5ea] bg-white text-[#1d1d1f] hover:bg-[#f5f5f7] transition whitespace-nowrap"
                          >
                            <MessageSquarePlus
                              className="w-3.5 h-3.5 text-[#6e6e73]"
                              strokeWidth={1.75}
                            />
                            <span>{v.feedback ? 'Editar nota' : 'Feedback'}</span>
                          </button>
                        </div>
                      </div>

                      {isFeedbackOpen && (
                        <div className="rounded-[16px] bg-[#fbfbfd] border border-[#e5e5ea] p-3.5 space-y-2.5">
                          <div className="flex flex-wrap gap-1.5">
                            {FEEDBACK_CHIPS.map((chip) => (
                              <button
                                key={chip}
                                type="button"
                                onClick={() =>
                                  setFeedbackDrafts((prev) => ({ ...prev, [v.id]: chip }))
                                }
                                className="text-[11.5px] bg-white border border-[#e5e5ea] hover:border-[#0071e3] px-3 py-1 rounded-full text-[#1d1d1f] transition"
                              >
                                {chip}
                              </button>
                            ))}
                          </div>
                          <textarea
                            rows={2}
                            value={draftText}
                            onChange={(e) =>
                              setFeedbackDrafts((prev) => ({
                                ...prev,
                                [v.id]: e.target.value,
                              }))
                            }
                            placeholder="¿Cómo te fue? Ej: Ya envié CV, me contactaron, pide inglés..."
                            className="w-full text-[13px] p-3 rounded-[12px] border border-[#d2d2d7] bg-white text-[#1d1d1f] placeholder:text-[#86868b] focus:outline-none focus:border-[#0071e3] focus:ring-4 focus:ring-[#0071e3]/15"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setExpandedFeedbackId(null)}
                              className="text-[12px] font-medium text-[#6e6e73] hover:text-[#1d1d1f] px-3 py-1.5"
                            >
                              Cerrar
                            </button>
                            <button
                              type="button"
                              disabled={savingId === v.id}
                              onClick={async () => {
                                await patchVacancy(
                                  v.id,
                                  { feedback: draftText },
                                  'Feedback guardado'
                                );
                                setExpandedFeedbackId(null);
                              }}
                              className="text-[12px] font-medium bg-[#0071e3] hover:bg-[#0077ed] text-white px-4 py-1.5 rounded-full transition"
                            >
                              Guardar nota
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}

              {/* Appended Shimmer Skeletons while loading next cursor page */}
              {loadingMore && (
                <>
                  <VacancyCardSkeleton />
                  <VacancyCardSkeleton />
                </>
              )}
            </section>

            {/* Infinite Scroll Sentinel / Error Recovery / End-of-Feed Pill */}
            <div ref={sentinelRef} className="pt-3 pb-4 flex flex-col items-center gap-2">
              {loadMoreError ? (
                <button
                  type="button"
                  onClick={loadMore}
                  className="inline-flex items-center gap-2 bg-[#fff2f2] hover:bg-[#ffe5e5] border border-[#ffd5d5] text-[#c81e1e] text-[13px] font-medium px-5 h-10 rounded-full transition"
                >
                  <RotateCw className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Sin conexión al cargar más · Reintentar</span>
                </button>
              ) : hasMore ? (
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="inline-flex items-center gap-2 bg-white hover:bg-[#fbfbfd] border border-[#e5e5ea] hover:border-[#d2d2d7] text-[#1d1d1f] text-[13px] font-medium px-6 h-10 rounded-full shadow-xs transition disabled:opacity-60"
                >
                  {loadingMore ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0071e3]" />
                      <span>Cargando más vacantes...</span>
                    </>
                  ) : (
                    <span>Cargar más vacantes ({filteredTotal - vacancies.length} restantes)</span>
                  )}
                </button>
              ) : (
                <div className="inline-flex items-center gap-2 bg-white border border-[#e5e5ea] text-[#6e6e73] text-[12px] font-medium px-4 py-2 rounded-full">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#15803d]" strokeWidth={1.75} />
                  <span>Todas las {filteredTotal} vacantes cargadas</span>
                  {vacancies.length > 8 && (
                    <>
                      <span className="text-[#d2d2d7]">·</span>
                      <button
                        type="button"
                        onClick={scrollToTop}
                        className="text-[#0071e3] hover:underline font-medium"
                      >
                        Volver arriba ↑
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </main>

      {/* Floating Frosted Apple Glass Back-to-Top Pill */}
      {showBackToTop && !tourOpen && (
        <button
          type="button"
          onClick={scrollToTop}
          aria-label="Volver arriba"
          className={`fixed right-4 sm:right-6 z-40 apple-glass border border-black/[0.08] shadow-md text-[#1d1d1f] text-[12.5px] font-medium px-3.5 h-10 rounded-full inline-flex items-center gap-1.5 transition-all hover:bg-white ${
            toast ? 'bottom-20' : 'bottom-5'
          }`}
        >
          <ArrowUp className="w-3.5 h-3.5 text-[#0071e3]" strokeWidth={2} />
          <span>Subir</span>
        </button>
      )}

      {/* Apple Dark-Glass Pill Toast */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md bg-[#1d1d1f]/92 backdrop-blur-xl text-white rounded-full shadow-lg border border-white/10 px-5 py-3 flex items-center justify-between gap-3">
          <span className="text-[13px] font-medium leading-snug truncate">{toast.message}</span>
          {toast.undoVacancyId && (
            <button
              type="button"
              onClick={() => {
                const vid = toast.undoVacancyId!;
                setToast(null);
                patchVacancy(
                  vid,
                  { status: VacancyStatus.Pendiente, undoAutoApply: true },
                  'Revertida a Pendiente'
                );
              }}
              className="shrink-0 inline-flex items-center gap-1 bg-white/15 hover:bg-white/25 text-white text-[12px] font-medium px-3 py-1 rounded-full transition"
            >
              <Undo2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Deshacer</span>
            </button>
          )}
        </div>
      )}

      {/* Interactive Onboarding Tour */}
      <VacancyTour
        userSlug={initialUser.slug}
        open={tourOpen}
        onClose={() => setTourOpen(false)}
      />
    </div>
  );
}
