/**
 * Pure TypeScript inference engine for SmartCourt v3 Pure-Pose Ensemble.
 * Ports network.py, strokes.py, and train_v3.py biomech_features() with
 * exact numerical parity and zero external runtime dependencies.
 */

export interface V3ModelMeta {
  name: string;
  version: string;
  labels: string[];
  joints: number[];
  body_inds: number[];
  kernel_weights: [number, number];
  gamma: number;
  blend: [number, number, number];
  desc_dist_scale: number;
  bio_dist_scale: number;
  shapes: Record<string, number[]>;
  weights_sha256: string;
  weights_bytes: number;
}

export interface V3Weights {
  [key: string]: Float32Array;
}

export interface RankedStroke {
  stroke: string;
  relativeScore: number;
  share: number;
}

export interface PoseKinematics {
  dominantHand: 'left' | 'right';
  leftExcursion: number;
  rightExcursion: number;
  dominantElbowRange: [number, number] | null;
  dominantElbowPrep: number | null;
  dominantElbowPeak: number | null;
  dominantElbowFinish: number | null;
  kneeFlexMin: number | null;
  kneeFlexMax: number | null;
  shoulderTurnDeg: number;
  peakWristAboveShoulder: number;
  peakWristAboveNose: number;
  minTwoHandDistance: number;
  peakWristSpeedNorm: number;
  peakSpeedFraction: number;
}

export interface ClassificationResult {
  status: 'ok' | 'insufficient_pose';
  coverage: number;
  prediction: string | null;
  ranked: RankedStroke[];
  margin: number;
  confidenceBand: 'clear' | 'moderate' | 'close' | 'withheld';
  kinematics: PoseKinematics;
}

// Exact scipy.ndimage.gaussian_filter1d(sigma=0.85, mode="nearest") 7-tap kernel
const GAUSS_KERNEL = [
  0.000925867,
  0.0294644047,
  0.2349346711,
  0.4693501145,
  0.2349346711,
  0.0294644047,
  0.000925867,
];

const BODY_INDS = [0, 1, 2, 3, 4, 5, 6, 13, 14, 15, 16, 17, 18];

export const THETIS_LABELS = [
  'backhand',
  'backhand2hands',
  'backhand_slice',
  'backhand_volley',
  'flat_service',
  'forehand_flat',
  'forehand_openstands',
  'forehand_slice',
  'forehand_volley',
  'kick_service',
  'slice_service',
  'smash',
] as const;

export function unpackV3Weights(meta: V3ModelMeta, buf: ArrayBuffer): V3Weights {
  const raw = new Float32Array(buf);
  const w: V3Weights = {};
  let pos = 0;
  for (const [k, dims] of Object.entries(meta.shapes)) {
    const len = dims.reduce((a, b) => a * b, 1);
    w[k] = raw.subarray(pos, pos + len);
    pos += len;
  }
  return w;
}

function medianSorted(arr: number[]): number {
  const s = [...arr].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  const pos = q * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

function clip(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function interp1d(xs: number[], ys: number[], target: number): number {
  if (xs.length === 0) return 0;
  if (target <= xs[0]) return ys[0];
  if (target >= xs[xs.length - 1]) return ys[ys.length - 1];
  let lo = 0;
  let hi = xs.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] <= target) lo = mid;
    else hi = mid;
  }
  const span = xs[hi] - xs[lo];
  if (span <= 1e-12) return ys[lo];
  return ys[lo] + ((target - xs[lo]) / span) * (ys[hi] - ys[lo]);
}

function interpolatePose(pose: number[][][]): { p: number[][][]; detected: boolean[]; coverage: number } {
  const T = pose.length;
  const J = 23;
  const p = pose.map((frame) => frame.map((joint) => [...joint]));
  const detected = p.map((frame) => frame.some((joint) => joint[6] > 0));
  const detCount = detected.filter(Boolean).length;
  const coverage = detCount / T;
  if (detCount === 0) {
    return { p, detected, coverage: 0 };
  }
  for (let j = 0; j < J; j++) {
    const goodT: number[] = [];
    for (let t = 0; t < T; t++) {
      if (detected[t] && p[t][j][6] > 0.3) goodT.push(t);
    }
    const xs = goodT.length > 0 ? goodT : detected.flatMap((d, t) => (d ? [t] : []));
    for (let c = 0; c < 6; c++) {
      const ys = xs.map((t) => p[t][j][c]);
      for (let t = 0; t < T; t++) {
        p[t][j][c] = interp1d(xs, ys, t);
      }
    }
  }
  return { p, detected, coverage };
}

function extractNetworkFeatures(
  p: number[][][],
  detected: boolean[],
  coverage: number
): { x: Float32Array; points: number[][][] } {
  const T = p.length;
  const J = 23;
  if (coverage === 0) {
    return {
      x: new Float32Array(T * (J * 9 + 1)),
      points: Array.from({ length: T }, () => Array.from({ length: J }, () => [0, 0, 0, 0, 0])),
    };
  }
  const torso3: number[] = [];
  const torso2: number[] = [];
  const midhip3: number[][] = [];
  const midhip2: number[][] = [];

  for (let t = 0; t < T; t++) {
    const mh3 = [
      (p[t][13][0] + p[t][14][0]) / 2,
      (p[t][13][1] + p[t][14][1]) / 2,
      (p[t][13][2] + p[t][14][2]) / 2,
    ];
    const ms3 = [
      (p[t][1][0] + p[t][2][0]) / 2,
      (p[t][1][1] + p[t][2][1]) / 2,
      (p[t][1][2] + p[t][2][2]) / 2,
    ];
    const mh2 = [(p[t][13][3] + p[t][14][3]) / 2, (p[t][13][4] + p[t][14][4]) / 2];
    const ms2 = [(p[t][1][3] + p[t][2][3]) / 2, (p[t][1][4] + p[t][2][4]) / 2];
    midhip3.push(mh3);
    midhip2.push(mh2);
    if (detected[t]) {
      torso3.push(Math.hypot(ms3[0] - mh3[0], ms3[1] - mh3[1], ms3[2] - mh3[2]));
      torso2.push(Math.hypot(ms2[0] - mh2[0], ms2[1] - mh2[1]));
    }
  }

  const tScale3 = Math.max(medianSorted(torso3), 0.15);
  const tScale2 = Math.max(medianSorted(torso2), 0.03);
  const stride = J * 9 + 1;
  const x = new Float32Array(T * stride);
  const points: number[][][] = Array.from({ length: T }, () =>
    Array.from({ length: J }, () => [0, 0, 0, 0, 0])
  );

  for (let t = 0; t < T; t++) {
    const rowOff = t * stride;
    for (let j = 0; j < J; j++) {
      const wx = clip((p[t][j][0] - midhip3[t][0]) / tScale3, -5, 5);
      const wy = clip((p[t][j][1] - midhip3[t][1]) / tScale3, -5, 5);
      const wz = clip((p[t][j][2] - midhip3[t][2]) / tScale3, -5, 5);
      const ix = clip((p[t][j][3] - midhip2[t][0]) / tScale2, -5, 5);
      const iy = clip((p[t][j][4] - midhip2[t][1]) / tScale2, -5, 5);
      points[t][j] = [wx, wy, wz, ix, iy];

      const base = rowOff + j * 9;
      x[base] = wx;
      x[base + 1] = wy;
      x[base + 2] = wz;
      x[base + 3] = ix;
      x[base + 4] = iy;
      if (t > 0) {
        const prevBase = (t - 1) * stride + j * 9;
        x[base + 5] = clip(wx - x[prevBase], -3, 3);
        x[base + 6] = clip(wy - x[prevBase + 1], -3, 3);
        x[base + 7] = clip(wz - x[prevBase + 2], -3, 3);
      }
      x[base + 8] = p[t][j][6];
    }
    x[rowOff + J * 9] = detected[t] ? 1 : 0;
  }
  return { x, points };
}

function smoothPoints(points: number[][][]): number[][][] {
  const T = points.length;
  const J = points[0].length;
  const out: number[][][] = Array.from({ length: T }, () =>
    Array.from({ length: J }, () => [0, 0, 0, 0, 0])
  );
  for (let t = 0; t < T; t++) {
    for (let j = 0; j < J; j++) {
      for (let d = 0; d < 5; d++) {
        let acc = 0;
        for (let k = -3; k <= 3; k++) {
          const idx = clip(t + k, 0, T - 1);
          acc += GAUSS_KERNEL[k + 3] * points[idx][j][d];
        }
        out[t][j][d] = acc;
      }
    }
  }
  return out;
}

function mirrorPairOrder(frame: number[][], mirrorX = true): number[][] {
  const out = new Array<number[]>(23);
  out[0] = [...frame[0]];
  if (mirrorX) {
    out[0][0] *= -1;
    if (out[0].length > 3) out[0][3] *= -1;
  }
  for (let j = 1; j < 23; j += 2) {
    const a = [...frame[j + 1]];
    const b = [...frame[j]];
    if (mirrorX) {
      a[0] *= -1;
      b[0] *= -1;
      if (a.length > 3) {
        a[3] *= -1;
        b[3] *= -1;
      }
    }
    out[j] = a;
    out[j + 1] = b;
  }
  return out;
}

function sequenceStats(seq: number[][][]): number[] {
  // seq: [24][13][5] -> 6 chunks mean (6*65=390) + q0.1/q0.9 (2*65=130) = 520
  const T = seq.length;
  const J = seq[0].length;
  const D = seq[0][0].length;
  const out: number[] = [];
  const chunkSize = T / 6;
  for (let c = 0; c < 6; c++) {
    const start = c * chunkSize;
    const end = start + chunkSize;
    for (let j = 0; j < J; j++) {
      for (let d = 0; d < D; d++) {
        let s = 0;
        for (let t = start; t < end; t++) s += seq[t][j][d];
        out.push(s / chunkSize);
      }
    }
  }
  for (const q of [0.1, 0.9]) {
    for (let j = 0; j < J; j++) {
      for (let d = 0; d < D; d++) {
        const vals = seq.map((f) => f[j][d]).sort((a, b) => a - b);
        out.push(quantile(vals, q));
      }
    }
  }
  return out;
}

function buildBodySignals(rawPoints: number[][][]): {
  seq: Float32Array;
  desc: Float32Array;
} {
  const T = rawPoints.length;
  const points = smoothPoints(rawPoints);

  // Median wrist position for excursion check
  const exc = [0, 0];
  for (let idx = 0; idx < 2; idx++) {
    const joint = idx === 0 ? 5 : 6;
    const mx = medianSorted(points.map((f) => f[joint][3]));
    const my = medianSorted(points.map((f) => f[joint][4]));
    for (let t = 0; t < T; t++) {
      exc[idx] += Math.hypot(points[t][joint][3] - mx, points[t][joint][4] - my);
    }
  }
  const canonical =
    exc[0] > exc[1] ? points.map((f) => mirrorPairOrder(f, true)) : points;

  const p = canonical.map((f) => BODY_INDS.map((i) => f[i]));
  const unreflected = points.map((f) => BODY_INDS.map((i) => f[i]));

  // Travel & phase normalization
  const travel: number[] = [];
  for (let t = 0; t < T - 1; t++) {
    let sum = 0;
    for (const j of [3, 4, 5, 6]) {
      sum += Math.hypot(p[t + 1][j][3] - p[t][j][3], p[t + 1][j][4] - p[t][j][4]);
    }
    travel.push(sum / 4);
  }
  const q90 = quantile([...travel].sort((a, b) => a - b), 0.9);
  const phase = new Array<number>(T).fill(0);
  for (let t = 0; t < T - 1; t++) {
    phase[t + 1] = phase[t] + Math.min(travel[t], q90) + 0.035;
  }
  const totalPhase = phase[T - 1];
  for (let t = 0; t < T; t++) phase[t] /= totalPhase;

  // Unique phase points (mirroring np.unique(phase, return_index=True))
  const uniqPhase: number[] = [];
  const uniqIdx: number[] = [];
  for (let t = 0; t < T; t++) {
    if (uniqPhase.length === 0 || phase[t] > uniqPhase[uniqPhase.length - 1] + 1e-12) {
      uniqPhase.push(phase[t]);
      uniqIdx.push(t);
    }
  }

  const normalized: number[][][] = Array.from({ length: T }, () =>
    Array.from({ length: 13 }, () => [0, 0, 0, 0, 0])
  );
  for (let t = 0; t < T; t++) {
    const target = t / (T - 1);
    for (let j = 0; j < 13; j++) {
      for (let d = 0; d < 5; d++) {
        const ys = uniqIdx.map((idx) => p[idx][j][d]);
        normalized[t][j][d] = interp1d(uniqPhase, ys, target);
      }
    }
  }

  const delta: number[][][] = Array.from({ length: T }, () =>
    Array.from({ length: 13 }, () => [0, 0, 0, 0, 0])
  );
  for (let t = 1; t < T; t++) {
    for (let j = 0; j < 13; j++) {
      for (let d = 0; d < 5; d++) {
        delta[t][j][d] = normalized[t][j][d] - normalized[t - 1][j][d];
      }
    }
  }

  const seq = new Float32Array(T * 195);
  for (let t = 0; t < T; t++) {
    const off = t * 195;
    let k = 0;
    for (const block of [p[t], normalized[t], delta[t]]) {
      for (let j = 0; j < 13; j++) {
        for (let d = 0; d < 5; d++) {
          seq[off + k++] = block[j][d];
        }
      }
    }
  }

  const desc = new Float32Array([
    ...sequenceStats(unreflected),
    ...sequenceStats(normalized),
    ...sequenceStats(delta),
  ]);
  return { seq, desc };
}

function jointAngleRad(a: number[], b: number[], c: number[]): number {
  const ux = a[0] - b[0];
  const uy = a[1] - b[1];
  const uz = a[2] - b[2];
  const vx = c[0] - b[0];
  const vy = c[1] - b[1];
  const vz = c[2] - b[2];
  const d = Math.hypot(ux, uy, uz) * Math.hypot(vx, vy, vz);
  if (d <= 1e-6) return 0;
  return Math.acos(clip((ux * vx + uy * vy + uz * vz) / d, -1, 1));
}

function buildBiomechAndKinematics(
  p: number[][][],
  detected: boolean[],
  coverage: number
): { bio: Float32Array; kinematics: PoseKinematics } {
  const T = p.length;
  if (coverage === 0) {
    return {
      bio: new Float32Array(187),
      kinematics: {
        dominantHand: 'right',
        leftExcursion: 0,
        rightExcursion: 0,
        dominantElbowRange: null,
        dominantElbowPrep: null,
        dominantElbowPeak: null,
        dominantElbowFinish: null,
        kneeFlexMin: null,
        kneeFlexMax: null,
        shoulderTurnDeg: 0,
        peakWristAboveShoulder: 0,
        peakWristAboveNose: 0,
        minTwoHandDistance: 0,
        peakWristSpeedNorm: 0,
        peakSpeedFraction: 0.5,
      },
    };
  }

  const torso3: number[] = [];
  const midhip3: number[][] = [];
  for (let t = 0; t < T; t++) {
    const mh = [
      (p[t][13][0] + p[t][14][0]) / 2,
      (p[t][13][1] + p[t][14][1]) / 2,
      (p[t][13][2] + p[t][14][2]) / 2,
    ];
    const ms = [
      (p[t][1][0] + p[t][2][0]) / 2,
      (p[t][1][1] + p[t][2][1]) / 2,
      (p[t][1][2] + p[t][2][2]) / 2,
    ];
    midhip3.push(mh);
    if (detected[t]) {
      torso3.push(Math.hypot(ms[0] - mh[0], ms[1] - mh[1], ms[2] - mh[2]));
    }
  }
  const tScale = Math.max(medianSorted(torso3), 0.15);
  const w: number[][][] = p.map((frame, t) =>
    frame.map((j) => [
      (j[0] - midhip3[t][0]) / tScale,
      (j[1] - midhip3[t][1]) / tScale,
      (j[2] - midhip3[t][2]) / tScale,
    ])
  );

  const exc = [0, 0];
  for (let idx = 0; idx < 2; idx++) {
    const jIdx = idx === 0 ? 5 : 6;
    const mx = medianSorted(w.map((f) => f[jIdx][0]));
    const my = medianSorted(w.map((f) => f[jIdx][1]));
    const mz = medianSorted(w.map((f) => f[jIdx][2]));
    for (let t = 0; t < T; t++) {
      exc[idx] += Math.hypot(w[t][jIdx][0] - mx, w[t][jIdx][1] - my, w[t][jIdx][2] - mz);
    }
  }
  const leftDom = exc[0] > exc[1];
  const wc = leftDom
    ? w.map((f) => {
        const out = new Array<number[]>(23);
        out[0] = [-f[0][0], f[0][1], f[0][2]];
        for (let j = 1; j < 23; j += 2) {
          out[j] = [-f[j + 1][0], f[j + 1][1], f[j + 1][2]];
          out[j + 1] = [-f[j][0], f[j][1], f[j][2]];
        }
        return out;
      })
    : w;

  // Build 20-channel time series
  const ts: number[][] = [];
  const domElbowsDeg: number[] = [];
  const kneesDeg: number[] = [];
  const shYawDeg: number[] = [];
  const wriSpeeds: number[] = [];
  let minTwoHandDist = Infinity;
  let peakWristAboveSh = -Infinity;
  let peakWristAboveNose = -Infinity;

  for (let t = 0; t < T; t++) {
    const f = wc[t];
    const domElb = jointAngleRad(f[2], f[4], f[6]);
    const ndomElb = jointAngleRad(f[1], f[3], f[5]);
    const domShAbd = jointAngleRad(f[14], f[2], f[4]);
    const ndomShAbd = jointAngleRad(f[13], f[1], f[3]);
    const domKnee = jointAngleRad(f[14], f[16], f[18]);
    const ndomKnee = jointAngleRad(f[13], f[15], f[17]);

    domElbowsDeg.push((domElb * 180) / Math.PI);
    kneesDeg.push((Math.min(domKnee, ndomKnee) * 180) / Math.PI);

    const shVec = [f[2][0] - f[1][0], f[2][1] - f[1][1], f[2][2] - f[1][2]];
    const hipVec = [f[14][0] - f[13][0], f[14][1] - f[13][1], f[14][2] - f[13][2]];
    shYawDeg.push((Math.atan2(shVec[2], shVec[0]) * 180) / Math.PI);

    const domWri = f[6];
    const ndomWri = f[5];
    const domRelSh = [domWri[0] - f[2][0], domWri[1] - f[2][1], domWri[2] - f[2][2]];
    const ndomRelSh = [ndomWri[0] - f[1][0], ndomWri[1] - f[1][1], ndomWri[2] - f[1][2]];
    const wriDist = Math.hypot(
      domWri[0] - ndomWri[0],
      domWri[1] - ndomWri[1],
      domWri[2] - ndomWri[2]
    );
    minTwoHandDist = Math.min(minTwoHandDist, wriDist);
    // In MediaPipe world coordinates, y increases downward, so negative delta-y means wrist is higher
    peakWristAboveSh = Math.max(peakWristAboveSh, f[2][1] - domWri[1]);
    peakWristAboveNose = Math.max(peakWristAboveNose, f[0][1] - domWri[1]);

    const prev = t > 0 ? wc[t - 1][6] : domWri;
    const domVel = [domWri[0] - prev[0], domWri[1] - prev[1], domWri[2] - prev[2]];
    const domSpd = Math.hypot(domVel[0], domVel[1], domVel[2]);
    wriSpeeds.push(domSpd);

    ts.push([
      domElb,
      ndomElb,
      domShAbd,
      ndomShAbd,
      domKnee,
      ndomKnee,
      ...shVec,
      ...hipVec,
      ...domRelSh,
      ...ndomRelSh,
      wriDist,
      ...domVel,
      domSpd,
    ]);
  }

  // Phase normalization using 2D world xy travel of joints [3,4,5,6]
  const travel: number[] = [];
  for (let t = 0; t < T - 1; t++) {
    let s = 0;
    for (const j of [3, 4, 5, 6]) {
      s += Math.hypot(wc[t + 1][j][0] - wc[t][j][0], wc[t + 1][j][1] - wc[t][j][1]);
    }
    travel.push(s / 4);
  }
  const q90 = quantile([...travel].sort((a, b) => a - b), 0.9);
  const phase = new Array<number>(T).fill(0);
  for (let t = 0; t < T - 1; t++) {
    phase[t + 1] = phase[t] + Math.min(travel[t], q90) + 0.035;
  }
  const tot = phase[T - 1];
  for (let t = 0; t < T; t++) phase[t] /= tot;

  const uniqP: number[] = [];
  const uniqI: number[] = [];
  for (let t = 0; t < T; t++) {
    if (uniqP.length === 0 || phase[t] > uniqP[uniqP.length - 1] + 1e-12) {
      uniqP.push(phase[t]);
      uniqI.push(t);
    }
  }
  const nBioCh = ts[0].length;
  const tsNorm: number[][] = Array.from({ length: T }, () => new Array(nBioCh).fill(0));
  for (let t = 0; t < T; t++) {
    const target = t / (T - 1);
    for (let c = 0; c < nBioCh; c++) {
      tsNorm[t][c] = interp1d(uniqP, uniqI.map((i) => ts[i][c]), target);
    }
  }

  const out: number[] = [];
  const chunkSize = T / 6;
  for (let ch = 0; ch < 6; ch++) {
    const start = ch * chunkSize;
    for (let c = 0; c < nBioCh; c++) {
      let s = 0;
      for (let t = start; t < start + chunkSize; t++) s += tsNorm[t][c];
      out.push(s / chunkSize);
    }
  }
  for (let c = 0; c < nBioCh; c++) {
    let mn = Infinity;
    for (let t = 0; t < T; t++) if (tsNorm[t][c] < mn) mn = tsNorm[t][c];
    out.push(mn);
  }
  for (let c = 0; c < nBioCh; c++) {
    let mx = -Infinity;
    for (let t = 0; t < T; t++) if (tsNorm[t][c] > mx) mx = tsNorm[t][c];
    out.push(mx);
  }
  const excSum = exc[0] + exc[1] + 1e-4;
  out.push(leftDom ? 1 : 0, exc[0] / excSum, exc[1] / excSum);

  // Extract human-readable biomechanical summary
  const detFrames = detected.flatMap((d, t) => (d ? [t] : []));
  const detElbows = detFrames.map((t) => domElbowsDeg[t]);
  const detKnees = detFrames.map((t) => kneesDeg[t]);
  const peakIdx = wriSpeeds.indexOf(Math.max(...wriSpeeds));
  const prepIdx = Math.max(0, Math.min(T - 1, Math.floor(T * 0.15)));
  const finIdx = Math.max(0, Math.min(T - 1, Math.floor(T * 0.85)));

  // Unwrap shoulder turn range
  let shMin = shYawDeg[0];
  let shMax = shYawDeg[0];
  let cur = shYawDeg[0];
  for (let t = 1; t < T; t++) {
    let diff = shYawDeg[t] - shYawDeg[t - 1];
    while (diff > 180) diff -= 360;
    while (diff < -180) diff += 360;
    cur += diff;
    if (cur < shMin) shMin = cur;
    if (cur > shMax) shMax = cur;
  }

  return {
    bio: new Float32Array(out),
    kinematics: {
      dominantHand: leftDom ? 'left' : 'right',
      leftExcursion: exc[0],
      rightExcursion: exc[1],
      dominantElbowRange: detElbows.length
        ? [Math.min(...detElbows), Math.max(...detElbows)]
        : null,
      dominantElbowPrep: detElbows.length ? domElbowsDeg[prepIdx] : null,
      dominantElbowPeak: detElbows.length ? domElbowsDeg[peakIdx] : null,
      dominantElbowFinish: detElbows.length ? domElbowsDeg[finIdx] : null,
      kneeFlexMin: detKnees.length ? Math.min(...detKnees) : null,
      kneeFlexMax: detKnees.length ? Math.max(...detKnees) : null,
      shoulderTurnDeg: Math.min(180, Math.round(shMax - shMin)),
      peakWristAboveShoulder: Number.isFinite(peakWristAboveSh) ? peakWristAboveSh : 0,
      peakWristAboveNose: Number.isFinite(peakWristAboveNose) ? peakWristAboveNose : 0,
      minTwoHandDistance: Number.isFinite(minTwoHandDist) ? minTwoHandDist : 0,
      peakWristSpeedNorm: Math.max(...wriSpeeds),
      peakSpeedFraction: peakIdx / Math.max(1, T - 1),
    },
  };
}

function logitsConv1d(
  w: V3Weights,
  prefix: 'old' | 'new',
  input: Float32Array,
  T: number,
  C: number
): Float64Array {
  const mean = w[`${prefix}_mean`];
  const scale = w[`${prefix}_scale`];
  let h = new Float64Array(T * C);
  for (let t = 0; t < T; t++) {
    for (let c = 0; c < C; c++) {
      h[t * C + c] = clip((input[t * C + c] - mean[c]) / scale[c], -6, 6);
    }
  }
  let curT = T;
  let curC = C;
  for (let layer = 0; layer < 3; layer++) {
    const k = w[`${prefix}_k${layer}`];
    const b = w[`${prefix}_b${layer}`];
    const outC = b.length;
    const conv = new Float64Array(curT * outC);
    for (let t = 0; t < curT; t++) {
      for (let oc = 0; oc < outC; oc++) {
        let sum = b[oc];
        for (let s = 0; s < 3; s++) {
          const inT = t + s - 1;
          if (inT < 0 || inT >= curT) continue;
          const kOff = (s * curC) * outC + oc;
          const hOff = inT * curC;
          for (let ic = 0; ic < curC; ic++) {
            sum += h[hOff + ic] * k[kOff + ic * outC];
          }
        }
        conv[t * outC + oc] = sum > 0 ? sum : 0;
      }
    }
    if (layer < 2) {
      const nextT = curT >> 1;
      const pooled = new Float64Array(nextT * outC);
      for (let t = 0; t < nextT; t++) {
        for (let oc = 0; oc < outC; oc++) {
          const a = conv[(t * 2) * outC + oc];
          const cVal = conv[(t * 2 + 1) * outC + oc];
          pooled[t * outC + oc] = a > cVal ? a : cVal;
        }
      }
      h = pooled;
      curT = nextT;
    } else {
      h = conv;
    }
    curC = outC;
  }

  // Global pooling: 3-chunk mean (3 * curC) + max (curC) -> 4 * curC
  const pooledFeat = new Float64Array(4 * curC);
  const segLen = curT / 3;
  for (let seg = 0; seg < 3; seg++) {
    for (let oc = 0; oc < curC; oc++) {
      let s = 0;
      for (let t = seg * segLen; t < (seg + 1) * segLen; t++) {
        s += h[t * curC + oc];
      }
      pooledFeat[seg * curC + oc] = s / segLen;
    }
  }
  for (let oc = 0; oc < curC; oc++) {
    let mx = -Infinity;
    for (let t = 0; t < curT; t++) {
      const v = h[t * curC + oc];
      if (v > mx) mx = v;
    }
    pooledFeat[3 * curC + oc] = mx;
  }

  const outW = w[`${prefix}_out`];
  const bout = w[`${prefix}_bout`];
  const logits = new Float64Array(12);
  for (let j = 0; j < 12; j++) {
    let s = bout[j];
    for (let i = 0; i < 4 * curC; i++) {
      s += pooledFeat[i] * outW[i * 12 + j];
    }
    logits[j] = s;
  }
  return logits;
}

function standardScores(v: Float64Array): Float64Array {
  let sum = 0;
  for (let i = 0; i < v.length; i++) sum += v[i];
  const mean = sum / v.length;
  let sq = 0;
  for (let i = 0; i < v.length; i++) {
    const d = v[i] - mean;
    sq += d * d;
  }
  const std = Math.max(Math.sqrt(sq / v.length), 1e-5);
  const out = new Float64Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = (v[i] - mean) / std;
  return out;
}

function rbfKernelView(
  feat: Float32Array,
  center: Float32Array,
  proj: Float32Array,
  refs: Float32Array,
  nRefs: number,
  dim: number,
  nComp: number,
  distScale: number,
  gamma: number
): Float64Array {
  const emb = new Float64Array(nComp);
  for (let i = 0; i < dim; i++) {
    const centered = feat[i] - center[i];
    if (centered === 0) continue;
    const pOff = i * nComp;
    for (let c = 0; c < nComp; c++) {
      emb[c] += centered * proj[pOff + c];
    }
  }
  const k = new Float64Array(nRefs);
  for (let r = 0; r < nRefs; r++) {
    const rOff = r * nComp;
    let dist = 0;
    for (let c = 0; c < nComp; c++) {
      const d = emb[c] - refs[rOff + c];
      dist += d * d;
    }
    k[r] = Math.exp((-gamma * dist) / distScale);
  }
  return k;
}

export function classifyPose(
  pose: number[][][],
  meta: V3ModelMeta,
  weights: V3Weights
): ClassificationResult {
  const { p, detected, coverage } = interpolatePose(pose);
  const { bio, kinematics } = buildBiomechAndKinematics(p, detected, coverage);

  if (coverage < 0.5) {
    return {
      status: 'insufficient_pose',
      coverage,
      prediction: null,
      ranked: [],
      margin: 0,
      confidenceBand: 'withheld',
      kinematics,
    };
  }

  const { x, points } = extractNetworkFeatures(p, detected, coverage);
  const { seq, desc } = buildBodySignals(points);

  const oldScores = standardScores(logitsConv1d(weights, 'old', x, 24, 208));
  const newScores = standardScores(logitsConv1d(weights, 'new', seq, 24, 195));

  const nRefs = meta.shapes.coef[0];
  const kDesc = rbfKernelView(
    desc,
    weights.desc_center,
    weights.desc_proj,
    weights.desc_refs,
    nRefs,
    1560,
    meta.shapes.desc_proj[1],
    meta.desc_dist_scale,
    meta.gamma
  );
  const kBio = rbfKernelView(
    bio,
    weights.bio_center,
    weights.bio_proj,
    weights.bio_refs,
    nRefs,
    meta.shapes.bio_center[0],
    meta.shapes.bio_proj[1],
    meta.bio_dist_scale,
    meta.gamma
  );

  const [wd, wb] = meta.kernel_weights;
  const kLogits = new Float64Array(12);
  for (let r = 0; r < nRefs; r++) {
    const kv = wd * kDesc[r] + wb * kBio[r];
    const cOff = r * 12;
    for (let j = 0; j < 12; j++) {
      kLogits[j] += kv * weights.coef[cOff + j];
    }
  }
  const kernelScores = standardScores(kLogits);

  const [b0, b1, b2] = meta.blend;
  const total = new Array<number>(12);
  for (let j = 0; j < 12; j++) {
    total[j] = b0 * oldScores[j] + b1 * newScores[j] + b2 * kernelScores[j];
  }

  // Softmax share strictly for readable relative weighting across the 12 labels
  const maxS = Math.max(...total);
  const exps = total.map((v) => Math.exp(v - maxS));
  const expSum = exps.reduce((a, b) => a + b, 0);

  const order = total
    .map((score, idx) => ({ idx, score }))
    .sort((a, b) => b.score - a.score);

  const ranked: RankedStroke[] = order.slice(0, 3).map(({ idx, score }) => ({
    stroke: meta.labels[idx],
    relativeScore: Number(score.toFixed(6)),
    share: Number((exps[idx] / expSum).toFixed(4)),
  }));

  const margin = ranked.length > 1 ? ranked[0].relativeScore - ranked[1].relativeScore : 0;
  const confidenceBand: 'clear' | 'moderate' | 'close' =
    margin >= 0.75 ? 'clear' : margin >= 0.3 ? 'moderate' : 'close';

  return {
    status: 'ok',
    coverage,
    prediction: ranked[0].stroke,
    ranked,
    margin: Number(margin.toFixed(3)),
    confidenceBand,
    kinematics,
  };
}
