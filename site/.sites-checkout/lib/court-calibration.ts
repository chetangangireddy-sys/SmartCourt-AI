export interface CourtPoint {
  x: number;
  y: number;
}

export interface CourtCalibration {
  /** 4 image-normalized points (0..1): [farLeft, farRight, nearRight, nearLeft] of singles court */
  corners: [CourtPoint, CourtPoint, CourtPoint, CourtPoint];
}

export interface CourtBounce {
  id: string;
  time: number;
  videoX: number;
  videoY: number;
  courtU: number;
  courtV: number;
  inBounds: boolean;
  label: string;
  source: 'manual' | 'tracked';
}

// Singles court unit space: u in [0, 1] left-to-right sideline, v in [0, 1] far baseline to near baseline
const SINGLES_DST: [CourtPoint, CourtPoint, CourtPoint, CourtPoint] = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

function solveLinear8(A: number[][], b: number[]): number[] | null {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    if (Math.abs(M[pivot][col]) < 1e-10) return null;
    if (pivot !== col) {
      const tmp = M[col];
      M[col] = M[pivot];
      M[pivot] = tmp;
    }
    const div = M[col][col];
    for (let j = col; j <= n; j++) M[col][j] /= div;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j <= n; j++) M[r][j] -= factor * M[col][j];
    }
  }
  return M.map((row) => row[n]);
}

/** Compute 3x3 planar homography mapping 4 normalized video corners to singles court [0..1]x[0..1]. */
export function computeCourtHomography(
  corners: [CourtPoint, CourtPoint, CourtPoint, CourtPoint]
): number[] | null {
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const sx = corners[i].x;
    const sy = corners[i].y;
    const dx = SINGLES_DST[i].x;
    const dy = SINGLES_DST[i].y;
    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy]);
    b.push(dx);
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy]);
    b.push(dy);
  }
  const h = solveLinear8(A, b);
  if (!h) return null;
  return [...h, 1];
}

export function projectVideoToCourt(
  H: number[],
  videoX: number,
  videoY: number
): { u: number; v: number; inBounds: boolean } | null {
  const denom = H[6] * videoX + H[7] * videoY + H[8];
  if (Math.abs(denom) < 1e-7) return null;
  const u = (H[0] * videoX + H[1] * videoY + H[2]) / denom;
  const v = (H[3] * videoX + H[4] * videoY + H[5]) / denom;
  if (!Number.isFinite(u) || !Number.isFinite(v)) return null;
  const inBounds = u >= -0.02 && u <= 1.02 && v >= -0.02 && v <= 1.02;
  return {
    u: Number(u.toFixed(4)),
    v: Number(v.toFixed(4)),
    inBounds,
  };
}

export const CORNER_LABELS = [
  '1. Far-left singles corner',
  '2. Far-right singles corner',
  '3. Near-right singles corner',
  '4. Near-left singles corner',
] as const;
