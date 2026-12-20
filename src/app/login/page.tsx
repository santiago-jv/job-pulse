'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Activity, Eye, EyeOff, KeyRound, Mail } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.authenticated) {
          router.replace(data.user?.role === 'admin' ? '/admin' : '/');
        }
      })
      .catch(() => {});
  }, [router]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'No se pudo iniciar sesión.');
        return;
      }
      router.replace(data.user?.role === 'admin' ? '/admin' : '/');
      router.refresh();
    } catch {
      setError('Error de conexión. Intenta nuevamente.');
    } finally {
      setLoading(false);
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'No pudimos enviar el enlace.');
        return;
      }
      setInfoMsg(
        data.message ||
          'Si tu correo está registrado, revisa tu bandeja para crear o cambiar tu contraseña.'
      );
    } catch {
      setError('Error de conexión.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f5f5f7] flex flex-col items-center justify-center px-4 sm:px-6 py-10 overflow-x-hidden">
      <div className="w-full max-w-[420px] space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto w-12 h-12 rounded-[16px] bg-white border border-[#e5e5ea] shadow-xs flex items-center justify-center">
            <Activity className="w-6 h-6 text-[#0071e3]" strokeWidth={1.75} />
          </div>
          <h1 className="text-[28px] font-semibold tracking-[-0.024em] text-[#1d1d1f]">
            JobPulse
          </h1>
          <p className="text-[14px] text-[#6e6e73] tracking-[-0.01em]">
            Tu espacio personal de vacantes y postulaciones
          </p>
        </div>

        <div className="apple-card rounded-[24px] p-6 sm:p-7">
          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <h2 className="text-[19px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
                  Iniciar sesión
                </h2>
                <p className="text-[13.5px] text-[#6e6e73] mt-1">
                  Usa tu correo registrado. Tu sesión quedará guardada automáticamente.
                </p>
              </div>

              {error && (
                <div className="rounded-[14px] bg-[#fff2f2] border border-[#ffd5d5] text-[#c81e1e] text-[13px] px-3.5 py-2.5">
                  {error}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-[12px] font-medium text-[#6e6e73] px-0.5">
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-[#86868b] absolute left-3.5 top-1/2 -translate-y-1/2"
                    strokeWidth={1.75}
                  />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tucorreo@gmail.com"
                    className="w-full h-12 pl-10 pr-4 rounded-[12px] bg-[#fbfbfd] border border-[#d2d2d7] text-[15px] text-[#1d1d1f] placeholder:text-[#86868b] transition focus:outline-none focus:bg-white focus:border-[#0071e3] focus:ring-4 focus:ring-[#0071e3]/15"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[12px] font-medium text-[#6e6e73] px-0.5">
                  Contraseña
                </label>
                <div className="relative">
                  <KeyRound
                    className="w-4 h-4 text-[#86868b] absolute left-3.5 top-1/2 -translate-y-1/2"
                    strokeWidth={1.75}
                  />
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Tu contraseña"
                    className="w-full h-12 pl-10 pr-11 rounded-[12px] bg-[#fbfbfd] border border-[#d2d2d7] text-[15px] text-[#1d1d1f] placeholder:text-[#86868b] transition focus:outline-none focus:bg-white focus:border-[#0071e3] focus:ring-4 focus:ring-[#0071e3]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#86868b] hover:text-[#1d1d1f] p-1"
                    aria-label="Mostrar contraseña"
                  >
                    {showPass ? (
                      <EyeOff className="w-4 h-4" strokeWidth={1.75} />
                    ) : (
                      <Eye className="w-4 h-4" strokeWidth={1.75} />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 flex items-center justify-center bg-[#0071e3] hover:bg-[#0077ed] active:scale-[0.99] disabled:opacity-60 text-white font-medium rounded-full transition text-[15px] tracking-[-0.015em]"
              >
                {loading ? 'Entrando...' : 'Entrar a mis vacantes →'}
              </button>

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setInfoMsg('');
                    setMode('forgot');
                  }}
                  className="text-[13px] font-medium text-[#0071e3] hover:underline"
                >
                  ¿Olvidaste tu contraseña o no has activado tu cuenta?
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleForgot} className="space-y-4">
              <div>
                <h2 className="text-[19px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
                  Recibir enlace de acceso
                </h2>
                <p className="text-[13.5px] text-[#6e6e73] mt-1">
                  Te enviaremos un enlace personal para crear o cambiar tu contraseña y entrar al instante.
                </p>
              </div>

              {error && (
                <div className="rounded-[14px] bg-[#fff2f2] border border-[#ffd5d5] text-[#c81e1e] text-[13px] px-3.5 py-2.5">
                  {error}
                </div>
              )}
              {infoMsg && (
                <div className="rounded-[14px] bg-[#eefbf1] border border-[#ccefd5] text-[#15803d] text-[13px] px-3.5 py-2.5">
                  {infoMsg}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-[12px] font-medium text-[#6e6e73] px-0.5">
                  Tu correo registrado
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-[#86868b] absolute left-3.5 top-1/2 -translate-y-1/2"
                    strokeWidth={1.75}
                  />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tucorreo@gmail.com"
                    className="w-full h-12 pl-10 pr-4 rounded-[12px] bg-[#fbfbfd] border border-[#d2d2d7] text-[15px] text-[#1d1d1f] placeholder:text-[#86868b] transition focus:outline-none focus:bg-white focus:border-[#0071e3] focus:ring-4 focus:ring-[#0071e3]/15"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 flex items-center justify-center bg-[#0071e3] hover:bg-[#0077ed] active:scale-[0.99] disabled:opacity-60 text-white font-medium rounded-full transition text-[15px] tracking-[-0.015em]"
              >
                {loading ? 'Enviando enlace...' : 'Enviar enlace a mi correo →'}
              </button>

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setInfoMsg('');
                    setMode('login');
                  }}
                  className="text-[13px] font-medium text-[#6e6e73] hover:text-[#1d1d1f]"
                >
                  ‹ Volver a iniciar sesión
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
