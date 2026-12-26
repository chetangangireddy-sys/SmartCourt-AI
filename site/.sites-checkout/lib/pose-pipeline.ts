import {
  classifyPose,
  unpackV3Weights,
  type ClassificationResult,
  type V3ModelMeta,
  type V3Weights,
} from './stroke-classifier';
import type { PracticeSetup, StructuredCoachingReport } from './tennis-coaching';
import type { CourtBounce, CourtCalibration } from './court-calibration';

export interface AngleRow {
  time: number;
  angle: number | null;
  wristSpeed: number;
  inferenceMs: number;
}

export interface PhaseWindows {
  preparation: [number, number];
  forward_swing: [number, number];
  contact_window: [number, number];
  follow_through: [number, number];
  peak_wrist_timestamp: number;
  manual_contact_override?: number | null;
}

export interface ShotEvent {
  id: string;
  startTime: number;
  peakTime: number;
  endTime: number;
  predictedStroke: string | null;
  confirmedStroke: string;
  confidenceBand: string;
  margin: number;
  elbowAtPeak: number | null;
  shoulderTurnDeg: number;
  source: 'auto' | 'manual';
  rallyId: string | null;
  accepted: boolean;
}

export interface RallySegment {
  id: string;
  label: string;
  startTime: number;
  endTime: number;
  shotIds: string[];
  source: 'auto' | 'manual';
}

export interface OverlayFrame {
  time: number;
  /** Compact array of 13 MediaPipe landmarks [0,11,12,13,14,15,16,23,24,25,26,27,28] as [x,y,vis,...] */
  pts: number[];
}

export interface AnalyzedReport {
  source: 'smartcourt-v3-pose' | 'mediapipe-world-v1';
  duration: number;
  trimStart?: number;
  trimEnd?: number;
  side: 'left' | 'right';
  setup: PracticeSetup;
  goal: string;
  drillMinutes?: 10 | 15 | 25;
  rows: AngleRow[];
  coverage: number;
  accepted: number;
  total: number;
  min: number | null;
  max: number | null;
  meanMs: number;
  qualityFlags?: string[];
  phaseWindows?: PhaseWindows;
  classification?: ClassificationResult;
  confirmedStroke?: string;
  coaching?: StructuredCoachingReport;
  parentSessionId?: string | null;
  drillHelped?: 'yes' | 'somewhat' | 'no' | null;
  drillHelpedNote?: string;
  playerRoi?: { x: number; y: number } | null;
  overlayFrames?: OverlayFrame[];
  events?: ShotEvent[];
  rallies?: RallySegment[];
  courtCalibration?: CourtCalibration | null;
  bounces?: CourtBounce[];
  referenceFrameDataUrl?: string | null;
}

const THETIS_JOINTS = [
  0, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32,
];

// Indexes inside THETIS_JOINTS corresponding to MediaPipe joints [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]
const OVERLAY_THETIS_IDXS = [0, 1, 2, 3, 4, 5, 6, 13, 14, 15, 16, 17, 18];

let cachedModel: { meta: V3ModelMeta; weights: V3Weights } | null = null;
let cachedVision: any = null;

export async function loadV3Model(): Promise<{ meta: V3ModelMeta; weights: V3Weights }> {
  if (cachedModel) return cachedModel;
  const [metaRes, binRes] = await Promise.all([
    fetch('/model-v3/v3_model.json'),
    fetch('/model-v3/v3_weights.bin'),
  ]);
  if (!metaRes.ok || !binRes.ok) {
    throw new Error('Could not load the SmartCourt v3 stroke model assets.');
  }
  const meta = (await metaRes.json()) as V3ModelMeta;
  const buf = await binRes.arrayBuffer();
  const weights = unpackV3Weights(meta, buf);
  cachedModel = { meta, weights };
  return cachedModel;
}

export function angleForArm(
  image: Array<{ x: number; y: number; visibility?: number }> | undefined,
  world: Array<{ x: number; y: number; z: number }> | undefined,
  side: 'left' | 'right'
): number | null {
  const indexes = side === 'left' ? [11, 13, 15] : [12, 14, 16];
  if (
    indexes.some(
      (i) =>
        !image?.[i] ||
        (image[i].visibility ?? 0) < 0.7 ||
        ![image[i].x, image[i].y].every((v) => Number.isFinite(v) && v >= 0 && v <= 1) ||
        !world?.[i] ||
        ![world[i].x, world[i].y, world[i].z].every(Number.isFinite)
    )
  ) {
    return null;
  }
  const [a, b, c] = indexes.map((i) => world![i]);
  const u = [a.x - b.x, a.y - b.y, a.z - b.z];
  const v = [c.x - b.x, c.y - b.y, c.z - b.z];
  const d = Math.hypot(u[0], u[1], u[2]) * Math.hypot(v[0], v[1], v[2]);
  if (!d) return null;
  const cos = Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / d));
  return (Math.acos(cos) * 180) / Math.PI;
}

function seekVideo(video: HTMLVideoElement, time: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('Cancelled', 'AbortError'));
  }
  if (Math.abs(video.currentTime - time) < 0.0005 && !video.seeking) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout>;
    const finish = (err?: Error) => {
      clearTimeout(timer);
      video.removeEventListener('seeked', done);
      signal?.removeEventListener('abort', onAbort);
      if (err) reject(err);
      else resolve();
    };
    const done = () => finish();
    const onAbort = () => finish(new DOMException('Cancelled', 'AbortError'));
    video.addEventListener('seeked', done, { once: true });
    signal?.addEventListener('abort', onAbort, { once: true });
    timer = setTimeout(
      () => finish(new Error('Video seeking timed out. Try a short H.264 MP4 or MOV.')),
      6500
    );
    video.currentTime = time;
  });
}

async function getVisionModule() {
  if (cachedVision) return cachedVision;
  const url = `${window.location.origin}/assets/mediapipe/vision_bundle.mjs`;
  cachedVision = await import(/* @vite-ignore */ url);
  return cachedVision;
}

export function computePhaseWindows(
  rows: AngleRow[],
  trimStart: number,
  trimEnd: number,
  manualContactOverride?: number | null
): PhaseWindows {
  const span = Math.max(0.3, trimEnd - trimStart);
  let peakRow = rows[Math.floor(rows.length * 0.5)] || { time: trimStart + span * 0.5, wristSpeed: 0 };
  if (rows.length > 0) {
    peakRow = rows.reduce((best, r) => (r.wristSpeed > best.wristSpeed ? r : best), rows[0]);
  }
  const peakTime =
    manualContactOverride !== undefined && manualContactOverride !== null
      ? Math.max(trimStart, Math.min(trimEnd, manualContactOverride))
      : peakRow.time;

  const prepEnd = Number(Math.max(trimStart + 0.05, Math.min(peakTime - 0.14, trimStart + span * 0.35)).toFixed(2));
  const cStart = Number(Math.max(prepEnd, peakTime - 0.1).toFixed(2));
  const cEnd = Number(Math.min(trimEnd, peakTime + 0.1).toFixed(2));
  return {
    preparation: [Number(trimStart.toFixed(2)), prepEnd],
    forward_swing: [prepEnd, cStart],
    contact_window: [cStart, cEnd],
    follow_through: [cEnd, Number(trimEnd.toFixed(2))],
    peak_wrist_timestamp: Number(peakTime.toFixed(2)),
    manual_contact_override: manualContactOverride ?? null,
  };
}

function collectQualityFlags(
  allPoses: number[][][],
  rows: AngleRow[],
  classification: ClassificationResult,
  side: 'left' | 'right',
  trimDuration: number
): string[] {
  const flags: string[] = [];
  if (classification.status === 'insufficient_pose' || classification.coverage < 0.5) {
    flags.push('low_pose_coverage');
  }
  const armCoverage = rows.filter((r) => r.angle !== null).length / Math.max(1, rows.length);
  if (armCoverage < 0.75) {
    flags.push('arm_visibility_partial');
  }

  // Check consecutive dropped pose frames (tracking continuity)
  let maxGap = 0;
  let curGap = 0;
  for (const frame of allPoses) {
    const anyVis = frame.some((j) => j[6] > 0.3);
    if (!anyVis) {
      curGap++;
      if (curGap > maxGap) maxGap = curGap;
    } else {
      curGap = 0;
    }
  }
  if (maxGap >= 4) flags.push('tracking_continuity_gap');

  // Check edge framing (head, wrists, or ankles near frame borders)
  let edgeFrames = 0;
  for (const frame of allPoses) {
    const keyPts = [frame[0], frame[5], frame[6], frame[17], frame[18]];
    if (
      keyPts.some(
        (pt) => pt[6] > 0.3 && (pt[3] < 0.03 || pt[3] > 0.97 || pt[4] < 0.03 || pt[4] > 0.97)
      )
    ) {
      edgeFrames++;
    }
  }
  if (edgeFrames / Math.max(1, allPoses.length) > 0.25) {
    flags.push('edge_framing_clipped');
  }

  if (classification.kinematics.dominantHand !== side && classification.status === 'ok') {
    flags.push('handedness_mismatch');
  }
  if (classification.confidenceBand === 'close') {
    flags.push('close_stroke_margin');
  }
  if (trimDuration > 8) {
    flags.push('trim_window_wide');
  }
  return flags;
}

export function selectTrackedPose(
  landmarksList: Array<Array<{ x: number; y: number; z?: number; visibility?: number }>> | undefined,
  worldList: Array<Array<{ x: number; y: number; z: number }>> | undefined,
  roi?: { x: number; y: number } | null
) {
  if (!landmarksList?.length) return { image: undefined, world: undefined };
  if (!roi || landmarksList.length === 1) {
    return { image: landmarksList[0], world: worldList?.[0] };
  }
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < landmarksList.length; i++) {
    const lm = landmarksList[i];
    const pts = [lm[11], lm[12], lm[23], lm[24]].filter(
      (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y)
    );
    if (!pts.length) continue;
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    const d = Math.hypot(cx - roi.x, cy - roi.y);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return { image: landmarksList[bestIdx], world: worldList?.[bestIdx] };
}

export function extractOverlayFrames(rows: AngleRow[], allPoses: number[][][]): OverlayFrame[] {
  return rows.map((row, idx) => {
    const pose = allPoses[idx] || [];
    const pts: number[] = [];
    for (const jIdx of OVERLAY_THETIS_IDXS) {
      const joint = pose[jIdx];
      if (joint && joint[6] > 0.1) {
        pts.push(
          Number(joint[3].toFixed(3)),
          Number(joint[4].toFixed(3)),
          Number(joint[6].toFixed(2))
        );
      } else {
        pts.push(0, 0, 0);
      }
    }
    return { time: Number(row.time.toFixed(2)), pts };
  });
}

export function groupShotsIntoRallies(
  events: ShotEvent[],
  maxGapSeconds = 3.8
): { rallies: RallySegment[]; events: ShotEvent[] } {
  const sorted = [...events].sort((a, b) => a.peakTime - b.peakTime);
  if (!sorted.length) return { rallies: [], events: [] };

  const rallies: RallySegment[] = [];
  let curGroup: ShotEvent[] = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const cur = sorted[i];
    if (cur.peakTime - prev.peakTime <= maxGapSeconds) {
      curGroup.push(cur);
    } else {
      const id = `rally-${rallies.length + 1}`;
      rallies.push({
        id,
        label: `Rally ${rallies.length + 1}`,
        startTime: Number(Math.max(0, curGroup[0].startTime).toFixed(2)),
        endTime: Number(curGroup[curGroup.length - 1].endTime.toFixed(2)),
        shotIds: curGroup.map((s) => s.id),
        source: 'auto',
      });
      curGroup = [cur];
    }
  }
  const lastId = `rally-${rallies.length + 1}`;
  rallies.push({
    id: lastId,
    label: `Rally ${rallies.length + 1}`,
    startTime: Number(Math.max(0, curGroup[0].startTime).toFixed(2)),
    endTime: Number(curGroup[curGroup.length - 1].endTime.toFixed(2)),
    shotIds: curGroup.map((s) => s.id),
    source: 'auto',
  });

  const shotToRally = new Map<string, string>();
  for (const r of rallies) {
    for (const sid of r.shotIds) shotToRally.set(sid, r.id);
  }
  return {
    rallies,
    events: sorted.map((ev) => ({ ...ev, rallyId: shotToRally.get(ev.id) ?? null })),
  };
}

export function segmentShotCandidates(
  rows: AngleRow[],
  allPoses: number[][][],
  meta: V3ModelMeta,
  weights: V3Weights,
  primaryClassification: ClassificationResult
): { events: ShotEvent[]; rallies: RallySegment[] } {
  if (!rows.length || allPoses.length !== rows.length) {
    return { events: [], rallies: [] };
  }

  const trimStart = rows[0].time;
  const trimEnd = rows[rows.length - 1].time;
  const trimDuration = Math.max(0.3, trimEnd - trimStart);

  // Detect candidate wrist-speed local maxima separated by >= 0.75s on multi-second clips
  const speeds = rows.map((r) => r.wristSpeed);
  const nonZero = speeds.filter((v) => v > 0).sort((a, b) => a - b);
  const medianSpeed = nonZero.length ? nonZero[Math.floor(nonZero.length * 0.5)] : 0;
  const peakThreshold = Math.max(0.14, medianSpeed * 1.45);

  const rawPeaks: number[] = [];
  if (trimDuration >= 2.2) {
    for (let i = 1; i < rows.length - 1; i++) {
      if (
        speeds[i] >= peakThreshold &&
        speeds[i] >= speeds[i - 1] &&
        speeds[i] >= speeds[i + 1]
      ) {
        if (!rawPeaks.length || rows[i].time - rows[rawPeaks[rawPeaks.length - 1]].time >= 0.75) {
          rawPeaks.push(i);
        } else if (speeds[i] > speeds[rawPeaks[rawPeaks.length - 1]]) {
          rawPeaks[rawPeaks.length - 1] = i;
        }
      }
    }
  }

  // Fallback to 1 overall swing peak when short clip or flat speed curve
  if (rawPeaks.length <= 1) {
    let bestIdx = Math.floor(rows.length / 2);
    for (let i = 0; i < rows.length; i++) {
      if (speeds[i] > speeds[bestIdx]) bestIdx = i;
    }
    const peakTime = Number(rows[bestIdx].time.toFixed(2));
    const single: ShotEvent = {
      id: `shot-1`,
      startTime: Number(trimStart.toFixed(2)),
      peakTime,
      endTime: Number(trimEnd.toFixed(2)),
      predictedStroke: primaryClassification.prediction,
      confirmedStroke: primaryClassification.prediction ?? 'forehand_flat',
      confidenceBand: primaryClassification.confidenceBand,
      margin: primaryClassification.margin,
      elbowAtPeak:
        primaryClassification.kinematics.dominantElbowPeak !== null
          ? Math.round(primaryClassification.kinematics.dominantElbowPeak)
          : null,
      shoulderTurnDeg: Math.round(primaryClassification.kinematics.shoulderTurnDeg),
      source: 'auto',
      rallyId: 'rally-1',
      accepted: primaryClassification.status === 'ok' && primaryClassification.coverage >= 0.5,
    };
    return groupShotsIntoRallies([single]);
  }

  const events: ShotEvent[] = [];
  rawPeaks.slice(0, 18).forEach((peakIdx, k) => {
    const peakTime = rows[peakIdx].time;
    const wStart = Math.max(trimStart, peakTime - 0.65);
    const wEnd = Math.min(trimEnd, peakTime + 0.65);
    let i0 = 0;
    let i1 = rows.length - 1;
    while (i0 < rows.length - 1 && rows[i0].time < wStart) i0++;
    while (i1 > i0 && rows[i1].time > wEnd) i1--;
    const slice = allPoses.slice(i0, Math.max(i0 + 1, i1 + 1));
    const pose24 = Array.from({ length: 24 }, (_, m) => {
      const sIdx = Math.round((m * (slice.length - 1)) / 23);
      return slice[Math.min(slice.length - 1, sIdx)];
    });
    const cls = classifyPose(pose24, meta, weights);
    events.push({
      id: `shot-${k + 1}`,
      startTime: Number(wStart.toFixed(2)),
      peakTime: Number(peakTime.toFixed(2)),
      endTime: Number(wEnd.toFixed(2)),
      predictedStroke: cls.prediction,
      confirmedStroke: cls.prediction ?? primaryClassification.prediction ?? 'forehand_flat',
      confidenceBand: cls.confidenceBand,
      margin: cls.margin,
      elbowAtPeak:
        cls.kinematics.dominantElbowPeak !== null
          ? Math.round(cls.kinematics.dominantElbowPeak)
          : rows[peakIdx].angle !== null
            ? Math.round(rows[peakIdx].angle!)
            : null,
      shoulderTurnDeg: Math.round(cls.kinematics.shoulderTurnDeg),
      source: 'auto',
      rallyId: null,
      accepted: cls.status === 'ok' && cls.coverage >= 0.5,
    });
  });

  return groupShotsIntoRallies(events);
}

export async function analyzeVideoClip(
  video: HTMLVideoElement,
  side: 'left' | 'right',
  options?: {
    trimStart?: number;
    trimEnd?: number;
    playerRoi?: { x: number; y: number } | null;
    signal?: AbortSignal;
    onProgress?: (fraction: number, label: string) => void;
    onFrame?: (landmarks: any[] | undefined) => void;
  }
): Promise<Omit<AnalyzedReport, 'setup' | 'goal'>> {
  const signal = options?.signal;
  let landmarker: any = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;

  try {
    options?.onProgress?.(0.02, 'Loading SmartCourt v3 stroke classifier…');
    const [{ meta, weights }, visionMod] = await Promise.all([
      loadV3Model(),
      getVisionModule(),
    ]);
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');

    options?.onProgress?.(0.08, 'Starting on-device MediaPipe pose tracker…');
    const { FilesetResolver, PoseLandmarker } = visionMod;
    const vision = await FilesetResolver.forVisionTasks('/assets/mediapipe/wasm');
    const numPoses = options?.playerRoi ? 2 : 1;
    const creation = PoseLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: '/assets/mediapipe/pose_landmarker_lite.task',
        delegate: 'CPU',
      },
      runningMode: 'IMAGE',
      numPoses,
    });
    creation.then((m: any) => {
      if (timedOut) m.close();
    });
    landmarker = await Promise.race([
      creation,
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true;
          reject(
            new Error(
              'Pose tracking could not initialize on this device. Try an updated Chrome or Safari browser, or run a sample clip.'
            )
          );
        }, 35000);
      }),
    ]);
    if (timer) clearTimeout(timer);

    const fullDuration = Math.max(0.3, video.duration || 1);
    const trimStart = Math.max(0, Math.min(fullDuration - 0.3, options?.trimStart ?? 0));
    const trimEnd = Math.min(
      fullDuration,
      Math.max(trimStart + 0.3, options?.trimEnd ?? fullDuration)
    );
    const trimDuration = trimEnd - trimStart;

    // Sample up to 120 frames for multi-shot rallies (<= 180 cap, keeping payload well under D1 limit)
    const total = Math.max(24, Math.min(120, Math.ceil(trimDuration * 10)));
    const rows: AngleRow[] = [];
    const allPoses: number[][][] = [];
    let prevWrist: [number, number, number] | null = null;
    const wIdx = side === 'left' ? 15 : 16;

    for (let i = 0; i < total; i++) {
      if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
      const time = Math.min(
        trimEnd - 0.005,
        trimStart + (i * (trimDuration - 0.01)) / Math.max(1, total - 1)
      );
      await seekVideo(video, Math.max(0, time), signal);

      const start = performance.now();
      const out = landmarker.detect(video);
      const inferenceMs = performance.now() - start;

      const { image, world } = selectTrackedPose(out.landmarks, out.worldLandmarks, options?.playerRoi);
      const angle = angleForArm(image, world, side);

      let wristSpeed = 0;
      if (world?.[wIdx] && (image?.[wIdx]?.visibility ?? 0) >= 0.4) {
        const cur: [number, number, number] = [world[wIdx].x, world[wIdx].y, world[wIdx].z];
        if (prevWrist) {
          wristSpeed = Math.hypot(
            cur[0] - prevWrist[0],
            cur[1] - prevWrist[1],
            cur[2] - prevWrist[2]
          );
        }
        prevWrist = cur;
      }

      rows.push({ time: Number(time.toFixed(3)), angle, wristSpeed: Number(wristSpeed.toFixed(4)), inferenceMs });
      allPoses.push(
        THETIS_JOINTS.map((j) =>
          image && world
            ? [
                world[j].x,
                world[j].y,
                world[j].z,
                image[j].x,
                image[j].y,
                image[j].z ?? 0,
                image[j].visibility ?? 0,
              ]
            : [0, 0, 0, 0, 0, 0, 0]
        )
      );

      options?.onFrame?.(image);
      options?.onProgress?.(
        0.1 + 0.84 * ((i + 1) / total),
        `Tracking frame ${i + 1} of ${total}`
      );
      await new Promise((r) => setTimeout(r, 0));
    }

    options?.onProgress?.(0.96, 'Segmenting shots, rallies & building coaching cue…');
    const pose24 = Array.from({ length: 24 }, (_, k) => {
      const idx = Math.round((k * (allPoses.length - 1)) / 23);
      return allPoses[idx];
    });
    const classification = classifyPose(pose24, meta, weights);
    const phaseWindows = computePhaseWindows(rows, trimStart, trimEnd);
    const qualityFlags = collectQualityFlags(allPoses, rows, classification, side, trimDuration);
    const { events, rallies } = segmentShotCandidates(rows, allPoses, meta, weights, classification);
    const overlayFrames = extractOverlayFrames(rows, allPoses);

    const good = rows.filter((r) => r.angle !== null);
    const coverage = good.length / total;
    return {
      source: 'smartcourt-v3-pose',
      duration: trimDuration,
      trimStart: Number(trimStart.toFixed(2)),
      trimEnd: Number(trimEnd.toFixed(2)),
      side,
      rows,
      coverage,
      accepted: good.length,
      total,
      min: coverage >= 0.5 && good.length ? Math.min(...good.map((r) => r.angle!)) : null,
      max: coverage >= 0.5 && good.length ? Math.max(...good.map((r) => r.angle!)) : null,
      meanMs: rows.reduce((s, r) => s + r.inferenceMs, 0) / total,
      qualityFlags,
      phaseWindows,
      classification,
      confirmedStroke: classification.prediction ?? undefined,
      playerRoi: options?.playerRoi ?? null,
      overlayFrames,
      events,
      rallies,
    };
  } finally {
    if (timer) clearTimeout(timer);
    landmarker?.close();
  }
}

export async function analyzePrecomputedPose(
  pose24: number[][][],
  side: 'left' | 'right',
  duration = 2.0
): Promise<Omit<AnalyzedReport, 'setup' | 'goal'>> {
  const { meta, weights } = await loadV3Model();
  const start = performance.now();
  const classification = classifyPose(pose24, meta, weights);
  const inferMs = Math.max(1, performance.now() - start);

  const [si, ei, wi] = side === 'left' ? [1, 3, 5] : [2, 4, 6];
  let prevWri: number[] | null = null;
  const rows: AngleRow[] = pose24.map((frame, i) => {
    const a = frame[si];
    const b = frame[ei];
    const c = frame[wi];
    const valid =
      a[6] >= 0.3 &&
      b[6] >= 0.3 &&
      c[6] >= 0.3 &&
      [a[3], a[4], b[3], b[4], c[3], c[4]].every((v) => v >= 0 && v <= 1);
    let angle: number | null = null;
    if (valid) {
      const u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
      const v = [c[0] - b[0], c[1] - b[1], c[2] - b[2]];
      const d = Math.hypot(u[0], u[1], u[2]) * Math.hypot(v[0], v[1], v[2]);
      if (d > 1e-6) {
        angle =
          (Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / d))) *
            180) /
          Math.PI;
      }
    }
    let wristSpeed = 0;
    if (c[6] >= 0.3 && prevWri) {
      wristSpeed = Math.hypot(c[0] - prevWri[0], c[1] - prevWri[1], c[2] - prevWri[2]);
    }
    if (c[6] >= 0.3) prevWri = [c[0], c[1], c[2]];
    return {
      time: Number(((i * duration) / 23).toFixed(3)),
      angle,
      wristSpeed: Number(wristSpeed.toFixed(4)),
      inferenceMs: Number((inferMs / 24).toFixed(2)),
    };
  });

  const phaseWindows = computePhaseWindows(rows, 0, duration);
  const qualityFlags = collectQualityFlags(pose24, rows, classification, side, duration);
  const { events, rallies } = segmentShotCandidates(rows, pose24, meta, weights, classification);
  const overlayFrames = extractOverlayFrames(rows, pose24);
  const good = rows.filter((r) => r.angle !== null);
  const coverage = good.length / rows.length;
  return {
    source: 'smartcourt-v3-pose',
    duration,
    trimStart: 0,
    trimEnd: duration,
    side,
    rows,
    coverage,
    accepted: good.length,
    total: rows.length,
    min: good.length ? Math.min(...good.map((r) => r.angle!)) : null,
    max: good.length ? Math.max(...good.map((r) => r.angle!)) : null,
    meanMs: inferMs / 24,
    qualityFlags,
    phaseWindows,
    classification,
    confirmedStroke: classification.prediction ?? undefined,
    overlayFrames,
    events,
    rallies,
  };
}
