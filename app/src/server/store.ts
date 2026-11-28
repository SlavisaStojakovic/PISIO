import fs from 'node:fs';
import path from 'node:path';
import type { Response } from 'express';
import {
  buildStudentEmail,
  flagSessionAnomalies,
  type AttendanceRecord,
  type AttendanceSession,
  type AuthUser,
  type Course,
  type SystemSettings,
} from '../lib/attendanceCore';
import { createSeedDatabase, DEFAULT_SETTINGS } from './seedData';

export interface PersistedState {
  settings: SystemSettings;
  courses: Course[];
  sessions: AttendanceSession[];
  records: AttendanceRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'attendance-store.json');

class AttendanceStore {
  private state: PersistedState;
  private sseClients = new Map<string, Set<Response>>();
  private idempotencyCache = new Map<string, { record: AttendanceRecord; status: number }>();
  private checkInLocks = new Set<string>();

  constructor() {
    this.state = this.loadOrInitialize();
  }

  private loadOrInitialize(): PersistedState {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(raw) as PersistedState;
        if (parsed.courses && parsed.sessions && parsed.records && parsed.settings) {
          return parsed;
        }
      }
    } catch {
      // Fallback to fresh seed if corrupted
    }
    const seed = createSeedDatabase(DEFAULT_SETTINGS.authDomain);
    const fresh: PersistedState = {
      settings: { ...DEFAULT_SETTINGS },
      ...seed,
    };
    this.persist(fresh);
    return fresh;
  }

  private persist(target: PersistedState = this.state): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(DB_FILE, JSON.stringify(target, null, 2), 'utf8');
    } catch {
      // Non-fatal in read-only edge envs
    }
  }

  getSettings(): SystemSettings {
    return { ...this.state.settings };
  }

  updateSettings(partial: Partial<SystemSettings>): SystemSettings {
    const prevDomain = this.state.settings.authDomain;
    this.state.settings = {
      ...this.state.settings,
      ...partial,
      qrRefreshSeconds: Math.max(5, Math.min(300, Number(partial.qrRefreshSeconds ?? this.state.settings.qrRefreshSeconds))),
      attendanceThresholdPercent: Math.max(10, Math.min(100, Number(partial.attendanceThresholdPercent ?? this.state.settings.attendanceThresholdPercent))),
    };

    // Re-bind student email addresses when institutional domain changes
    if (partial.authDomain && partial.authDomain !== prevDomain) {
      const nextDomain = this.state.settings.authDomain;
      const emailRewrites = new Map<string, string>();
      this.state.courses = this.state.courses.map((course) => ({
        ...course,
        students: course.students.map((stu) => {
          const nextEmail = buildStudentEmail(stu.firstName, stu.lastName, nextDomain);
          emailRewrites.set(stu.email, nextEmail);
          return { ...stu, email: nextEmail };
        }),
      }));
      this.state.records = this.state.records.map((rec) => ({
        ...rec,
        studentEmail: emailRewrites.get(rec.studentEmail) ?? rec.studentEmail,
      }));
    }

    this.persist();
    return this.getSettings();
  }

  getCourses(): Course[] {
    return this.state.courses;
  }

  upsertCourse(course: Course): Course {
    const existingIdx = this.state.courses.findIndex(
      (c) => c.code.toLowerCase() === course.code.toLowerCase() && c.academicYear === course.academicYear && c.teachingForm === course.teachingForm
    );
    if (existingIdx >= 0) {
      this.state.courses[existingIdx] = {
        ...course,
        id: this.state.courses[existingIdx].id,
      };
      this.persist();
      return this.state.courses[existingIdx];
    }
    this.state.courses.unshift(course);
    this.persist();
    return course;
  }

  getSessions(): AttendanceSession[] {
    return this.state.sessions;
  }

  getSession(sessionId: string): AttendanceSession | undefined {
    return this.state.sessions.find((s) => s.id === sessionId);
  }

  createSession(session: AttendanceSession): AttendanceSession {
    this.state.sessions.unshift(session);
    this.persist();
    return session;
  }

  activateSession(sessionId: string): AttendanceSession | null {
    const ses = this.state.sessions.find((s) => s.id === sessionId);
    if (!ses) return null;
    ses.status = 'AKTIVNA';
    ses.activatedAt = new Date().toISOString();
    this.persist();
    this.broadcastSessionUpdate(sessionId, { type: 'SESSION_STATUS', session: ses });
    return ses;
  }

  closeSession(sessionId: string): AttendanceSession | null {
    const ses = this.state.sessions.find((s) => s.id === sessionId);
    if (!ses) return null;
    ses.status = 'ZATVORENA';
    ses.closedAt = new Date().toISOString();
    this.persist();
    this.broadcastSessionUpdate(sessionId, { type: 'SESSION_STATUS', session: ses });
    return ses;
  }

  deleteSession(sessionId: string): boolean {
    const idx = this.state.sessions.findIndex((s) => s.id === sessionId);
    if (idx === -1) return false;
    this.state.sessions.splice(idx, 1);
    this.state.records = this.state.records.filter((r) => r.sessionId !== sessionId);
    this.persist();
    return true;
  }

  getRecords(sessionId?: string): AttendanceRecord[] {
    const flagged = flagSessionAnomalies(this.state.records);
    if (!sessionId) return flagged;
    return flagged.filter((r) => r.sessionId === sessionId);
  }

  recordCheckIn(params: {
    sessionId: string;
    studentEmail: string;
    ipAddress: string;
    userAgent: string;
    tokenWindowSlot: number;
    idempotencyKey?: string;
  }): { status: number; code: string; message: string; record?: AttendanceRecord } {
    const { sessionId, studentEmail, ipAddress, userAgent, tokenWindowSlot, idempotencyKey } = params;

    if (idempotencyKey) {
      const cached = this.idempotencyCache.get(idempotencyKey);
      if (cached) {
        return {
          status: 200,
          code: 'IDEMPOTENT_REPLAY',
          message: 'Zahtjev je već ranije uspješno evidentiran (idempotentni ponovni pokušaj nakon mrežnog prekida).',
          record: cached.record,
        };
      }
    }

    const session = this.getSession(sessionId);
    if (!session) {
      return { status: 404, code: 'SESSION_NOT_FOUND', message: 'Sesija nije pronađena.' };
    }

    if (session.status === 'KREIRANA') {
      return { status: 409, code: 'SESSION_NOT_ACTIVE', message: 'Sesija još nije aktivirana od strane nastavnika.' };
    }
    if (session.status === 'ZATVORENA') {
      return { status: 409, code: 'SESSION_CLOSED', message: 'Sesija je zatvorena. Naknadna prijava nije moguća.' };
    }

    const course = this.state.courses.find((c) => c.id === session.courseId);
    if (!course) {
      return { status: 404, code: 'COURSE_NOT_FOUND', message: 'Predmet sesije nije pronađen.' };
    }

    const normalizedEmail = studentEmail.trim().toLowerCase();
    const enrolledStudent = course.students.find((s) => s.email.toLowerCase() === normalizedEmail);
    if (!enrolledStudent) {
      return {
        status: 403,
        code: 'STUDENT_NOT_ENROLLED',
        message: `Student (${normalizedEmail}) nije upisan na predmet "${course.name}".`,
      };
    }

    // Distributed lock equivalent (atomic JS critical section before persistence)
    const lockKey = `${sessionId}::${normalizedEmail}`;
    if (this.checkInLocks.has(lockKey)) {
      return {
        status: 409,
        code: 'CONCURRENT_LOCK_CONFLICT',
        message: 'Prijava za ovog studenta je već u obradi.',
      };
    }

    this.checkInLocks.add(lockKey);
    try {
      const alreadyCheckedIn = this.state.records.find(
        (r) => r.sessionId === sessionId && r.studentEmail.toLowerCase() === normalizedEmail
      );
      if (alreadyCheckedIn) {
        return {
          status: 409,
          code: 'DUPLICATE_CHECKIN',
          message: 'Višestruka prijava odbijena: prisustvo je već evidentirano za ovu sesiju.',
        };
      }

      const newRecord: AttendanceRecord = {
        id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sessionId,
        courseId: course.id,
        studentEmail: enrolledStudent.email,
        studentName: `${enrolledStudent.firstName} ${enrolledStudent.lastName}`,
        indexNumber: enrolledStudent.indexNumber,
        checkedInAt: new Date().toISOString(),
        ipAddress,
        userAgent,
        tokenWindowSlot,
        idempotencyKey,
      };

      this.state.records.unshift(newRecord);
      this.persist();

      if (idempotencyKey) {
        this.idempotencyCache.set(idempotencyKey, { record: newRecord, status: 201 });
      }

      const updatedSessionRecords = this.getRecords(sessionId);
      const enriched = updatedSessionRecords.find((r) => r.id === newRecord.id) ?? newRecord;
      this.broadcastSessionUpdate(sessionId, {
        type: 'ATTENDANCE_ADDED',
        record: enriched,
        records: updatedSessionRecords,
      });

      return {
        status: 201,
        code: 'CHECKIN_RECORDED',
        message: `Prisustvo uspješno evidentirano za ${enrolledStudent.firstName} ${enrolledStudent.lastName} (${enrolledStudent.indexNumber}).`,
        record: enriched,
      };
    } finally {
      this.checkInLocks.delete(lockKey);
    }
  }

  deleteRecord(recordId: string): boolean {
    const idx = this.state.records.findIndex((r) => r.id === recordId);
    if (idx === -1) return false;
    const [removed] = this.state.records.splice(idx, 1);
    this.persist();
    this.broadcastSessionUpdate(removed.sessionId, {
      type: 'ATTENDANCE_REMOVED',
      recordId,
      records: this.getRecords(removed.sessionId),
    });
    return true;
  }

  resetDemoDatabase(): PersistedState {
    const seed = createSeedDatabase(this.state.settings.authDomain);
    this.state = {
      settings: { ...DEFAULT_SETTINGS },
      ...seed,
    };
    this.idempotencyCache.clear();
    this.persist();
    return this.state;
  }

  subscribeSessionStream(sessionId: string, res: Response): void {
    const clients = this.sseClients.get(sessionId) ?? new Set<Response>();
    clients.add(res);
    this.sseClients.set(sessionId, clients);
  }

  unsubscribeSessionStream(sessionId: string, res: Response): void {
    const clients = this.sseClients.get(sessionId);
    if (!clients) return;
    clients.delete(res);
    if (clients.size === 0) {
      this.sseClients.delete(sessionId);
    }
  }

  broadcastSessionUpdate(sessionId: string, payload: unknown): void {
    const clients = this.sseClients.get(sessionId);
    if (!clients) return;
    const dataStr = `data: ${JSON.stringify(payload)}\n\n`;
    for (const res of clients) {
      try {
        res.write(dataStr);
      } catch {
        clients.delete(res);
      }
    }
  }

  findUserByEmail(email: string): AuthUser | null {
    const clean = email.trim().toLowerCase();
    const { staffDomain, authDomain } = this.state.settings;

    if (clean.endsWith(`@${staffDomain.toLowerCase()}`)) {
      const local = clean.split('@')[0];
      const [fn = 'Nastavnik', ln = 'ETF'] = local.split('.');
      const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
      return {
        id: `staff-${local}`,
        firstName: cap(fn),
        lastName: cap(ln),
        email: clean,
        role: 'STAFF',
        title: clean.includes('ana') ? 'doc. dr' : 'prof. dr',
      };
    }

    if (clean.endsWith(`@${authDomain.toLowerCase()}`)) {
      for (const course of this.state.courses) {
        const match = course.students.find((s) => s.email.toLowerCase() === clean);
        if (match) {
          return {
            id: match.id,
            firstName: match.firstName,
            lastName: match.lastName,
            email: match.email,
            role: 'STUDENT',
            indexNumber: match.indexNumber,
          };
        }
      }
      const local = clean.split('@')[0];
      const [fn = 'Student', ln = 'Korisnik'] = local.split('.');
      const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
      return {
        id: `stu-${local}`,
        firstName: cap(fn),
        lastName: cap(ln),
        email: clean,
        role: 'STUDENT',
        indexNumber: 'N/A',
      };
    }

    return null;
  }
}

export const attendanceStore = new AttendanceStore();
