'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  MousePointerClick,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';

interface TourStepDef {
  id: string;
  target: string | null;
  badge: string;
  title: string;
  description: string;
  icon: 'sparkles' | 'search' | 'click' | 'shield' | 'help';
}

const TOUR_STEPS: TourStepDef[] = [
  {
    id: 'kpis',
    target: 'kpis',
    badge: 'Panel rápido',
    title: 'Tu resumen en tiempo real',
    description:
      'Toca cualquiera de estas 4 tarjetas (Pendientes, Aplicadas, Entrevistas o Gestión) para filtrar tus vacantes al instante y seguir tu avance real.',
    icon: 'sparkles',
  },
  {
    id: 'filters',
    target: 'filters',
    badge: 'Búsqueda inteligente',
    title: 'Filtra y busca sin esfuerzo',
    description:
      'Cambia de estado o busca por cargo, empresa, ciudad o nota. Al bajar por la lista, las siguientes vacantes cargan automáticamente.',
    icon: 'search',
  },
  {
    id: 'apply-cta',
    target: 'apply-cta',
    badge: 'Automatización 1-clic',
    title: 'Postúlate en 1 toque',
    description:
      'Al tocar «Postularme ahora» abrimos la oferta y la marcamos automáticamente como Proceso iniciado con la fecha de hoy. Si solo estabas mirando, toca Deshacer en el aviso.',
    icon: 'click',
  },
  {
    id: 'status-feedback',
    target: 'status-feedback',
    badge: 'Feedback continuo',
    title: 'Actualiza estado y deja notas',
    description:
      'Cambia tu estado a Entrevista, Oferta o No aplicó, o guarda un comentario rápido. Tu feedback mejora la búsqueda de los próximos días.',
    icon: 'sparkles',
  },
  {
    id: 'coverage',
    target: 'coverage',
    badge: 'Transparencia Top 10',
    title: 'Cobertura diaria y consejo',
    description:
      'Despliega esta tarjeta para revisar qué portales de Colombia se auditaron hoy y leer la recomendación estratégica del día.',
    icon: 'help',
  },
  {
    id: 'session',
    target: null,
    badge: 'Siempre conectado',
    title: 'Tu sesión siempre activa',
    description:
      'Tu cuenta se mantiene abierta automáticamente. Agrega JobPulse a la pantalla de inicio de tu celular y vuelve a abrir esta guía cuando quieras desde el botón ? arriba.',
    icon: 'shield',
  },
];

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function getTourStorageKey(userSlug: string) {
  return `jobpulse_tour_v1_done_${userSlug || 'default'}`;
}

export function VacancyTour({
  userSlug,
  open,
  onClose,
}: {
  userSlug: string;
  open: boolean;
  onClose: () => void;
}) {
  const [activeSteps, setActiveSteps] = useState<TourStepDef[]>(TOUR_STEPS);
  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);
  const [viewport, setViewport] = useState({ w: 1024, h: 800 });

  // Filter out steps whose target DOM node isn't rendered right now
  useEffect(() => {
    if (!open) return;
    const available = TOUR_STEPS.filter(
      (s) => !s.target || document.querySelector(`[data-tour="${s.target}"]`) !== null
    );
    setActiveSteps(available.length > 0 ? available : [TOUR_STEPS[TOUR_STEPS.length - 1]]);
    setStepIdx(0);
  }, [open]);

  const currentStep = activeSteps[stepIdx] ?? activeSteps[0];

  const finishTour = useCallback(() => {
    try {
      localStorage.setItem(getTourStorageKey(userSlug), '1');
    } catch {
      // ignore storage quota errors
    }
    onClose();
  }, [userSlug, onClose]);

  const goNext = useCallback(() => {
    if (stepIdx >= activeSteps.length - 1) {
      finishTour();
    } else {
      setStepIdx((i) => i + 1);
    }
  }, [stepIdx, activeSteps.length, finishTour]);

  const goPrev = useCallback(() => {
    setStepIdx((i) => Math.max(0, i - 1));
  }, []);

  // Measure target rect & scroll gently into view when step changes
  useEffect(() => {
    if (!open || !currentStep) return;

    const updateMetrics = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      if (!currentStep.target) {
        setTargetRect(null);
        return;
      }
      const el = document.querySelector(`[data-tour="${currentStep.target}"]`);
      if (!el) {
        setTargetRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      const pad = 6;
      setTargetRect({
        top: Math.max(8, r.top - pad),
        left: Math.max(8, r.left - pad),
        width: Math.min(window.innerWidth - 16, r.width + pad * 2),
        height: r.height + pad * 2,
      });
    };

    if (currentStep.target) {
      const el = document.querySelector(`[data-tour="${currentStep.target}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }

    updateMetrics();
    const t1 = setTimeout(updateMetrics, 220);
    const t2 = setTimeout(updateMetrics, 480);

    window.addEventListener('scroll', updateMetrics, { passive: true });
    window.addEventListener('resize', updateMetrics, { passive: true });
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('scroll', updateMetrics);
      window.removeEventListener('resize', updateMetrics);
    };
  }, [open, currentStep]);

  // Keyboard support
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finishTour();
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, finishTour, goNext, goPrev]);

  const popoverStyle = useMemo<React.CSSProperties>(() => {
    if (!targetRect || viewport.w < 640) {
      return {};
    }
    const cardW = 360;
    const estH = 240;
    const clampedLeft = Math.max(
      16,
      Math.min(viewport.w - cardW - 16, targetRect.left + targetRect.width / 2 - cardW / 2)
    );
    const spaceBelow = viewport.h - (targetRect.top + targetRect.height);
    if (spaceBelow >= estH + 20) {
      return {
        position: 'fixed',
        top: targetRect.top + targetRect.height + 14,
        left: clampedLeft,
        width: cardW,
      };
    }
    const topAbove = Math.max(16, targetRect.top - estH - 14);
    return {
      position: 'fixed',
      top: topAbove,
      left: clampedLeft,
      width: cardW,
    };
  }, [targetRect, viewport]);

  if (!open || !currentStep) return null;

  const isMobile = viewport.w < 640;
  const isCentered = !targetRect && !isMobile;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Guía rápida de Mis Vacantes"
      className="fixed inset-0 z-50"
    >
      {/* Dimmed backdrop when no spotlight rect */}
      {!targetRect && (
        <div
          className="fixed inset-0 bg-[#0f172a]/45 backdrop-blur-[2px] transition-opacity"
          onClick={finishTour}
        />
      )}

      {/* Spotlight highlight frame with outer veil */}
      {targetRect && (
        <div
          aria-hidden="true"
          className="fixed rounded-[18px] pointer-events-none transition-all duration-300 ease-out ring-2 ring-[#0071e3]"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
            boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.45)',
          }}
        />
      )}

      {/* Click-outside scrim layer to allow easy dismissal */}
      {targetRect && (
        <div className="fixed inset-0" onClick={finishTour} aria-hidden="true" />
      )}

      {/* Apple Tour Sheet / Popover */}
      <div
        style={!isCentered && !isMobile ? popoverStyle : undefined}
        onClick={(e) => e.stopPropagation()}
        className={`z-10 bg-white border border-[#e5e5ea] shadow-2xl p-5 space-y-4 transition-all duration-200 ${
          isMobile
            ? 'fixed bottom-4 left-4 right-4 rounded-[24px]'
            : isCentered
            ? 'fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[380px] rounded-[24px]'
            : 'rounded-[22px]'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] px-2.5 py-0.5 rounded-full bg-[#eff6ff] text-[#0071e3] border border-[#bfdbfe]">
              {currentStep.icon === 'click' && (
                <MousePointerClick className="w-3 h-3" strokeWidth={1.75} />
              )}
              {currentStep.icon === 'search' && (
                <Search className="w-3 h-3" strokeWidth={1.75} />
              )}
              {currentStep.icon === 'shield' && (
                <ShieldCheck className="w-3 h-3" strokeWidth={1.75} />
              )}
              {currentStep.icon === 'help' && (
                <HelpCircle className="w-3 h-3" strokeWidth={1.75} />
              )}
              {currentStep.icon === 'sparkles' && (
                <Sparkles className="w-3 h-3" strokeWidth={1.75} />
              )}
              {currentStep.badge}
            </span>
            <span className="text-[11px] font-medium text-[#86868b]">
              {stepIdx + 1} de {activeSteps.length}
            </span>
          </div>

          <button
            type="button"
            onClick={finishTour}
            aria-label="Cerrar guía"
            className="w-7 h-7 rounded-full bg-[#f5f5f7] hover:bg-[#e8e8ed] flex items-center justify-center text-[#6e6e73] hover:text-[#1d1d1f] transition"
          >
            <X className="w-3.5 h-3.5" strokeWidth={2} />
          </button>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-[#1d1d1f] leading-snug">
            {currentStep.title}
          </h3>
          <p className="text-[13.5px] text-[#6e6e73] leading-relaxed">
            {currentStep.description}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          {/* Progress dots */}
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {activeSteps.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIdx ? 'w-5 bg-[#0071e3]' : 'w-1.5 bg-[#d2d2d7]'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {stepIdx > 0 ? (
              <button
                type="button"
                onClick={goPrev}
                className="h-9 px-3 rounded-full border border-[#e5e5ea] bg-[#fbfbfd] hover:bg-[#f5f5f7] text-[12.5px] font-medium text-[#1d1d1f] inline-flex items-center gap-1 transition"
              >
                <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Atrás</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={finishTour}
                className="h-9 px-3 rounded-full text-[12.5px] font-medium text-[#6e6e73] hover:text-[#1d1d1f] transition"
              >
                Omitir
              </button>
            )}

            <button
              type="button"
              onClick={goNext}
              className="h-9 px-4 rounded-full bg-[#0071e3] hover:bg-[#0077ed] text-white text-[12.5px] font-medium inline-flex items-center gap-1 transition"
            >
              <span>
                {stepIdx === activeSteps.length - 1 ? '¡Listo, empezar!' : 'Siguiente'}
              </span>
              {stepIdx < activeSteps.length - 1 && (
                <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
