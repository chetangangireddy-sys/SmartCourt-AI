'use client';

import { useRef, useState } from 'react';
import { compareRetestSessions } from '../../../lib/tennis-coaching';

interface SyncedSession {
  id: string;
  title: string;
  createdAt: string;
  hasVideo: boolean;
  report: any;
}

interface SynchronizedRetestCardProps {
  baseline: SyncedSession;
  retest: SyncedSession;
}

export default function SynchronizedRetestCard({
  baseline,
  retest,
}: SynchronizedRetestCardProps) {
  const baseVid = useRef<HTMLVideoElement>(null);
  const retVid = useRef<HTMLVideoElement>(null);
  const [rate, setRate] = useState(0.5);
  const [playing, setPlaying] = useState(false);

  const cmp = compareRetestSessions(baseline.report, retest.report);
  const bothHaveVideo = baseline.hasVideo && retest.hasVideo;

  function playBoth() {
    if (!baseVid.current || !retVid.current) return;
    baseVid.current.playbackRate = rate;
    retVid.current.playbackRate = rate;
    void baseVid.current.play();
    void retVid.current.play();
    setPlaying(true);
  }

  function pauseBoth() {
    baseVid.current?.pause();
    retVid.current?.pause();
    setPlaying(false);
  }

  function rewindBoth() {
    pauseBoth();
    if (baseVid.current) {
      baseVid.current.currentTime = baseline.report.trimStart || 0;
    }
    if (retVid.current) {
      retVid.current.currentTime = retest.report.trimStart || 0;
    }
  }

  function changeRate(next: number) {
    setRate(next);
    if (baseVid.current) baseVid.current.playbackRate = next;
    if (retVid.current) retVid.current.playbackRate = next;
  }

  return (
    <div className="product-card">
      <div className="section-heading" style={{ marginTop: 0, marginBottom: 10 }}>
        <div>
          <p className="eyebrow" style={{ marginBottom: 4 }}>
            Synchronized Before-and-After Retest Comparison
          </p>
          <h3 style={{ margin: 0 }}>
            {baseline.title} → {retest.title}
          </h3>
        </div>
        <span className="pill">{cmp.comparable ? 'Comparable Setup' : 'Compare Cautiously'}</span>
      </div>

      <p>{cmp.summary}</p>
      {!cmp.comparable && cmp.reasons.length > 0 && (
        <ul className="obs-list">
          {cmp.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}

      {/* Synchronized Transport Controls when both videos are saved */}
      {(baseline.hasVideo || retest.hasVideo || baseline.report.referenceFrameDataUrl || retest.report.referenceFrameDataUrl) && (
        <div style={{ margin: '14px 0' }}>
          {bothHaveVideo && (
            <div className="transport-bar" style={{ borderRadius: 6, marginTop: 0, marginBottom: 12 }}>
              <div className="transport-group">
                <button type="button" onClick={playing ? pauseBoth : playBoth}>
                  {playing ? '❚❚ Pause Both' : '▶ Play Both Together'}
                </button>
                <button type="button" onClick={rewindBoth}>
                  ↺ Sync Start
                </button>
              </div>
              <div className="transport-group">
                {[0.25, 0.5, 1].map((r) => (
                  <button
                    type="button"
                    key={r}
                    className={rate === r ? 'active' : ''}
                    onClick={() => changeRate(r)}
                  >
                    {r}×
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="split-compare-grid">
            <div>
              <small className="eyebrow">Original Baseline</small>
              {baseline.hasVideo ? (
                <video
                  ref={baseVid}
                  className="saved-video"
                  src={`/api/service/sessions/${baseline.id}/video`}
                  controls
                  playsInline
                  muted
                  preload="metadata"
                />
              ) : baseline.report.referenceFrameDataUrl ? (
                <img
                  className="ref-thumb"
                  src={baseline.report.referenceFrameDataUrl}
                  alt="Baseline camera reference frame"
                />
              ) : (
                <p className="subtle">Original video stayed on-device (metrics &amp; pose compared below).</p>
              )}
            </div>

            <div>
              <small className="eyebrow">Retest Recording</small>
              {retest.hasVideo ? (
                <video
                  ref={retVid}
                  className="saved-video"
                  src={`/api/service/sessions/${retest.id}/video`}
                  controls
                  playsInline
                  muted
                  preload="metadata"
                />
              ) : retest.report.referenceFrameDataUrl ? (
                <img
                  className="ref-thumb"
                  src={retest.report.referenceFrameDataUrl}
                  alt="Retest camera reference frame"
                />
              ) : (
                <p className="subtle">Retest video stayed on-device (metrics &amp; pose compared below).</p>
              )}
            </div>
          </div>
        </div>
      )}

      <table className="compare-table">
        <thead>
          <tr>
            <th>Measurement</th>
            <th>Original ({new Date(baseline.createdAt).toLocaleDateString()})</th>
            <th>Retest ({new Date(retest.createdAt).toLocaleDateString()})</th>
          </tr>
        </thead>
        <tbody>
          {cmp.sideMetrics.map((m) => (
            <tr key={m.label}>
              <td>{m.label}</td>
              <td>{m.baseline}</td>
              <td>
                <strong>{m.retest}</strong>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
