'use client';

import { useEffect, useState, type RefObject } from 'react';
import type { OverlayFrame, ShotEvent } from '../../../lib/pose-pipeline';
import type { CourtBounce, CourtCalibration, CourtPoint } from '../../../lib/court-calibration';
import { CORNER_LABELS } from '../../../lib/court-calibration';

export type VideoClickMode = 'none' | 'select_player' | 'calibrate_court' | 'mark_bounce';

interface VideoReviewDeckProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  videoUrl: string;
  busy?: boolean;
  hand: 'left' | 'right';
  duration: number;
  currentTime: number;
  onTimeUpdate: (t: number) => void;
  onLoadedData?: () => void;
  onError?: () => void;
  overlayFrames?: OverlayFrame[];
  playerRoi?: { x: number; y: number } | null;
  courtCalibration?: CourtCalibration | null;
  pendingCorners?: CourtPoint[];
  bounces?: CourtBounce[];
  events?: ShotEvent[];
  clickMode: VideoClickMode;
  onChangeClickMode: (m: VideoClickMode) => void;
  onCanvasClickPoint: (normX: number, normY: number) => void;
  onCaptureReferenceFrame?: (dataUrl: string) => void;
}

const OVERLAY_PAIRS: Array<[number, number]> = [
  [1, 2], // L-R shoulder
  [1, 7], // L torso
  [2, 8], // R torso
  [7, 8], // L-R hip
  [7, 9], // L thigh
  [9, 11], // L shin
  [8, 10], // R thigh
  [10, 12], // R shin
  [1, 3], // L upper arm
  [3, 5], // L forearm
  [2, 4], // R upper arm
  [4, 6], // R forearm
];

export default function VideoReviewDeck({
  videoRef,
  canvasRef,
  videoUrl,
  busy = false,
  hand,
  duration,
  currentTime,
  onTimeUpdate,
  onLoadedData,
  onError,
  overlayFrames,
  playerRoi,
  courtCalibration,
  pendingCorners = [],
  bounces = [],
  events = [],
  clickMode,
  onChangeClickMode,
  onCanvasClickPoint,
  onCaptureReferenceFrame,
}: VideoReviewDeckProps) {
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [overlayOn, setOverlayOn] = useState<boolean>(true);
  const [playing, setPlaying] = useState<boolean>(false);
  const [playingHighlights, setPlayingHighlights] = useState<boolean>(false);
  const [exportingReel, setExportingReel] = useState<boolean>(false);

  // Redraw canvas overlay synced to video playhead, ROI, and court calibration
  useEffect(() => {
    const vid = videoRef.current;
    const cvs = canvasRef.current;
    if (!vid || !cvs) return;
    const ctx = cvs.getContext('2d');
    if (!ctx) return;

    const w = vid.videoWidth || 640;
    const h = vid.videoHeight || 360;
    if (cvs.width !== w) cvs.width = w;
    if (cvs.height !== h) cvs.height = h;
    ctx.clearRect(0, 0, w, h);

    if (!overlayOn && clickMode === 'none') return;

    // 1. Tracked pose skeleton closest to currentTime
    if (overlayOn && overlayFrames?.length) {
      let best = overlayFrames[0];
      let bestDiff = Math.abs(best.time - currentTime);
      for (const f of overlayFrames) {
        const diff = Math.abs(f.time - currentTime);
        if (diff < bestDiff) {
          best = f;
          bestDiff = diff;
        }
      }
      if (bestDiff <= 0.35 && best.pts.length >= 39) {
        const getPt = (idx: number) => ({
          x: best.pts[idx * 3] * w,
          y: best.pts[idx * 3 + 1] * h,
          vis: best.pts[idx * 3 + 2],
        });

        ctx.strokeStyle = 'rgba(248, 247, 242, 0.85)';
        ctx.lineWidth = Math.max(2, w / 240);
        for (const [a, b] of OVERLAY_PAIRS) {
          const pa = getPt(a);
          const pb = getPt(b);
          if (pa.vis < 0.35 || pb.vis < 0.35) continue;
          ctx.beginPath();
          ctx.moveTo(pa.x, pa.y);
          ctx.lineTo(pb.x, pb.y);
          ctx.stroke();
        }

        const armIds = hand === 'left' ? [1, 3, 5] : [2, 4, 6];
        ctx.strokeStyle = '#c8e667';
        ctx.lineWidth = Math.max(3.5, w / 150);
        ctx.beginPath();
        let started = false;
        for (const id of armIds) {
          const p = getPt(id);
          if (p.vis < 0.25) continue;
          if (!started) {
            ctx.moveTo(p.x, p.y);
            started = true;
          } else {
            ctx.lineTo(p.x, p.y);
          }
        }
        ctx.stroke();

        // Joint dots
        ctx.fillStyle = '#c8e667';
        for (const id of armIds) {
          const p = getPt(id);
          if (p.vis < 0.25) continue;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(3, w / 160), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 2. Player-to-follow ROI marker
    if (playerRoi && (overlayOn || clickMode === 'select_player')) {
      const rx = playerRoi.x * w;
      const ry = playerRoi.y * h;
      ctx.strokeStyle = '#c8e667';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rx, ry, Math.max(12, w / 42), 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(14, 23, 18, 0.8)';
      ctx.fillRect(rx - 42, ry - 26, 84, 16);
      ctx.fillStyle = '#c8e667';
      ctx.font = 'bold 11px Menlo, monospace';
      ctx.fillText('FOLLOWING', rx - 34, ry - 14);
    }

    // 3. Court Calibration corners & quad
    const drawCorners = pendingCorners.length > 0 ? pendingCorners : courtCalibration?.corners || [];
    if (drawCorners.length > 0 && (overlayOn || clickMode === 'calibrate_court' || clickMode === 'mark_bounce')) {
      ctx.strokeStyle = '#c8e667';
      ctx.lineWidth = 2;
      if (drawCorners.length >= 2) {
        ctx.beginPath();
        ctx.moveTo(drawCorners[0].x * w, drawCorners[0].y * h);
        for (let i = 1; i < drawCorners.length; i++) {
          ctx.lineTo(drawCorners[i].x * w, drawCorners[i].y * h);
        }
        if (drawCorners.length === 4) ctx.closePath();
        ctx.stroke();
      }
      drawCorners.forEach((pt, idx) => {
        ctx.fillStyle = '#1b6b43';
        ctx.beginPath();
        ctx.arc(pt.x * w, pt.y * h, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f8f7f2';
        ctx.stroke();
        ctx.fillStyle = '#f8f7f2';
        ctx.font = 'bold 11px Menlo, monospace';
        ctx.fillText(`C${idx + 1}`, pt.x * w + 8, pt.y * h - 6);
      });
    }

    // 4. Recent bounce markers near currentTime
    if (overlayOn && bounces.length) {
      for (const b of bounces) {
        if (Math.abs(b.time - currentTime) <= 0.6) {
          ctx.fillStyle = b.inBounds ? '#c8e667' : '#e05b4f';
          ctx.beginPath();
          ctx.arc(b.videoX * w, b.videoY * h, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }, [
    videoRef,
    canvasRef,
    currentTime,
    overlayOn,
    overlayFrames,
    hand,
    playerRoi,
    courtCalibration,
    pendingCorners,
    bounces,
    clickMode,
  ]);

  // Highlights reel auto-skip playback loop
  useEffect(() => {
    if (!playingHighlights || !events.length) return;
    const vid = videoRef.current;
    if (!vid) return;
    const accepted = events.filter((e) => e.accepted).sort((a, b) => a.startTime - b.startTime);
    if (!accepted.length) {
      setPlayingHighlights(false);
      return;
    }

    const active = accepted.find(
      (e) => currentTime >= e.startTime - 0.1 && currentTime <= e.endTime + 0.1
    );
    if (!active) {
      const next = accepted.find((e) => e.startTime > currentTime);
      if (next) {
        vid.currentTime = next.startTime;
      } else {
        vid.pause();
        setPlaying(false);
        setPlayingHighlights(false);
      }
    }
  }, [playingHighlights, currentTime, events, videoRef]);

  function changeSpeed(rate: number) {
    setPlaybackRate(rate);
    if (videoRef.current) videoRef.current.playbackRate = rate;
  }

  function stepFrame(deltaFrames: number) {
    const vid = videoRef.current;
    if (!vid) return;
    vid.pause();
    setPlaying(false);
    setPlayingHighlights(false);
    const next = Math.max(0, Math.min(duration || vid.duration || 0, vid.currentTime + deltaFrames * (1 / 30)));
    vid.currentTime = next;
    onTimeUpdate(next);
  }

  function togglePlay() {
    const vid = videoRef.current;
    if (!vid) return;
    setPlayingHighlights(false);
    if (vid.paused) {
      vid.playbackRate = playbackRate;
      void vid.play();
      setPlaying(true);
    } else {
      vid.pause();
      setPlaying(false);
    }
  }

  function startHighlightsReel() {
    const vid = videoRef.current;
    const accepted = events.filter((e) => e.accepted).sort((a, b) => a.startTime - b.startTime);
    if (!vid || !accepted.length) return;
    vid.currentTime = accepted[0].startTime;
    vid.playbackRate = playbackRate;
    setPlayingHighlights(true);
    setPlaying(true);
    void vid.play();
  }

  async function exportHighlightsWebM() {
    const vid = videoRef.current;
    const accepted = events.filter((e) => e.accepted).sort((a, b) => a.startTime - b.startTime);
    if (!vid || !accepted.length || typeof MediaRecorder === 'undefined') return;
    setExportingReel(true);
    try {
      const off = document.createElement('canvas');
      off.width = Math.min(960, vid.videoWidth || 640);
      off.height = Math.round((off.width * (vid.videoHeight || 360)) / Math.max(1, vid.videoWidth || 640));
      const ctx = off.getContext('2d');
      if (!ctx || typeof off.captureStream !== 'function') return;

      const stream = off.captureStream(24);
      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const rec = new MediaRecorder(stream, { mimeType: mime });
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      const donePromise = new Promise<void>((resolve) => {
        rec.onstop = () => {
          const blob = new Blob(chunks, { type: 'video/webm' });
          const u = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = u;
          a.download = 'smartcourt-highlights.webm';
          a.click();
          setTimeout(() => URL.revokeObjectURL(u), 2000);
          resolve();
        };
      });

      rec.start();
      vid.pause();
      for (const ev of accepted) {
        vid.currentTime = ev.startTime;
        vid.playbackRate = 1;
        await vid.play().catch(() => {});
        const maxWait = Date.now() + Math.min(8000, Math.max(800, (ev.endTime - ev.startTime) * 1000));
        while (Date.now() < maxWait && vid.currentTime <= ev.endTime && !vid.paused) {
          ctx.drawImage(vid, 0, 0, off.width, off.height);
          ctx.fillStyle = 'rgba(14, 23, 18, 0.78)';
          ctx.fillRect(12, off.height - 38, Math.min(off.width - 24, 290), 26);
          ctx.fillStyle = '#c8e667';
          ctx.font = 'bold 13px Inter, sans-serif';
          ctx.fillText(
            `SmartCourt · ${ev.confirmedStroke.replaceAll('_', ' ')} (${ev.peakTime.toFixed(2)}s)`,
            20,
            off.height - 20
          );
          await new Promise((r) => setTimeout(r, 40));
        }
        vid.pause();
      }
      rec.stop();
      await donePromise;
    } finally {
      setExportingReel(false);
    }
  }

  function captureReference() {
    const vid = videoRef.current;
    if (!vid || !onCaptureReferenceFrame) return;
    try {
      const off = document.createElement('canvas');
      const w = 420;
      const aspect = (vid.videoHeight || 360) / Math.max(1, vid.videoWidth || 640);
      off.width = w;
      off.height = Math.round(w * aspect);
      const c = off.getContext('2d');
      if (!c) return;
      c.drawImage(vid, 0, 0, off.width, off.height);
      const url = off.toDataURL('image/jpeg', 0.72);
      onCaptureReferenceFrame(url);
    } catch {
      // Canvas tainted if remote without CORS; local file / R2 same-origin works cleanly
    }
  }

  return (
    <div>
      {clickMode !== 'none' && (
        <div className="message" role="status" style={{ marginBottom: 10 }}>
          {clickMode === 'select_player' &&
            'Tap directly on the player you want SmartCourt to follow, then run analysis.'}
          {clickMode === 'calibrate_court' &&
            `Click corner ${pendingCorners.length + 1} of 4 on the video: ${CORNER_LABELS[Math.min(3, pendingCorners.length)]}`}
          {clickMode === 'mark_bounce' &&
            'Pause at the bounce frame, then click where the ball hit the court to map it to the 2D diagram.'}
          <button
            type="button"
            className="secondary"
            style={{ marginLeft: 12, padding: '4px 10px', fontSize: 12 }}
            onClick={() => onChangeClickMode('none')}
          >
            Done
          </button>
        </div>
      )}

      <div className={`video-stage ${clickMode !== 'none' ? 'interactive' : ''}`}>
        <video
          ref={videoRef}
          src={videoUrl}
          playsInline
          muted
          preload="metadata"
          onLoadedData={onLoadedData}
          onTimeUpdate={() => {
            if (videoRef.current) onTimeUpdate(videoRef.current.currentTime);
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            setPlayingHighlights(false);
          }}
          onError={onError}
        />
        <canvas
          ref={canvasRef}
          onClick={(e) => {
            if (clickMode === 'none') return;
            const rect = e.currentTarget.getBoundingClientRect();
            const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
            const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
            onCanvasClickPoint(Number(nx.toFixed(4)), Number(ny.toFixed(4)));
          }}
        />
      </div>

      <div className="transport-bar" aria-label="Video player controls">
        <div className="transport-group">
          <button type="button" disabled={busy} onClick={togglePlay}>
            {playing ? '❚❚ Pause' : '▶ Play'}
          </button>
          <button type="button" disabled={busy} onClick={() => stepFrame(-1)} title="Step back 1 frame">
            -1f
          </button>
          <button type="button" disabled={busy} onClick={() => stepFrame(1)} title="Step forward 1 frame">
            +1f
          </button>
          <span className="transport-time">
            {currentTime.toFixed(2)}s / {(duration || 0).toFixed(1)}s
          </span>
        </div>

        <div className="transport-group">
          {[0.25, 0.5, 1].map((r) => (
            <button
              type="button"
              key={r}
              disabled={busy}
              className={playbackRate === r ? 'active' : ''}
              onClick={() => changeSpeed(r)}
            >
              {r}×
            </button>
          ))}
          <button
            type="button"
            disabled={busy}
            className={overlayOn ? 'active' : ''}
            onClick={() => setOverlayOn((v) => !v)}
          >
            Overlay: {overlayOn ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            disabled={busy}
            className={clickMode === 'select_player' ? 'active' : ''}
            onClick={() =>
              onChangeClickMode(clickMode === 'select_player' ? 'none' : 'select_player')
            }
          >
            Follow Player
          </button>
          {events.some((e) => e.accepted) && (
            <>
              <button
                type="button"
                disabled={busy || exportingReel}
                className={playingHighlights ? 'active' : ''}
                onClick={startHighlightsReel}
              >
                {playingHighlights ? 'Playing Shots…' : '▶ Play Accepted Shots'}
              </button>
              <button
                type="button"
                disabled={busy || exportingReel}
                onClick={() => void exportHighlightsWebM()}
              >
                {exportingReel ? 'Rendering Reel…' : '↓ Export Highlights'}
              </button>
            </>
          )}
          {onCaptureReferenceFrame && (
            <button type="button" disabled={busy} onClick={captureReference}>
              Save Camera Ref Frame
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
