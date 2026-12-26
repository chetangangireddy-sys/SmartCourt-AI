'use client';

import { useEffect, useRef, useState } from 'react';

const HERO_INSIGHTS = [
  {
    eyebrow: 'Next fix · Forehand',
    text: 'Create hitting-zone spacing out in front of lead hip',
    score: 78,
    stroke: 'Forehand',
  },
  {
    eyebrow: 'Observed Pattern · 3 Reps',
    text: 'Elbow extension shifted 109° → 134° (+25° on retest)',
    score: 84,
    stroke: 'Retest',
  },
  {
    eyebrow: 'Drill Adapted · Partner 15m',
    text: 'Cooperative crosscourt depth · land 8 of 10 past service line',
    score: 81,
    stroke: 'Serve',
  },
];

export default function OnCourtHeroPhone() {
  const vidRef = useRef<HTMLVideoElement>(null);
  const [paused, setPaused] = useState(false);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    const t = setInterval(() => {
      setIdx((i) => (i + 1) % HERO_INSIGHTS.length);
    }, 3600);
    return () => clearInterval(t);
  }, []);

  const current = HERO_INSIGHTS[idx];
  const radius = 31;
  const circ = 2 * Math.PI * radius;
  const dash = circ * (1 - current.score / 100);

  function toggleVideo() {
    const v = vidRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play();
      setPaused(false);
    } else {
      v.pause();
      setPaused(true);
    }
  }

  return (
    <div className="oc-phone-shell">
      <video
        ref={vidRef}
        src="/model-v2/thetis-demo.mp4"
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
      />

      <div className="oc-chip-tick" aria-live="polite">
        <strong>{current.eyebrow}</strong>
        <span>{current.text}</span>
      </div>

      <div className="oc-chip-ring" aria-label={`Mechanics rubric ${current.score} out of 100`}>
        <svg width="72" height="72" viewBox="0 0 72 72">
          <circle
            cx="36"
            cy="36"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="4.5"
          />
          <circle
            cx="36"
            cy="36"
            r={radius}
            fill="none"
            stroke="#c8e667"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={dash}
            transform="rotate(-90 36 36)"
          />
        </svg>
        <div className="oc-ring-num">
          {current.score}
          <small>{current.stroke}</small>
        </div>
      </div>

      <div className="oc-phone-caption">
        <span>Real pose analysis · THETIS preview</span>
        <button type="button" onClick={toggleVideo}>
          {paused ? 'Play' : 'Pause'}
        </button>
      </div>
    </div>
  );
}
