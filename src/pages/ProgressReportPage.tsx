import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Download,
  Play,
  Trash2,
} from 'lucide-react';
import { EXERCISES } from '../data/exercises';
import { ExerciseId, SessionRecord } from '../types/rehab';
import { exportSessionsCsv, formatMinutesLabel } from '../utils/storage';

interface ProgressReportPageProps {
  sessions: SessionRecord[];
  onClearSessions: () => void;
  onStartExercise: (id: ExerciseId) => void;
}

export const ProgressReportPage: React.FC<ProgressReportPageProps> = ({
  sessions,
  onClearSessions,
  onStartExercise,
}) => {
  const [exerciseFilter, setExerciseFilter] = useState<'all' | ExerciseId>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  const filteredSessions = useMemo(() => {
    if (exerciseFilter === 'all') return sessions;
    return sessions.filter((s) => s.exerciseId === exerciseFilter);
  }, [sessions, exerciseFilter]);

  const stats = useMemo(() => {
    if (filteredSessions.length === 0) {
      return {
        avgAccuracy: 0,
        totalReps: 0,
        correctReps: 0,
        totalSeconds: 0,
        errorBreakdown: [] as Array<[string, number]>,
        totalErrors: 0,
      };
    }

    const totalReps = filteredSessions.reduce((sum, s) => sum + s.totalReps, 0);
    const correctReps = filteredSessions.reduce(
      (sum, s) => sum + s.correctReps,
      0
    );
    const totalSeconds = filteredSessions.reduce(
      (sum, s) => sum + s.durationSeconds,
      0
    );
    const avgAccuracy = Math.round(
      filteredSessions.reduce((sum, s) => sum + s.accuracyPercent, 0) /
        filteredSessions.length
    );

    const errorMap: Record<string, number> = {};
    for (const s of filteredSessions) {
      for (const [err, count] of Object.entries(s.errorCounts)) {
        errorMap[err] = (errorMap[err] ?? 0) + count;
      }
    }
    const errorBreakdown = Object.entries(errorMap).sort((a, b) => b[1] - a[1]);
    const totalErrors = errorBreakdown.reduce((sum, [, c]) => sum + c, 0);

    return {
      avgAccuracy,
      totalReps,
      correctReps,
      totalSeconds,
      errorBreakdown,
      totalErrors,
    };
  }, [filteredSessions]);

  // Chronological order for trend chart (oldest -> newest)
  const chartSessions = useMemo(
    () => [...filteredSessions].slice(0, 12).reverse(),
    [filteredSessions]
  );

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Rehabilitation Progress Report
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Longitudinal movement accuracy, repetition output, and posture error
            frequency across recorded sessions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter report by exercise"
            value={exerciseFilter}
            onChange={(e) =>
              setExerciseFilter(e.target.value as 'all' | ExerciseId)
            }
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
          >
            <option value="all">All Exercises</option>
            {EXERCISES.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name}
              </option>
            ))}
          </select>

          {sessions.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => exportSessionsCsv(filteredSessions)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export CSV
              </button>

              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 whitespace-nowrap shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear History
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClearSessions();
                      setConfirmClear(false);
                    }}
                    className="rounded-lg bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700 whitespace-nowrap"
                  >
                    Confirm Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {filteredSessions.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            <BarChart3 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            {sessions.length === 0
              ? 'No rehabilitation sessions recorded yet'
              : 'No sessions for this exercise filter'}
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-slate-500">
            {sessions.length === 0
              ? 'Complete a live webcam monitoring or video analysis session and click Save Session to generate accuracy trends and posture reports.'
              : 'Select All Exercises or start a new session for this movement.'}
          </p>
          <button
            type="button"
            onClick={() =>
              onStartExercise(
                exerciseFilter === 'all' ? 'shoulder_raises' : exerciseFilter
              )
            }
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-sky-700 whitespace-nowrap"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            Start Live Session
          </button>
        </div>
      ) : (
        <>
          {/* Summary Strip */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">
                Average Accuracy
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-teal-700 tabular-nums">
                {stats.avgAccuracy}%
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular-nums">
                Across {filteredSessions.length}{' '}
                {filteredSessions.length === 1 ? 'session' : 'sessions'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">
                Total Repetitions
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {stats.totalReps}
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular-nums">
                {stats.correctReps} with clean alignment
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">
                Active Exercise Time
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatMinutesLabel(stats.totalSeconds)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Monitored session duration
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">
                Posture Alerts Logged
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {stats.totalErrors}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Corrective cues issued
              </div>
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Movement Accuracy Trend SVG Chart */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Movement Accuracy Trend
                  </h2>
                  <p className="text-xs text-slate-500">
                    Form alignment score across up to 12 recent sessions
                  </p>
                </div>
                <span className="font-mono text-xs font-medium text-teal-700 tabular-nums">
                  Target ≥ 80%
                </span>
              </div>

              <div className="mt-5 h-56 w-full">
                {chartSessions.length === 1 ? (
                  <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 text-center">
                    <div className="font-mono text-3xl font-bold text-sky-700 tabular-nums">
                      {chartSessions[0].accuracyPercent}%
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Record one more session to plot multi-session accuracy progression.
                    </p>
                  </div>
                ) : (
                  <svg
                    viewBox="0 0 600 200"
                    className="h-full w-full overflow-visible"
                    role="img"
                    aria-label="Movement accuracy trend chart"
                  >
                    {/* Horizontal grid lines */}
                    {[0, 25, 50, 75, 100].map((val) => {
                      const y = 175 - (val / 100) * 150;
                      return (
                        <g key={val}>
                          <line
                            x1="40"
                            y1={y}
                            x2="585"
                            y2={y}
                            stroke={val === 80 ? '#0D9488' : '#E2E8F0'}
                            strokeDasharray={val === 80 ? '4 4' : undefined}
                            strokeWidth="1"
                          />
                          <text
                            x="32"
                            y={y + 4}
                            textAnchor="end"
                            fontSize="10"
                            fontFamily="JetBrains Mono, monospace"
                            fill="#64748B"
                          >
                            {val}%
                          </text>
                        </g>
                      );
                    })}

                    {/* Target 80% threshold line */}
                    <line
                      x1="40"
                      y1={175 - 0.8 * 150}
                      x2="585"
                      y2={175 - 0.8 * 150}
                      stroke="#0D9488"
                      strokeDasharray="4 4"
                      strokeWidth="1.2"
                    />

                    {/* Line path */}
                    {(() => {
                      const stepX =
                        chartSessions.length > 1
                          ? 520 / (chartSessions.length - 1)
                          : 0;
                      const points = chartSessions.map((s, idx) => ({
                        x: 52 + idx * stepX,
                        y: 175 - (s.accuracyPercent / 100) * 150,
                        s,
                      }));
                      const polyline = points
                        .map((p) => `${p.x},${p.y}`)
                        .join(' ');
                      const area = `M ${points[0].x},175 L ${points
                        .map((p) => `${p.x},${p.y}`)
                        .join(' L ')} L ${points[points.length - 1].x},175 Z`;

                      return (
                        <>
                          <path d={area} fill="rgba(2, 132, 199, 0.09)" />
                          <polyline
                            fill="none"
                            stroke="#0284C7"
                            strokeWidth="2.5"
                            strokeLinejoin="round"
                            strokeLinecap="round"
                            points={polyline}
                          />
                          {points.map(({ x, y, s }) => (
                            <g key={s.id}>
                              <circle
                                cx={x}
                                cy={y}
                                r="4.5"
                                fill={
                                  s.accuracyPercent >= 80 ? '#0D9488' : '#DC2626'
                                }
                                stroke="#FFFFFF"
                                strokeWidth="2"
                              />
                              <text
                                x={x}
                                y="194"
                                textAnchor="middle"
                                fontSize="10"
                                fontFamily="JetBrains Mono, monospace"
                                fill="#64748B"
                              >
                                {new Date(s.startedAt).toLocaleDateString(
                                  undefined,
                                  { month: 'numeric', day: 'numeric' }
                                )}
                              </text>
                            </g>
                          ))}
                        </>
                      );
                    })()}
                  </svg>
                )}
              </div>
            </section>

            {/* Incorrect Movement Frequency Breakdown */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
              <h2 className="text-base font-semibold text-slate-900">
                Incorrect Movement Frequency
              </h2>
              <p className="text-xs text-slate-500">
                Most common posture or range-of-motion corrections
              </p>

              {stats.errorBreakdown.length === 0 ? (
                <div className="mt-8 rounded-lg border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center text-xs text-slate-500">
                  No posture errors recorded across the selected sessions.
                </div>
              ) : (
                <div className="mt-5 space-y-4">
                  {stats.errorBreakdown.map(([label, count]) => {
                    const maxCount = stats.errorBreakdown[0][1];
                    const widthPct = Math.round((count / maxCount) * 100);
                    return (
                      <div key={label}>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="flex items-center gap-1.5 font-medium text-slate-800">
                            <AlertTriangle
                              className="h-3.5 w-3.5 shrink-0 text-red-600"
                              aria-hidden="true"
                            />
                            <span>{label}</span>
                          </span>
                          <span className="font-mono font-semibold text-slate-700 tabular-nums">
                            {count}
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-red-500"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Full Session History Table */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Detailed Session Log
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                    <th className="px-6 py-3 font-medium">Date &amp; Time</th>
                    <th className="px-4 py-3 font-medium">Exercise</th>
                    <th className="px-4 py-3 font-medium">Input</th>
                    <th className="px-4 py-3 text-right font-medium">Reps</th>
                    <th className="px-4 py-3 text-right font-medium">Avg Peak</th>
                    <th className="px-4 py-3 text-right font-medium">Accuracy</th>
                    <th className="px-4 py-3 text-right font-medium">Duration</th>
                    <th className="px-6 py-3 font-medium">Top Correction</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSessions.map((session) => {
                    const topError = Object.entries(session.errorCounts).sort(
                      (a, b) => b[1] - a[1]
                    )[0];
                    return (
                      <tr
                        key={session.id}
                        className="transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-6 py-3 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                          {new Date(session.startedAt).toLocaleString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                          {session.exerciseName}
                        </td>
                        <td className="px-4 py-3 text-xs capitalize text-slate-500">
                          {session.source}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                          {session.correctReps}/{session.totalReps}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                          {session.avgPeakAngle}°
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                          <span
                            className={
                              session.accuracyPercent >= 80
                                ? 'text-emerald-700'
                                : 'text-red-700'
                            }
                          >
                            {session.accuracyPercent}%
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                          {formatMinutesLabel(session.durationSeconds)}
                        </td>
                        <td className="px-6 py-3 text-xs text-slate-600">
                          {topError ? (
                            <span className="font-medium text-red-700">
                              {topError[0]} ({topError[1]}×)
                            </span>
                          ) : (
                            <span className="text-emerald-700">
                              Clean alignment
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
