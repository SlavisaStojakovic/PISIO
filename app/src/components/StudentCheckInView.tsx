import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  QrCode,
  RefreshCw,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import type {
  AttendanceRecord,
  AttendanceSession,
  AuthUser,
  Course,
  SystemSettings,
} from '../lib/attendanceCore';

interface StudentCheckInViewProps {
  currentUser: AuthUser;
  courses: Course[];
  sessions: AttendanceSession[];
  records: AttendanceRecord[];
  settings: SystemSettings;
  prefilledToken?: string;
  onCheckInSuccess: () => Promise<void>;
  onSwitchUserEmail: (email: string) => Promise<void>;
}

export const StudentCheckInView: React.FC<StudentCheckInViewProps> = ({
  currentUser,
  courses,
  sessions,
  records,
  settings,
  prefilledToken,
  onCheckInSuccess,
  onSwitchUserEmail,
}) => {
  const [tokenInput, setTokenInput] = useState(prefilledToken || '');
  const [studentEmail, setStudentEmail] = useState(
    currentUser.role === 'STUDENT'
      ? currentUser.email
      : `petar.covic@${settings.authDomain}`
  );
  const [simulateNetworkDrop, setSimulateNetworkDrop] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    ok: boolean;
    code?: string;
    message: string;
    details?: string[];
  } | null>(null);

  useEffect(() => {
    if (prefilledToken) {
      setTokenInput(prefilledToken);
    }
  }, [prefilledToken]);

  useEffect(() => {
    if (currentUser.role === 'STUDENT') {
      setStudentEmail(currentUser.email);
    }
  }, [currentUser]);

  const activeSessions = useMemo(
    () => sessions.filter((s) => s.status === 'AKTIVNA'),
    [sessions]
  );

  const allStudents = useMemo(() => {
    const map = new Map<string, { name: string; email: string; indexNumber: string }>();
    for (const c of courses) {
      for (const s of c.students) {
        if (!map.has(s.email)) {
          map.set(s.email, {
            name: `${s.firstName} ${s.lastName}`,
            email: s.email,
            indexNumber: s.indexNumber,
          });
        }
      }
    }
    return Array.from(map.values());
  }, [courses]);

  const studentHistory = useMemo(
    () => records.filter((r) => r.studentEmail.toLowerCase() === studentEmail.toLowerCase()),
    [records, studentEmail]
  );

  const loadLiveTokenFromActiveSession = async (sessionId: string) => {
    setResult(null);
    try {
      const res = await fetch(`/api/sessions/${sessionId}/qr`);
      const data = await res.json();
      if (!res.ok) {
        setResult({ ok: false, code: data.error, message: data.message });
        return;
      }
      setTokenInput(data.token);
    } catch {
      setResult({ ok: false, message: 'Greška pri dohvatanju QR tokena sa servera.' });
    }
  };

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);
    setSubmitting(true);
    const idempotencyKey = `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    try {
      const res = await fetch('/api/attendance/checkin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          token: tokenInput.trim(),
          studentEmail: studentEmail.trim(),
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setResult({
          ok: false,
          code: data.code,
          message: data.error || 'Prijava prisustva nije uspjela.',
        });
        return;
      }

      if (simulateNetworkDrop) {
        // Simulate client dropping response & automatically retrying with identical Idempotency-Key
        const retryRes = await fetch('/api/attendance/checkin', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify({
            token: tokenInput.trim(),
            studentEmail: studentEmail.trim(),
          }),
        });
        const retryData = await retryRes.json();
        setResult({
          ok: retryRes.ok,
          code: retryData.code,
          message: retryData.message,
          details: [
            `1. pokušaj: upisan na serveru, ali simulirani prekid mreže prekinuo prijem potvrde.`,
            `2. pokušaj (Idempotency-Key: ${idempotencyKey}): vraćen HTTP ${retryRes.status} (${retryData.code}) bez dupliranja unosa.`,
          ],
        });
      } else {
        setResult({
          ok: true,
          code: data.code,
          message: data.message,
        });
      }

      await onCheckInSuccess();
    } catch {
      setResult({
        ok: false,
        message: 'Mrežna veza je prekinuta tokom prijave.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Studentska QR prijava prisustva
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Student potvrđuje prisustvo skeniranjem aktivnog rotirajućeg QR koda. Server provjerava OIDC domen, pripadnost predmetu, potpis i jednokratnost prijave.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Check-in Form */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <form onSubmit={handleCheckIn} className="space-y-4">
            <div>
              <label htmlFor="checkin-student-select" className="block text-xs font-medium text-slate-700">
                Prijavljeni student (OIDC nalog)
              </label>
              <div className="mt-1 flex flex-col gap-2 sm:flex-row">
                <select
                  id="checkin-student-select"
                  value={studentEmail}
                  onChange={(e) => {
                    setStudentEmail(e.target.value);
                    void onSwitchUserEmail(e.target.value);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {allStudents.map((s) => (
                    <option key={s.email} value={s.email}>
                      {s.name} ({s.indexNumber}) · {s.email}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="qr-token-input" className="block text-xs font-medium text-slate-700">
                  Skenirani QR token
                </label>
                {activeSessions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void loadLiveTokenFromActiveSession(activeSessions[0].id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-900 hover:underline"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Skeniraj aktivni QR kod sesije
                  </button>
                )}
              </div>
              <textarea
                id="qr-token-input"
                rows={3}
                required
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="QR1.eyJ2IjoxLCJzaWQiOiJzZXMtZHMtbGl2ZSI..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs text-slate-700">
                <WifiOff className="h-4 w-4 text-slate-500" />
                <span>Simuliraj prekid mreže nakon slanja (test Idempotency-Key oporavka)</span>
              </div>
              <input
                type="checkbox"
                aria-label="Simuliraj prekid mreže"
                checked={simulateNetworkDrop}
                onChange={(e) => setSimulateNetworkDrop(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-900"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50"
            >
              <QrCode className="h-4 w-4" />
              {submitting ? 'Validacija tokena...' : 'Evidentiraj prisustvo'}
            </button>
          </form>

          {result && (
            <div
              className={`mt-5 rounded-lg border p-4 text-sm ${
                result.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {result.ok ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                ) : (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                )}
                <div>
                  <div className="font-semibold">
                    {result.ok ? 'Prisustvo potvrđeno' : 'Prijava odbijena'}
                    {result.code ? ` · ${result.code}` : ''}
                  </div>
                  <p className="mt-0.5 text-xs">{result.message}</p>
                  {result.details && (
                    <ul className="mt-2 space-y-1 text-xs opacity-90">
                      {result.details.map((d, i) => (
                        <li key={i}>• {d}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Personal Check-in History */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <h2 className="text-base font-semibold text-slate-900">Moja evidencija prisustva</h2>
          <p className="mt-1 text-xs text-slate-500 font-mono">{studentEmail}</p>

          <div className="mt-4 divide-y divide-slate-100">
            {studentHistory.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                Nema zabilježenih dolazaka za odabranog studenta.
              </p>
            ) : (
              studentHistory.slice(0, 8).map((rec) => {
                const course = courses.find((c) => c.id === rec.courseId);
                const session = sessions.find((s) => s.id === rec.sessionId);
                return (
                  <div key={rec.id} className="py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        {course?.name || rec.courseId}
                      </span>
                      <span className="font-mono text-[11px] text-emerald-700">Evidentiran</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
                      {session?.activityType || 'Nastava'} · {new Date(rec.checkedInAt).toLocaleString('bs-BA')} · IP {rec.ipAddress}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
