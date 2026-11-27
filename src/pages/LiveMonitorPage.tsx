import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FilesetResolver,
  PoseLandmarker,
} from '@mediapipe/tasks-vision';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  FlipHorizontal2,
  RotateCcw,
  Save,
  Upload,
  Volume2,
  VolumeX,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import { BiomechanicalDiagram } from '../components/BiomechanicalDiagram';
import { EXERCISES, getExerciseById } from '../data/exercises';
import {
  ExerciseId,
  LandmarkPoint,
  PoseAnalysisResult,
  PoseTrackerState,
  SessionRecord,
} from '../types/rehab';
import {
  createInitialTrackerState,
  evaluateExerciseFrame,
} from '../utils/poseMath';
import { formatDuration } from '../utils/storage';

interface LiveMonitorPageProps {
  selectedExerciseId: ExerciseId;
  onSelectExercise: (id: ExerciseId) => void;
  onSaveSession: (session: SessionRecord) => void;
  onViewReports: () => void;
}

// Clean anatomical body connections (skipping noisy facial mesh points)
const BODY_CONNECTIONS: Array<[number, number]> = [
  [11, 12], // shoulders
  [11, 23], // left torso
  [12, 24], // right torso
  [23, 24], // pelvis
  [11, 13], // left upper arm
  [13, 15], // left forearm
  [12, 14], // right upper arm
  [14, 16], // right forearm
  [23, 25], // left thigh
  [25, 27], // left shin
  [24, 26], // right thigh
  [26, 28], // right shin
  [27, 29],
  [29, 31],
  [28, 30],
  [30, 32],
];

const BODY_JOINT_INDICES = [
  0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28,
];

export const LiveMonitorPage: React.FC<LiveMonitorPageProps> = ({
  selectedExerciseId,
  onSelectExercise,
  onSaveSession,
  onViewReports,
}) => {
  const exercise = getExerciseById(selectedExerciseId);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  const uploadedUrlRef = useRef<string | null>(null);

  const trackerRef = useRef<PoseTrackerState>(createInitialTrackerState());
  const peakAnglesRef = useRef<number[]>([]);
  const lastSpokenRef = useRef<{ text: string; time: number }>({
    text: '',
    time: 0,
  });

  const [modelStatus, setModelStatus] = useState<
    'idle' | 'loading' | 'ready' | 'error'
  >('idle');
  const [modelError, setModelError] = useState<string | null>(null);
  const [inputSource, setInputSource] = useState<'none' | 'webcam' | 'video'>(
    'none'
  );
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isMirrored, setIsMirrored] = useState<boolean>(true);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [savedSummary, setSavedSummary] = useState<SessionRecord | null>(null);

  const [liveAnalysis, setLiveAnalysis] = useState<PoseAnalysisResult>({
    primaryAngle: 0,
    secondaryAngle: null,
    postureStatus: 'idle',
    feedbackMessage: 'Start your camera or upload an exercise video to begin tracking.',
    detectedErrors: [],
    repPhase: 'ready',
    repCompleted: false,
    highlightJoints: [],
    errorJoints: [],
    angleArc: null,
    trackedSide: 'right',
  });

  const [liveMetrics, setLiveMetrics] = useState<{
    reps: number;
    validReps: number;
    accuracy: number;
    errorCounts: Record<string, number>;
  }>({
    reps: 0,
    validReps: 0,
    accuracy: 100,
    errorCounts: {},
  });

  // Refs to read latest state inside rAF without recreating loop
  const exerciseIdRef = useRef<ExerciseId>(selectedExerciseId);
  const mirroredRef = useRef<boolean>(isMirrored);
  const voiceRef = useRef<boolean>(voiceEnabled);

  useEffect(() => {
    exerciseIdRef.current = selectedExerciseId;
  }, [selectedExerciseId]);

  useEffect(() => {
    mirroredRef.current = isMirrored;
  }, [isMirrored]);

  useEffect(() => {
    voiceRef.current = voiceEnabled;
    if (!voiceEnabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, [voiceEnabled]);

  const speakFeedback = useCallback((message: string) => {
    if (
      !voiceRef.current ||
      typeof window === 'undefined' ||
      !('speechSynthesis' in window)
    ) {
      return;
    }
    const now = performance.now();
    if (
      now - lastSpokenRef.current.time < 4200 ||
      (lastSpokenRef.current.text === message &&
        now - lastSpokenRef.current.time < 7500)
    ) {
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.rate = 1.02;
    utterance.pitch = 1.0;
    window.speechSynthesis.speak(utterance);
    lastSpokenRef.current = { text: message, time: now };
  }, []);

  const ensureLandmarker = useCallback(async (): Promise<PoseLandmarker> => {
    if (landmarkerRef.current) return landmarkerRef.current;

    setModelStatus('loading');
    setModelError(null);

    try {
      const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
      let landmarker: PoseLandmarker;
      try {
        landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: '/mediapipe/pose_landmarker_lite.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      } catch {
        // Fallback to CPU delegate if WebGL/GPU delegate is unavailable
        landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: '/mediapipe/pose_landmarker_lite.task',
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      }

      landmarkerRef.current = landmarker;
      setModelStatus('ready');
      return landmarker;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to initialize MediaPipe Pose Landmarker.';
      setModelStatus('error');
      setModelError(msg);
      throw err;
    }
  }, []);

  const stopMedia = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (uploadedUrlRef.current) {
      URL.revokeObjectURL(uploadedUrlRef.current);
      uploadedUrlRef.current = null;
    }
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.srcObject = null;
      video.removeAttribute('src');
      video.load();
    }
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    lastVideoTimeRef.current = -1;
    setInputSource('none');
  }, []);

  const resetTracker = useCallback(() => {
    trackerRef.current = createInitialTrackerState();
    peakAnglesRef.current = [];
    setElapsedSeconds(0);
    setSavedSummary(null);
    setLiveMetrics({
      reps: 0,
      validReps: 0,
      accuracy: 100,
      errorCounts: {},
    });
    setLiveAnalysis((prev) => ({
      ...prev,
      primaryAngle: 0,
      secondaryAngle: null,
      postureStatus: 'idle',
      feedbackMessage:
        inputSource === 'none'
          ? 'Start your camera or upload an exercise video to begin tracking.'
          : 'Session reset — assume starting position.',
      detectedErrors: [],
      repPhase: 'ready',
      repCompleted: false,
      errorJoints: [],
      angleArc: null,
    }));
  }, [inputSource]);

  // Reset tracker when switching exercises
  useEffect(() => {
    resetTracker();
  }, [selectedExerciseId, resetTracker]);

  // Session duration timer
  useEffect(() => {
    if (inputSource === 'none') return;
    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [inputSource]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopMedia();
      if (landmarkerRef.current) {
        landmarkerRef.current.close();
        landmarkerRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [stopMedia]);

  const drawSkeletonOverlay = useCallback(
    (landmarks: LandmarkPoint[], analysis: PoseAnalysisResult) => {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      if (!canvas || !video) return;

      const width = video.videoWidth || 640;
      const height = video.videoHeight || 480;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);

      const mirror = mirroredRef.current;
      const toX = (normX: number) => (mirror ? 1 - normX : normX) * width;
      const toY = (normY: number) => normY * height;

      const highlightSet = new Set(analysis.highlightJoints);
      const errorSet = new Set(analysis.errorJoints);

      // Draw bones
      for (const [startIdx, endIdx] of BODY_CONNECTIONS) {
        const a = landmarks[startIdx];
        const b = landmarks[endIdx];
        if (!a || !b) continue;
        if ((a.visibility ?? 0) < 0.3 || (b.visibility ?? 0) < 0.3) continue;

        const isErrorEdge = errorSet.has(startIdx) || errorSet.has(endIdx);
        const isActiveEdge =
          highlightSet.has(startIdx) && highlightSet.has(endIdx);

        ctx.beginPath();
        ctx.moveTo(toX(a.x), toY(a.y));
        ctx.lineTo(toX(b.x), toY(b.y));
        ctx.lineWidth = isActiveEdge || isErrorEdge ? 4.5 : 3;
        ctx.lineCap = 'round';
        if (isErrorEdge) {
          ctx.strokeStyle = '#DC2626';
        } else if (isActiveEdge) {
          ctx.strokeStyle =
            analysis.postureStatus === 'correct' ? '#16A34A' : '#0EA5E9';
        } else {
          ctx.strokeStyle = 'rgba(14, 165, 233, 0.72)';
        }
        ctx.stroke();
      }

      // Draw angle protractor arc on the active joint
      if (analysis.angleArc) {
        const v = landmarks[analysis.angleArc.vertexIdx];
        const pA = landmarks[analysis.angleArc.aIdx];
        const pB = landmarks[analysis.angleArc.bIdx];
        if (
          v &&
          pA &&
          pB &&
          (v.visibility ?? 0) > 0.35 &&
          (pA.visibility ?? 0) > 0.35 &&
          (pB.visibility ?? 0) > 0.35
        ) {
          const vx = toX(v.x);
          const vy = toY(v.y);
          const ax = toX(pA.x);
          const ay = toY(pA.y);
          const bx = toX(pB.x);
          const by = toY(pB.y);

          const angleA = Math.atan2(ay - vy, ax - vx);
          const angleB = Math.atan2(by - vy, bx - vx);
          let diff = angleB - angleA;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;

          const radius = Math.max(26, Math.min(44, width * 0.055));
          ctx.beginPath();
          ctx.moveTo(vx, vy);
          ctx.arc(vx, vy, radius, angleA, angleA + diff, diff < 0);
          ctx.closePath();
          ctx.fillStyle =
            analysis.postureStatus === 'error'
              ? 'rgba(220, 38, 38, 0.24)'
              : 'rgba(22, 163, 74, 0.24)';
          ctx.fill();

          ctx.beginPath();
          ctx.arc(vx, vy, radius, angleA, angleA + diff, diff < 0);
          ctx.lineWidth = 2.5;
          ctx.strokeStyle =
            analysis.postureStatus === 'error' ? '#DC2626' : '#16A34A';
          ctx.stroke();

          // Angle numeric readout chip on canvas
          const labelX = vx + 16;
          const labelY = vy - 16;
          ctx.font = '600 13px "JetBrains Mono", monospace';
          const textWidth = ctx.measureText(analysis.angleArc.label).width;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
          ctx.beginPath();
          ctx.roundRect(labelX - 6, labelY - 14, textWidth + 12, 22, 6);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(analysis.angleArc.label, labelX, labelY + 2);
        }
      }

      // Draw joint nodes
      for (const idx of BODY_JOINT_INDICES) {
        const pt = landmarks[idx];
        if (!pt || (pt.visibility ?? 0) < 0.35) continue;

        const x = toX(pt.x);
        const y = toY(pt.y);
        const isErr = errorSet.has(idx);
        const isHighlight = highlightSet.has(idx);

        ctx.beginPath();
        ctx.arc(x, y, isErr || isHighlight ? 6 : 4.5, 0, Math.PI * 2);
        ctx.fillStyle = isErr
          ? '#DC2626'
          : isHighlight
            ? '#16A34A'
            : '#0284C7';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();
      }
    },
    []
  );

  const startDetectionLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
    }

    let lastUiSync = 0;

    const tick = () => {
      const video = videoRef.current;
      const landmarker = landmarkerRef.current;

      if (!video || !landmarker) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      if (
        video.readyState >= 2 &&
        video.videoWidth > 0 &&
        !video.paused &&
        !video.ended
      ) {
        const currentTime = video.currentTime;
        if (currentTime !== lastVideoTimeRef.current) {
          lastVideoTimeRef.current = currentTime;
          const now = performance.now();

          try {
            const result = landmarker.detectForVideo(video, now);
            const pose = result.landmarks?.[0] as LandmarkPoint[] | undefined;

            if (pose && pose.length > 0) {
              const analysis = evaluateExerciseFrame(
                exerciseIdRef.current,
                pose,
                trackerRef.current,
                now
              );
              drawSkeletonOverlay(pose, analysis);

              if (analysis.repCompleted) {
                peakAnglesRef.current.push(trackerRef.current.peakAngleInRep);
              }

              if (analysis.detectedErrors.length > 0) {
                speakFeedback(analysis.detectedErrors[0]);
              }

              // Throttle React UI state updates to ~15fps for crisp responsiveness without layout thrash
              if (now - lastUiSync > 65) {
                lastUiSync = now;
                const state = trackerRef.current;
                const acc =
                  state.totalTrackedFrames > 0
                    ? Math.round(
                        (state.correctFrames / state.totalTrackedFrames) * 100
                      )
                    : 100;

                setLiveAnalysis(analysis);
                setLiveMetrics({
                  reps: state.repCount,
                  validReps: state.validRepCount,
                  accuracy: acc,
                  errorCounts: { ...state.errorCounts },
                });
              }
            } else {
              const canvas = canvasRef.current;
              const ctx = canvas?.getContext('2d');
              if (canvas && ctx) {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
              }
              if (now - lastUiSync > 250) {
                lastUiSync = now;
                setLiveAnalysis((prev) => ({
                  ...prev,
                  postureStatus: 'idle',
                  feedbackMessage:
                    'No patient pose detected. Ensure full body is visible with even lighting.',
                  detectedErrors: [],
                }));
              }
            }
          } catch {
            // Skip isolated frame decode glitches gracefully
          }
        }
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [drawSkeletonOverlay, speakFeedback]);

  const handleStartWebcam = async () => {
    setCameraError(null);
    setSavedSummary(null);
    stopMedia();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Webcam access is not supported in this browser environment. You can upload an exercise video instead.'
      );
      return;
    }

    try {
      await ensureLandmarker();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user',
        },
        audio: false,
      });

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return;

      video.srcObject = stream;
      video.muted = true;
      await video.play();
      setIsMirrored(true);
      setInputSource('webcam');
      resetTracker();
      startDetectionLoop();
    } catch (err) {
      stopMedia();
      const message =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Camera permission was denied. Please enable webcam access in your browser settings or upload an exercise video.'
          : err instanceof DOMException && err.name === 'NotFoundError'
            ? 'No webcam was found on this device. You can upload a recorded exercise video to analyze movements.'
            : 'Unable to start webcam stream. Check camera availability or upload an exercise video.';
      setCameraError(message);
    }
  };

  const handleUploadVideo = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setCameraError(null);
    setSavedSummary(null);
    stopMedia();

    try {
      await ensureLandmarker();
      const url = URL.createObjectURL(file);
      uploadedUrlRef.current = url;

      const video = videoRef.current;
      if (!video) return;
      video.src = url;
      video.loop = true;
      video.muted = true;
      await video.play();
      setIsMirrored(false);
      setInputSource('video');
      resetTracker();
      startDetectionLoop();
    } catch {
      stopMedia();
      setCameraError('Could not decode or play the selected video file.');
    }
  };

  const handleSaveAndFinish = () => {
    const state = trackerRef.current;
    const accuracyPercent =
      state.totalTrackedFrames > 0
        ? Math.round((state.correctFrames / state.totalTrackedFrames) * 100)
        : 0;

    const avgPeak =
      peakAnglesRef.current.length > 0
        ? Math.round(
            peakAnglesRef.current.reduce((sum, a) => sum + a, 0) /
              peakAnglesRef.current.length
          )
        : liveAnalysis.primaryAngle;

    const record: SessionRecord = {
      id: `sess_${Date.now()}`,
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      startedAt: new Date().toISOString(),
      durationSeconds: Math.max(1, elapsedSeconds),
      totalReps: state.repCount,
      correctReps: state.validRepCount,
      accuracyPercent,
      errorCounts: { ...state.errorCounts },
      avgPeakAngle: avgPeak,
      source: inputSource === 'video' ? 'video' : 'webcam',
    };

    onSaveSession(record);
    stopMedia();
    setSavedSummary(record);
  };

  const errorEntries = Object.entries(liveMetrics.errorCounts).sort(
    (a, b) => b[1] - a[1]
  );

  const isErrorState = liveAnalysis.postureStatus === 'error';
  const isCorrectState = liveAnalysis.postureStatus === 'correct';

  // Angle gauge progress calculation
  const [targetMin, targetMax] = exercise.targetAngleRange;
  const inTargetZone =
    liveAnalysis.primaryAngle >= targetMin &&
    liveAnalysis.primaryAngle <= targetMax;
  const gaugePercent = Math.max(
    0,
    Math.min(100, (liveAnalysis.primaryAngle / 180) * 100)
  );

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="exercise-select" className="text-xs font-medium text-slate-500">
            Active Exercise
          </label>
          <select
            id="exercise-select"
            value={selectedExerciseId}
            onChange={(e) => onSelectExercise(e.target.value as ExerciseId)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
          >
            {EXERCISES.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name} ({ex.targetAngleLabel})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {inputSource === 'none' ? (
            <button
              type="button"
              onClick={handleStartWebcam}
              disabled={modelStatus === 'loading'}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sky-700 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {modelStatus === 'loading' ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Camera className="h-4 w-4" aria-hidden="true" />
              )}
              {modelStatus === 'loading' ? 'Loading Pose AI...' : 'Start Camera'}
            </button>
          ) : (
            <button
              type="button"
              onClick={stopMedia}
              className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-100 whitespace-nowrap shrink-0"
            >
              <CameraOff className="h-4 w-4" aria-hidden="true" />
              Stop Feed
            </button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            onChange={handleUploadVideo}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={modelStatus === 'loading'}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            Analyze Video
          </button>

          <button
            type="button"
            onClick={() => setIsMirrored((m) => !m)}
            aria-pressed={isMirrored}
            title="Mirror video horizontally"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              isMirrored
                ? 'border-sky-200 bg-sky-50 text-sky-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <FlipHorizontal2 className="h-4 w-4" aria-hidden="true" />
            Mirror
          </button>

          <button
            type="button"
            onClick={() => setVoiceEnabled((v) => !v)}
            aria-pressed={voiceEnabled}
            title="Toggle spoken corrective audio cues"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              voiceEnabled
                ? 'border-teal-200 bg-teal-50 text-teal-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {voiceEnabled ? (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            )}
            Voice Coach
          </button>

          <button
            type="button"
            onClick={resetTracker}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>

          {inputSource !== 'none' && (
            <button
              type="button"
              onClick={handleSaveAndFinish}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-700 whitespace-nowrap shrink-0"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Save Session
            </button>
          )}
        </div>
      </div>

      {/* Saved Session Confirmation Banner */}
      {savedSummary && (
        <div className="flex flex-col gap-3 rounded-xl border border-teal-200 bg-teal-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-teal-950">
                Session Saved: {savedSummary.exerciseName}
              </h2>
              <p className="mt-0.5 text-xs text-teal-800 tabular-nums">
                {savedSummary.totalReps} reps · {savedSummary.accuracyPercent}%
                movement accuracy · {formatDuration(savedSummary.durationSeconds)}{' '}
                duration
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onViewReports}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            View Progress Report
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Camera & Skeletal Overlay Viewport */}
        <div className="space-y-4 lg:col-span-8">
          {/* Real-Time Corrective Feedback Banner */}
          <div
            role="status"
            aria-live="polite"
            className={`flex items-center justify-between gap-4 rounded-xl border px-4 py-3 transition-colors ${
              isErrorState
                ? 'border-red-300 bg-red-50 text-red-900'
                : isCorrectState
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                  : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            <div className="flex items-center gap-3">
              {isErrorState ? (
                <AlertTriangle
                  className="h-5 w-5 shrink-0 text-red-600"
                  aria-hidden="true"
                />
              ) : isCorrectState ? (
                <CheckCircle2
                  className="h-5 w-5 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
              ) : (
                <Camera
                  className="h-5 w-5 shrink-0 text-slate-400"
                  aria-hidden="true"
                />
              )}
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider">
                  {isErrorState
                    ? 'Posture Correction Required'
                    : isCorrectState
                      ? 'Correct Movement Alignment'
                      : 'Monitoring Standby'}
                </div>
                <div className="text-sm font-medium">
                  {liveAnalysis.feedbackMessage}
                </div>
              </div>
            </div>

            <div className="hidden text-right font-mono text-xs sm:block tabular-nums">
              <div className="text-slate-500">Phase</div>
              <div className="font-semibold capitalize text-slate-900">
                {liveAnalysis.repPhase}
              </div>
            </div>
          </div>

          {/* Video + Canvas Container */}
          <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`h-full w-full object-contain ${
                isMirrored ? '-scale-x-100' : ''
              } ${inputSource === 'none' ? 'hidden' : 'block'}`}
            />
            <canvas
              ref={canvasRef}
              className={`pointer-events-none absolute inset-0 h-full w-full object-contain ${
                inputSource === 'none' ? 'hidden' : 'block'
              }`}
            />

            {/* Live Stream Indicator when camera/video active */}
            {inputSource !== 'none' && (
              <div className="absolute left-3 top-3 flex items-center gap-2 rounded-lg bg-slate-950/75 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-xs">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>
                  {inputSource === 'webcam' ? 'Live Webcam' : 'Video Analysis'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {formatDuration(elapsedSeconds)}
                </span>
              </div>
            )}

            {/* Empty / Error / Loading State */}
            {inputSource === 'none' && (
              <div className="flex h-full flex-col items-center justify-center p-6 text-center text-white">
                {modelStatus === 'loading' ? (
                  <>
                    <Loader2 className="h-9 w-9 animate-spin text-sky-400" />
                    <h3 className="mt-4 text-base font-semibold">
                      Initializing MediaPipe Pose Landmarker
                    </h3>
                    <p className="mt-1 max-w-md text-xs text-slate-300">
                      Loading on-device skeletal tracking model for real-time
                      joint-angle detection.
                    </p>
                  </>
                ) : cameraError || modelError ? (
                  <>
                    <AlertTriangle className="h-9 w-9 text-amber-400" />
                    <h3 className="mt-4 text-base font-semibold">
                      {modelError ? 'Pose Model Error' : 'Camera Unavailable'}
                    </h3>
                    <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-300">
                      {modelError ?? cameraError}
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={handleStartWebcam}
                        className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-medium text-white hover:bg-sky-700"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        Retry Webcam
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-600 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        Upload Exercise Video
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-800 text-sky-400">
                      <Camera className="h-7 w-7" />
                    </div>
                    <h3 className="mt-4 text-lg font-semibold">
                      Ready for {exercise.name}
                    </h3>
                    <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-300">
                      {exercise.cameraPosition}. MediaPipe Pose Landmarker runs
                      privately in your browser—no video leaves your device.
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={handleStartWebcam}
                        className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-sky-700"
                      >
                        <Camera className="h-4 w-4" />
                        Enable Webcam Tracking
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-700"
                      >
                        <Upload className="h-4 w-4" />
                        Upload Video File
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Live Biomechanical Telemetry Panel */}
        <aside className="space-y-4 lg:col-span-4">
          {/* Primary Session Counters */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-medium text-slate-500">
                Repetitions
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {liveMetrics.reps}
                <span className="text-sm font-normal text-slate-400">
                  /{exercise.defaultTargetReps}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-medium text-slate-500">
                Accuracy
              </div>
              <div
                className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                  liveMetrics.accuracy >= 80
                    ? 'text-emerald-700'
                    : 'text-red-700'
                }`}
              >
                {liveMetrics.accuracy}%
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-medium text-slate-500">
                Duration
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatDuration(elapsedSeconds)}
              </div>
            </div>
          </div>

          {/* Real-Time Joint Angle Gauge */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {exercise.primaryJointLabel}
              </h3>
              <span
                className={`font-mono text-lg font-bold tabular-nums ${
                  inTargetZone ? 'text-emerald-700' : 'text-sky-700'
                }`}
              >
                {liveAnalysis.primaryAngle}°
              </span>
            </div>

            <div className="mt-3">
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                {/* Target angle band highlight */}
                <div
                  className="absolute top-0 bottom-0 bg-teal-200/80"
                  style={{
                    left: `${(targetMin / 180) * 100}%`,
                    width: `${((targetMax - targetMin) / 180) * 100}%`,
                  }}
                />
                {/* Current angle bar */}
                <div
                  className={`relative h-full rounded-full transition-[width] duration-75 ${
                    isErrorState
                      ? 'bg-red-600'
                      : inTargetZone
                        ? 'bg-emerald-600'
                        : 'bg-sky-600'
                  }`}
                  style={{ width: `${gaugePercent}%` }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-slate-500 tabular-nums">
                <span>0°</span>
                <span className="font-medium text-teal-700">
                  Target: {exercise.targetAngleLabel}
                </span>
                <span>180°</span>
              </div>
            </div>
          </div>

          {/* Reference Form Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Target Reference
              </h3>
              <span className="text-xs text-slate-500">
                {exercise.region}
              </span>
            </div>
            <BiomechanicalDiagram
              exerciseId={exercise.id}
              compact
              interactive={false}
            />
          </div>

          {/* Incorrect Movement Frequency Log */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900">
              Detected Posture Errors
            </h3>
            {errorEntries.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                No incorrect movements flagged in this session yet.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {errorEntries.map(([label, count]) => (
                  <li
                    key={label}
                    className="flex items-center justify-between gap-2 py-2 text-xs"
                  >
                    <span className="flex items-center gap-2 font-medium text-red-700">
                      <AlertTriangle
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{label}</span>
                    </span>
                    <span className="font-mono font-semibold text-slate-700 tabular-nums">
                      {count}×
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
