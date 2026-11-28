import React, { useState } from 'react';
import {
  CheckCircle2,
  Play,
  RotateCcw,
  Save,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { SystemSettings } from '../lib/attendanceCore';
import type { ScenarioStepResult } from '../server/scenarioRunner';

interface SecurityTestsViewProps {
  settings: SystemSettings;
  onSettingsSaved: () => Promise<void>;
}

export const SecurityTestsView: React.FC<SecurityTestsViewProps> = ({
  settings,
  onSettingsSaved,
}) => {
  const [authDomain, setAuthDomain] = useState(settings.authDomain);
  const [staffDomain, setStaffDomain] = useState(settings.staffDomain);
  const [qrRefreshSeconds, setQrRefreshSeconds] = useState(settings.qrRefreshSeconds);
  const [threshold, setThreshold] = useState(settings.attendanceThresholdPercent);
  const [cbOpen, setCbOpen] = useState(settings.circuitBreakerSimOpen);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [runningTests, setRunningTests] = useState(false);
  const [testReport, setTestReport] = useState<{
    executedAt: string;
    allPassed: boolean;
    scenarios: ScenarioStepResult[];
  } | null>(null);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          authDomain: authDomain.trim(),
          staffDomain: staffDomain.trim(),
          qrRefreshSeconds: Number(qrRefreshSeconds),
          attendanceThresholdPercent: Number(threshold),
          circuitBreakerSimOpen: cbOpen,
        }),
      });
      if (res.ok) {
        await onSettingsSaved();
        setSavedMsg('Podešavanja sistema sačuvana i domenske e-mail adrese studenata su ažurirane.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRunScenarios = async () => {
    setRunningTests(true);
    try {
      const res = await fetch('/api/scenarios/run', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setTestReport(data);
      }
    } finally {
      setRunningTests(false);
    }
  };

  const handleResetDemo = async () => {
    const res = await fetch('/api/demo/reset', { method: 'POST' });
    if (res.ok) {
      await onSettingsSaved();
      setSavedMsg('Demo baza podataka resetovana na početne testne podatke.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Sigurnosni mehanizmi, testni scenariji i podešavanja
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Konfigurabilni institucionalni domen, parametri rotacije QR koda i ponovljivi automatizovani testovi otpornosti sistema.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleResetDemo()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Resetuj testne podatke
        </button>
      </div>

      {/* System Settings Card */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-xl border border-slate-200 bg-white p-6"
      >
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
          <ShieldCheck className="h-4 w-4 text-blue-900" />
          <h2 className="text-base font-semibold text-slate-900">
            Eksterna konfiguracija sistema (Spring Cloud Config)
          </h2>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="cfg-auth-domain" className="block text-xs font-medium text-slate-700">
              OIDC domen studenata
            </label>
            <input
              id="cfg-auth-domain"
              type="text"
              required
              value={authDomain}
              onChange={(e) => setAuthDomain(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Npr. student.etf.unibl.org ili student.mf.unibl.org
            </p>
          </div>

          <div>
            <label htmlFor="cfg-staff-domain" className="block text-xs font-medium text-slate-700">
              OIDC domen zaposlenih
            </label>
            <input
              id="cfg-staff-domain"
              type="text"
              required
              value={staffDomain}
              onChange={(e) => setStaffDomain(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="cfg-qr-interval" className="block text-xs font-medium text-slate-700">
              Interval rotacije QR koda (sekunde)
            </label>
            <input
              id="cfg-qr-interval"
              type="number"
              min={5}
              max={300}
              required
              value={qrRefreshSeconds}
              onChange={(e) => setQrRefreshSeconds(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="cfg-threshold" className="block text-xs font-medium text-slate-700">
              Prag prisustva za upozorenje (%)
            </label>
            <input
              id="cfg-threshold"
              type="number"
              min={10}
              max={100}
              required
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={cbOpen}
              onChange={(e) => setCbOpen(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-900"
            />
            <span>Simuliraj nedostupnost attendance-qr-service (Circuit Breaker OPEN / HTTP 503)</span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Čuvanje...' : 'Sačuvaj podešavanja'}
          </button>
        </div>

        {savedMsg && (
          <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            {savedMsg}
          </div>
        )}
      </form>

      {/* Automated Scenarios Verification */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Automatizovani testovi zloupotrebe i otpornosti sistema
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Izvršava svih 5 obaveznih scenarija nad aktivnim serverom i kriptografskim token engine-om.
            </p>
          </div>

          <button
            type="button"
            disabled={runningTests}
            onClick={() => void handleRunScenarios()}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" />
            {runningTests ? 'Izvršavanje testova...' : 'Pokreni sve automatizovane testove'}
          </button>
        </div>

        {!testReport ? (
          <div className="py-10 text-center text-xs text-slate-500">
            Kliknite „Pokreni sve automatizovane testove” za izvršavanje verifikacije isteklih tokena, duplikata, burst konkurentnosti, circuit breaker-a i mrežnih prekida.
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
              <span className="font-semibold text-slate-900">
                Ukupan rezultat:{' '}
                <span className={testReport.allPassed ? 'text-emerald-700' : 'text-red-700'}>
                  {testReport.allPassed ? 'SVIH 5 SCENARIJA USPJEŠNO PROŠLO' : 'DETEKTOVANA GREŠKA'}
                </span>
              </span>
              <span className="font-mono text-slate-500">
                Izvršeno: {new Date(testReport.executedAt).toLocaleTimeString('bs-BA')}
              </span>
            </div>

            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
              {testReport.scenarios.map((sc) => (
                <div key={sc.id} className="p-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2">
                      {sc.passed ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                      ) : (
                        <XCircle className="h-4 w-4 shrink-0 text-red-700" />
                      )}
                      <span className="text-sm font-semibold text-slate-900">{sc.title}</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-500">
                      <span>{sc.category}</span>
                      <span>·</span>
                      <span>{sc.durationMs} ms</span>
                      <span>·</span>
                      <span className={sc.passed ? 'font-semibold text-emerald-700' : 'font-semibold text-red-700'}>
                        {sc.passed ? 'PASS' : 'FAIL'}
                      </span>
                    </div>
                  </div>

                  <p className="mt-2 text-xs text-slate-600">
                    <strong className="font-medium text-slate-800">Očekivano:</strong> {sc.expected}
                  </p>
                  <p className="mt-1 text-xs font-mono text-slate-800">
                    <strong className="font-sans font-medium">Rezultat:</strong> {sc.observed}
                  </p>

                  <ul className="mt-2 space-y-1 border-t border-slate-100 pt-2 text-xs text-slate-600">
                    {sc.details.map((line, i) => (
                      <li key={i}>• {line}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
