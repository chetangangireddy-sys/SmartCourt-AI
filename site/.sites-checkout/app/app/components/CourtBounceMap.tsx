'use client';

import type { CourtBounce, CourtCalibration, CourtPoint } from '../../../lib/court-calibration';
import { CORNER_LABELS } from '../../../lib/court-calibration';
import type { VideoClickMode } from './VideoReviewDeck';

interface CourtBounceMapProps {
  courtCalibration: CourtCalibration | null;
  pendingCorners: CourtPoint[];
  bounces: CourtBounce[];
  clickMode: VideoClickMode;
  onStartCalibrate: () => void;
  onClearCalibration: () => void;
  onStartMarkBounce: () => void;
  onSeekToBounce: (time: number) => void;
  onRemoveBounce: (id: string) => void;
}

export default function CourtBounceMap({
  courtCalibration,
  pendingCorners,
  bounces,
  clickMode,
  onStartCalibrate,
  onClearCalibration,
  onStartMarkBounce,
  onSeekToBounce,
  onRemoveBounce,
}: CourtBounceMapProps) {
  const isCalibrated = Boolean(courtCalibration?.corners?.length === 4);

  // Map normalized court [u in 0..1, v in 0..1] to SVG court rect x:[40..240], y:[30..330]
  const svgX = (u: number) => 40 + u * 200;
  const svgY = (v: number) => 30 + v * 300;

  return (
    <div className="product-card">
      <div className="section-heading" style={{ marginTop: 0, marginBottom: 12 }}>
        <div>
          <p className="eyebrow" style={{ marginBottom: 4 }}>
            Stage 2 · Court Calibration &amp; Bounce Placement
          </p>
          <h3 style={{ margin: 0 }}>Manual 4-Corner Homography &amp; Bounce Map</h3>
        </div>
        <span className="pill">{isCalibrated ? 'Court Calibrated' : 'Not Calibrated'}</span>
      </div>

      <div className="court-diagram-wrap">
        <div>
          <p style={{ fontSize: 14, color: '#27382e', marginBottom: 12 }}>
            Calibrate the singles court corners directly on the video frame first. Once calibrated,
            you can click any visible bounce on the video to project its landing spot onto the 2D
            diagram—clicking any dot jumps the video back to that frame.
          </p>

          <div className="button-row" style={{ margin: '10px 0 14px' }}>
            <button
              type="button"
              className={clickMode === 'calibrate_court' ? '' : 'secondary'}
              onClick={onStartCalibrate}
            >
              {clickMode === 'calibrate_court'
                ? `Picking Corner ${pendingCorners.length + 1}/4…`
                : isCalibrated
                  ? 'Re-Calibrate 4 Corners'
                  : 'Calibrate 4 Court Corners'}
            </button>
            <button
              type="button"
              className={clickMode === 'mark_bounce' ? '' : 'secondary'}
              disabled={!isCalibrated}
              onClick={onStartMarkBounce}
            >
              Mark Bounce on Frame
            </button>
            {isCalibrated && (
              <button type="button" className="text-button" onClick={onClearCalibration}>
                Reset Corners
              </button>
            )}
          </div>

          {clickMode === 'calibrate_court' && (
            <ol style={{ fontSize: 13, paddingLeft: 18, margin: '8px 0 12px', color: '#1b6b43' }}>
              {CORNER_LABELS.map((lbl, idx) => (
                <li
                  key={lbl}
                  style={{ fontWeight: idx === pendingCorners.length ? 700 : 400 }}
                >
                  {lbl} {idx < pendingCorners.length ? '✓' : ''}
                </li>
              ))}
            </ol>
          )}

          {bounces.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <small className="eyebrow">Recorded Bounces ({bounces.length}) — click to seek</small>
              <div className="sample-bar" style={{ marginTop: 8 }}>
                {bounces.map((b, i) => (
                  <span key={b.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <button
                      type="button"
                      className="secondary"
                      style={{ padding: '6px 10px', fontSize: 12 }}
                      onClick={() => onSeekToBounce(b.time)}
                    >
                      #{i + 1} @ {b.time.toFixed(2)}s ({b.inBounds ? 'In' : 'Out'})
                    </button>
                    <button
                      type="button"
                      className="text-button"
                      style={{ fontSize: 11, padding: '2px 4px' }}
                      onClick={() => onRemoveBounce(b.id)}
                      aria-label={`Delete bounce ${i + 1}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="limits-box" style={{ marginTop: 12 }}>
            <strong>Detector status:</strong> Automatic ball tracking requires training an
            Apache-2.0 detector (such as RF-DETR Nano/Small/Medium/Large or native RT-DETRv2) on
            permissioned tennis video. Automated ball speed and automated in/out calls stay hidden
            until calibrated &amp; validated.
          </div>
        </div>

        {/* Interactive Singles Court SVG */}
        <div>
          <svg
            className="court-svg"
            viewBox="0 0 280 360"
            role="img"
            aria-label="2D singles tennis court bounce placement diagram"
          >
            {/* Outer court background */}
            <rect x="0" y="0" width="280" height="360" rx="6" fill="#163326" />
            {/* Singles court boundary: u in [0,1] -> x 40..240, v in [0,1] -> y 30..330 */}
            <rect
              x="40"
              y="30"
              width="200"
              height="300"
              fill="#1b6b43"
              stroke="#f8f7f2"
              strokeWidth="2.5"
            />
            {/* Net line (v = 0.5 -> y = 180) */}
            <line
              x1="30"
              y1="180"
              x2="250"
              y2="180"
              stroke="#c8e667"
              strokeWidth="3"
              strokeDasharray="6 3"
            />
            {/* Service lines (v ~ 0.23 and 0.77) */}
            <line x1="40" y1="99" x2="240" y2="99" stroke="#f8f7f2" strokeWidth="1.5" />
            <line x1="40" y1="261" x2="240" y2="261" stroke="#f8f7f2" strokeWidth="1.5" />
            {/* Center service line */}
            <line x1="140" y1="99" x2="140" y2="261" stroke="#f8f7f2" strokeWidth="1.5" />
            {/* Center marks */}
            <line x1="140" y1="30" x2="140" y2="38" stroke="#f8f7f2" strokeWidth="2" />
            <line x1="140" y1="322" x2="140" y2="330" stroke="#f8f7f2" strokeWidth="2" />

            <text x="140" y="20" textAnchor="middle" fill="#c9d6c1" fontSize="10" fontFamily="Menlo">
              FAR BASELINE
            </text>
            <text x="140" y="348" textAnchor="middle" fill="#c9d6c1" fontSize="10" fontFamily="Menlo">
              NEAR BASELINE
            </text>

            {/* Mapped Bounces */}
            {bounces.map((b, idx) => {
              const cx = Math.max(12, Math.min(268, svgX(b.courtU)));
              const cy = Math.max(12, Math.min(348, svgY(b.courtV)));
              return (
                <g
                  key={b.id}
                  className="bounce-dot"
                  onClick={() => onSeekToBounce(b.time)}
                >
                  <circle
                    cx={cx}
                    cy={cy}
                    r="8"
                    fill={b.inBounds ? '#c8e667' : '#e05b4f'}
                    stroke="#0e1712"
                    strokeWidth="2"
                  />
                  <text
                    x={cx}
                    y={cy + 3.5}
                    textAnchor="middle"
                    fill="#0e1712"
                    fontSize="9"
                    fontWeight="bold"
                    fontFamily="Menlo"
                  >
                    {idx + 1}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
}
