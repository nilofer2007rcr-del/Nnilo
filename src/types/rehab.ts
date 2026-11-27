export type ExerciseId =
  | 'shoulder_raises'
  | 'arm_extensions'
  | 'knee_bends'
  | 'squats'
  | 'leg_raises';

export type BodyRegion = 'Upper Body' | 'Lower Body' | 'Full Body & Core';

export type PostureStatus = 'correct' | 'error' | 'idle';

export type RepPhase = 'ready' | 'ascending' | 'peak' | 'descending';

export interface ExerciseDefinition {
  id: ExerciseId;
  name: string;
  clinicalName: string;
  region: BodyRegion;
  difficulty: 'Beginner' | 'Intermediate';
  clinicalFocus: string;
  primaryJointLabel: string;
  targetAngleLabel: string;
  targetAngleRange: [number, number];
  defaultTargetReps: number;
  holdSeconds: number;
  cameraPosition: string;
  instructions: string[];
  monitoredErrors: string[];
  precaution: string;
}

export interface LandmarkPoint {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface AngleArcSpec {
  vertexIdx: number;
  aIdx: number;
  bIdx: number;
  angle: number;
  label: string;
}

export interface PoseTrackerState {
  phase: RepPhase;
  smoothedPrimaryAngle: number | null;
  smoothedSecondaryAngle: number | null;
  phaseEnteredAt: number;
  peakAngleInRep: number;
  repHasError: boolean;
  totalTrackedFrames: number;
  correctFrames: number;
  repCount: number;
  validRepCount: number;
  errorCounts: Record<string, number>;
  lastErrorCountedAt: Record<string, number>;
}

export interface PoseAnalysisResult {
  primaryAngle: number;
  secondaryAngle: number | null;
  postureStatus: PostureStatus;
  feedbackMessage: string;
  detectedErrors: string[];
  repPhase: RepPhase;
  repCompleted: boolean;
  highlightJoints: number[];
  errorJoints: number[];
  angleArc: AngleArcSpec | null;
  trackedSide: 'left' | 'right' | 'bilateral';
}

export interface SessionRecord {
  id: string;
  exerciseId: ExerciseId;
  exerciseName: string;
  startedAt: string;
  durationSeconds: number;
  totalReps: number;
  correctReps: number;
  accuracyPercent: number;
  errorCounts: Record<string, number>;
  avgPeakAngle: number;
  source: 'webcam' | 'video';
}

export type AppPage = 'dashboard' | 'exercises' | 'monitor' | 'reports';
