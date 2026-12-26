'use client';

import { useState } from 'react';
import { buildDrillPlan, type DrillDurationMinutes, type PracticeSetup } from '../../lib/tennis-coaching';

interface SampleTimelineItem {
  id: string;
  time: number;
  label: string;
  strokeId: string;
  source: 'auto' | 'manual';
  observedPattern: string;
  explanation: string;
  cue: string;
}

const SAMPLE_CLIPS: Array<{
  key: string;
  title: string;
  subtitle: string;
  coverage: string;
  events: SampleTimelineItem[];
}> = [
  {
    key: 'forehand_practice',
    title: 'Forehand Practice Rally · Sample (THETIS + Multi-Rep Preview)',
    subtitle: '3 usable forehand reps · 96% pose coverage · side/45° angle',
    coverage: '96%',
    events: [
      {
        id: 'ev-1',
        time: 0.9,
        label: 'Rep 1 · Flat Forehand',
        strokeId: 'forehand_flat',
        source: 'auto',
        observedPattern:
          'Estimated dominant elbow measured ~109° at peak wrist speed (0.90s), with 48° shoulder rotation.',
        explanation:
          'Possible explanation: arm bent closer to the ribs at contact—creating slightly more front spacing lets the racket swing freely.',
        cue: 'Create hitting-zone spacing out in front of your lead hip with relaxed arm extension.',
      },
      {
        id: 'ev-2',
        time: 2.8,
        label: 'Rep 2 · Flat Forehand',
        strokeId: 'forehand_flat',
        source: 'auto',
        observedPattern:
          'Peak wrist speed occurred at 2.80s with ~112° elbow angle and 129° minimum knee flex.',
        explanation:
          'Possible explanation: repeating earlier unit-turn timing kept the swing arc steady under feed pace.',
        cue: 'Keep smooth contact spacing in front and catch the finish cleanly across your shoulder.',
      },
      {
        id: 'ev-3',
        time: 4.7,
        label: 'Rep 3 · Open-Stance Forehand',
        strokeId: 'forehand_openstands',
        source: 'manual',
        observedPattern:
          'Player marked a wider late feed at 4.70s; shoulder coil rotated ~54° off an open-hip load.',
        explanation:
          'Possible explanation: wide balls demand a quicker unit turn and balanced catch finish before recovering to the middle.',
        cue: 'Load onto your outside hip early and rotate through a high, balanced finish.',
      },
    ],
  },
  {
    key: 'kick_serve',
    title: 'Serve Practice · THETIS Sample Clip B (Kick Serve)',
    subtitle: 'Single serve swing · 100% pose coverage · 44°–168° elbow extension',
    coverage: '100%',
    events: [
      {
        id: 'srv-1',
        time: 0.45,
        label: 'Trophy Prep · Kick Serve',
        strokeId: 'kick_service',
        source: 'auto',
        observedPattern:
          'At 0.45s prep, elbow coiled to ~52° with 132° knee load and non-dominant tossing arm extended high.',
        explanation:
          'Possible explanation: coiled leg drive sets up an upward brushing swing path over the ball.',
        cue: 'Keep your chest sideways through the trophy pause before brushing up and out.',
      },
      {
        id: 'srv-2',
        time: 1.05,
        label: 'Contact Window · Kick Serve',
        strokeId: 'kick_service',
        source: 'auto',
        observedPattern:
          'Active wrist rose well above head height (+0.24 normalized) and peaked at 1.05s near ~166° extension.',
        explanation:
          'Possible explanation: upward release above head height is consistent with topspin clearance over the net.',
        cue: 'Accelerate up the back of the ball and hold balanced landing inside the baseline.',
      },
    ],
  },
];

export default function SampleReportWidget() {
  const [clipKey, setClipKey] = useState(SAMPLE_CLIPS[0].key);
  const clip = SAMPLE_CLIPS.find((c) => c.key === clipKey) || SAMPLE_CLIPS[0];
  const [selectedEventId, setSelectedEventId] = useState(clip.events[0].id);
  const [setup, setSetup] = useState<PracticeSetup>('solo');
  const [minutes, setMinutes] = useState<DrillDurationMinutes>(15);

  const activeEvent =
    clip.events.find((e) => e.id === selectedEventId) || clip.events[0];
  const drill = buildDrillPlan(
    activeEvent.strokeId,
    setup,
    'Consistency',
    0.96,
    activeEvent.cue,
    minutes
  );

  return (
    <div className="home-sample-panel" id="sample-report">
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <div>
          <span className="pill light">INTERACTIVE SAMPLE REPORT</span>
          <h3 style={{ color: '#f8f7f2', marginTop: 10, marginBottom: 4 }}>{clip.title}</h3>
          <p className="subtle" style={{ color: '#c9d6c1', margin: 0 }}>{clip.subtitle}</p>
        </div>
        <div className="transport-group">
          {SAMPLE_CLIPS.map((c) => (
            <button
              type="button"
              key={c.key}
              className={clip.key === c.key ? 'button' : 'button secondary'}
              style={{
                padding: '8px 14px',
                fontSize: 13,
                ...(clip.key === c.key ? {} : { color: '#f8f7f2', borderColor: '#57745a' }),
              }}
              onClick={() => {
                setClipKey(c.key);
                setSelectedEventId(c.events[0].id);
              }}
            >
              {c.key === 'forehand_practice' ? 'Forehand Rally Sample' : 'Serve Sample'}
            </button>
          ))}
        </div>
      </div>

      <div className="home-sample-grid">
        <div>
          <p className="eyebrow" style={{ color: '#c8e667', marginBottom: 6 }}>
            1. Click a timestamped shot event
          </p>
          <div className="shot-list" style={{ marginBottom: 14 }}>
            {clip.events.map((ev) => (
              <button
                type="button"
                key={ev.id}
                onClick={() => setSelectedEventId(ev.id)}
                className={`shot-item ${activeEvent.id === ev.id ? 'active' : ''}`}
                style={{
                  background: activeEvent.id === ev.id ? '#1b4b32' : '#163326',
                  color: '#f8f7f2',
                  borderColor: activeEvent.id === ev.id ? '#c8e667' : '#355a44',
                }}
              >
                <span>
                  <strong style={{ marginRight: 8 }}>{ev.time.toFixed(2)}s</strong>
                  {ev.label}
                </span>
                <span className={`shot-badge ${ev.source}`}>{ev.source}</span>
              </button>
            ))}
          </div>

          <div className="pattern-split">
            <div className="pattern-box">
              <p className="eyebrow" style={{ color: '#d7eeae', fontSize: 11, marginBottom: 6 }}>
                Observed Movement Pattern (@ {activeEvent.time.toFixed(2)}s)
              </p>
              <p style={{ margin: 0, fontSize: 14, color: '#f8f7f2' }}>
                {activeEvent.observedPattern}
              </p>
            </div>
            <div className="pattern-box explanation">
              <p className="eyebrow" style={{ color: '#c8e667', fontSize: 11, marginBottom: 6 }}>
                Coach-Reviewed Hypothesis
              </p>
              <p style={{ margin: 0, fontSize: 14, color: '#f8f7f2' }}>
                {activeEvent.explanation}
              </p>
            </div>
          </div>
        </div>

        <div style={{ background: '#163326', padding: 20, borderRadius: 8, border: '1px solid #355a44' }}>
          <p className="eyebrow" style={{ color: '#c8e667', marginBottom: 6 }}>
            2. Adapted Drill &amp; Next Retest
          </p>
          <h3 style={{ color: '#c8e667', marginBottom: 8 }}>{drill.drillTitle}</h3>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            <div className="setup-switch" style={{ margin: 0, borderColor: '#c8e667' }}>
              {(['solo', 'partner', 'group'] as const).map((s) => (
                <button
                  type="button"
                  key={s}
                  className={setup === s ? 'active' : ''}
                  style={{
                    padding: '6px 12px',
                    fontSize: 12,
                    color: setup === s ? '#0e1712' : '#f8f7f2',
                    background: setup === s ? '#c8e667' : 'transparent',
                    borderColor: '#57745a',
                  }}
                  onClick={() => setSetup(s)}
                >
                  {s[0].toUpperCase() + s.slice(1)}
                </button>
              ))}
            </div>
            <div className="setup-switch" style={{ margin: 0, borderColor: '#c8e667' }}>
              {([10, 15, 25] as const).map((m) => (
                <button
                  type="button"
                  key={m}
                  className={minutes === m ? 'active' : ''}
                  style={{
                    padding: '6px 10px',
                    fontSize: 12,
                    color: minutes === m ? '#0e1712' : '#f8f7f2',
                    background: minutes === m ? '#c8e667' : 'transparent',
                    borderColor: '#57745a',
                  }}
                  onClick={() => setMinutes(m)}
                >
                  {m}m
                </button>
              ))}
            </div>
          </div>

          <p style={{ fontSize: 14, color: '#f8f7f2', marginBottom: 10 }}>
            <strong>One Cue:</strong> {activeEvent.cue}
          </p>
          <p style={{ fontSize: 14, color: '#e5eee0', marginBottom: 10 }}>
            {drill.steps[1].detail}
          </p>
          <p style={{ fontSize: 13, color: '#d7eeae', marginBottom: 14 }}>
            <strong>Retest instruction:</strong> Film 2–5s from the same side/45° spot and compare
            synchronized replays.
          </p>
          <div className="button-row" style={{ margin: 0 }}>
            <a className="button" href="/app?tab=upload">
              Analyze your own clip
            </a>
            <a
              className="button secondary"
              style={{ color: '#f8f7f2', borderColor: '#c8e667' }}
              href="/courtside/index.html"
            >
              Open Live Judge Demo
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
