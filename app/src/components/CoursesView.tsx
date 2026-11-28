import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Search,
  Upload,
} from 'lucide-react';
import type { Course, SystemSettings } from '../lib/attendanceCore';

interface CoursesViewProps {
  courses: Course[];
  settings: SystemSettings;
  isStaff: boolean;
  onCourseImported: (course: Course) => void;
  onStartSessionForCourse: (courseId: string) => void;
}

export const CoursesView: React.FC<CoursesViewProps> = ({
  courses,
  settings,
  isStaff,
  onCourseImported,
  onStartSessionForCourse,
}) => {
  const [search, setSearch] = useState('');
  const [selectedYear, setSelectedYear] = useState<string>('ALL');
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(courses[0]?.id ?? null);
  const [uploading, setUploading] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pastedText, setPastedText] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  const academicYears = useMemo(() => {
    const years = Array.from(new Set(courses.map((c) => c.academicYear))).sort((a, b) =>
      b.localeCompare(a)
    );
    return years;
  }, [courses]);

  const filteredCourses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return courses.filter((c) => {
      if (selectedYear !== 'ALL' && c.academicYear !== selectedYear) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.studyProgram.toLowerCase().includes(q) ||
        c.instructorName.toLowerCase().includes(q)
      );
    });
  }, [courses, search, selectedYear]);

  const groupedByYear = useMemo(() => {
    const map = new Map<string, Course[]>();
    for (const c of filteredCourses) {
      const list = map.get(c.academicYear) ?? [];
      list.push(c);
      map.set(c.academicYear, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => b.localeCompare(a));
  }, [filteredCourses]);

  const handleFileUpload = async (file: File) => {
    setUploadError(null);
    setUploadSuccess(null);
    setUploading(true);
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const fileBase64 = btoa(binary);

      const res = await fetch('/api/courses/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: file.name, fileBase64 }),
      });
      const data = await res.json();
      if (!res.ok) {
        setUploadError(data.error || 'Neuspješno parsiranje fajla.');
        return;
      }
      onCourseImported(data.course);
      setExpandedCourseId(data.course.id);
      setSelectedYear('ALL');
      setUploadSuccess(
        `Predmet "${data.course.name}" (${data.course.code}) uspješno učitan za studijsku godinu ${data.course.academicYear} sa ${data.course.students.length} studenata.`
      );
    } catch {
      setUploadError('Greška pri slanju fajla na server.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Predmeti i evidencione liste
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Automatska klasifikacija predmeta po studijskim godinama na osnovu broja indeksa i vezivanje studenata po pravilu{' '}
            <span className="font-mono text-xs text-slate-800">ime.prezime@{settings.authDomain}</span>.
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          <a
            href="/api/test-files/csv"
            download="test_lista_fakultet.csv"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Testni šablon (.csv)
          </a>
          <a
            href="/api/test-files/xlsx"
            download="test_lista_fakultet.xlsx"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Testni šablon (.xlsx)
          </a>
        </div>
      </div>

      {/* Upload Section for Staff */}
      {isStaff && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-blue-900">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Uvoz fakultetske evidencione liste (.xlsx / .csv)
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Šablon sadrži zaglavlje (Naziv predmeta, Šifra, Studijski program, Tip studija, Godina studija, Semestar, Oblik nastave, Grupa) i tabelu studenata.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowPasteBox((v) => !v)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                {showPasteBox ? 'Sakrij unos teksta' : 'Zalijepi iz Excela'}
              </button>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap">
                <Upload className="h-3.5 w-3.5" />
                <span>{uploading ? 'Parsiranje liste...' : 'Odaberi Excel / CSV fajl'}</span>
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls,.tsv"
                  disabled={uploading}
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFileUpload(file);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          {showPasteBox && (
            <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
              <label htmlFor="paste-roster-tsv" className="block text-xs font-medium text-slate-700">
                Zalijepite kopirane redove direktno iz Excela (ćirilični/latinični UNIBL ETF šablon ili CSV)
              </label>
              <textarea
                id="paste-roster-tsv"
                rows={5}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="УНИВЕРЗИТЕТ У БАЊОЈ ЛУЦИ..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
              />
              <button
                type="button"
                disabled={uploading || !pastedText.trim()}
                onClick={async () => {
                  setUploadError(null);
                  setUploadSuccess(null);
                  setUploading(true);
                  try {
                    const res = await fetch('/api/courses/import', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ csvText: pastedText }),
                    });
                    const data = await res.json();
                    if (!res.ok) {
                      setUploadError(data.error || 'Neuspješno parsiranje.');
                    } else {
                      onCourseImported(data.course);
                      setExpandedCourseId(data.course.id);
                      setShowPasteBox(false);
                      setPastedText('');
                      setUploadSuccess(
                        `Predmet "${data.course.name}" (${data.course.code}) uspješno učitan sa ${data.course.students.length} studenata.`
                      );
                    }
                  } finally {
                    setUploading(false);
                  }
                }}
                className="rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
              >
                Parsiraj i uvezi listu
              </button>
            </div>
          )}

          {uploadError && (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {uploadError}
            </div>
          )}
          {uploadSuccess && (
            <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              {uploadSuccess}
            </div>
          )}
        </div>
      )}

      {/* Search and Year Filter Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pretraži predmet, šifru ili smjer..."
            aria-label="Pretraži predmete"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setSelectedYear('ALL')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              selectedYear === 'ALL'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sve godine ({courses.length})
          </button>
          {academicYears.map((yr) => (
            <button
              key={yr}
              type="button"
              onClick={() => setSelectedYear(yr)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium tabular-nums transition-colors whitespace-nowrap ${
                selectedYear === yr
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {yr}
            </button>
          ))}
        </div>
      </div>

      {/* Year-grouped Courses List */}
      {groupedByYear.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-900">Nema predmeta za zadati filter.</p>
          <p className="mt-1 text-xs text-slate-500">
            Uvezite novu evidencionu listu ili očistite kriterijum pretrage.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {groupedByYear.map(([year, yearCourses]) => (
            <section key={year} className="space-y-3">
              <div className="flex items-baseline justify-between border-b border-slate-200 pb-2">
                <h2 className="text-base font-semibold text-slate-900 tabular-nums">
                  Akademska godina {year}
                </h2>
                <span className="text-xs text-slate-500 tabular-nums">
                  {yearCourses.length} {yearCourses.length === 1 ? 'predmet' : 'predmeta'}
                </span>
              </div>

              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                {yearCourses.map((course) => {
                  const isOpen = expandedCourseId === course.id;
                  return (
                    <div key={course.id} className="p-4 sm:p-5">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => setExpandedCourseId(isOpen ? null : course.id)}
                            aria-expanded={isOpen}
                            className="flex items-center gap-2 text-left text-base font-semibold text-slate-900 hover:text-blue-900"
                          >
                            {isOpen ? (
                              <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                            ) : (
                              <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                            )}
                            <span className="truncate">{course.name}</span>
                          </button>

                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 pl-6 text-xs text-slate-500">
                            <span className="font-mono font-medium text-slate-700">{course.code}</span>
                            <span aria-hidden="true">·</span>
                            <span>{course.studyProgram}</span>
                            <span aria-hidden="true">·</span>
                            <span>{course.studyYear}. godina / {course.semester}. semestar</span>
                            <span aria-hidden="true">·</span>
                            <span>{course.teachingForm}</span>
                            <span aria-hidden="true">·</span>
                            <span>{course.group}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{course.students.length} studenata</span>
                          </div>
                        </div>

                        {isStaff && (
                          <div className="flex items-center gap-2 pl-6 sm:pl-0 shrink-0">
                            <button
                              type="button"
                              onClick={() => onStartSessionForCourse(course.id)}
                              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
                            >
                              Otvori sesije
                            </button>
                          </div>
                        )}
                      </div>

                      {isOpen && (
                        <div className="mt-4 overflow-x-auto border-t border-slate-100 pt-4">
                          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                            <span>Predmetni nastavnik: <strong className="font-medium text-slate-800">{course.instructorName}</strong></span>
                            <span>Tip studija: {course.studyType}</span>
                          </div>
                          <table className="w-full border-collapse text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 text-slate-500">
                                <th className="py-2 pr-3 font-medium">R. br.</th>
                                <th className="py-2 pr-3 font-medium">Ime i prezime</th>
                                <th className="py-2 pr-3 font-medium">Broj indeksa</th>
                                <th className="py-2 pr-3 font-medium">Upisana god.</th>
                                <th className="py-2 pr-3 font-medium">Grupa</th>
                                <th className="py-2 font-medium">Institucionalni e-mail</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {course.students.map((stu, idx) => (
                                <tr key={stu.id} className="hover:bg-slate-50/80">
                                  <td className="py-2 pr-3 font-mono tabular-nums text-slate-500">{idx + 1}</td>
                                  <td className="py-2 pr-3 font-medium text-slate-900">
                                    {stu.firstName} {stu.lastName}
                                  </td>
                                  <td className="py-2 pr-3 font-mono tabular-nums text-slate-700">{stu.indexNumber}</td>
                                  <td className="py-2 pr-3 font-mono tabular-nums text-slate-600">{stu.academicYearLabel}</td>
                                  <td className="py-2 pr-3 text-slate-600">{stu.group}</td>
                                  <td className="py-2 font-mono text-slate-700">{stu.email}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
