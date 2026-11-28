export type UserRole = 'STAFF' | 'STUDENT';

export interface AuthUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  title?: string;
  indexNumber?: string;
}

export interface SystemSettings {
  authDomain: string;
  staffDomain: string;
  qrRefreshSeconds: number;
  attendanceThresholdPercent: number;
  allowPreviousWindowGrace: boolean;
  circuitBreakerSimOpen: boolean;
}

export interface StudentEnrollment {
  id: string;
  firstName: string;
  lastName: string;
  indexNumber: string;
  email: string;
  enrollmentYear: number;
  academicYearLabel: string;
  group: string;
  status?: string;
}

export interface Course {
  id: string;
  name: string;
  code: string;
  studyProgram: string;
  studyType: string;
  studyYear: number;
  semester: number;
  teachingForm: 'Predavanja' | 'Auditorne vježbe' | 'Laboratorijske vježbe';
  group: string;
  academicYear: string;
  instructorName: string;
  instructorEmail: string;
  students: StudentEnrollment[];
}

export type SessionStatus = 'KREIRANA' | 'AKTIVNA' | 'ZATVORENA';
export type ActivityType = 'Predavanje' | 'Auditorne vježbe' | 'Laboratorijske vježbe';

export interface AttendanceSession {
  id: string;
  courseId: string;
  activityType: ActivityType;
  date: string;
  timeSlot: string;
  groupNumber: string;
  status: SessionStatus;
  createdAt: string;
  activatedAt?: string;
  closedAt?: string;
  createdByEmail: string;
}

export interface AttendanceRecord {
  id: string;
  sessionId: string;
  courseId: string;
  studentEmail: string;
  studentName: string;
  indexNumber: string;
  checkedInAt: string;
  ipAddress: string;
  userAgent: string;
  tokenWindowSlot: number;
  idempotencyKey?: string;
  anomalyFlag?: string | null;
}

export interface ParsedRosterResult {
  courseMeta: {
    name: string;
    code: string;
    studyProgram: string;
    studyType: string;
    studyYear: number;
    semester: number;
    teachingForm: 'Predavanja' | 'Auditorne vježbe' | 'Laboratorijske vježbe';
    group: string;
    instructorName: string;
    academicYear: string;
  };
  students: StudentEnrollment[];
  warnings: string[];
}

const TRANSLITERATION_MAP: Record<string, string> = {
  // Latin diacritics
  č: 'c', ć: 'c', đ: 'dj', š: 's', ž: 'z',
  Č: 'c', Ć: 'c', Đ: 'dj', Š: 's', Ž: 'z',
  // Serbian Cyrillic lowercase
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ђ: 'dj', е: 'e', ж: 'z',
  з: 'z', и: 'i', ј: 'j', к: 'k', л: 'l', љ: 'lj', м: 'm', н: 'n',
  њ: 'nj', о: 'o', п: 'p', р: 'r', с: 's', т: 't', ћ: 'c', у: 'u',
  ф: 'f', х: 'h', ц: 'c', ч: 'c', џ: 'dz', ш: 's',
  // Serbian Cyrillic uppercase
  А: 'a', Б: 'b', В: 'v', Г: 'g', Д: 'd', Ђ: 'dj', Е: 'e', Ж: 'z',
  З: 'z', И: 'i', Ј: 'j', К: 'k', Л: 'l', Љ: 'lj', М: 'm', Н: 'n',
  Њ: 'nj', О: 'o', П: 'p', Р: 'r', С: 's', Т: 't', Ћ: 'c', У: 'u',
  Ф: 'f', Х: 'h', Ц: 'c', Ч: 'c', Џ: 'dz', Ш: 's',
};

export function normalizeAsciiName(input: string): string {
  const replaced = input
    .trim()
    .split('')
    .map((ch) => TRANSLITERATION_MAP[ch] ?? ch)
    .join('');

  return replaced
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function buildStudentEmail(
  firstName: string,
  lastName: string,
  domain: string
): string {
  const cleanFirst = normalizeAsciiName(firstName);
  const cleanLast = normalizeAsciiName(lastName);
  const cleanDomain = domain.trim().toLowerCase().replace(/^@+/, '');
  return `${cleanFirst}.${cleanLast}@${cleanDomain}`;
}

export function classifyIndexYear(indexNumber: string): {
  enrollmentYear: number;
  academicYearLabel: string;
  studentSerial: number;
} {
  const trimmed = indexNumber.trim();
  const slashMatch = trimmed.match(/(\d+)\s*[\/-]\s*(\d{2,4})/);
  if (!slashMatch) {
    const fallbackYear = 2025;
    return {
      enrollmentYear: fallbackYear,
      academicYearLabel: `${fallbackYear}/${fallbackYear + 1}`,
      studentSerial: 0,
    };
  }

  const serial = parseInt(slashMatch[1], 10) || 0;
  let rawYear = parseInt(slashMatch[2], 10);
  if (rawYear < 100) {
    rawYear += 2000;
  }
  return {
    enrollmentYear: rawYear,
    academicYearLabel: `${rawYear}/${rawYear + 1}`,
    studentSerial: serial,
  };
}

export function assignFirstYearGroup(
  indexNumber: string,
  lastName: string,
  explicitGroup?: string
): string {
  const trimmed = (explicitGroup || '').trim();
  if (trimmed && trimmed.toLowerCase() !== 'auto' && !trimmed.toLowerCase().startsWith('grupa 1') && trimmed !== '1') {
    return trimmed;
  }

  // ETF UNIBL 1st-year index rule: 11xx = Grupa 1 (RI), 12xx = Grupa 2 (ET), 13xx = Grupa 3 (EA)
  const { studentSerial } = classifyIndexYear(indexNumber);
  const serialStr = String(studentSerial);
  if (serialStr.startsWith('11')) return 'Grupa 1 (11xx)';
  if (serialStr.startsWith('12')) return 'Grupa 2 (12xx)';
  if (serialStr.startsWith('13')) return 'Grupa 3 (13xx)';

  const cleanLast = normalizeAsciiName(lastName);
  if (cleanLast.length > 0) {
    return cleanLast[0] <= 'l' ? 'Grupa 1' : 'Grupa 2';
  }
  return studentSerial % 2 === 1 ? 'Grupa 1' : 'Grupa 2';
}

function normalizeTeachingForm(
  raw: string
): 'Predavanja' | 'Auditorne vježbe' | 'Laboratorijske vježbe' {
  const lower = raw.toLowerCase();
  if (lower.includes('lab') || lower.includes('лаб')) return 'Laboratorijske vježbe';
  if (
    lower.includes('aud') ||
    lower.includes('vježb') ||
    lower.includes('vjezb') ||
    lower.includes('вјежб') ||
    lower.includes('вежб')
  ) {
    return 'Auditorne vježbe';
  }
  return 'Predavanja';
}

export function parseCsvToMatrix(csvText: string): string[][] {
  const normalized = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  // Detect delimiter from lines outside quotes (prefer tab if tabs exist)
  const hasTabs = normalized.includes('\t');
  const delimiter = hasTabs ? '\t' : normalized.includes(';') && !normalized.includes(',') ? ';' : ',';

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (ch === '"') {
      if (inQuotes && normalized[i + 1] === '"') {
        currentCell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\n' && !inQuotes) {
      currentRow.push(currentCell.trim());
      if (currentRow.some((c) => c.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }
  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    if (currentRow.some((c) => c.length > 0)) {
      rows.push(currentRow);
    }
  }
  return rows;
}

function matchesLabel(cell: string, candidates: string[]): boolean {
  const norm = cell.replace(/:$/, '').trim().toLowerCase();
  return candidates.some((cand) => norm === cand || norm.includes(cand));
}

export function parseFacultyRosterMatrix(
  rows: (string | number | undefined | null)[][],
  authDomain: string,
  fallbackInstructor = 'prof. dr Marko Marković'
): ParsedRosterResult {
  const cleanRows = rows.map((row) =>
    row.map((cell) => (cell === undefined || cell === null ? '' : String(cell).trim()))
  );

  const meta: Record<string, string> = {};
  let tableHeaderIdx = -1;
  let headerYearHint = '';

  for (let i = 0; i < cleanRows.length; i++) {
    const row = cleanRows[i];
    const joinedLower = row.join(' ').toLowerCase();

    // Check academic year banner e.g. "ЕВИДЕНЦИЈА О ИЗВОЂЕЊУ НАСТАВЕ ЗА 2025. ГОДИНУ"
    const yearBannerMatch = joinedLower.match(/за\s+(\d{4})|za\s+(\d{4})/);
    if (yearBannerMatch) {
      const y = parseInt(yearBannerMatch[1] || yearBannerMatch[2], 10);
      if (y >= 2000 && y <= 2100) {
        headerYearHint = `${y}/${y + 1}`;
      }
    }

    // Check student table header (Cyrillic or Latin)
    const hasNameCols =
      (joinedLower.includes('презиме') && joinedLower.includes('име')) ||
      (joinedLower.includes('prezime') && joinedLower.includes('ime'));
    const hasIndexCol =
      joinedLower.includes('индекс') ||
      joinedLower.includes('indeks') ||
      joinedLower.includes('index');

    if (hasNameCols && hasIndexCol) {
      tableHeaderIdx = i;
      break;
    }

    // Check UNIBL ETF Horizontal Metadata Header Row:
    // e.g. [..., "Предмет", "", "Шифра", "", "Студијски програм", ...]
    const hasHorizontalMeta =
      (joinedLower.includes('предмет') || joinedLower.includes('predmet')) &&
      (joinedLower.includes('шифра') || joinedLower.includes('sifra') || joinedLower.includes('šifra'));

    if (hasHorizontalMeta && i + 1 < cleanRows.length) {
      const valuesRow = cleanRows[i + 1];
      for (let col = 0; col < row.length; col++) {
        const label = row[col].replace(/:$/, '').trim().toLowerCase();
        if (!label) continue;
        const val = (valuesRow[col] || '').trim();
        if (!val) continue;

        if (label === 'предмет' || label === 'predmet' || label.includes('назив предмета') || label.includes('naziv predmeta')) {
          meta['name'] = val;
        } else if (label === 'шифра' || label === 'šifra' || label === 'sifra') {
          meta['code'] = val;
        } else if (label.includes('студијски програм') || label.includes('studijski program')) {
          meta['studyProgram'] = val;
        } else if (label.includes('тип студија') || label.includes('tip studija')) {
          meta['studyType'] = val;
        } else if (label.includes('година студија') || label.includes('godina studija')) {
          meta['studyYear'] = val;
        } else if (label.includes('семестар') || label.includes('semestar')) {
          meta['semester'] = val;
        } else if (label.includes('облик наставе') || label.includes('oblik nastave')) {
          meta['teachingForm'] = val;
        } else if (label === 'група' || label === 'grupa') {
          meta['group'] = val;
        }
      }
      i++; // Skip values row
      continue;
    }

    // Fallback: Vertical Key-Value Metadata Row
    if (row.length >= 2 && row[0]) {
      const key = row[0].replace(/:$/, '').trim().toLowerCase();
      const val = row.slice(1).find((c) => c.length > 0) ?? '';
      if (val) {
        if (key.includes('naziv predmeta') || key.includes('назив предмета') || key === 'predmet' || key === 'предмет') {
          meta['name'] = val;
        } else if (key.includes('šifra') || key.includes('sifra') || key.includes('шифра')) {
          meta['code'] = val;
        } else if (key.includes('studijski program') || key.includes('студијски програм')) {
          meta['studyProgram'] = val;
        } else if (key.includes('tip studija') || key.includes('тип студија')) {
          meta['studyType'] = val;
        } else if (key.includes('godina studija') || key.includes('година студија') || key === 'godina') {
          meta['studyYear'] = val;
        } else if (key.includes('semestar') || key.includes('семестар')) {
          meta['semester'] = val;
        } else if (key.includes('oblik nastave') || key.includes('облик наставе')) {
          meta['teachingForm'] = val;
        } else if (key === 'grupa' || key === 'група') {
          meta['group'] = val;
        } else if (key.includes('nastavnik') || key.includes('наставник')) {
          meta['instructorName'] = val;
        } else if (key.includes('akademska godina') || key.includes('studijska godina')) {
          meta['academicYear'] = val;
        }
      }
    }
  }

  const warnings: string[] = [];
  if (tableHeaderIdx === -1) {
    throw new Error(
      'Šablon nije prepoznat: nedostaje zaglavlje tabele studenata (Редни број / Презиме / Име / Индекс).'
    );
  }

  const headerRow = cleanRows[tableHeaderIdx];
  // Match exact columns for Prezime vs Ime (note: Prezime is often before Ime!)
  const firstNameIdx = headerRow.findIndex((h) => {
    const l = h.toLowerCase();
    return l === 'име' || l === 'ime' || l.includes('first');
  });
  const lastNameIdx = headerRow.findIndex((h) => {
    const l = h.toLowerCase();
    return l === 'презиме' || l === 'prezime' || l.includes('last');
  });
  const indexIdx = headerRow.findIndex((h) =>
    matchesLabel(h, ['индекс', 'indeks', 'broj indeksa', 'број индекса', 'index'])
  );
  const statusIdx = headerRow.findIndex((h) => matchesLabel(h, ['статус', 'status']));
  const groupColIdx = headerRow.findIndex((h) => matchesLabel(h, ['група', 'grupa', 'group']));

  if (firstNameIdx === -1 || lastNameIdx === -1 || indexIdx === -1) {
    throw new Error('Tabela studenata mora sadržavati kolone: Презиме / Prezime, Име / Ime i Индекс / Indeks.');
  }

  const studyYear = parseInt(meta['studyYear'] || '1', 10) || 1;
  const semester = parseInt(meta['semester'] || '1', 10) || 1;
  const rawGroup = meta['group'] || '1';
  const courseGroup = /^\d+$/.test(rawGroup) ? `Grupa ${rawGroup}` : rawGroup;

  const students: StudentEnrollment[] = [];
  const yearCounts = new Map<string, number>();

  for (let i = tableHeaderIdx + 1; i < cleanRows.length; i++) {
    const row = cleanRows[i];
    const firstName = (row[firstNameIdx] || '').trim();
    const lastName = (row[lastNameIdx] || '').trim();
    const indexNumber = (row[indexIdx] || '').trim();
    const status = statusIdx !== -1 ? (row[statusIdx] || '').trim() : undefined;

    // Skip subheader row like "2  3  4  5  6  7  8  9  10"
    if (!firstName || !lastName || !indexNumber || !/[\/-]/.test(indexNumber)) {
      continue;
    }

    const { enrollmentYear, academicYearLabel } = classifyIndexYear(indexNumber);
    yearCounts.set(academicYearLabel, (yearCounts.get(academicYearLabel) ?? 0) + 1);

    const rowGroup = groupColIdx !== -1 ? row[groupColIdx] : '';
    const assignedGroup =
      studyYear === 1
        ? assignFirstYearGroup(indexNumber, lastName, rowGroup || rawGroup)
        : rowGroup || courseGroup;

    const email = buildStudentEmail(firstName, lastName, authDomain);

    students.push({
      id: `stu-${normalizeAsciiName(indexNumber)}-${normalizeAsciiName(lastName)}-${normalizeAsciiName(firstName)}`,
      firstName,
      lastName,
      indexNumber,
      email,
      enrollmentYear,
      academicYearLabel,
      group: assignedGroup,
      status,
    });
  }

  if (students.length === 0) {
    throw new Error('Lista studenata je prazna nakon parsiranja fajla.');
  }

  // Academic year classification: dominant enrollment year or banner year
  let dominantAcademicYear = meta['academicYear'] || headerYearHint || '';
  if (!dominantAcademicYear) {
    let bestCount = -1;
    for (const [yr, count] of yearCounts.entries()) {
      if (count > bestCount) {
        bestCount = count;
        dominantAcademicYear = yr;
      }
    }
  }

  return {
    courseMeta: {
      name: meta['name'] || 'Nepoznat predmet',
      code: meta['code'] || 'PR-000',
      studyProgram: meta['studyProgram'] || 'Računarstvo i informatika',
      studyType: meta['studyType'] || '1.Ц.А',
      studyYear,
      semester,
      teachingForm: normalizeTeachingForm(meta['teachingForm'] || 'Predavanja'),
      group: courseGroup,
      instructorName: meta['instructorName'] || fallbackInstructor,
      academicYear: dominantAcademicYear || '2025/2026',
    },
    students,
    warnings,
  };
}

export interface StudentAnalyticsRow {
  student: StudentEnrollment;
  arrivals: number;
  absences: number;
  totalSessions: number;
  attendancePercent: number;
  belowThreshold: boolean;
}

export interface SessionAnalyticsPoint {
  sessionId: string;
  label: string;
  date: string;
  activityType: ActivityType;
  groupNumber: string;
  presentCount: number;
  expectedCount: number;
  attendancePercent: number;
}

export interface GroupComparisonRow {
  group: string;
  studentCount: number;
  sessionCount: number;
  averageAttendancePercent: number;
}

export interface CourseAnalyticsSummary {
  courseId: string;
  totalSessions: number;
  averageAttendancePercent: number;
  studentRows: StudentAnalyticsRow[];
  belowThresholdStudents: StudentAnalyticsRow[];
  sessionSeries: SessionAnalyticsPoint[];
  groupComparison: GroupComparisonRow[];
}

export function computeCourseAnalytics(
  course: Course,
  sessions: AttendanceSession[],
  records: AttendanceRecord[],
  thresholdPercent: number
): CourseAnalyticsSummary {
  const courseSessions = sessions
    .filter((s) => s.courseId === course.id && s.status !== 'KREIRANA')
    .sort((a, b) => a.date.localeCompare(b.date));

  const heldSessions = courseSessions.length > 0
    ? courseSessions
    : sessions.filter((s) => s.courseId === course.id).sort((a, b) => a.date.localeCompare(b.date));

  const totalSessions = heldSessions.length;
  const sessionIds = new Set(heldSessions.map((s) => s.id));
  const courseRecords = records.filter(
    (r) => r.courseId === course.id && sessionIds.has(r.sessionId)
  );

  const studentRows: StudentAnalyticsRow[] = course.students.map((student) => {
    const attendedSessionIds = new Set(
      courseRecords
        .filter((r) => r.studentEmail === student.email)
        .map((r) => r.sessionId)
    );
    const arrivals = attendedSessionIds.size;
    const absences = Math.max(0, totalSessions - arrivals);
    const attendancePercent =
      totalSessions > 0 ? Math.round((arrivals / totalSessions) * 1000) / 10 : 0;

    return {
      student,
      arrivals,
      absences,
      totalSessions,
      attendancePercent,
      belowThreshold: totalSessions > 0 && attendancePercent < thresholdPercent,
    };
  });

  studentRows.sort((a, b) => {
    if (b.arrivals !== a.arrivals) return b.arrivals - a.arrivals;
    return a.student.lastName.localeCompare(b.student.lastName, 'bs');
  });

  const belowThresholdStudents = studentRows.filter((row) => row.belowThreshold);

  const sessionSeries: SessionAnalyticsPoint[] = heldSessions.map((session, idx) => {
    const presentSet = new Set(
      courseRecords
        .filter((r) => r.sessionId === session.id)
        .map((r) => r.studentEmail)
    );
    const expectedCount = course.students.length;
    const presentCount = presentSet.size;
    const attendancePercent =
      expectedCount > 0 ? Math.round((presentCount / expectedCount) * 1000) / 10 : 0;

    return {
      sessionId: session.id,
      label: `S${idx + 1} (${session.date.slice(5)})`,
      date: session.date,
      activityType: session.activityType,
      groupNumber: session.groupNumber,
      presentCount,
      expectedCount,
      attendancePercent,
    };
  });

  const groupsMap = new Map<string, StudentEnrollment[]>();
  for (const stu of course.students) {
    const grp = stu.group || course.group || 'Grupa 1';
    const arr = groupsMap.get(grp) ?? [];
    arr.push(stu);
    groupsMap.set(grp, arr);
  }

  const groupComparison: GroupComparisonRow[] = Array.from(groupsMap.entries())
    .sort(([a], [b]) => a.localeCompare(b, 'bs'))
    .map(([group, members]) => {
      const memberEmails = new Set(members.map((m) => m.email));
      const matchingSessions = heldSessions.filter(
        (s) => s.groupNumber === group || s.groupNumber === 'Sve grupe' || groupsMap.size === 1
      );
      const effectiveSessionCount = matchingSessions.length || heldSessions.length;
      const effectiveSessionIds = new Set(
        (matchingSessions.length > 0 ? matchingSessions : heldSessions).map((s) => s.id)
      );

      const totalPossible = members.length * effectiveSessionCount;
      let totalPresent = 0;

      for (const rec of courseRecords) {
        if (memberEmails.has(rec.studentEmail) && effectiveSessionIds.has(rec.sessionId)) {
          totalPresent += 1;
        }
      }

      const avg =
        totalPossible > 0 ? Math.round((totalPresent / totalPossible) * 1000) / 10 : 0;

      return {
        group,
        studentCount: members.length,
        sessionCount: effectiveSessionCount,
        averageAttendancePercent: avg,
      };
    });

  const averageAttendancePercent =
    studentRows.length > 0
      ? Math.round(
          (studentRows.reduce((sum, r) => sum + r.attendancePercent, 0) / studentRows.length) *
            10
        ) / 10
      : 0;

  return {
    courseId: course.id,
    totalSessions,
    averageAttendancePercent,
    studentRows,
    belowThresholdStudents,
    sessionSeries,
    groupComparison,
  };
}

export function flagSessionAnomalies(records: AttendanceRecord[]): AttendanceRecord[] {
  const byIpAndSession = new Map<string, AttendanceRecord[]>();
  for (const rec of records) {
    const key = `${rec.sessionId}::${rec.ipAddress}`;
    const list = byIpAndSession.get(key) ?? [];
    list.push(rec);
    byIpAndSession.set(key, list);
  }

  return records.map((rec) => {
    const key = `${rec.sessionId}::${rec.ipAddress}`;
    const siblings = byIpAndSession.get(key) ?? [];
    if (siblings.length > 1) {
      return {
        ...rec,
        anomalyFlag: `Višestruka prijava sa iste IP adrese (${rec.ipAddress}, ${siblings.length} studenta)`,
      };
    }
    return { ...rec, anomalyFlag: rec.anomalyFlag ?? null };
  });
}
