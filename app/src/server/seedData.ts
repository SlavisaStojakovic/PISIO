import {
  assignFirstYearGroup,
  buildStudentEmail,
  classifyIndexYear,
  type AttendanceRecord,
  type AttendanceSession,
  type Course,
  type StudentEnrollment,
  type SystemSettings,
} from '../lib/attendanceCore';

export const DEFAULT_SETTINGS: SystemSettings = {
  authDomain: 'student.etf.unibl.org',
  staffDomain: 'etf.unibl.org',
  qrRefreshSeconds: 15,
  attendanceThresholdPercent: 70,
  allowPreviousWindowGrace: false,
  circuitBreakerSimOpen: false,
};

function makeStudent(
  firstName: string,
  lastName: string,
  indexNumber: string,
  studyYear: number,
  domain: string,
  explicitGroup?: string,
  status = 'Р'
): StudentEnrollment {
  const { enrollmentYear, academicYearLabel } = classifyIndexYear(indexNumber);
  const group =
    studyYear === 1
      ? assignFirstYearGroup(indexNumber, lastName, explicitGroup)
      : explicitGroup || 'Grupa 1';

  return {
    id: `stu-${indexNumber.replace(/[^a-zA-Z0-9]/g, '')}-${lastName.toLowerCase()}`,
    firstName,
    lastName,
    indexNumber,
    email: buildStudentEmail(firstName, lastName, domain),
    enrollmentYear,
    academicYearLabel,
    group,
    status,
  };
}

export function createSeedDatabase(domain = DEFAULT_SETTINGS.authDomain): {
  courses: Course[];
  sessions: AttendanceSession[];
  records: AttendanceRecord[];
} {
  // Real subset from st_spisak_studenata_na_predmetu_aktivnost_2228_ng1_V.xlsx (all 3 1st-year index prefixes: 11xx, 12xx, 13xx)
  const ortStudents: StudentEnrollment[] = [
    makeStudent('Никола', 'Алексић', '1217/25', 1, domain),
    makeStudent('Јана', 'Антељ', '1178/25', 1, domain),
    makeStudent('Вук', 'Аћимовић', '1244/25', 1, domain),
    makeStudent('Габриела', 'Бабић', '1103/25', 1, domain),
    makeStudent('Тамара', 'Балаћ', '1113/25', 1, domain),
    makeStudent('Горан', 'Бојић', '1343/25', 1, domain),
    makeStudent('Филип', 'Бороја', '1304/25', 1, domain),
    makeStudent('Дејан', 'Ђурић', '1105/25', 1, domain),
    makeStudent('Владан', 'Вукота', '1316/25', 1, domain),
    makeStudent('Лука', 'Мудреновић', '1101/25', 1, domain),
    makeStudent('Анђело', 'Голић', '11110/25', 1, domain),
    makeStudent('Амар', 'Икановић', '1349/25', 1, domain),
  ];

  // Real 4th-year courses: 2296, 2277, 2278
  const pisioStudents: StudentEnrollment[] = [
    makeStudent('Петар', 'Човић', '1104/22', 4, domain, 'Grupa 1'),
    makeStudent('Милица', 'Јовановић', '1112/22', 4, domain, 'Grupa 1'),
    makeStudent('Никола', 'Петровић', '1118/22', 4, domain, 'Grupa 1'),
    makeStudent('Јелена', 'Ковачевић', '1125/22', 4, domain, 'Grupa 1'),
    makeStudent('Ђорђе', 'Шешић', '1131/22', 4, domain, 'Grupa 1'),
    makeStudent('Теодора', 'Савић', '1140/22', 4, domain, 'Grupa 2'),
    makeStudent('Лука', 'Вуковић', '1149/22', 4, domain, 'Grupa 2'),
    makeStudent('Сара', 'Бабић', '1153/22', 4, domain, 'Grupa 2'),
    makeStudent('Стефан', 'Томић', '1161/22', 4, domain, 'Grupa 2'),
    makeStudent('Ања', 'Лукић', '1170/22', 4, domain, 'Grupa 2'),
  ];

  const p2Students: StudentEnrollment[] = ortStudents.slice(0, 9);
  const icrStudents: StudentEnrollment[] = pisioStudents.slice(0, 8);
  const isStudents: StudentEnrollment[] = pisioStudents.slice(0, 8);

  const rmPrevYearStudents: StudentEnrollment[] = [
    makeStudent('Борис', 'Кнежевић', '1042/21', 3, domain, 'Grupa 1'),
    makeStudent('Марија', 'Гајић', '1051/21', 3, domain, 'Grupa 1'),
    makeStudent('Данило', 'Милошевић', '1064/21', 3, domain, 'Grupa 1'),
    makeStudent('Кристина', 'Поповић', '1073/21', 3, domain, 'Grupa 1'),
    makeStudent('Огњен', 'Ристић', '1088/21', 3, domain, 'Grupa 2'),
    makeStudent('Мина', 'Стојановић', '1092/21', 3, domain, 'Grupa 2'),
  ];

  const courses: Course[] = [
    {
      id: 'course-2296-2025',
      name: 'Пројектовање информационих система у интернет окружењу',
      code: '2296',
      studyProgram: 'Рачунарство и информатика',
      studyType: '1.Ц.А',
      studyYear: 4,
      semester: 8,
      teachingForm: 'Laboratorijske vježbe',
      group: 'Grupa 1',
      academicYear: '2025/2026',
      instructorName: 'prof. dr Marko Marković',
      instructorEmail: 'marko.markovic@etf.unibl.org',
      students: pisioStudents,
    },
    {
      id: 'course-2228-2025',
      name: 'Основи рачунарске технике',
      code: '2228',
      studyProgram: 'Електроенергетика и аутоматика; Електроника и телекомуникације; Рачунарство и информатика',
      studyType: '1.Ц.А',
      studyYear: 1,
      semester: 1,
      teachingForm: 'Auditorne vježbe',
      group: 'Grupa 1',
      academicYear: '2025/2026',
      instructorName: 'doc. dr Ana Petrović',
      instructorEmail: 'ana.petrovic@etf.unibl.org',
      students: ortStudents,
    },
    {
      id: 'course-2235-2025',
      name: 'Програмирање 2',
      code: '2235',
      studyProgram: 'Електроенергетика и аутоматика; Електроника и телекомуникације; Рачунарство и информатика',
      studyType: '1.Ц.А',
      studyYear: 1,
      semester: 2,
      teachingForm: 'Auditorne vježbe',
      group: 'Grupa 1',
      academicYear: '2025/2026',
      instructorName: 'doc. dr Ana Petrović',
      instructorEmail: 'ana.petrovic@etf.unibl.org',
      students: p2Students,
    },
    {
      id: 'course-2277-2025',
      name: 'Интеракција човјек - рачунар',
      code: '2277',
      studyProgram: 'Рачунарство и информатика',
      studyType: '1.Ц.А',
      studyYear: 4,
      semester: 7,
      teachingForm: 'Laboratorijske vježbe',
      group: 'Grupa 1',
      academicYear: '2025/2026',
      instructorName: 'prof. dr Marko Marković',
      instructorEmail: 'marko.markovic@etf.unibl.org',
      students: icrStudents,
    },
    {
      id: 'course-2278-2025',
      name: 'Информациони системи',
      code: '2278',
      studyProgram: 'Рачунарство и информатика',
      studyType: '1.Ц.А',
      studyYear: 4,
      semester: 7,
      teachingForm: 'Laboratorijske vježbe',
      group: 'Grupa 1',
      academicYear: '2025/2026',
      instructorName: 'prof. dr Marko Marković',
      instructorEmail: 'marko.markovic@etf.unibl.org',
      students: isStudents,
    },
    {
      id: 'course-rm-2024',
      name: 'Рачунарске мреже',
      code: '2241',
      studyProgram: 'Рачунарство и информатика',
      studyType: '1.Ц.А',
      studyYear: 3,
      semester: 5,
      teachingForm: 'Laboratorijske vježbe',
      group: 'Grupa 1',
      academicYear: '2024/2025',
      instructorName: 'prof. dr Marko Marković',
      instructorEmail: 'marko.markovic@etf.unibl.org',
      students: rmPrevYearStudents,
    },
  ];

  const sessions: AttendanceSession[] = [
    {
      id: 'ses-2296-01',
      courseId: 'course-2296-2025',
      activityType: 'Laboratorijske vježbe',
      date: '2026-10-06',
      timeSlot: '10:15 - 12:00',
      groupNumber: 'Grupa 1',
      status: 'ZATVORENA',
      createdAt: '2026-10-06T10:10:00Z',
      activatedAt: '2026-10-06T10:15:00Z',
      closedAt: '2026-10-06T12:00:00Z',
      createdByEmail: 'marko.markovic@etf.unibl.org',
    },
    {
      id: 'ses-2296-02',
      courseId: 'course-2296-2025',
      activityType: 'Laboratorijske vježbe',
      date: '2026-10-13',
      timeSlot: '10:15 - 12:00',
      groupNumber: 'Grupa 1',
      status: 'ZATVORENA',
      createdAt: '2026-10-13T10:10:00Z',
      activatedAt: '2026-10-13T10:15:00Z',
      closedAt: '2026-10-13T12:00:00Z',
      createdByEmail: 'marko.markovic@etf.unibl.org',
    },
    {
      id: 'ses-2296-03',
      courseId: 'course-2296-2025',
      activityType: 'Laboratorijske vježbe',
      date: '2026-10-20',
      timeSlot: '12:15 - 14:00',
      groupNumber: 'Grupa 2',
      status: 'ZATVORENA',
      createdAt: '2026-10-20T12:10:00Z',
      activatedAt: '2026-10-20T12:15:00Z',
      closedAt: '2026-10-20T14:00:00Z',
      createdByEmail: 'marko.markovic@etf.unibl.org',
    },
    {
      id: 'ses-2296-04',
      courseId: 'course-2296-2025',
      activityType: 'Predavanje',
      date: '2026-10-27',
      timeSlot: '10:15 - 12:00',
      groupNumber: 'Grupa 1',
      status: 'ZATVORENA',
      createdAt: '2026-10-27T10:10:00Z',
      activatedAt: '2026-10-27T10:15:00Z',
      closedAt: '2026-10-27T12:00:00Z',
      createdByEmail: 'marko.markovic@etf.unibl.org',
    },
    {
      id: 'ses-2296-live',
      courseId: 'course-2296-2025',
      activityType: 'Laboratorijske vježbe',
      date: '2026-11-25',
      timeSlot: '10:15 - 12:00',
      groupNumber: 'Grupa 1',
      status: 'AKTIVNA',
      createdAt: '2026-11-25T10:10:00Z',
      activatedAt: '2026-11-25T10:15:00Z',
      createdByEmail: 'marko.markovic@etf.unibl.org',
    },
    // ORT 2228 1st-year group sessions across 11xx, 12xx, 13xx
    {
      id: 'ses-2228-01',
      courseId: 'course-2228-2025',
      activityType: 'Auditorne vježbe',
      date: '2026-10-08',
      timeSlot: '08:15 - 10:00',
      groupNumber: 'Grupa 1 (11xx)',
      status: 'ZATVORENA',
      createdAt: '2026-10-08T08:10:00Z',
      activatedAt: '2026-10-08T08:15:00Z',
      closedAt: '2026-10-08T10:00:00Z',
      createdByEmail: 'ana.petrovic@etf.unibl.org',
    },
    {
      id: 'ses-2228-02',
      courseId: 'course-2228-2025',
      activityType: 'Auditorne vježbe',
      date: '2026-10-08',
      timeSlot: '10:15 - 12:00',
      groupNumber: 'Grupa 2 (12xx)',
      status: 'ZATVORENA',
      createdAt: '2026-10-08T10:10:00Z',
      activatedAt: '2026-10-08T10:15:00Z',
      closedAt: '2026-10-08T12:00:00Z',
      createdByEmail: 'ana.petrovic@etf.unibl.org',
    },
    {
      id: 'ses-2228-03',
      courseId: 'course-2228-2025',
      activityType: 'Auditorne vježbe',
      date: '2026-10-15',
      timeSlot: '12:15 - 14:00',
      groupNumber: 'Grupa 3 (13xx)',
      status: 'ZATVORENA',
      createdAt: '2026-10-15T12:10:00Z',
      activatedAt: '2026-10-15T12:15:00Z',
      closedAt: '2026-10-15T14:00:00Z',
      createdByEmail: 'ana.petrovic@etf.unibl.org',
    },
    // RM 2024/2025
    {
      id: 'ses-rm-01',
      courseId: 'course-rm-2024',
      activityType: 'Laboratorijske vježbe',
      date: '2025-11-10',
      timeSlot: '14:15 - 16:00',
      groupNumber: 'Grupa 1',
      status: 'ZATVORENA',
      createdAt: '2025-11-10T14:10:00Z',
      activatedAt: '2025-11-10T14:15:00Z',
      closedAt: '2025-11-10T16:00:00Z',
      createdByEmail: 'marko.markovic@etf.unibl.org',
    },
  ];

  const records: AttendanceRecord[] = [];
  const pushRec = (
    id: string,
    sessionId: string,
    courseId: string,
    stu: StudentEnrollment,
    checkedInAt: string,
    ipAddress: string,
    userAgent = 'Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile'
  ) => {
    records.push({
      id,
      sessionId,
      courseId,
      studentEmail: stu.email,
      studentName: `${stu.firstName} ${stu.lastName}`,
      indexNumber: stu.indexNumber,
      checkedInAt,
      ipAddress,
      userAgent,
      tokenWindowSlot: 1001,
    });
  };

  const pisioMatrix: Record<string, number[]> = {
    'ses-2296-01': [0, 1, 2, 3, 4, 5, 6, 7, 8],
    'ses-2296-02': [0, 1, 2, 3, 4, 5, 7, 8],
    'ses-2296-03': [0, 1, 2, 4, 5, 6, 7],
    'ses-2296-04': [0, 1, 2, 3, 5, 6, 9],
  };

  for (const [sesId, idxs] of Object.entries(pisioMatrix)) {
    const ses = sessions.find((s) => s.id === sesId)!;
    idxs.forEach((stuIdx, i) => {
      const stu = pisioStudents[stuIdx];
      pushRec(
        `rec-${sesId}-${stuIdx}`,
        sesId,
        'course-2296-2025',
        stu,
        `${ses.date}T10:${String(16 + i).padStart(2, '0')}:12Z`,
        `10.42.1.${20 + stuIdx}`
      );
    });
  }

  // Active live session with shared-IP anomaly demo
  pushRec('rec-live-1', 'ses-2296-live', 'course-2296-2025', pisioStudents[1], '2026-11-25T10:16:05Z', '10.42.2.15');
  pushRec('rec-live-2', 'ses-2296-live', 'course-2296-2025', pisioStudents[2], '2026-11-25T10:16:18Z', '10.42.2.24');
  pushRec('rec-live-3', 'ses-2296-live', 'course-2296-2025', pisioStudents[5], '2026-11-25T10:16:40Z', '10.12.44.81', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1) Safari/605.1');
  pushRec('rec-live-4', 'ses-2296-live', 'course-2296-2025', pisioStudents[6], '2026-11-25T10:16:43Z', '10.12.44.81', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1) Safari/605.1');

  // ORT 2228 group records
  ortStudents.forEach((stu, i) => {
    if (stu.group === 'Grupa 1 (11xx)') {
      pushRec(`rec-ort1-${i}`, 'ses-2228-01', 'course-2228-2025', stu, `2026-10-08T08:${16 + i}:10Z`, `10.44.1.${10 + i}`);
    } else if (stu.group === 'Grupa 2 (12xx)' && i % 2 === 0) {
      pushRec(`rec-ort2-${i}`, 'ses-2228-02', 'course-2228-2025', stu, `2026-10-08T10:${16 + i}:10Z`, `10.44.2.${10 + i}`);
    } else if (stu.group === 'Grupa 3 (13xx)') {
      pushRec(`rec-ort3-${i}`, 'ses-2228-03', 'course-2228-2025', stu, `2026-10-15T12:${16 + i}:10Z`, `10.44.3.${10 + i}`);
    }
  });

  // RM 2024/2025
  [0, 1, 2, 3, 4].forEach((idx, i) => {
    pushRec(`rec-rm1-${idx}`, 'ses-rm-01', 'course-rm-2024', rmPrevYearStudents[idx], `2025-11-10T14:${16 + i}:00Z`, `10.48.1.${10 + idx}`);
  });

  return { courses, sessions, records };
}
