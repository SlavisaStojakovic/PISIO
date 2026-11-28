import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import * as XLSX from 'xlsx';
import QRCode from 'qrcode';
import {
  parseCsvToMatrix,
  parseFacultyRosterMatrix,
  type AttendanceSession,
  type Course,
} from './src/lib/attendanceCore';
import { generateRotatingQrToken, verifyRotatingQrToken } from './src/server/qrTokenEngine';
import { attendanceStore } from './src/server/store';
import { runAutomatedAbuseAndResilienceScenarios } from './src/server/scenarioRunner';

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // 1. State bootstrap
  app.get('/api/state', (_req, res) => {
    const settings = attendanceStore.getSettings();
    res.json({
      settings,
      courses: attendanceStore.getCourses(),
      sessions: attendanceStore.getSessions(),
      records: attendanceStore.getRecords(),
    });
  });

  // 2. OAuth2 / OIDC Institutional Authentication Simulation
  app.post('/api/auth/login', (req, res) => {
    const { email, roleOverride } = req.body as { email?: string; roleOverride?: 'STAFF' | 'STUDENT' };
    if (!email || typeof email !== 'string') {
      res.status(400).json({ error: 'Unesite institucionalnu e-mail adresu.' });
      return;
    }

    const settings = attendanceStore.getSettings();
    const cleanEmail = email.trim().toLowerCase();
    const matched = attendanceStore.findUserByEmail(cleanEmail);

    if (!matched) {
      res.status(401).json({
        error: `OIDC domen odbijen. Koristite nalog sa domena @${settings.staffDomain} (zaposleni) ili ime.prezime@${settings.authDomain} (studenti).`,
      });
      return;
    }

    if (roleOverride && matched.role !== roleOverride) {
      res.status(403).json({
        error: `Nalog ${cleanEmail} pripada kategoriji ${matched.role}, a ne ${roleOverride}.`,
      });
      return;
    }

    res.json({ user: matched, issuer: `https://sso.unibl.org/realms/${settings.authDomain}` });
  });

  // 3. System Settings (Configurable Domain, QR Refresh Interval, Threshold, Circuit Breaker)
  app.put('/api/settings', (req, res) => {
    const updated = attendanceStore.updateSettings(req.body ?? {});
    res.json({ settings: updated, courses: attendanceStore.getCourses(), records: attendanceStore.getRecords() });
  });

  // 4. Faculty Roster Upload (.xlsx or .csv)
  app.post('/api/courses/import', (req, res) => {
    try {
      const { fileName, fileBase64, csvText, instructorEmail } = req.body as {
        fileName?: string;
        fileBase64?: string;
        csvText?: string;
        instructorEmail?: string;
      };

      const settings = attendanceStore.getSettings();
      let matrix: (string | number | undefined | null)[][] = [];

      if (csvText) {
        matrix = parseCsvToMatrix(csvText);
      } else if (fileBase64) {
        const buffer = Buffer.from(fileBase64, 'base64');
        const lowerName = (fileName || '').toLowerCase();
        if (lowerName.endsWith('.csv')) {
          matrix = parseCsvToMatrix(buffer.toString('utf8'));
        } else {
          const wb = XLSX.read(buffer, { type: 'buffer' });
          const firstSheet = wb.Sheets[wb.SheetNames[0]];
          matrix = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: '' }) as (string | number)[][];
        }
      } else {
        res.status(400).json({ error: 'Dostavite .xlsx ili .csv fajl.' });
        return;
      }

      const parsed = parseFacultyRosterMatrix(matrix, settings.authDomain);
      const newCourse: Course = {
        id: `course-${parsed.courseMeta.code.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${parsed.courseMeta.academicYear.replace('/', '-')}-${Date.now().toString().slice(-4)}`,
        name: parsed.courseMeta.name,
        code: parsed.courseMeta.code,
        studyProgram: parsed.courseMeta.studyProgram,
        studyType: parsed.courseMeta.studyType,
        studyYear: parsed.courseMeta.studyYear,
        semester: parsed.courseMeta.semester,
        teachingForm: parsed.courseMeta.teachingForm,
        group: parsed.courseMeta.group,
        academicYear: parsed.courseMeta.academicYear,
        instructorName: parsed.courseMeta.instructorName,
        instructorEmail: instructorEmail || `marko.markovic@${settings.staffDomain}`,
        students: parsed.students,
      };

      const saved = attendanceStore.upsertCourse(newCourse);
      res.status(201).json({ course: saved, warnings: parsed.warnings });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Greška pri parsiranju evidencione liste.',
      });
    }
  });

  // 5. Download Sample Faculty Test File (.csv or .xlsx) matching UNIBL ETF format
  app.get('/api/test-files/:format', (req, res) => {
    const format = req.params.format.toLowerCase();
    const sampleRows = [
      ['УНИВЕРЗИТЕТ У БАЊОЈ ЛУЦИ\nЕлектротехнички факултет'],
      ['ЕВИДЕНЦИЈА О ИЗВОЂЕЊУ НАСТАВЕ ЗА 2025. ГОДИНУ'],
      [],
      ['', '', '', '', '', '', '', 'Предмет', '', 'Шифра', '', 'Студијски програм', '', 'Тип студија', '', 'Година студија', '', 'Семестар', '', 'Облик наставе', '', 'Група'],
      ['', '', '', '', '', '', '', 'Основи рачунарске технике', '', '2228', '', 'Електроенергетика и аутоматика; Електроника и телекомуникације; Рачунарство и информатика', '', '1.Ц.А', '', '1', '', '1', '', 'вјежбе', '', '1'],
      [],
      ['Редни број', 'Презиме', 'Име', 'Индекс', 'Статус', '1', '', '', '', '', '', '', '', '', '', '11', '12', '13', '14', '15'],
      ['', '', '', '', '', '', '2', '', '3', '', '4', '', '5', '', '6', '7', '8', '9', '10'],
      ['1.', 'Алексић', 'Никола', '1217/25', 'Р'],
      ['2.', 'Антељ', 'Јана', '1178/25', 'Р'],
      ['3.', 'Аћимовић', 'Вук', '1244/25', 'Р'],
      ['4.', 'Бабић', 'Габриела', '1103/25', 'Р'],
      ['5.', 'Бојић', 'Горан', '1343/25', 'Р'],
      ['6.', 'Ђурић', 'Дејан', '1105/25', 'Р'],
    ];

    if (format === 'xlsx') {
      const ws = XLSX.utils.aoa_to_sheet(sampleRows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Списак студената');
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="st_spisak_studenata_na_predmetu_aktivnost_2228_ng1_V.xlsx"');
      res.send(buf);
      return;
    }

    const csv = sampleRows
      .map((r) =>
        r
          .map((cell) => {
            const s = String(cell ?? '');
            return s.includes(',') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(',')
      )
      .join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="st_spisak_studenata_na_predmetu_aktivnost_2228_ng1_V.csv"');
    res.send('\uFEFF' + csv);
  });

  // 6. Sessions & Lifecycle
  app.post('/api/sessions', (req, res) => {
    const { courseId, activityType, date, timeSlot, groupNumber, createdByEmail } = req.body as Partial<AttendanceSession>;
    if (!courseId || !activityType || !date || !timeSlot) {
      res.status(400).json({ error: 'Popunite sva obavezna polja sesije.' });
      return;
    }
    const created: AttendanceSession = {
      id: `ses-${Date.now()}`,
      courseId,
      activityType,
      date,
      timeSlot,
      groupNumber: groupNumber || 'Grupa 1',
      status: 'KREIRANA',
      createdAt: new Date().toISOString(),
      createdByEmail: createdByEmail || 'marko.markovic@etf.unibl.org',
    };
    attendanceStore.createSession(created);
    res.status(201).json({ session: created });
  });

  app.post('/api/sessions/:id/activate', (req, res) => {
    const session = attendanceStore.activateSession(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Sesija nije pronađena.' });
      return;
    }
    res.json({ session });
  });

  app.post('/api/sessions/:id/close', (req, res) => {
    const session = attendanceStore.closeSession(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Sesija nije pronađena.' });
      return;
    }
    res.json({ session });
  });

  // 7. Rotating HMAC-SHA256 QR Code Endpoint
  app.get('/api/sessions/:id/qr', async (req, res) => {
    const settings = attendanceStore.getSettings();
    if (settings.circuitBreakerSimOpen) {
      res.status(503).json({
        error: 'CIRCUIT_BREAKER_OPEN',
        message: 'attendance-qr-service je privremeno nedostupan (Resilience4j Circuit Breaker aktivan).',
      });
      return;
    }

    const session = attendanceStore.getSession(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Sesija nije pronađena.' });
      return;
    }
    if (session.status !== 'AKTIVNA') {
      res.status(409).json({
        error: 'SESSION_NOT_ACTIVE',
        message: 'QR kod je dostupan samo dok je sesija AKTIVNA.',
      });
      return;
    }

    const qrResult = generateRotatingQrToken(session.id, settings.qrRefreshSeconds);
    const qrDataUrl = await QRCode.toDataURL(qrResult.token, {
      width: 320,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    });

    res.json({
      sessionId: session.id,
      token: qrResult.token,
      qrDataUrl,
      slot: qrResult.payload.slot,
      expiresAt: qrResult.payload.exp,
      secondsRemaining: qrResult.secondsRemaining,
      windowSeconds: qrResult.windowSeconds,
    });
  });

  // 8. Real-Time SSE Dashboard Stream
  app.get('/api/sessions/:id/stream', (req, res) => {
    const sessionId = req.params.id;
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    attendanceStore.subscribeSessionStream(sessionId, res);
    res.write(
      `data: ${JSON.stringify({
        type: 'SNAPSHOT',
        session: attendanceStore.getSession(sessionId),
        records: attendanceStore.getRecords(sessionId),
      })}\n\n`
    );

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
      }
    }, 15000);

    req.on('close', () => {
      clearInterval(heartbeat);
      attendanceStore.unsubscribeSessionStream(sessionId, res);
    });
  });

  // 9. Student Check-In (Multi-layer Validation + Forensic Metadata)
  app.post('/api/attendance/checkin', (req, res) => {
    const settings = attendanceStore.getSettings();
    if (settings.circuitBreakerSimOpen) {
      res.status(503).json({
        code: 'CIRCUIT_BREAKER_OPEN',
        error: 'Servis za evidenciju prisustva je privremeno nedostupan (API Gateway Fallback HTTP 503). Pokušajte ponovo za nekoliko sekundi.',
      });
      return;
    }

    const { token, studentEmail, simulatedIp, simulatedUserAgent } = req.body as {
      token?: string;
      studentEmail?: string;
      simulatedIp?: string;
      simulatedUserAgent?: string;
    };
    const idempotencyKey = (req.headers['idempotency-key'] as string | undefined) || undefined;

    if (!token || !studentEmail) {
      res.status(400).json({ error: 'Nedostaje QR token ili institucionalni e-mail studenta.' });
      return;
    }

    const verification = verifyRotatingQrToken(
      token,
      null,
      settings.qrRefreshSeconds,
      Date.now(),
      settings.allowPreviousWindowGrace
    );

    if (!verification.valid || !verification.payload) {
      res.status(401).json({
        code: verification.reason,
        error: verification.message,
      });
      return;
    }

    const forwarded = req.headers['x-forwarded-for'];
    const rawIp =
      simulatedIp ||
      (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : req.socket.remoteAddress) ||
      '127.0.0.1';
    const userAgent =
      simulatedUserAgent ||
      (req.headers['user-agent'] as string | undefined) ||
      'Unknown Client';

    const outcome = attendanceStore.recordCheckIn({
      sessionId: verification.payload.sid,
      studentEmail,
      ipAddress: rawIp,
      userAgent,
      tokenWindowSlot: verification.payload.slot,
      idempotencyKey,
    });

    if (outcome.status >= 400) {
      res.status(outcome.status).json({ code: outcome.code, error: outcome.message });
      return;
    }

    res.status(outcome.status).json({
      code: outcome.code,
      message: outcome.message,
      record: outcome.record,
    });
  });

  // 10. Remove Invalid / Suspicious Entry
  app.delete('/api/attendance/:recordId', (req, res) => {
    const ok = attendanceStore.deleteRecord(req.params.recordId);
    if (!ok) {
      res.status(404).json({ error: 'Zapis prisustva nije pronađen.' });
      return;
    }
    res.json({ deleted: true, recordId: req.params.recordId });
  });

  // 11. Run Automated Abuse & Fault-Tolerance Scenarios
  app.post('/api/scenarios/run', async (_req, res) => {
    const report = await runAutomatedAbuseAndResilienceScenarios();
    res.json(report);
  });

  // 12. Reset Demo Data
  app.post('/api/demo/reset', (_req, res) => {
    const reset = attendanceStore.resetDemoDatabase();
    res.json(reset);
  });

  // Vite Dev Middleware or Static Prod Serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`QR Prisustvo server aktivan na http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup error:', err);
  process.exit(1);
});
