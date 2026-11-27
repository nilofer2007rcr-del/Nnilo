import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  LayoutDashboard,
  Menu,
  Play,
  Video,
  X,
} from 'lucide-react';
import { DashboardPage } from './pages/DashboardPage';
import { ExerciseLibraryPage } from './pages/ExerciseLibraryPage';
import { LiveMonitorPage } from './pages/LiveMonitorPage';
import { ProgressReportPage } from './pages/ProgressReportPage';
import { AppPage, ExerciseId, SessionRecord } from './types/rehab';
import { clearSessions, loadSessions, saveSession } from './utils/storage';

const NAV_ITEMS: Array<{
  id: AppPage;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'exercises', label: 'Exercise Library', icon: BookOpen },
  { id: 'monitor', label: 'Live Monitor', icon: Video },
  { id: 'reports', label: 'Progress Reports', icon: BarChart3 },
];

const PAGE_TITLES: Record<AppPage, string> = {
  dashboard: 'Dashboard',
  exercises: 'Exercise Library',
  monitor: 'Live Camera Monitoring',
  reports: 'Progress Reports',
};

export default function App() {
  const [activePage, setActivePage] = useState<AppPage>('dashboard');
  const [selectedExerciseId, setSelectedExerciseId] =
    useState<ExerciseId>('shoulder_raises');
  const [sessions, setSessions] = useState<SessionRecord[]>(() =>
    loadSessions()
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleStartExercise = (exerciseId: ExerciseId) => {
    setSelectedExerciseId(exerciseId);
    setActivePage('monitor');
    setMobileMenuOpen(false);
  };

  const handleNavigate = (page: AppPage) => {
    setActivePage(page);
    setMobileMenuOpen(false);
  };

  const handleSaveSession = (record: SessionRecord) => {
    const updated = saveSession(record);
    setSessions(updated);
  };

  const handleClearSessions = () => {
    const updated = clearSessions();
    setSessions(updated);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-100 px-6">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-600 text-white">
            <Activity className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            RehabSense
          </span>
        </div>

        <nav
          aria-label="Primary navigation"
          className="flex-1 space-y-1 px-3 py-5"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-sky-50 text-sky-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-sky-600' : 'text-slate-400'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 p-4 text-[11px] leading-relaxed text-slate-500">
          AI-assisted physiotherapy movement monitoring. Supports rehabilitation
          training; does not replace professional medical assessment.
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-64 flex-col bg-white shadow-xl">
            <div className="flex h-14 items-center justify-between border-b border-slate-100 px-5">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-600 text-white">
                  <Activity className="h-4 w-4" aria-hidden="true" />
                </div>
                <span className="font-display text-base font-bold text-slate-900">
                  RehabSense
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 space-y-1 px-3 py-4">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-sky-50 text-sky-800'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? 'text-sky-600' : 'text-slate-400'
                      }`}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:h-16 sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-display font-bold text-slate-900 lg:hidden whitespace-nowrap">
                RehabSense
              </span>
              <span className="text-slate-300 lg:hidden" aria-hidden="true">
                /
              </span>
              <span className="hidden text-slate-400 lg:inline whitespace-nowrap">
                RehabSense
              </span>
              <span className="hidden text-slate-300 lg:inline" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-slate-800 truncate">
                {PAGE_TITLES[activePage]}
              </span>
            </div>
          </div>

          <div className="shrink-0">
            {activePage !== 'monitor' ? (
              <button
                type="button"
                onClick={() => handleStartExercise(selectedExerciseId)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Live Monitor
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleNavigate('reports')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                Progress Reports
              </button>
            )}
          </div>
        </header>

        {/* Active Page Viewport */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {activePage === 'dashboard' && (
            <DashboardPage
              sessions={sessions}
              onStartExercise={handleStartExercise}
              onNavigate={handleNavigate}
            />
          )}

          {activePage === 'exercises' && (
            <ExerciseLibraryPage onStartExercise={handleStartExercise} />
          )}

          {activePage === 'monitor' && (
            <LiveMonitorPage
              selectedExerciseId={selectedExerciseId}
              onSelectExercise={setSelectedExerciseId}
              onSaveSession={handleSaveSession}
              onViewReports={() => handleNavigate('reports')}
            />
          )}

          {activePage === 'reports' && (
            <ProgressReportPage
              sessions={sessions}
              onClearSessions={handleClearSessions}
              onStartExercise={handleStartExercise}
            />
          )}
        </main>
      </div>
    </div>
  );
}
