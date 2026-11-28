import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  FileText,
  Lock,
  Play,
  Plus,
  QrCode,
  Trash2,
} from 'lucide-react';
import type {
  ActivityType,
  AttendanceRecord,
  AttendanceSession,
  AuthUser,
  Course,
  SystemSettings,
} from '../lib/attendanceCore';
import { exportSessionExcel, exportSessionPdf } from '../utils/exportReports';

interface LiveSessionViewProps {
  courses: Course[];
  sessions: AttendanceSession[];
  records: AttendanceRecord[];
  settings: SystemSettings;
  currentUser: AuthUser;
  initialCourseId?: string;
  onSessionChanged: () => Promise<void>;
  onTestQrInStudentView: (token: string) => void;
}

interface QrResponse {
  sessionId: string;
  token: string;
  qrDataUrl: string;
  slot: number;
  expiresAt: number;
  secondsRemaining: number;
  windowSeconds: number;
}

export const LiveSessionView: React.FC<LiveSessionViewProps> = ({
  courses,
  sessions,
  records,
  settings,
  currentUser,
  initialCourseId,
  onSessionChanged,
  onTestQrInStudentView,
}) => {
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    initialCourseId || courses[0]?.id || ''
  );
  const [selectedSessionId, setSelectedSessionId] = useState<string>(() => {
    const live = sessions.find((s) => s.status === 'AKTIVNA');
    return live?.id || sessions[0]?.id || '';
  });

  // New Session Form
  const [activityType, setActivityType] = useState<ActivityType>('Predavanje');
  const [date, setDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [timeSlot, setTimeSlot] = useState<string>('10:15 - 12:00');
  const [groupNumber, setGroupNumber] = useState<string>('Grupa 1');
  const [creating, setCreating] = useState(false);

  // Live QR & SSE state
  const [qrData, setQrData] = useState<QrResponse | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number>(settings.qrRefreshSeconds);
  const [liveRecords, setLiveRecords] = useState<AttendanceRecord[]>([]);
  const [sseConnected, setSseConnected] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);

  useEffect(() => {
    if (initialCourseId) {
      setSelectedCourseId(initialCourseId);
      const courseSes = sessions.find((s) => s.courseId === initialCourseId);
      if (courseSes) setSelectedSessionId(courseSes.id);
    }
  }, [initialCourseId, sessions]);

  const courseSessions = useMemo(
    () => sessions.filter((s) => s.courseId === selectedCourseId),
    [sessions, selectedCourseId]
  );

  const activeSession = useMemo(() => {
    return (
      sessions.find((s) => s.id === selectedSessionId) ||
      courseSessions[0] ||
      null
    );
  }, [sessions, selectedSessionId, courseSessions]);

  const activeCourse = useMemo(
    () => courses.find((c) => c.id === (activeSession?.courseId || selectedCourseId)) || courses[0],
    [courses, activeSession, selectedCourseId]
  );

  // Initialize liveRecords from props whenever activeSession changes
  useEffect(() => {
    if (!activeSession) {
      setLiveRecords([]);
      return;
    }
    setLiveRecords(records.filter((r) => r.sessionId === activeSession.id));
  }, [activeSession?.id, records]);

  // Real-time SSE connection for selected session
  useEffect(() => {
    if (!activeSession) return;
    const es = new EventSource(`/api/sessions/${activeSession.id}/stream`);
    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);
    es.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (Array.isArray(msg.records)) {
          setLiveRecords(msg.records);
        }
        if (msg.type === 'SESSION_STATUS') {
          void onSessionChanged();
        }
      } catch {
        // ignore keepalive parse
      }
    };
    return () => {
      es.close();
      setSseConnected(false);
    };
  }, [activeSession?.id]);

  // Rotating QR polling & countdown
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'AKTIVNA') {
      setQrData(null);
      setQrError(null);
      return;
    }

    let cancelled = false;
    const fetchQr = async () => {
      try {
        const res = await fetch(`/api/sessions/${activeSession.id}/qr`);
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setQrError(data.message || 'Greška pri generisanju QR koda.');
          setQrData(null);
          return;
        }
        setQrError(null);
        setQrData(data);
        setCountdown(data.secondsRemaining);
      } catch {
        if (!cancelled) setQrError('Mrežna greška pri osvježavanju QR koda.');
      }
    };

    void fetchQr();
    const tick = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          void fetchQr();
          return settings.qrRefreshSeconds;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      cancelled = true;
      clearInterval(tick);
    };
  }, [activeSession?.id, activeSession?.status, settings.qrRefreshSeconds]);

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) return;
    setCreating(true);
    try {
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: selectedCourseId,
          activityType,
          date,
          timeSlot,
          groupNumber,
          createdByEmail: currentUser.email,
        }),
      });
      const data = await res.json();
      if (res.ok && data.session) {
        await onSessionChanged();
        setSelectedSessionId(data.session.id);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleTransition = async (sessionId: string, action: 'activate' | 'close') => {
    const res = await fetch(`/api/sessions/${sessionId}/${action}`, { method: 'POST' });
    if (res.ok) {
      await onSessionChanged();
    }
  };

  const handleDeleteRecord = async (recordId: string) => {
    const res = await fetch(`/api/attendance/${recordId}`, { method: 'DELETE' });
    if (res.ok) {
      setLiveRecords((prev) => prev.filter((r) => r.id !== recordId));
      await onSessionChanged();
    }
  };

  const statusLabel = (status: AttendanceSession['status']) => {
    if (status === 'AKTIVNA') return 'Aktivna';
    if (status === 'ZATVORENA') return 'Zatvorena';
    return 'Kreirana';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Sesije i QR evidencija uživo
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Kriptografski rotirajući QR kod (interval {settings.qrRefreshSeconds}s) i real-time evidencija putem SSE toka.
          </p>
        </div>

        <div className="w-full sm:w-72">
          <label htmlFor="session-course-select" className="block text-xs font-medium text-slate-600">
            Aktivni predmet
          </label>
          <select
            id="session-course-select"
            value={selectedCourseId}
            onChange={(e) => {
              const cid = e.target.value;
              setSelectedCourseId(cid);
              const firstSes = sessions.find((s) => s.courseId === cid);
              if (firstSes) setSelectedSessionId(firstSes.id);
            }}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.code}) · {c.academicYear}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Create New Session Bar */}
      <form
        onSubmit={handleCreateSession}
        className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
      >
        <div>
          <label htmlFor="new-activity" className="block text-xs font-medium text-slate-700">
            Tip aktivnosti
          </label>
          <select
            id="new-activity"
            value={activityType}
            onChange={(e) => setActivityType(e.target.value as ActivityType)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value="Predavanje">Predavanje</option>
            <option value="Auditorne vježbe">Auditorne vježbe</option>
            <option value="Laboratorijske vježbe">Laboratorijske vježbe</option>
          </select>
        </div>

        <div>
          <label htmlFor="new-date" className="block text-xs font-medium text-slate-700">
            Datum održavanja
          </label>
          <input
            id="new-date"
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 font-mono"
          />
        </div>

        <div>
          <label htmlFor="new-timeslot" className="block text-xs font-medium text-slate-700">
            Termin
          </label>
          <input
            id="new-timeslot"
            type="text"
            required
            value={timeSlot}
            onChange={(e) => setTimeSlot(e.target.value)}
            placeholder="10:15 - 12:00"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 font-mono"
          />
        </div>

        <div>
          <label htmlFor="new-group" className="block text-xs font-medium text-slate-700">
            Grupa
          </label>
          <input
            id="new-group"
            type="text"
            required
            value={groupNumber}
            onChange={(e) => setGroupNumber(e.target.value)}
            placeholder="Grupa 1"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <button
          type="submit"
          disabled={creating}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Kreiraj sesiju
        </button>
      </form>

      {/* Main Split: Left Sessions & QR Panel | Right Real-Time Attendee Dashboard */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Session Selector & Active QR */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-semibold text-slate-900">Sesije predmeta</h2>
            <div className="mt-3 divide-y divide-slate-100">
              {courseSessions.length === 0 ? (
                <p className="py-4 text-xs text-slate-500">Nema kreiranih sesija za ovaj predmet.</p>
              ) : (
                courseSessions.map((ses) => {
                  const isSelected = activeSession?.id === ses.id;
                  return (
                    <div
                      key={ses.id}
                      className={`flex items-center justify-between gap-2 py-2.5 px-2 rounded-lg transition-colors ${
                        isSelected ? 'bg-slate-100/90' : 'hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedSessionId(ses.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="text-sm font-medium text-slate-900 truncate">
                          {ses.activityType} · {ses.groupNumber}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                          {ses.date} · {ses.timeSlot} ·{' '}
                          <span
                            className={
                              ses.status === 'AKTIVNA'
                                ? 'font-semibold text-emerald-700'
                                : ses.status === 'ZATVORENA'
                                ? 'text-slate-500'
                                : 'font-semibold text-amber-700'
                            }
                          >
                            {statusLabel(ses.status)}
                          </span>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {ses.status === 'KREIRANA' && (
                          <button
                            type="button"
                            onClick={() => void handleTransition(ses.id, 'activate')}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap"
                          >
                            <Play className="h-3 w-3" />
                            Aktiviraj
                          </button>
                        )}
                        {ses.status === 'AKTIVNA' && (
                          <button
                            type="button"
                            onClick={() => void handleTransition(ses.id, 'close')}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <Lock className="h-3 w-3" />
                            Zatvori
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Rotating QR Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <QrCode className="h-4 w-4 text-blue-900" />
                <h2 className="text-sm font-semibold text-slate-900">Dinamički QR kod sesije</h2>
              </div>
              {activeSession?.status === 'AKTIVNA' && (
                <span className="font-mono text-xs font-semibold tabular-nums text-blue-900">
                  Rotacija za {countdown}s
                </span>
              )}
            </div>

            {!activeSession ? (
              <p className="mt-4 text-xs text-slate-500">Odaberite ili kreirajte sesiju.</p>
            ) : activeSession.status === 'KREIRANA' ? (
              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-6 text-center">
                <p className="text-sm font-medium text-slate-800">Sesija je u pripremi</p>
                <p className="mt-1 text-xs text-slate-500">
                  Kliknite „Aktiviraj” iznad kako biste generisali vremenski ograničen QR kod za studente.
                </p>
                <button
                  type="button"
                  onClick={() => void handleTransition(activeSession.id, 'activate')}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
                >
                  <Play className="h-3.5 w-3.5" />
                  Aktiviraj sesiju sada
                </button>
              </div>
            ) : activeSession.status === 'ZATVORENA' ? (
              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-6 text-center">
                <p className="text-sm font-medium text-slate-800">Sesija je zatvorena</p>
                <p className="mt-1 text-xs text-slate-500">
                  QR kod je trajno deaktiviran. Nova prijava prisustva nije moguća.
                </p>
              </div>
            ) : qrError ? (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-700">
                {qrError}
              </div>
            ) : qrData ? (
              <div className="mt-4 flex flex-col items-center">
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <img
                    src={qrData.qrDataUrl}
                    alt={`Aktivni QR kod za sesiju ${activeSession.id}`}
                    className="h-56 w-56 object-contain"
                  />
                </div>

                {/* Progress bar */}
                <div className="mt-3 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full bg-blue-900 transition-[width] duration-500"
                    style={{ width: `${Math.round((countdown / qrData.windowSeconds) * 100)}%` }}
                  />
                </div>

                <div className="mt-2 text-center font-mono text-[11px] text-slate-500 tabular-nums">
                  Vremenski prozor #{qrData.slot} · HMAC-SHA256 potpis
                </div>

                <div className="mt-3 flex w-full flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(qrData.token);
                      setCopiedToken(true);
                      setTimeout(() => setCopiedToken(false), 1800);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedToken ? 'Kopirano!' : 'Kopiraj token'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onTestQrInStudentView(qrData.token)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
                  >
                    Testiraj skeniranje kao student
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 py-10 text-center text-xs text-slate-500">
                Generisanje kriptografskog QR tokena...
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Real-Time SSE Dashboard */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-semibold text-slate-900">
                  Real-time evidencija prisustva
                </h2>
                {activeSession?.status === 'AKTIVNA' && sseConnected && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" />
                    SSE tok aktivan
                  </span>
                )}
              </div>
              {activeSession && activeCourse && (
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  {activeCourse.name} · {activeSession.date} · Prisutnih:{' '}
                  <strong className="font-semibold text-slate-900">{liveRecords.length}</strong> /{' '}
                  {activeCourse.students.length}
                </p>
              )}
            </div>

            {activeSession && activeCourse && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => exportSessionExcel(activeCourse, activeSession, liveRecords)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Izvezi Excel
                </button>
                <button
                  type="button"
                  onClick={() => exportSessionPdf(activeCourse, activeSession, liveRecords)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Izvezi PDF
                </button>
              </div>
            )}
          </div>

          <div className="mt-4 overflow-x-auto">
            {liveRecords.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm font-medium text-slate-800">
                  Još nema evidentiranih prijava za ovu sesiju.
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Kada student skenira aktivni QR kod, prijava će se odmah pojaviti ovdje sa vremenskim žigom i mrežnom forenzikom.
                </p>
              </div>
            ) : (
              <table className="w-full table-auto border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-2 font-medium">Vrijeme</th>
                    <th className="py-2 pr-2 font-medium">Student</th>
                    <th className="py-2 pr-2 font-medium">Indeks</th>
                    <th className="py-2 pr-2 font-medium">IP / Klijent</th>
                    <th className="py-2 pr-2 font-medium">Status</th>
                    <th className="py-2 text-right font-medium">Akcija</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {liveRecords.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-2 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {new Date(rec.checkedInAt).toLocaleTimeString('bs-BA')}
                      </td>
                      <td className="py-2.5 pr-2 max-w-[165px]">
                        <div className="font-medium text-slate-900 truncate">{rec.studentName}</div>
                        <div className="truncate font-mono text-[11px] text-slate-500">{rec.studentEmail}</div>
                      </td>
                      <td className="py-2.5 pr-2 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {rec.indexNumber}
                      </td>
                      <td className="py-2.5 pr-2 max-w-[115px]">
                        <div className="font-mono tabular-nums text-slate-700 truncate">{rec.ipAddress}</div>
                        <div className="truncate text-[11px] text-slate-500" title={rec.userAgent}>
                          {rec.userAgent}
                        </div>
                      </td>
                      <td className="py-2.5 pr-2 whitespace-nowrap">
                        {rec.anomalyFlag ? (
                          <span
                            className="inline-flex items-center gap-1 font-medium text-amber-700"
                            title={rec.anomalyFlag}
                          >
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            <span>Ista IP</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>OK</span>
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => void handleDeleteRecord(rec.id)}
                          aria-label={`Ukloni unos za ${rec.studentName}`}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Ukloni</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
