import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Play,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { BiomechanicalDiagram } from '../components/BiomechanicalDiagram';
import { EXERCISES } from '../data/exercises';
import { BodyRegion, ExerciseId } from '../types/rehab';

interface ExerciseLibraryPageProps {
  onStartExercise: (exerciseId: ExerciseId) => void;
}

const REGIONS: Array<'All' | BodyRegion> = [
  'All',
  'Upper Body',
  'Lower Body',
  'Full Body & Core',
];

export const ExerciseLibraryPage: React.FC<ExerciseLibraryPageProps> = ({
  onStartExercise,
}) => {
  const [regionFilter, setRegionFilter] = useState<'All' | BodyRegion>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<ExerciseId>(EXERCISES[0].id);

  const filteredExercises = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return EXERCISES.filter((ex) => {
      const matchesRegion =
        regionFilter === 'All' || ex.region === regionFilter;
      const matchesQuery =
        !q ||
        ex.name.toLowerCase().includes(q) ||
        ex.clinicalName.toLowerCase().includes(q) ||
        ex.clinicalFocus.toLowerCase().includes(q);
      return matchesRegion && matchesQuery;
    });
  }, [regionFilter, searchQuery]);

  const activeExercise =
    EXERCISES.find((ex) => ex.id === selectedId) ??
    filteredExercises[0] ??
    EXERCISES[0];

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Physiotherapy Exercise Library
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Review clinical instructions, target joint angles, and monitored
            posture rules before starting live tracking.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search exercises..."
              aria-label="Search exercises"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none sm:w-56"
            />
          </div>

          <div
            className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
            role="tablist"
            aria-label="Filter exercises by body region"
          >
            {REGIONS.map((region) => (
              <button
                key={region}
                type="button"
                role="tab"
                aria-selected={regionFilter === region}
                onClick={() => setRegionFilter(region)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  regionFilter === region
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {region}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Master-Detail Exercise Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Exercise Selector List */}
        <div className="space-y-3 lg:col-span-5">
          {filteredExercises.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
              <p className="text-sm font-medium text-slate-900">
                No matching exercises found
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Try clearing your search term or selecting All regions.
              </p>
              <button
                type="button"
                onClick={() => {
                  setRegionFilter('All');
                  setSearchQuery('');
                }}
                className="mt-4 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            filteredExercises.map((exercise) => {
              const isSelected = activeExercise.id === exercise.id;
              return (
                <button
                  key={exercise.id}
                  type="button"
                  onClick={() => setSelectedId(exercise.id)}
                  className={`w-full rounded-xl border p-4 text-left transition-colors ${
                    isSelected
                      ? 'border-sky-500 bg-sky-50/40'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-medium text-teal-700">
                        {exercise.region} · {exercise.difficulty}
                      </div>
                      <h2 className="mt-1 text-base font-semibold text-slate-900">
                        {exercise.name}
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {exercise.clinicalFocus}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-medium text-sky-700 tabular-nums">
                      {exercise.targetAngleLabel}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Selected Exercise Clinical Guide */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="text-xs font-medium text-teal-700">
                {activeExercise.clinicalName} · {activeExercise.region}
              </div>
              <h2 className="mt-1 text-xl font-bold text-slate-900">
                {activeExercise.name}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {activeExercise.clinicalFocus}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onStartExercise(activeExercise.id)}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              Start Live Monitoring
            </button>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-12">
            {/* Biomechanical Demonstration */}
            <div className="md:col-span-5">
              <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Reference Demonstration
              </h3>
              <BiomechanicalDiagram exerciseId={activeExercise.id} />

              <dl className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Primary Metric</dt>
                  <dd className="font-medium text-slate-900">
                    {activeExercise.primaryJointLabel}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Target Angle</dt>
                  <dd className="font-mono font-semibold text-teal-700 tabular-nums">
                    {activeExercise.targetAngleLabel}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Recommended Set</dt>
                  <dd className="font-mono text-slate-900 tabular-nums">
                    {activeExercise.defaultTargetReps} reps
                  </dd>
                </div>
              </dl>
            </div>

            {/* Instructions & Monitored Rules */}
            <div className="space-y-5 md:col-span-7">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Camera Positioning
                </h3>
                <p className="mt-1.5 text-sm text-slate-700">
                  {activeExercise.cameraPosition}.
                </p>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Step-by-Step Execution
                </h3>
                <ol className="mt-2 space-y-2">
                  {activeExercise.instructions.map((step, index) => (
                    <li
                      key={step}
                      className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-700"
                    >
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-teal-600"
                        aria-hidden="true"
                      />
                      <span>
                        <span className="font-mono text-xs text-slate-400">
                          {index + 1}.
                        </span>{' '}
                        {step}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Posture Errors Monitored by AI
                </h3>
                <ul className="mt-2 space-y-1.5">
                  {activeExercise.monitoredErrors.map((err) => (
                    <li
                      key={err}
                      className="flex items-center gap-2 text-xs font-medium text-red-700"
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{err}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-xs text-amber-900">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <span>{activeExercise.precaution}</span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
