import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStudentEmail,
  classifyIndexYear,
  computeCourseAnalytics,
  parseCsvToMatrix,
  parseFacultyRosterMatrix,
  type AttendanceRecord,
  type AttendanceSession,
  type Course,
} from './attendanceCore';
import {
  generateRotatingQrToken,
  verifyRotatingQrToken,
} from '../server/qrTokenEngine';

test('buildStudentEmail normalizes Bosnian/Serbian diacritics and Cyrillic script', () => {
  assert.equal(
    buildStudentEmail('Petar', 'Čović', 'student.etf.unibl.org'),
    'petar.covic@student.etf.unibl.org'
  );
  assert.equal(
    buildStudentEmail('Đorđe', 'Šešić', 'student.mf.unibl.org'),
    'djordje.sesic@student.mf.unibl.org'
  );
  assert.equal(
    buildStudentEmail('Никола', 'Алексић', 'student.etf.unibl.org'),
    'nikola.aleksic@student.etf.unibl.org'
  );
  assert.equal(
    buildStudentEmail('Дејан', 'Ђурић', 'student.etf.unibl.org'),
    'dejan.djuric@student.etf.unibl.org'
  );
  assert.equal(
    buildStudentEmail('Растко', 'Штрбац', 'student.etf.unibl.org'),
    'rastko.strbac@student.etf.unibl.org'
  );
});

test('classifyIndexYear extracts enrollment year and academic year label', () => {
  assert.deepEqual(classifyIndexYear('1104/23'), {
    enrollmentYear: 2023,
    academicYearLabel: '2023/2024',
    studentSerial: 1104,
  });
  assert.deepEqual(classifyIndexYear('45/2025'), {
    enrollmentYear: 2025,
    academicYearLabel: '2025/2026',
    studentSerial: 45,
  });
});

test('parseFacultyRosterMatrix parses real UNIBL ETF horizontal Cyrillic template with Prezime-first table', () => {
  const tsv = [
    '"УНИВЕРЗИТЕТ У БАЊОЈ ЛУЦИ\nЕлектротехнички факултет"',
    'ЕВИДЕНЦИЈА О ИЗВОЂЕЊУ НАСТАВЕ ЗА 2025. ГОДИНУ',
    '\t\t\t\t\t\t\tПредмет\t\tШифра\t\tСтудијски програм\t\tТип студија\t\tГодина студија\t\tСеместар\t\tОблик наставе\t\tГрупа',
    '\t\t\t\t\t\t\tОснови рачунарске технике\t\t2228\t\tЕлектроенергетика и аутоматика; Рачунарство и информатика\t\t1.Ц.А\t\t1\t\t1\t\tвјежбе\t\t1',
    'Редни број\tПрезиме\tИме\tИндекс\tСтатус\t1',
    '\t\t\t\t\t\t2\t\t3',
    '1.\tАлексић\tНикола\t1217/25\tР',
    '2.\tАнтељ\tЈана\t1178/25\tР',
    '3.\tБојић\tГоран\t1343/25\tР',
  ].join('\n');

  const parsed = parseFacultyRosterMatrix(parseCsvToMatrix(tsv), 'student.etf.unibl.org');
  assert.equal(parsed.courseMeta.name, 'Основи рачунарске технике');
  assert.equal(parsed.courseMeta.code, '2228');
  assert.equal(parsed.courseMeta.studyType, '1.Ц.А');
  assert.equal(parsed.courseMeta.teachingForm, 'Auditorne vježbe');
  assert.equal(parsed.courseMeta.academicYear, '2025/2026');
  assert.equal(parsed.students.length, 3);
  assert.equal(parsed.students[0].email, 'nikola.aleksic@student.etf.unibl.org');
  assert.equal(parsed.students[0].group, 'Grupa 2 (12xx)');
  assert.equal(parsed.students[1].group, 'Grupa 1 (11xx)');
  assert.equal(parsed.students[2].group, 'Grupa 3 (13xx)');
});

test('rotating QR token validates inside window and rejects after rotation or tampering', () => {
  const t0 = 1_700_000_010_000;
  const generated = generateRotatingQrToken('ses-1', 15, t0, 'unit-test-secret');

  const validCheck = verifyRotatingQrToken(
    generated.token,
    'ses-1',
    15,
    t0 + 1000,
    false,
    'unit-test-secret'
  );
  assert.equal(validCheck.valid, true);

  const rotatedCheck = verifyRotatingQrToken(
    generated.token,
    'ses-1',
    15,
    t0 + 20_000,
    false,
    'unit-test-secret'
  );
  assert.equal(rotatedCheck.valid, false);
  assert.equal(rotatedCheck.reason, 'ROTATED_OUT');

  const tampered = generated.token.slice(0, -4) + 'AAAA';
  const tamperCheck = verifyRotatingQrToken(
    tampered,
    'ses-1',
    15,
    t0 + 1000,
    false,
    'unit-test-secret'
  );
  assert.equal(tamperCheck.valid, false);
  assert.equal(tamperCheck.reason, 'INVALID_SIGNATURE');
});

test('computeCourseAnalytics sorts descending by arrivals and flags students below threshold', () => {
  const course: Course = {
    id: 'c1',
    name: 'Distribuirani sistemi',
    code: 'ETF-DS-401',
    studyProgram: 'Računarstvo i informatika',
    studyType: 'Osnovne akademske studije',
    studyYear: 4,
    semester: 7,
    teachingForm: 'Predavanja',
    group: 'Grupa 1',
    academicYear: '2025/2026',
    instructorName: 'prof. dr Marko Marković',
    instructorEmail: 'marko.markovic@etf.unibl.org',
    students: [
      {
        id: 's1',
        firstName: 'Petar',
        lastName: 'Čović',
        indexNumber: '1104/22',
        email: 'petar.covic@student.etf.unibl.org',
        enrollmentYear: 2022,
        academicYearLabel: '2022/2023',
        group: 'Grupa 1',
      },
      {
        id: 's2',
        firstName: 'Milica',
        lastName: 'Jovanović',
        indexNumber: '1112/22',
        email: 'milica.jovanovic@student.etf.unibl.org',
        enrollmentYear: 2022,
        academicYearLabel: '2022/2023',
        group: 'Grupa 1',
      },
    ],
  };

  const sessions: AttendanceSession[] = [
    {
      id: 'ses1',
      courseId: 'c1',
      activityType: 'Predavanje',
      date: '2026-10-10',
      timeSlot: '10:00 - 12:00',
      groupNumber: 'Grupa 1',
      status: 'ZATVORENA',
      createdAt: '2026-10-10T09:50:00Z',
      createdByEmail: 'marko.markovic@etf.unibl.org',
    },
    {
      id: 'ses2',
      courseId: 'c1',
      activityType: 'Predavanje',
      date: '2026-10-17',
      timeSlot: '10:00 - 12:00',
      groupNumber: 'Grupa 1',
      status: 'ZATVORENA',
      createdAt: '2026-10-17T09:50:00Z',
      createdByEmail: 'marko.markovic@etf.unibl.org',
    },
  ];

  const records: AttendanceRecord[] = [
    {
      id: 'r1',
      sessionId: 'ses1',
      courseId: 'c1',
      studentEmail: 'milica.jovanovic@student.etf.unibl.org',
      studentName: 'Milica Jovanović',
      indexNumber: '1112/22',
      checkedInAt: '2026-10-10T10:05:00Z',
      ipAddress: '10.0.1.11',
      userAgent: 'Mozilla/5.0',
      tokenWindowSlot: 1,
    },
    {
      id: 'r2',
      sessionId: 'ses2',
      courseId: 'c1',
      studentEmail: 'milica.jovanovic@student.etf.unibl.org',
      studentName: 'Milica Jovanović',
      indexNumber: '1112/22',
      checkedInAt: '2026-10-17T10:03:00Z',
      ipAddress: '10.0.1.11',
      userAgent: 'Mozilla/5.0',
      tokenWindowSlot: 2,
    },
    {
      id: 'r3',
      sessionId: 'ses1',
      courseId: 'c1',
      studentEmail: 'petar.covic@student.etf.unibl.org',
      studentName: 'Petar Čović',
      indexNumber: '1104/22',
      checkedInAt: '2026-10-10T10:06:00Z',
      ipAddress: '10.0.1.12',
      userAgent: 'Mozilla/5.0',
      tokenWindowSlot: 1,
    },
  ];

  const summary = computeCourseAnalytics(course, sessions, records, 70);
  assert.equal(summary.studentRows[0].student.firstName, 'Milica');
  assert.equal(summary.studentRows[0].arrivals, 2);
  assert.equal(summary.studentRows[0].attendancePercent, 100);
  assert.equal(summary.studentRows[1].student.firstName, 'Petar');
  assert.equal(summary.studentRows[1].arrivals, 1);
  assert.equal(summary.studentRows[1].absences, 1);
  assert.equal(summary.studentRows[1].belowThreshold, true);
  assert.equal(summary.belowThresholdStudents.length, 1);
});
