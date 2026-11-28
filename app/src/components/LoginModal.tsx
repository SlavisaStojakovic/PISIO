import React, { useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import type { AuthUser, SystemSettings } from '../lib/attendanceCore';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: SystemSettings;
  currentUser: AuthUser | null;
  onLoginSuccess: (user: AuthUser) => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  settings,
  onLoginSuccess,
}) => {
  const [email, setEmail] = useState(`marko.markovic@${settings.staffDomain}`);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const submitLogin = async (targetEmail: string) => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Neuspješna OIDC autentifikacija.');
        return;
      }
      onLoginSuccess(data.user);
      onClose();
    } catch {
      setError('Greška u komunikaciji sa OIDC provajderom.');
    } finally {
      setLoading(false);
    }
  };

  const quickAccounts = [
    {
      label: 'Nastavnik (Zaposleni)',
      email: `marko.markovic@${settings.staffDomain}`,
    },
    {
      label: 'Asistent (Zaposleni)',
      email: `ana.petrovic@${settings.staffDomain}`,
    },
    {
      label: 'Petar Čović (Student)',
      email: `petar.covic@${settings.authDomain}`,
    },
    {
      label: 'Milica Jovanović (Student)',
      email: `milica.jovanovic@${settings.authDomain}`,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="oidc-login-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-blue-800" />
            <h2 id="oidc-login-title" className="text-lg font-semibold text-slate-900">
              Institucionalna OAuth2 / OIDC prijava
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zatvori dijalog za prijavu"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-sm text-slate-600">
          Prijava je omogućena isključivo putem institucionalnog naloga. Studenti koriste pravilo{' '}
          <span className="font-mono text-xs text-slate-800">ime.prezime@{settings.authDomain}</span>.
        </p>

        <form
          className="mt-5 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submitLogin(email);
          }}
        >
          <div>
            <label htmlFor="oidc-email-input" className="block text-sm font-medium text-slate-700">
              Institucionalna e-mail adresa
            </label>
            <input
              id="oidc-email-input"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={`ime.prezime@${settings.authDomain}`}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50"
          >
            {loading ? 'Provjera OIDC tokena...' : 'Prijavi se putem OIDC'}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-200 pt-4">
          <div className="text-xs font-medium text-slate-500">Brzi prelaz na testni institucionalni nalog</div>
          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {quickAccounts.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  void submitLogin(acc.email);
                }}
                className="flex flex-col items-start rounded-lg border border-slate-200 px-3 py-2 text-left transition-colors hover:border-blue-300 hover:bg-slate-50"
              >
                <span className="text-xs font-medium text-slate-900">{acc.label}</span>
                <span className="mt-0.5 max-w-full truncate font-mono text-[11px] text-slate-500">
                  {acc.email}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
