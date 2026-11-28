import React, { useMemo, useState } from 'react';
import { AlertCircle, FileSpreadsheet, FileText } from 'lucide-react';
import {
  computeCourseAnalytics,
  type AttendanceRecord,
  type AttendanceSession,
  type Course,
  type SystemSettings,
} from '../lib/attendanceCore';
import { exportCumulativeExcel, exportCumulativePdf } from '../utils/exportReports';

interface AnalyticsViewProps {
  courses: Course[];
  sessions: AttendanceSession[];
  records: AttendanceRecord[];
  settings: SystemSettings;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  courses,
  sessions,
  records,
  settings,
}) => {
  const [selectedCourseId, setSelectedCourseId] = useState<string>(courses[0]?.id ?? '');

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) || courses[0],
    [courses, selectedCourseId]
  );

  const analytics = useMemo(() => {
    if (!selectedCourse) return null;
    return computeCourseAnalytics(
      selectedCourse,
      sessions,
      records,
      settings.attendanceThresholdPercent
    );
  }, [selectedCourse, sessions, records, settings.attendanceThresholdPercent]);

  if (!selectedCourse || !analytics) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
        Nema dostupnih predmeta za analitički pregled.
      </div>
    );
  }

  // SVG Line Chart coordinates
  const chartW = 660;
  const chartH = 220;
  const padL = 56;
  const padR = 44;
  const padT = 26;
  const padB = 36;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;

  const series = analytics.sessionSeries;
  const points = series.map((pt, idx) => {
    const x =
      series.length === 1
        ? padL + innerW / 2
        : padL + (idx / Math.max(1, series.length - 1)) * innerW;
    const y = padT + innerH - (pt.attendancePercent / 100) * innerH;
    return { ...pt, x, y };
  });

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(' ');
  const thresholdY = padT + innerH - (settings.attendanceThresholdPercent / 100) * innerH;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Analitika posjećenosti i izvoz izvještaja
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Semestralni trend, poređenje studentskih grupa, detekcija studenata ispod praga ({settings.attendanceThresholdPercent}%) i kumulativni izvoz.
          </p>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap items-end gap-2 shrink-0">
          <div>
            <label htmlFor="analytics-course-select" className="block text-xs font-medium text-slate-600">
              Predmet
            </label>
            <select
              id="analytics-course-select"
              value={selectedCourse.id}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code}) · {c.academicYear}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => exportCumulativeExcel(selectedCourse, analytics)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Kumulativni Excel
          </button>

          <button
            type="button"
            onClick={() => exportCumulativePdf(selectedCourse, analytics)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5" />
            Kumulativni PDF
          </button>
        </div>
      </div>

      {/* 4-column KPI strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Održane sesije</div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {analytics.totalSessions}
          </div>
          <div className="mt-1 text-xs text-slate-500">{selectedCourse.teachingForm}</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Upisanih studenata</div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {selectedCourse.students.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">{selectedCourse.academicYear}</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Prosječno prisustvo</div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-blue-900">
            {analytics.averageAttendancePercent}%
          </div>
          <div className="mt-1 text-xs text-slate-500">Ukupno po predmetu</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            Ispod praga ({settings.attendanceThresholdPercent}%)
          </div>
          <div
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              analytics.belowThresholdStudents.length > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {analytics.belowThresholdStudents.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Zahtijeva pažnju</div>
        </div>
      </div>

      {/* Charts Row: Trend Line Chart + Group Comparison */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              Trend prisustva tokom semestra (%)
            </h2>
            <span className="text-xs text-slate-500 font-mono">
              Isprekidana linija: prag {settings.attendanceThresholdPercent}%
            </span>
          </div>

          {series.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500">
              Nema održanih sesija za prikaz trenda.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="h-52 w-full min-w-[440px]"
                role="img"
                aria-label="Linijski grafik trenda prisustva po sesijama"
              >
                {[0, 25, 50, 75, 100].map((val) => {
                  const y = padT + innerH - (val / 100) * innerH;
                  return (
                    <g key={val}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={chartW - padR}
                        y2={y}
                        stroke="#E2E8F0"
                        strokeWidth="1"
                      />
                      <text
                        x={padL - 8}
                        y={y + 4}
                        textAnchor="end"
                        className="fill-slate-400 font-mono text-[10px]"
                      >
                        {val}%
                      </text>
                    </g>
                  );
                })}

                {/* Threshold reference line */}
                <line
                  x1={padL}
                  y1={thresholdY}
                  x2={chartW - padR}
                  y2={thresholdY}
                  stroke="#D97706"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />

                {points.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#1E3A8A"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={polylinePoints}
                  />
                )}

                {points.map((pt) => (
                  <g key={pt.sessionId}>
                    <circle cx={pt.x} cy={pt.y} r="4.5" fill="#1E3A8A" stroke="#FFFFFF" strokeWidth="1.5" />
                    <text
                      x={pt.x}
                      y={pt.y - 10}
                      textAnchor="middle"
                      className="fill-slate-800 font-mono text-[10px] font-semibold"
                    >
                      {pt.attendancePercent}%
                    </text>
                    <text
                      x={pt.x}
                      y={chartH - 10}
                      textAnchor="middle"
                      className="fill-slate-500 font-mono text-[10px]"
                    >
                      {pt.label}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          )}
        </div>

        {/* Group Comparison */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <h2 className="text-sm font-semibold text-slate-900">
            Poređenje posjećenosti po grupama
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Za prvu godinu studija grupe se automatski formiraju po abecednom pravilu prezimena (A–L / M–Ž).
          </p>

          <div className="mt-5 space-y-4">
            {analytics.groupComparison.map((grp) => (
              <div key={grp.group} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">
                    {grp.group} ({grp.studentCount} studenata)
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {grp.averageAttendancePercent}%
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-blue-900 transition-[width] duration-300"
                    style={{ width: `${Math.min(100, grp.averageAttendancePercent)}%` }}
                  />
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  Obuhvaćeno sesija: {grp.sessionCount}
                </div>
              </div>
            ))}
          </div>

          {analytics.belowThresholdStudents.length > 0 && (
            <div className="mt-6 border-t border-slate-200 pt-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>
                  Studenti ispod praga od {settings.attendanceThresholdPercent}%
                </span>
              </div>
              <ul className="mt-2.5 divide-y divide-slate-100 text-xs">
                {analytics.belowThresholdStudents.map((row) => (
                  <li key={row.student.id} className="flex items-center justify-between py-1.5">
                    <span className="text-slate-800">
                      {row.student.firstName} {row.student.lastName} ({row.student.indexNumber})
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-amber-700">
                      {row.attendancePercent}% ({row.arrivals}/{row.totalSessions})
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Full Cumulative Table Sorted Descending by Attendance Count */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-1 border-b border-slate-200 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Kumulativni pregled po studentu (sortirano opadajuće po broju dolazaka)
          </h2>
          <span className="text-xs text-slate-500 font-mono">
            Ukupno sesija: {analytics.totalSessions}
          </span>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">#</th>
                <th className="py-2 pr-3 font-medium">Ime i prezime</th>
                <th className="py-2 pr-3 font-medium">Broj indeksa</th>
                <th className="py-2 pr-3 font-medium">Grupa</th>
                <th className="py-2 pr-3 font-medium">E-mail</th>
                <th className="py-2 pr-3 text-right font-medium">Dolasci</th>
                <th className="py-2 pr-3 text-right font-medium">Izostanci</th>
                <th className="py-2 text-right font-medium">Postotak</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analytics.studentRows.map((row, idx) => (
                <tr key={row.student.id} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500">{idx + 1}</td>
                  <td className="py-2.5 pr-3 font-medium text-slate-900">
                    {row.student.firstName} {row.student.lastName}
                  </td>
                  <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-700">
                    {row.student.indexNumber}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600">{row.student.group}</td>
                  <td className="py-2.5 pr-3 font-mono text-slate-600">{row.student.email}</td>
                  <td className="py-2.5 pr-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                    {row.arrivals}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-600">
                    {row.absences}
                  </td>
                  <td
                    className={`py-2.5 text-right font-mono font-semibold tabular-nums ${
                      row.belowThreshold ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {row.attendancePercent}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
