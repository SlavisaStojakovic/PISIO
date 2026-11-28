import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  LogOut,
  QrCode,
  Radio,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type {
  AttendanceRecord,
  AttendanceSession,
  AuthUser,
  Course,
  SystemSettings,
} from './lib/attendanceCore';
import { DEFAULT_SETTINGS } from './server/seedData';
import { LoginModal } from './components/LoginModal';
import { CoursesView } from './components/CoursesView';
import { LiveSessionView } from './components/LiveSessionView';
import { StudentCheckInView } from './components/StudentCheckInView';
import { AnalyticsView } from './components/AnalyticsView';
import { SecurityTestsView } from './components/SecurityTestsView';

type AppTab =
  | 'courses'
  | 'sessions'
  | 'checkin'
  | 'analytics'
  | 'security';

const TAB_LABELS: Record<AppTab, string> = {
  courses: 'Predmeti i liste',
  sessions: 'Sesije i QR uživo',
  checkin: 'Studentska prijava',
  analytics: 'Analitika i izvoz',
  security: 'Sigurnost i testovi',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('courses');
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SETTINGS);
  const [courses, setCourses] = useState<Course[]>([]);
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);

  const [currentUser, setCurrentUser] = useState<AuthUser>({
    id: 'staff-marko',
    firstName: 'Marko',
    lastName: 'Marković',
    email: 'marko.markovic@etf.unibl.org',
    role: 'STAFF',
    title: 'prof. dr',
  });
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [selectedCourseForSession, setSelectedCourseForSession] = useState<string | undefined>(undefined);
  const [prefilledQrToken, setPrefilledQrToken] = useState<string | undefined>(undefined);

  const loadState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) return;
      const data = await res.json();
      setSettings(data.settings);
      setCourses(data.courses);
      setSessions(data.sessions);
      setRecords(data.records);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const handleSwitchUserEmail = async (email: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    if (res.ok) {
      const data = await res.json();
      setCurrentUser(data.user);
    }
  };

  const navItems: { id: AppTab; label: string; icon: React.ReactNode }[] = [
    { id: 'courses', label: 'Predmeti i liste', icon: <BookOpen className="h-4 w-4" /> },
    { id: 'sessions', label: 'Sesije i QR uživo', icon: <Radio className="h-4 w-4" /> },
    { id: 'checkin', label: 'Studentska prijava', icon: <QrCode className="h-4 w-4" /> },
    { id: 'analytics', label: 'Analitika i izvoz', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'security', label: 'Sigurnost i testovi', icon: <ShieldCheck className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white">
        <div className="flex h-16 items-center border-b border-slate-200 px-5">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('courses');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap"
          >
            QR Prisustvo
          </a>
        </div>

        <nav aria-label="Glavna navigacija" className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Active Institutional OIDC User Panel */}
        <div className="border-t border-slate-200 p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {currentUser.title ? `${currentUser.title} ` : ''}
                {currentUser.firstName} {currentUser.lastName}
              </div>
              <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                {currentUser.email}
              </div>
              <div className="mt-1 text-[11px] font-medium text-blue-900">
                {currentUser.role === 'STAFF' ? 'Zaposleni (Nastavnik)' : `Student · ${currentUser.indexNumber ?? ''}`}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setLoginModalOpen(true)}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <UserCheck className="h-3.5 w-3.5" />
            Promijeni OIDC nalog
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-base font-bold tracking-tight text-slate-900 lg:hidden whitespace-nowrap">
              QR Prisustvo
            </span>
            <span className="hidden text-sm font-medium text-slate-500 lg:inline whitespace-nowrap">
              Evidencija prisustva / <strong className="font-semibold text-slate-900">{TAB_LABELS[activeTab]}</strong>
            </span>
          </div>

          <div className="hidden md:block text-xs text-slate-500 font-mono truncate">
            OIDC Domen: {settings.authDomain} · QR Rotacija: {settings.qrRefreshSeconds}s
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLoginModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 lg:hidden whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              OIDC
            </button>
          </div>
        </header>

        {/* Mobile Nav Strip */}
        <nav
          aria-label="Mobilna navigacija"
          className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 lg:hidden"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  active ? 'bg-blue-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Viewport Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {loading ? (
            <div className="space-y-4">
              <div className="h-8 w-64 animate-pulse rounded-lg bg-slate-200" />
              <div className="h-44 w-full animate-pulse rounded-xl bg-slate-200" />
            </div>
          ) : (
            <>
              {activeTab === 'courses' && (
                <CoursesView
                  courses={courses}
                  settings={settings}
                  isStaff={currentUser.role === 'STAFF'}
                  onCourseImported={() => {
                    void loadState();
                  }}
                  onStartSessionForCourse={(courseId) => {
                    setSelectedCourseForSession(courseId);
                    setActiveTab('sessions');
                  }}
                />
              )}

              {activeTab === 'sessions' && (
                <LiveSessionView
                  courses={courses}
                  sessions={sessions}
                  records={records}
                  settings={settings}
                  currentUser={currentUser}
                  initialCourseId={selectedCourseForSession}
                  onSessionChanged={loadState}
                  onTestQrInStudentView={(token) => {
                    setPrefilledQrToken(token);
                    setActiveTab('checkin');
                  }}
                />
              )}

              {activeTab === 'checkin' && (
                <StudentCheckInView
                  currentUser={currentUser}
                  courses={courses}
                  sessions={sessions}
                  records={records}
                  settings={settings}
                  prefilledToken={prefilledQrToken}
                  onCheckInSuccess={loadState}
                  onSwitchUserEmail={handleSwitchUserEmail}
                />
              )}

              {activeTab === 'analytics' && (
                <AnalyticsView
                  courses={courses}
                  sessions={sessions}
                  records={records}
                  settings={settings}
                />
              )}

              {activeTab === 'security' && (
                <SecurityTestsView
                  settings={settings}
                  onSettingsSaved={loadState}
                />
              )}
            </>
          )}
        </main>
      </div>

      <LoginModal
        isOpen={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        settings={settings}
        currentUser={currentUser}
        onLoginSuccess={(user) => {
          setCurrentUser(user);
          if (user.role === 'STUDENT') {
            setActiveTab('checkin');
          }
        }}
      />
    </div>
  );
}
