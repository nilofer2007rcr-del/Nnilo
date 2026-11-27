import React from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Clock,
  Play,
  ShieldCheck,
  Target,
  AlertTriangle,
} from 'lucide-react';
import { EXERCISES } from '../data/exercises';
import { AppPage, ExerciseId, SessionRecord } from '../types/rehab';
import { formatMinutesLabel } from '../utils/storage';

interface DashboardPageProps {
  sessions: SessionRecord[];
  onStartExercise: (exerciseId: ExerciseId) => void;
  onNavigate: (page: AppPage) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  sessions,
  onStartExercise,
  onNavigate,
}) => {
  const totalReps = sessions.reduce((sum, s) => sum + s.totalReps, 0);
  const totalSeconds = sessions.reduce((sum, s) => sum + s.durationSeconds, 0);
  const avgAccuracy =
    sessions.length > 0
      ? Math.round(
          sessions.reduce((sum, s) => sum + s.accuracyPercent, 0) /
            sessions.length
        )
      : null;

  const totalErrorAlerts = sessions.reduce(
    (sum, s) =>
      sum + Object.values(s.errorCounts).reduce((eSum, c) => eSum + c, 0),
    0
  );

  const recentSessions = sessions.slice(0, 5);

  return (
    <div className="space-y-8">
      {/* Clinical Overview Header */}
      <section className="flex flex-col gap-5 rounded-xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-2xl space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-teal-700">
            <span>Rehabilitation Monitoring</span>
            <span aria-hidden="true">·</span>
            <span>Real-Time Pose Kinematics</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl [text-wrap:balance]">
            Patient Movement &amp; Posture Overview
          </h1>
          <p className="text-sm leading-relaxed text-slate-600">
            Track joint-angle precision, repetition completion, and real-time
            form corrections during guided physiotherapy sessions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('exercises')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            Browse Exercises
          </button>
          <button
            type="button"
            onClick={() => onStartExercise('shoulder_raises')}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            Start Live Session
          </button>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section aria-label="Key performance metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Movement Accuracy</span>
            <Target className="h-4 w-4 text-teal-600" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {avgAccuracy !== null ? `${avgAccuracy}%` : '—'}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {sessions.length > 0
              ? `Across ${sessions.length} recorded ${sessions.length === 1 ? 'session' : 'sessions'}`
              : 'Complete a session to compute score'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Repetitions</span>
            <Activity className="h-4 w-4 text-sky-600" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {totalReps}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Tracked via automated joint-angle cycles
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Active Therapy Time</span>
            <Clock className="h-4 w-4 text-sky-600" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {totalSeconds > 0 ? formatMinutesLabel(totalSeconds) : '0m'}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Cumulative monitored exercise duration
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Form Alerts Triggered</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {totalErrorAlerts}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Posture or range-of-motion corrections
          </p>
        </div>
      </section>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Quick-Launch Prescribed Exercises */}
        <section className="rounded-xl border border-slate-200 bg-white lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Prescribed Exercise Protocols
              </h2>
              <p className="text-xs text-slate-500">
                Select an exercise to launch real-time skeletal tracking
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('exercises')}
              className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:text-sky-800 whitespace-nowrap shrink-0"
            >
              View Library
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {EXERCISES.map((exercise) => (
              <div
                key={exercise.id}
                className="flex items-center justify-between gap-4 px-6 py-3.5 transition-colors hover:bg-slate-50/70"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">
                    {exercise.name}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{exercise.region}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Target {exercise.targetAngleLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {exercise.defaultTargetReps} reps
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onStartExercise(exercise.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-medium text-sky-700 transition-colors hover:bg-sky-100 whitespace-nowrap shrink-0"
                >
                  <Play className="h-3 w-3" aria-hidden="true" />
                  Monitor
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Recent Session Summaries */}
        <section className="flex flex-col rounded-xl border border-slate-200 bg-white lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Recent Session History
              </h2>
              <p className="text-xs text-slate-500">
                Completed live monitoring and video analysis sessions
              </p>
            </div>
            {sessions.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:text-sky-800 whitespace-nowrap shrink-0"
              >
                Full Report
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {recentSessions.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                <BarChart3 className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-slate-900">
                No sessions recorded yet
              </h3>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
                Start a live webcam monitoring session or analyze an exercise
                video to record repetitions, accuracy, and posture metrics.
              </p>
              <button
                type="button"
                onClick={() => onStartExercise('shoulder_raises')}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-700 whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Launch Live Monitor
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                    <th className="px-6 py-3 font-medium">Exercise</th>
                    <th className="px-3 py-3 text-right font-medium">Reps</th>
                    <th className="px-3 py-3 text-right font-medium">Accuracy</th>
                    <th className="px-6 py-3 text-right font-medium">Duration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentSessions.map((session) => {
                    const isGood = session.accuracyPercent >= 80;
                    return (
                      <tr
                        key={session.id}
                        className="transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-6 py-3">
                          <div className="font-medium text-slate-900">
                            {session.exerciseName}
                          </div>
                          <div className="text-xs text-slate-500">
                            {new Date(session.startedAt).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                          {session.totalReps}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                          <span
                            className={
                              isGood ? 'text-emerald-700' : 'text-red-700'
                            }
                          >
                            {session.accuracyPercent}%
                          </span>
                        </td>
                        <td className="px-6 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                          {formatMinutesLabel(session.durationSeconds)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Clinical Disclaimer */}
      <footer className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 text-xs text-slate-600">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
        <p className="leading-relaxed">
          <span className="font-semibold text-slate-800">
            Clinical Support Notice:
          </span>{' '}
          RehabSense is an AI-assisted physiotherapy movement monitoring tool
          designed to support patients and clinicians during guided
          rehabilitation exercises. It provides kinematic feedback and does not
          replace professional medical diagnosis or clinical assessment.
        </p>
      </footer>
    </div>
  );
};
