import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  AttendanceRecord,
  AttendanceSession,
  Course,
  CourseAnalyticsSummary,
} from '../lib/attendanceCore';

function pdfSafe(text: string): string {
  return text
    .replace(/č/g, 'c')
    .replace(/Č/g, 'C')
    .replace(/ć/g, 'c')
    .replace(/Ć/g, 'C')
    .replace(/đ/g, 'dj')
    .replace(/Đ/g, 'Dj')
    .replace(/š/g, 's')
    .replace(/Š/g, 'S')
    .replace(/ž/g, 'z')
    .replace(/Ž/g, 'Z');
}

export function exportSessionExcel(
  course: Course,
  session: AttendanceSession,
  records: AttendanceRecord[]
): void {
  const rows: (string | number)[][] = [
    ['EVIDENCIJA PRISUSTVA — POJEDINAČNA SESIJA'],
    ['Naziv predmeta', course.name],
    ['Šifra', course.code],
    ['Studijski program', course.studyProgram],
    ['Tip studija', course.studyType],
    ['Godina studija', course.studyYear],
    ['Semestar', course.semester],
    ['Oblik nastave', session.activityType],
    ['Grupa', session.groupNumber],
    ['Predmetni nastavnik / asistent', course.instructorName],
    ['Datum sesije', `${session.date} (${session.timeSlot})`],
    [],
    ['R. br.', 'Ime', 'Prezime', 'Broj indeksa', 'E-mail', 'Vrijeme prijave'],
  ];

  const sorted = [...records].sort((a, b) => a.checkedInAt.localeCompare(b.checkedInAt));
  sorted.forEach((rec, idx) => {
    const [firstName = '', ...rest] = rec.studentName.split(' ');
    const lastName = rest.join(' ');
    rows.push([
      idx + 1,
      firstName,
      lastName,
      rec.indexNumber,
      rec.studentEmail,
      new Date(rec.checkedInAt).toLocaleString('bs-BA'),
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sesija');
  XLSX.writeFile(wb, `${course.code}_sesija_${session.date}.xlsx`);
}

export function exportSessionPdf(
  course: Course,
  session: AttendanceSession,
  records: AttendanceRecord[]
): void {
  const doc = new jsPDF();
  doc.setFontSize(14);
  doc.text(pdfSafe(`Evidencija prisustva — ${course.name} (${course.code})`), 14, 18);

  doc.setFontSize(10);
  const metaLines = [
    `Studijski program: ${course.studyProgram} | Tip: ${course.studyType}`,
    `Godina studija: ${course.studyYear}. | Semestar: ${course.semester}. | Oblik nastave: ${session.activityType} | Grupa: ${session.groupNumber}`,
    `Predmetni nastavnik / asistent: ${course.instructorName}`,
    `Datum sesije: ${session.date} (${session.timeSlot}) | Ukupno prisutnih: ${records.length}`,
  ];
  metaLines.forEach((line, idx) => {
    doc.text(pdfSafe(line), 14, 26 + idx * 5.5);
  });

  const sorted = [...records].sort((a, b) => a.checkedInAt.localeCompare(b.checkedInAt));
  autoTable(doc, {
    startY: 50,
    head: [['#', 'Ime', 'Prezime', 'Broj indeksa', 'E-mail', 'Vrijeme prijave']],
    body: sorted.map((rec, idx) => {
      const [fn = '', ...rest] = rec.studentName.split(' ');
      return [
        String(idx + 1),
        pdfSafe(fn),
        pdfSafe(rest.join(' ')),
        rec.indexNumber,
        rec.studentEmail,
        new Date(rec.checkedInAt).toLocaleTimeString('bs-BA'),
      ];
    }),
    styles: { fontSize: 8.5 },
    headStyles: { fillColor: [30, 58, 138] },
  });

  doc.save(`${course.code}_sesija_${session.date}.pdf`);
}

export function exportCumulativeExcel(
  course: Course,
  analytics: CourseAnalyticsSummary
): void {
  const rows: (string | number)[][] = [
    ['ZBIRNA (KUMULATIVNA) EVIDENCIJA PRISUSTVA'],
    ['Naziv predmeta', course.name],
    ['Šifra', course.code],
    ['Studijski program', course.studyProgram],
    ['Tip studija', course.studyType],
    ['Godina studija', course.studyYear],
    ['Semestar', course.semester],
    ['Oblik nastave', course.teachingForm],
    ['Grupa', course.group],
    ['Predmetni nastavnik / asistent', course.instructorName],
    ['Ukupno održanih sesija', analytics.totalSessions],
    [],
    [
      'R. br.',
      'Ime',
      'Prezime',
      'Broj indeksa',
      'E-mail',
      'Broj dolazaka',
      'Broj izostanaka',
      'Postotak prisustva (%)',
    ],
  ];

  // Already sorted descending by arrivals
  analytics.studentRows.forEach((row, idx) => {
    rows.push([
      idx + 1,
      row.student.firstName,
      row.student.lastName,
      row.student.indexNumber,
      row.student.email,
      row.arrivals,
      row.absences,
      row.attendancePercent,
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Kumulativno');
  XLSX.writeFile(wb, `${course.code}_kumulativna_evidencija.xlsx`);
}

export function exportCumulativePdf(
  course: Course,
  analytics: CourseAnalyticsSummary
): void {
  const doc = new jsPDF();
  doc.setFontSize(14);
  doc.text(pdfSafe(`Zbirni izvjestaj prisustva — ${course.name} (${course.code})`), 14, 18);

  doc.setFontSize(10);
  const metaLines = [
    `Studijski program: ${course.studyProgram} | Akademska godina: ${course.academicYear}`,
    `Godina studija: ${course.studyYear}. | Semestar: ${course.semester}. | Oblik nastave: ${course.teachingForm} | Grupa: ${course.group}`,
    `Predmetni nastavnik / asistent: ${course.instructorName}`,
    `Ukupno sesija: ${analytics.totalSessions} | Prosjek prisustva: ${analytics.averageAttendancePercent}%`,
  ];
  metaLines.forEach((line, idx) => {
    doc.text(pdfSafe(line), 14, 26 + idx * 5.5);
  });

  autoTable(doc, {
    startY: 50,
    head: [['#', 'Ime', 'Prezime', 'Indeks', 'E-mail', 'Dolasci', 'Izostanci', 'Prisustvo %']],
    body: analytics.studentRows.map((row, idx) => [
      String(idx + 1),
      pdfSafe(row.student.firstName),
      pdfSafe(row.student.lastName),
      row.student.indexNumber,
      row.student.email,
      String(row.arrivals),
      String(row.absences),
      `${row.attendancePercent}%`,
    ]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [30, 58, 138] },
  });

  doc.save(`${course.code}_kumulativna_evidencija.pdf`);
}
