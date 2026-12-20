'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Activity, CheckCircle2, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import {
  PasswordTokenPurpose,
  isAdminRole,
  type PasswordTokenPurposeValue,
} from '@/domain/enums';

interface TokenInfo {
  valid: boolean;
  purpose?: PasswordTokenPurposeValue;
  email?: string;
  fullName?: string;
  shortName?: string;
  profileTitle?: string;
  error?: string;
}

function ActivarInner() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get('token') || '';

  const [checking, setChecking] = useState(true);
  const [info, setInfo] = useState<TokenInfo | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) {
      setInfo({ valid: false, error: 'Enlace sin token de activación.' });
      setChecking(false);
      return;
    }

    fetch(`/api/auth/token-info?token=${encodeURIComponent(token)}`)
      .then((res) => res.json())
      .then((data) => setInfo(data))
      .catch(() => setInfo({ valid: false, error: 'No se pudo verificar el enlace.' }))
      .finally(() => setChecking(false));
  }, [token]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (password.length < 6) {
      setError('Tu contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (password !== confirm) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/set-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'No se pudo guardar la contraseña.');
        return;
      }

      router.replace(isAdminRole(data.user?.role) ? '/admin' : '/');
      router.refresh();
    } catch {
      setError('Error de red. Intenta nuevamente.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f5f5f7] flex flex-col items-center justify-center px-4 sm:px-6 py-10 overflow-x-hidden">
      <div className="w-full max-w-[430px] space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto w-12 h-12 rounded-[16px] bg-white border border-[#e5e5ea] shadow-xs flex items-center justify-center">
            <Activity className="w-6 h-6 text-[#0071e3]" strokeWidth={1.75} />
          </div>
          <h1 className="text-[28px] font-semibold tracking-[-0.024em] text-[#1d1d1f]">
            JobPulse
          </h1>
          <p className="text-[14px] text-[#6e6e73] tracking-[-0.01em]">
            Activación de cuenta personal
          </p>
        </div>

        <div className="apple-card rounded-[24px] p-6 sm:p-7">
          {checking ? (
            <div className="py-10 text-center text-[#6e6e73] text-[14px]">
              Verificando tu enlace personal...
            </div>
          ) : !info?.valid ? (
            <div className="space-y-4 text-center py-2">
              <div className="rounded-[14px] bg-[#fff8ec] border border-[#fde6c4] text-[#b45309] text-[13.5px] px-4 py-3">
                {info?.error || 'Este enlace ya fue usado o expiró.'}
              </div>
              <p className="text-[13.5px] text-[#6e6e73]">
                Si ya creaste tu contraseña o necesitas un enlace nuevo, puedes entrar o solicitar otro en el inicio de sesión.
              </p>
              <Link
                href="/login"
                className="inline-block w-full bg-[#0071e3] hover:bg-[#0077ed] text-white font-medium py-3.5 rounded-full text-center text-[15px] transition"
              >
                Ir a iniciar sesión →
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="rounded-[16px] bg-[#fbfbfd] border border-[#e5e5ea] p-4">
                <div className="flex items-center gap-2 text-[#1d1d1f] font-semibold text-[16px] tracking-[-0.015em]">
                  <CheckCircle2 className="w-5 h-5 text-[#15803d] shrink-0" strokeWidth={1.75} />
                  <span>
                    {info.purpose === PasswordTokenPurpose.Reset
                      ? `Hola ${info.shortName}, elige tu nueva clave`
                      : `¡Hola ${info.shortName}! Tu cuenta está lista`}
                  </span>
                </div>
                <p className="text-[13px] text-[#6e6e73] mt-1.5">
                  Correo vinculado: <strong className="text-[#1d1d1f] font-medium">{info.email}</strong>
                </p>
                {info.profileTitle && (
                  <p className="text-[12.5px] text-[#0071e3] font-medium mt-0.5">
                    {info.profileTitle}
                  </p>
                )}
              </div>

              {error && (
                <div className="rounded-[14px] bg-[#fff2f2] border border-[#ffd5d5] text-[#c81e1e] text-[13px] px-3.5 py-2.5">
                  {error}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-[12px] font-medium text-[#6e6e73] px-0.5">
                  Crea tu contraseña (mín. 6 caracteres)
                </label>
                <div className="relative">
                  <KeyRound
                    className="w-4 h-4 text-[#86868b] absolute left-3.5 top-1/2 -translate-y-1/2"
                    strokeWidth={1.75}
                  />
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Escribe tu contraseña"
                    className="w-full h-12 pl-10 pr-11 rounded-[12px] bg-[#fbfbfd] border border-[#d2d2d7] text-[15px] text-[#1d1d1f] placeholder:text-[#86868b] transition focus:outline-none focus:bg-white focus:border-[#0071e3] focus:ring-4 focus:ring-[#0071e3]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#86868b] hover:text-[#1d1d1f] p-1"
                  >
                    {showPass ? (
                      <EyeOff className="w-4 h-4" strokeWidth={1.75} />
                    ) : (
                      <Eye className="w-4 h-4" strokeWidth={1.75} />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[12px] font-medium text-[#6e6e73] px-0.5">
                  Confirma tu contraseña
                </label>
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Vuelve a escribirla"
                  className="w-full h-12 px-3.5 rounded-[12px] bg-[#fbfbfd] border border-[#d2d2d7] text-[15px] text-[#1d1d1f] placeholder:text-[#86868b] transition focus:outline-none focus:bg-white focus:border-[#0071e3] focus:ring-4 focus:ring-[#0071e3]/15"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-12 flex items-center justify-center bg-[#0071e3] hover:bg-[#0077ed] active:scale-[0.99] disabled:opacity-60 text-white font-medium rounded-full transition text-[15px] tracking-[-0.015em]"
              >
                {submitting ? 'Activando e iniciando sesión...' : 'Guardar contraseña y entrar →'}
              </button>

              <div className="flex items-start gap-2 text-[12px] text-[#6e6e73] pt-1">
                <ShieldCheck className="w-4 h-4 text-[#15803d] shrink-0 mt-0.5" strokeWidth={1.75} />
                <span>
                  Entrarás automáticamente y tu sesión permanecerá activa sin pedirte contraseña a cada rato.
                </span>
              </div>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}

export default function ActivarPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f5f5f7] text-[#6e6e73] text-sm">
          Cargando...
        </div>
      }
    >
      <ActivarInner />
    </Suspense>
  );
}
