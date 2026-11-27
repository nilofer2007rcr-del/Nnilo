import { SessionRecord } from '../types/rehab';

const STORAGE_KEY = 'rehabsense_sessions_v1';

export function loadSessions(): SessionRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSession(record: SessionRecord): SessionRecord[] {
  const existing = loadSessions();
  const updated = [record, ...existing];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore quota errors
  }
  return updated;
}

export function clearSessions(): SessionRecord[] {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  return [];
}

export function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatMinutesLabel(totalSeconds: number): string {
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

export function exportSessionsCsv(sessions: SessionRecord[]): void {
  const headers = [
    'Session ID',
    'Date',
    'Exercise',
    'Source',
    'Duration (sec)',
    'Total Reps',
    'Correct Form Reps',
    'Accuracy (%)',
    'Avg Peak Angle (deg)',
    'Errors Detected',
  ];

  const rows = sessions.map((s) => {
    const errorSummary = Object.entries(s.errorCounts)
      .map(([msg, count]) => `${msg} (${count})`)
      .join('; ');
    return [
      s.id,
      new Date(s.startedAt).toLocaleString(),
      s.exerciseName,
      s.source,
      String(s.durationSeconds),
      String(s.totalReps),
      String(s.correctReps),
      String(s.accuracyPercent),
      String(s.avgPeakAngle),
      `"${errorSummary.replace(/"/g, '""')}"`,
    ].join(',');
  });

  const csvContent = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `RehabSense_Progress_Report_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
