import {
  ExerciseId,
  LandmarkPoint,
  PoseAnalysisResult,
  PoseTrackerState,
} from '../types/rehab';

export function createInitialTrackerState(): PoseTrackerState {
  return {
    phase: 'ready',
    smoothedPrimaryAngle: null,
    smoothedSecondaryAngle: null,
    phaseEnteredAt: performance.now(),
    peakAngleInRep: 0,
    repHasError: false,
    totalTrackedFrames: 0,
    correctFrames: 0,
    repCount: 0,
    validRepCount: 0,
    errorCounts: {},
    lastErrorCountedAt: {},
  };
}

/**
 * Computes the interior angle (0 - 180 deg) at vertex B formed by segments BA and BC.
 */
export function calculateAngle(
  a: LandmarkPoint,
  b: LandmarkPoint,
  c: LandmarkPoint
): number {
  const baX = a.x - b.x;
  const baY = a.y - b.y;
  const bcX = c.x - b.x;
  const bcY = c.y - b.y;

  const dot = baX * bcX + baY * bcY;
  const magBA = Math.hypot(baX, baY);
  const magBC = Math.hypot(bcX, bcY);

  if (magBA < 1e-5 || magBC < 1e-5) return 0;

  const cosAngle = Math.max(-1, Math.min(1, dot / (magBA * magBC)));
  return (Math.acos(cosAngle) * 180) / Math.PI;
}

/**
 * Computes degrees off the vertical axis for a segment from bottom (e.g. hip) to top (e.g. shoulder).
 */
export function calculateVerticalTilt(
  top: LandmarkPoint,
  bottom: LandmarkPoint
): number {
  const dx = Math.abs(top.x - bottom.x);
  const dy = Math.abs(bottom.y - top.y);
  if (dy < 1e-5 && dx < 1e-5) return 0;
  return (Math.atan2(dx, dy) * 180) / Math.PI;
}

function smooth(prev: number | null, next: number, alpha = 0.35): number {
  if (prev === null || Number.isNaN(prev)) return next;
  return prev * (1 - alpha) + next * alpha;
}

function avgVisibility(
  landmarks: LandmarkPoint[],
  indices: number[]
): number {
  let total = 0;
  for (const idx of indices) {
    total += landmarks[idx]?.visibility ?? 0;
  }
  return total / indices.length;
}

function pickSide(
  landmarks: LandmarkPoint[],
  leftIndices: number[],
  rightIndices: number[]
): 'left' | 'right' {
  const leftVis = avgVisibility(landmarks, leftIndices);
  const rightVis = avgVisibility(landmarks, rightIndices);
  return leftVis >= rightVis ? 'left' : 'right';
}

function midpoint(a: LandmarkPoint, b: LandmarkPoint): LandmarkPoint {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: (a.z + b.z) / 2,
    visibility: Math.min(a.visibility ?? 1, b.visibility ?? 1),
  };
}

function recordErrors(
  state: PoseTrackerState,
  errors: string[],
  now: number
): void {
  for (const err of errors) {
    const lastTime = state.lastErrorCountedAt[err] ?? 0;
    // Count distinct error occurrences with a 2.2s cooldown so FPS doesn't inflate numbers
    if (now - lastTime > 2200) {
      state.errorCounts[err] = (state.errorCounts[err] ?? 0) + 1;
      state.lastErrorCountedAt[err] = now;
    }
  }
}

export function evaluateExerciseFrame(
  exerciseId: ExerciseId,
  landmarks: LandmarkPoint[],
  state: PoseTrackerState,
  now: number = performance.now()
): PoseAnalysisResult {
  if (!landmarks || landmarks.length < 29) {
    return {
      primaryAngle: 0,
      secondaryAngle: null,
      postureStatus: 'idle',
      feedbackMessage: 'Position yourself fully in camera view.',
      detectedErrors: [],
      repPhase: state.phase,
      repCompleted: false,
      highlightJoints: [],
      errorJoints: [],
      angleArc: null,
      trackedSide: 'right',
    };
  }

  const lShoulder = landmarks[11];
  const rShoulder = landmarks[12];
  const lHip = landmarks[23];
  const rHip = landmarks[24];

  const shoulderMid = midpoint(lShoulder, rShoulder);
  const hipMid = midpoint(lHip, rHip);
  const trunkTilt = calculateVerticalTilt(shoulderMid, hipMid);
  const shoulderLevelDiff = Math.abs(lShoulder.y - rShoulder.y);
  const hipLevelDiff = Math.abs(lHip.y - rHip.y);

  const detectedErrors: string[] = [];
  const errorJoints = new Set<number>();
  let primaryRaw = 0;
  let secondaryRaw: number | null = trunkTilt;
  let highlightJoints: number[] = [];
  let angleArc: PoseAnalysisResult['angleArc'] = null;
  let trackedSide: PoseAnalysisResult['trackedSide'] = 'right';
  let repCompleted = false;
  let positiveFeedback = 'Maintain controlled movement and steady breathing.';

  if (exerciseId === 'shoulder_raises') {
    // Check both shoulders and pick the arm moving higher (or higher visibility)
    const leftShoulderAngle = calculateAngle(landmarks[23], landmarks[11], landmarks[13]);
    const rightShoulderAngle = calculateAngle(landmarks[24], landmarks[12], landmarks[14]);
    const leftVis = avgVisibility(landmarks, [11, 13, 15, 23]);
    const rightVis = avgVisibility(landmarks, [12, 14, 16, 24]);

    const useLeft =
      leftVis > 0.45 && rightVis > 0.45
        ? leftShoulderAngle >= rightShoulderAngle
        : leftVis >= rightVis;

    trackedSide = useLeft ? 'left' : 'right';
    const hipIdx = useLeft ? 23 : 24;
    const shIdx = useLeft ? 11 : 12;
    const elIdx = useLeft ? 13 : 14;
    const wrIdx = useLeft ? 15 : 16;

    if (avgVisibility(landmarks, [hipIdx, shIdx, elIdx]) < 0.35) {
      return {
        primaryAngle: state.smoothedPrimaryAngle ?? 0,
        secondaryAngle: null,
        postureStatus: 'idle',
        feedbackMessage: 'Step back slightly so your torso and arms are visible.',
        detectedErrors: [],
        repPhase: state.phase,
        repCompleted: false,
        highlightJoints: [],
        errorJoints: [],
        angleArc: null,
        trackedSide,
      };
    }

    primaryRaw = calculateAngle(landmarks[hipIdx], landmarks[shIdx], landmarks[elIdx]);
    const elbowAngle = calculateAngle(landmarks[shIdx], landmarks[elIdx], landmarks[wrIdx]);
    secondaryRaw = elbowAngle;
    highlightJoints = [hipIdx, shIdx, elIdx, wrIdx];

    const primaryAngle = Math.round(
      (state.smoothedPrimaryAngle = smooth(state.smoothedPrimaryAngle, primaryRaw))
    );
    const smoothedElbow = Math.round(
      (state.smoothedSecondaryAngle = smooth(state.smoothedSecondaryAngle, elbowAngle))
    );

    angleArc = {
      vertexIdx: shIdx,
      aIdx: hipIdx,
      bIdx: elIdx,
      angle: primaryAngle,
      label: `${primaryAngle}°`,
    };

    // Posture checks
    if (trunkTilt > 13) {
      detectedErrors.push('Keep your back straight.');
      errorJoints.add(11);
      errorJoints.add(12);
      errorJoints.add(23);
      errorJoints.add(24);
    }
    if (shoulderLevelDiff > 0.055) {
      detectedErrors.push('Your posture needs correction.');
      errorJoints.add(11);
      errorJoints.add(12);
    }
    if (primaryAngle > 38 && smoothedElbow < 138) {
      detectedErrors.push('Keep your arm extended smoothly.');
      errorJoints.add(elIdx);
    }

    // Rep state machine
    if (state.phase === 'ready') {
      state.peakAngleInRep = primaryAngle;
      if (primaryAngle > 42) {
        state.phase = 'ascending';
        state.phaseEnteredAt = now;
        state.repHasError = detectedErrors.length > 0;
      }
      positiveFeedback = 'Ready — raise your arm slowly outward to shoulder height.';
    } else if (state.phase === 'ascending') {
      state.peakAngleInRep = Math.max(state.peakAngleInRep, primaryAngle);
      if (detectedErrors.length > 0) state.repHasError = true;

      if (primaryAngle >= 78) {
        state.phase = 'peak';
        state.phaseEnteredAt = now;
      } else if (primaryAngle < 32) {
        // Aborted shallow lift
        if (state.peakAngleInRep > 45 && state.peakAngleInRep < 76) {
          detectedErrors.push('Raise your arm slightly higher.');
          errorJoints.add(shIdx);
          errorJoints.add(elIdx);
        }
        state.phase = 'ready';
        state.phaseEnteredAt = now;
      } else if (now - state.phaseEnteredAt > 1100 && primaryAngle < 75) {
        detectedErrors.push('Raise your arm slightly higher.');
        errorJoints.add(shIdx);
        errorJoints.add(elIdx);
        state.repHasError = true;
      }
      positiveFeedback = 'Good upward lift — keep your shoulder relaxed.';
    } else if (state.phase === 'peak') {
      state.peakAngleInRep = Math.max(state.peakAngleInRep, primaryAngle);
      if (detectedErrors.length > 0) state.repHasError = true;
      if (primaryAngle < 72) {
        state.phase = 'descending';
        state.phaseEnteredAt = now;
      }
      positiveFeedback = 'Optimal target height reached — lower with control.';
    } else if (state.phase === 'descending') {
      if (detectedErrors.length > 0) state.repHasError = true;
      if (primaryAngle <= 34) {
        state.repCount += 1;
        if (!state.repHasError) state.validRepCount += 1;
        repCompleted = true;
        state.phase = 'ready';
        state.phaseEnteredAt = now;
        state.repHasError = false;
      } else if (primaryAngle >= 80) {
        state.phase = 'peak';
        state.phaseEnteredAt = now;
      }
      positiveFeedback = 'Controlled descent — keep your torso centered.';
    }

    return finalizeResult(
      state,
      primaryAngle,
      smoothedElbow,
      detectedErrors,
      positiveFeedback,
      repCompleted,
      highlightJoints,
      Array.from(errorJoints),
      angleArc,
      trackedSide,
      now
    );
  }

  if (exerciseId === 'arm_extensions') {
    const side = pickSide(landmarks, [11, 13, 15], [12, 14, 16]);
    trackedSide = side;
    const shIdx = side === 'left' ? 11 : 12;
    const elIdx = side === 'left' ? 13 : 14;
    const wrIdx = side === 'left' ? 15 : 16;

    if (avgVisibility(landmarks, [shIdx, elIdx, wrIdx]) < 0.35) {
      return {
        primaryAngle: state.smoothedPrimaryAngle ?? 0,
        secondaryAngle: null,
        postureStatus: 'idle',
        feedbackMessage: 'Keep your shoulder, elbow, and wrist inside the camera frame.',
        detectedErrors: [],
        repPhase: state.phase,
        repCompleted: false,
        highlightJoints: [],
        errorJoints: [],
        angleArc: null,
        trackedSide,
      };
    }

    primaryRaw = calculateAngle(landmarks[shIdx], landmarks[elIdx], landmarks[wrIdx]);
    highlightJoints = [shIdx, elIdx, wrIdx];

    const primaryAngle = Math.round(
      (state.smoothedPrimaryAngle = smooth(state.smoothedPrimaryAngle, primaryRaw))
    );
    const smoothedTilt = Math.round(
      (state.smoothedSecondaryAngle = smooth(state.smoothedSecondaryAngle, trunkTilt))
    );

    angleArc = {
      vertexIdx: elIdx,
      aIdx: shIdx,
      bIdx: wrIdx,
      angle: primaryAngle,
      label: `${primaryAngle}°`,
    };

    if (trunkTilt > 14) {
      detectedErrors.push('Keep your back straight.');
      errorJoints.add(11);
      errorJoints.add(12);
      errorJoints.add(23);
      errorJoints.add(24);
    }
    if (shoulderLevelDiff > 0.055) {
      detectedErrors.push('Your posture needs correction.');
      errorJoints.add(11);
      errorJoints.add(12);
    }

    if (state.phase === 'ready') {
      state.peakAngleInRep = primaryAngle;
      if (primaryAngle > 118) {
        state.phase = 'ascending';
        state.phaseEnteredAt = now;
        state.repHasError = detectedErrors.length > 0;
      }
      positiveFeedback = 'Start with elbow bent (~90°), then extend smoothly.';
    } else if (state.phase === 'ascending') {
      state.peakAngleInRep = Math.max(state.peakAngleInRep, primaryAngle);
      if (detectedErrors.length > 0) state.repHasError = true;

      if (primaryAngle >= 156) {
        state.phase = 'peak';
        state.phaseEnteredAt = now;
      } else if (primaryAngle < 104) {
        if (state.peakAngleInRep > 120 && state.peakAngleInRep < 153) {
          detectedErrors.push('Extend your arm slightly further.');
          errorJoints.add(elIdx);
          errorJoints.add(wrIdx);
        }
        state.phase = 'ready';
        state.phaseEnteredAt = now;
      } else if (now - state.phaseEnteredAt > 1100 && primaryAngle < 152) {
        detectedErrors.push('Extend your arm slightly further.');
        errorJoints.add(elIdx);
        errorJoints.add(wrIdx);
        state.repHasError = true;
      }
      positiveFeedback = 'Smooth extension — avoid shrugging your shoulder.';
    } else if (state.phase === 'peak') {
      state.peakAngleInRep = Math.max(state.peakAngleInRep, primaryAngle);
      if (detectedErrors.length > 0) state.repHasError = true;
      if (primaryAngle < 146) {
        state.phase = 'descending';
        state.phaseEnteredAt = now;
      }
      positiveFeedback = 'Full elbow extension achieved — bend back slowly.';
    } else if (state.phase === 'descending') {
      if (detectedErrors.length > 0) state.repHasError = true;
      if (primaryAngle <= 106) {
        state.repCount += 1;
        if (!state.repHasError) state.validRepCount += 1;
        repCompleted = true;
        state.phase = 'ready';
        state.phaseEnteredAt = now;
        state.repHasError = false;
      } else if (primaryAngle >= 158) {
        state.phase = 'peak';
        state.phaseEnteredAt = now;
      }
      positiveFeedback = 'Returning smoothly to flexed start position.';
    }

    return finalizeResult(
      state,
      primaryAngle,
      smoothedTilt,
      detectedErrors,
      positiveFeedback,
      repCompleted,
      highlightJoints,
      Array.from(errorJoints),
      angleArc,
      trackedSide,
      now
    );
  }

  if (exerciseId === 'knee_bends') {
    const lKnee = calculateAngle(landmarks[23], landmarks[25], landmarks[27]);
    const rKnee = calculateAngle(landmarks[24], landmarks[26], landmarks[28]);
    const leftVis = avgVisibility(landmarks, [23, 25, 27]);
    const rightVis = avgVisibility(landmarks, [24, 26, 28]);

    // Prefer the knee that is actively bending if both visible, otherwise higher visibility
    const useLeft =
      leftVis > 0.45 && rightVis > 0.45
        ? lKnee <= rKnee
        : leftVis >= rightVis;

    trackedSide = useLeft ? 'left' : 'right';
    const hipIdx = useLeft ? 23 : 24;
    const kneeIdx = useLeft ? 25 : 26;
    const ankleIdx = useLeft ? 27 : 28;

    if (avgVisibility(landmarks, [hipIdx, kneeIdx, ankleIdx]) < 0.35) {
      return {
        primaryAngle: state.smoothedPrimaryAngle ?? 0,
        secondaryAngle: null,
        postureStatus: 'idle',
        feedbackMessage: 'Ensure your hip, knee, and ankle are clearly visible in profile.',
        detectedErrors: [],
        repPhase: state.phase,
        repCompleted: false,
        highlightJoints: [],
        errorJoints: [],
        angleArc: null,
        trackedSide,
      };
    }

    primaryRaw = calculateAngle(landmarks[hipIdx], landmarks[kneeIdx], landmarks[ankleIdx]);
    highlightJoints = [hipIdx, kneeIdx, ankleIdx];

    const primaryAngle = Math.round(
      (state.smoothedPrimaryAngle = smooth(state.smoothedPrimaryAngle, primaryRaw))
    );
    const smoothedTilt = Math.round(
      (state.smoothedSecondaryAngle = smooth(state.smoothedSecondaryAngle, trunkTilt))
    );

    angleArc = {
      vertexIdx: kneeIdx,
      aIdx: hipIdx,
      bIdx: ankleIdx,
      angle: primaryAngle,
      label: `${primaryAngle}°`,
    };

    if (trunkTilt > 16) {
      detectedErrors.push('Keep your back straight.');
      errorJoints.add(11);
      errorJoints.add(12);
      errorJoints.add(23);
      errorJoints.add(24);
    }
    if (hipLevelDiff > 0.06) {
      detectedErrors.push('Your posture needs correction.');
      errorJoints.add(23);
      errorJoints.add(24);
    }
    if (primaryAngle < 62) {
      detectedErrors.push('Bend your knee correctly.');
      errorJoints.add(kneeIdx);
    }

    // For knee bends, starting angle ~170°, peak flexion <= 118°
    if (state.phase === 'ready') {
      state.peakAngleInRep = primaryAngle;
      if (primaryAngle < 148) {
        state.phase = 'ascending';
        state.phaseEnteredAt = now;
        state.repHasError = detectedErrors.length > 0;
      }
      positiveFeedback = 'Stand tall and bend your knee smoothly backward.';
    } else if (state.phase === 'ascending') {
      state.peakAngleInRep = Math.min(state.peakAngleInRep || 180, primaryAngle);
      if (detectedErrors.length > 0) state.repHasError = true;

      if (primaryAngle <= 118) {
        state.phase = 'peak';
        state.phaseEnteredAt = now;
      } else if (primaryAngle > 158) {
        if (state.peakAngleInRep < 145 && state.peakAngleInRep > 122) {
          detectedErrors.push('Bend your knee correctly.');
          errorJoints.add(kneeIdx);
        }
        state.phase = 'ready';
        state.phaseEnteredAt = now;
      } else if (now - state.phaseEnteredAt > 1200 && primaryAngle > 122) {
        detectedErrors.push('Bend your knee correctly.');
        errorJoints.add(kneeIdx);
        state.repHasError = true;
      }
      positiveFeedback = 'Good knee flexion — keep your supporting hip steady.';
    } else if (state.phase === 'peak') {
      state.peakAngleInRep = Math.min(state.peakAngleInRep || 180, primaryAngle);
      if (detectedErrors.length > 0) state.repHasError = true;
      if (primaryAngle > 126) {
        state.phase = 'descending';
        state.phaseEnteredAt = now;
      }
      positiveFeedback = 'Target flexion angle held — extend leg down smoothly.';
    } else if (state.phase === 'descending') {
      if (detectedErrors.length > 0) state.repHasError = true;
      if (primaryAngle >= 156) {
        state.repCount += 1;
        if (!state.repHasError) state.validRepCount += 1;
        repCompleted = true;
        state.phase = 'ready';
        state.phaseEnteredAt = now;
        state.repHasError = false;
      } else if (primaryAngle <= 116) {
        state.phase = 'peak';
        state.phaseEnteredAt = now;
      }
      positiveFeedback = 'Returning leg smoothly to standing alignment.';
    }

    return finalizeResult(
      state,
      primaryAngle,
      smoothedTilt,
      detectedErrors,
      positiveFeedback,
      repCompleted,
      highlightJoints,
      Array.from(errorJoints),
      angleArc,
      trackedSide,
      now
    );
  }

  if (exerciseId === 'squats') {
    const leftVis = avgVisibility(landmarks, [23, 25, 27]);
    const rightVis = avgVisibility(landmarks, [24, 26, 28]);

    if (Math.max(leftVis, rightVis) < 0.35) {
      return {
        primaryAngle: state.smoothedPrimaryAngle ?? 0,
        secondaryAngle: null,
        postureStatus: 'idle',
        feedbackMessage: 'Step back so your full body from shoulders to ankles is visible.',
        detectedErrors: [],
        repPhase: state.phase,
        repCompleted: false,
        highlightJoints: [],
        errorJoints: [],
        angleArc: null,
        trackedSide: 'bilateral',
      };
    }

    const lKneeAngle = calculateAngle(landmarks[23], landmarks[25], landmarks[27]);
    const rKneeAngle = calculateAngle(landmarks[24], landmarks[26], landmarks[28]);
    const bothVisible = leftVis > 0.45 && rightVis > 0.45;
    primaryRaw = bothVisible
      ? (lKneeAngle + rKneeAngle) / 2
      : leftVis >= rightVis
        ? lKneeAngle
        : rKneeAngle;

    trackedSide = bothVisible ? 'bilateral' : leftVis >= rightVis ? 'left' : 'right';
    const arcSideLeft = leftVis >= rightVis;
    highlightJoints = bothVisible
      ? [11, 12, 23, 24, 25, 26, 27, 28]
      : arcSideLeft
        ? [11, 23, 25, 27]
        : [12, 24, 26, 28];

    const primaryAngle = Math.round(
      (state.smoothedPrimaryAngle = smooth(state.smoothedPrimaryAngle, primaryRaw))
    );
    const smoothedTilt = Math.round(
      (state.smoothedSecondaryAngle = smooth(state.smoothedSecondaryAngle, trunkTilt))
    );

    angleArc = {
      vertexIdx: arcSideLeft ? 25 : 26,
      aIdx: arcSideLeft ? 23 : 24,
      bIdx: arcSideLeft ? 27 : 28,
      angle: primaryAngle,
      label: `${primaryAngle}°`,
    };

    // Biomechanical squat checks
    if (smoothedTilt > 30) {
      detectedErrors.push('Keep your back straight.');
      errorJoints.add(11);
      errorJoints.add(12);
      errorJoints.add(23);
      errorJoints.add(24);
    }

    // Check knee valgus (knees collapsing inward compared to ankles when front-facing)
    if (bothVisible && primaryAngle < 142) {
      const kneeWidth = Math.abs(landmarks[25].x - landmarks[26].x);
      const ankleWidth = Math.abs(landmarks[27].x - landmarks[28].x);
      if (ankleWidth > 0.08 && kneeWidth < ankleWidth * 0.76) {
        detectedErrors.push('Bend your knee correctly.');
        errorJoints.add(25);
        errorJoints.add(26);
      }
    }

    if (shoulderLevelDiff > 0.065) {
      detectedErrors.push('Your posture needs correction.');
      errorJoints.add(11);
      errorJoints.add(12);
    }

    if (state.phase === 'ready') {
      state.peakAngleInRep = primaryAngle;
      if (primaryAngle < 148) {
        state.phase = 'ascending';
        state.phaseEnteredAt = now;
        state.repHasError = detectedErrors.length > 0;
      }
      positiveFeedback = 'Stand tall, engage core, and lower hips backward into squat.';
    } else if (state.phase === 'ascending') {
      state.peakAngleInRep = Math.min(state.peakAngleInRep || 180, primaryAngle);
      if (detectedErrors.length > 0) state.repHasError = true;

      if (primaryAngle <= 118) {
        state.phase = 'peak';
        state.phaseEnteredAt = now;
      } else if (primaryAngle > 158) {
        if (state.peakAngleInRep < 145 && state.peakAngleInRep > 122) {
          detectedErrors.push('Bend your knee correctly.');
          errorJoints.add(25);
          errorJoints.add(26);
        }
        state.phase = 'ready';
        state.phaseEnteredAt = now;
      } else if (now - state.phaseEnteredAt > 1400 && primaryAngle > 122) {
        detectedErrors.push('Bend your knee correctly.');
        errorJoints.add(25);
        errorJoints.add(26);
        state.repHasError = true;
      }
      positiveFeedback = 'Good squat descent — keep chest lifted and knees aligned.';
    } else if (state.phase === 'peak') {
      state.peakAngleInRep = Math.min(state.peakAngleInRep || 180, primaryAngle);
      if (detectedErrors.length > 0) state.repHasError = true;
      if (primaryAngle > 128) {
        state.phase = 'descending';
        state.phaseEnteredAt = now;
      }
      positiveFeedback = 'Good squat depth — drive evenly through heels to stand.';
    } else if (state.phase === 'descending') {
      if (detectedErrors.length > 0) state.repHasError = true;
      if (primaryAngle >= 156) {
        state.repCount += 1;
        if (!state.repHasError) state.validRepCount += 1;
        repCompleted = true;
        state.phase = 'ready';
        state.phaseEnteredAt = now;
        state.repHasError = false;
      } else if (primaryAngle <= 116) {
        state.phase = 'peak';
        state.phaseEnteredAt = now;
      }
      positiveFeedback = 'Standing up smoothly — maintain upright spine.';
    }

    return finalizeResult(
      state,
      primaryAngle,
      smoothedTilt,
      detectedErrors,
      positiveFeedback,
      repCompleted,
      highlightJoints,
      Array.from(errorJoints),
      angleArc,
      trackedSide,
      now
    );
  }

  // Straight Leg Raises ('leg_raises')
  const lLift = 180 - calculateAngle(landmarks[11], landmarks[23], landmarks[27]);
  const rLift = 180 - calculateAngle(landmarks[12], landmarks[24], landmarks[28]);
  const leftVis = avgVisibility(landmarks, [11, 23, 25, 27]);
  const rightVis = avgVisibility(landmarks, [12, 24, 26, 28]);

  const useLeft =
    leftVis > 0.45 && rightVis > 0.45
      ? lLift >= rLift
      : leftVis >= rightVis;

  trackedSide = useLeft ? 'left' : 'right';
  const shIdx = useLeft ? 11 : 12;
  const hipIdx = useLeft ? 23 : 24;
  const kneeIdx = useLeft ? 25 : 26;
  const ankleIdx = useLeft ? 27 : 28;

  if (avgVisibility(landmarks, [shIdx, hipIdx, kneeIdx, ankleIdx]) < 0.35) {
    return {
      primaryAngle: state.smoothedPrimaryAngle ?? 0,
      secondaryAngle: null,
      postureStatus: 'idle',
      feedbackMessage: 'Position yourself in side profile with shoulder, hip, and ankle visible.',
      detectedErrors: [],
      repPhase: state.phase,
      repCompleted: false,
      highlightJoints: [],
      errorJoints: [],
      angleArc: null,
      trackedSide,
    };
  }

  primaryRaw = Math.max(0, 180 - calculateAngle(landmarks[shIdx], landmarks[hipIdx], landmarks[ankleIdx]));
  const kneeStraightness = calculateAngle(landmarks[hipIdx], landmarks[kneeIdx], landmarks[ankleIdx]);
  highlightJoints = [shIdx, hipIdx, kneeIdx, ankleIdx];

  const primaryAngle = Math.round(
    (state.smoothedPrimaryAngle = smooth(state.smoothedPrimaryAngle, primaryRaw))
  );
  const smoothedKnee = Math.round(
    (state.smoothedSecondaryAngle = smooth(state.smoothedSecondaryAngle, kneeStraightness))
  );

  angleArc = {
    vertexIdx: hipIdx,
    aIdx: shIdx,
    bIdx: ankleIdx,
    angle: primaryAngle,
    label: `${primaryAngle}°`,
  };

  if (primaryAngle > 14 && smoothedKnee < 150) {
    detectedErrors.push('Bend your knee correctly — keep leg straight.');
    errorJoints.add(kneeIdx);
  }
  if (trunkTilt > 22 && trunkTilt < 65) {
    // Excessive compensatory torso lean while standing
    detectedErrors.push('Keep your back straight.');
    errorJoints.add(shIdx);
    errorJoints.add(hipIdx);
  }
  if (hipLevelDiff > 0.065) {
    detectedErrors.push('Your posture needs correction.');
    errorJoints.add(23);
    errorJoints.add(24);
  }

  if (state.phase === 'ready') {
    state.peakAngleInRep = primaryAngle;
    if (primaryAngle > 18) {
      state.phase = 'ascending';
      state.phaseEnteredAt = now;
      state.repHasError = detectedErrors.length > 0;
    }
    positiveFeedback = 'Keep knee locked straight and raise leg smoothly.';
  } else if (state.phase === 'ascending') {
    state.peakAngleInRep = Math.max(state.peakAngleInRep, primaryAngle);
    if (detectedErrors.length > 0) state.repHasError = true;

    if (primaryAngle >= 34) {
      state.phase = 'peak';
      state.phaseEnteredAt = now;
    } else if (primaryAngle < 12) {
      if (state.peakAngleInRep > 18 && state.peakAngleInRep < 32) {
        detectedErrors.push('Raise your leg slightly higher.');
        errorJoints.add(hipIdx);
        errorJoints.add(ankleIdx);
      }
      state.phase = 'ready';
      state.phaseEnteredAt = now;
    } else if (now - state.phaseEnteredAt > 1200 && primaryAngle < 32) {
      detectedErrors.push('Raise your leg slightly higher.');
      errorJoints.add(hipIdx);
      errorJoints.add(ankleIdx);
      state.repHasError = true;
    }
    positiveFeedback = 'Good controlled lift — keep pelvis steady.';
  } else if (state.phase === 'peak') {
    state.peakAngleInRep = Math.max(state.peakAngleInRep, primaryAngle);
    if (detectedErrors.length > 0) state.repHasError = true;
    if (primaryAngle < 28) {
      state.phase = 'descending';
      state.phaseEnteredAt = now;
    }
    positiveFeedback = 'Target leg lift achieved — lower slowly with control.';
  } else if (state.phase === 'descending') {
    if (detectedErrors.length > 0) state.repHasError = true;
    if (primaryAngle <= 13) {
      state.repCount += 1;
      if (!state.repHasError) state.validRepCount += 1;
      repCompleted = true;
      state.phase = 'ready';
      state.phaseEnteredAt = now;
      state.repHasError = false;
    } else if (primaryAngle >= 35) {
      state.phase = 'peak';
      state.phaseEnteredAt = now;
    }
    positiveFeedback = 'Lowering leg smoothly without torso sway.';
  }

  return finalizeResult(
    state,
    primaryAngle,
    smoothedKnee,
    detectedErrors,
    positiveFeedback,
    repCompleted,
    highlightJoints,
    Array.from(errorJoints),
    angleArc,
    trackedSide,
    now
  );
}

function finalizeResult(
  state: PoseTrackerState,
  primaryAngle: number,
  secondaryAngle: number | null,
  detectedErrors: string[],
  positiveFeedback: string,
  repCompleted: boolean,
  highlightJoints: number[],
  errorJoints: number[],
  angleArc: PoseAnalysisResult['angleArc'],
  trackedSide: PoseAnalysisResult['trackedSide'],
  now: number
): PoseAnalysisResult {
  state.totalTrackedFrames += 1;
  if (detectedErrors.length === 0) {
    state.correctFrames += 1;
  } else {
    recordErrors(state, detectedErrors, now);
  }

  return {
    primaryAngle,
    secondaryAngle,
    postureStatus: detectedErrors.length > 0 ? 'error' : 'correct',
    feedbackMessage:
      detectedErrors.length > 0 ? detectedErrors[0] : positiveFeedback,
    detectedErrors,
    repPhase: state.phase,
    repCompleted,
    highlightJoints,
    errorJoints,
    angleArc,
    trackedSide,
  };
}
