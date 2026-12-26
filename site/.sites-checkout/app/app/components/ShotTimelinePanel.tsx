'use client';

import { useState } from 'react';
import type { RallySegment, ShotEvent } from '../../../lib/pose-pipeline';
import { THETIS_LABELS } from '../../../lib/stroke-classifier';
import { prettyStroke, strokeFamily } from '../../../lib/tennis-coaching';

interface ShotTimelinePanelProps {
  duration: number;
  currentTime: number;
  events: ShotEvent[];
  rallies: RallySegment[];
  selectedEventId: string | null;
  onSeek: (time: number) => void;
  onSelectEvent: (ev: ShotEvent) => void;
  onUpdateEvents: (nextEvents: ShotEvent[], nextRallies: RallySegment[]) => void;
}

type StrokeFilter = 'all' | 'forehand' | 'backhand' | 'serve' | 'other';
type SourceFilter = 'all' | 'auto' | 'manual';

export default function ShotTimelinePanel({
  duration,
  currentTime,
  events,
  rallies,
  selectedEventId,
  onSeek,
  onSelectEvent,
  onUpdateEvents,
}: ShotTimelinePanelProps) {
  const [strokeFilter, setStrokeFilter] = useState<StrokeFilter>('all');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [rallyFilter, setRallyFilter] = useState<string>('all');

  const safeDur = Math.max(0.5, duration);

  const filteredEvents = events.filter((ev) => {
    if (sourceFilter !== 'all' && ev.source !== sourceFilter) return false;
    if (rallyFilter !== 'all' && ev.rallyId !== rallyFilter) return false;
    if (strokeFilter === 'forehand' && !ev.confirmedStroke.startsWith('forehand_')) return false;
    if (strokeFilter === 'backhand' && !ev.confirmedStroke.startsWith('backhand')) return false;
    if (strokeFilter === 'serve' && !ev.confirmedStroke.includes('service')) return false;
    if (
      strokeFilter === 'other' &&
      (ev.confirmedStroke.startsWith('forehand_') ||
        ev.confirmedStroke.startsWith('backhand') ||
        ev.confirmedStroke.includes('service'))
    ) {
      return false;
    }
    return true;
  });

  function recomputeRalliesFromBoundary(nextEvents: ShotEvent[], explicitRallies: RallySegment[]) {
    const sorted = [...nextEvents].sort((a, b) => a.peakTime - b.peakTime);
    if (!explicitRallies.length) {
      const id = 'rally-1';
      return {
        events: sorted.map((e) => ({ ...e, rallyId: id })),
        rallies: sorted.length
          ? [
              {
                id,
                label: 'Rally 1',
                startTime: sorted[0].startTime,
                endTime: sorted[sorted.length - 1].endTime,
                shotIds: sorted.map((s) => s.id),
                source: 'manual' as const,
              },
            ]
          : [],
      };
    }
    return { events: sorted, rallies: explicitRallies };
  }

  function addManualShotAtPlayhead() {
    const t = Number(currentTime.toFixed(2));
    const newId = `manual-${Date.now().toString(36)}`;
    const targetRallyId =
      rallies.find((r) => t >= r.startTime - 1 && t <= r.endTime + 1)?.id ||
      rallies[rallies.length - 1]?.id ||
      'rally-1';

    const newShot: ShotEvent = {
      id: newId,
      startTime: Number(Math.max(0, t - 0.55).toFixed(2)),
      peakTime: t,
      endTime: Number(Math.min(safeDur, t + 0.55).toFixed(2)),
      predictedStroke: null,
      confirmedStroke: 'forehand_flat',
      confidenceBand: 'manual',
      margin: 1,
      elbowAtPeak: null,
      shoulderTurnDeg: 0,
      source: 'manual',
      rallyId: targetRallyId,
      accepted: true,
    };

    const nextEvents = [...events, newShot].sort((a, b) => a.peakTime - b.peakTime);
    let nextRallies = [...rallies];
    if (!nextRallies.length) {
      nextRallies = [
        {
          id: targetRallyId,
          label: 'Rally 1',
          startTime: newShot.startTime,
          endTime: newShot.endTime,
          shotIds: [newId],
          source: 'manual',
        },
      ];
    } else {
      nextRallies = nextRallies.map((r) =>
        r.id === targetRallyId
          ? {
              ...r,
              startTime: Math.min(r.startTime, newShot.startTime),
              endTime: Math.max(r.endTime, newShot.endTime),
              shotIds: nextEvents.filter((e) => e.rallyId === r.id).map((e) => e.id),
            }
          : r
      );
    }
    onUpdateEvents(nextEvents, nextRallies);
    onSelectEvent(newShot);
  }

  function updateShot(id: string, patch: Partial<ShotEvent>) {
    const nextEvents = events.map((e) => (e.id === id ? { ...e, ...patch } : e));
    onUpdateEvents(nextEvents, rallies);
  }

  function deleteShot(id: string) {
    const nextEvents = events.filter((e) => e.id !== id);
    const nextRallies = rallies
      .map((r) => ({ ...r, shotIds: r.shotIds.filter((sid) => sid !== id) }))
      .filter((r) => r.shotIds.length > 0);
    onUpdateEvents(nextEvents, nextRallies);
  }

  function splitRallyBeforeShot(ev: ShotEvent) {
    const sorted = [...events].sort((a, b) => a.peakTime - b.peakTime);
    const idx = sorted.findIndex((s) => s.id === ev.id);
    if (idx <= 0) return;

    const currentRally = rallies.find((r) => r.id === ev.rallyId);
    if (!currentRally) return;

    const splitNewId = `rally-${Date.now().toString(36)}`;
    const sameRallySorted = sorted.filter((s) => s.rallyId === currentRally.id);
    const splitPos = sameRallySorted.findIndex((s) => s.id === ev.id);
    if (splitPos <= 0) return;

    const leftShots = sameRallySorted.slice(0, splitPos);
    const rightShots = sameRallySorted.slice(splitPos);

    const updatedEvents = sorted.map((s) =>
      rightShots.some((r) => r.id === s.id) ? { ...s, rallyId: splitNewId } : s
    );

    const rebuilt: RallySegment[] = [];
    let counter = 1;
    for (const r of rallies) {
      if (r.id === currentRally.id) {
        rebuilt.push({
          id: r.id,
          label: `Rally ${counter++}`,
          startTime: leftShots[0].startTime,
          endTime: leftShots[leftShots.length - 1].endTime,
          shotIds: leftShots.map((s) => s.id),
          source: 'manual',
        });
        rebuilt.push({
          id: splitNewId,
          label: `Rally ${counter++}`,
          startTime: rightShots[0].startTime,
          endTime: rightShots[rightShots.length - 1].endTime,
          shotIds: rightShots.map((s) => s.id),
          source: 'manual',
        });
      } else {
        rebuilt.push({ ...r, label: `Rally ${counter++}` });
      }
    }
    const clean = recomputeRalliesFromBoundary(updatedEvents, rebuilt);
    onUpdateEvents(clean.events, clean.rallies);
  }

  function mergeRallyWithPrevious(rallyId: string) {
    const idx = rallies.findIndex((r) => r.id === rallyId);
    if (idx <= 0) return;
    const prev = rallies[idx - 1];
    const cur = rallies[idx];
    const nextEvents = events.map((e) => (e.rallyId === cur.id ? { ...e, rallyId: prev.id } : e));
    const mergedShotIds = [...prev.shotIds, ...cur.shotIds];
    let counter = 1;
    const nextRallies: RallySegment[] = [];
    for (let i = 0; i < rallies.length; i++) {
      if (i === idx) continue;
      if (i === idx - 1) {
        nextRallies.push({
          id: prev.id,
          label: `Rally ${counter++}`,
          startTime: Math.min(prev.startTime, cur.startTime),
          endTime: Math.max(prev.endTime, cur.endTime),
          shotIds: mergedShotIds,
          source: 'manual',
        });
      } else {
        nextRallies.push({ ...rallies[i], label: `Rally ${counter++}` });
      }
    }
    onUpdateEvents(nextEvents, nextRallies);
  }

  return (
    <div className="product-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <p className="eyebrow" style={{ marginBottom: 4 }}>Shot Timeline &amp; Rally Groups</p>
          <h3 style={{ margin: 0 }}>
            {events.filter((e) => e.accepted).length} accepted shots · {rallies.length || 1} rally{' '}
            {rallies.length === 1 ? 'segment' : 'segments'}
          </h3>
        </div>
        <button
          type="button"
          className="secondary"
          style={{ padding: '8px 12px', fontSize: 13 }}
          onClick={addManualShotAtPlayhead}
        >
          + Mark Shot at {currentTime.toFixed(1)}s
        </button>
      </div>

      {/* Scrubbable Shot Timeline Track */}
      <div
        className="timeline-track"
        role="region"
        aria-label="Shot events timeline"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
          onSeek(Number((frac * safeDur).toFixed(2)));
        }}
      >
        <div
          className="timeline-playhead"
          style={{ left: `${Math.min(100, Math.max(0, (currentTime / safeDur) * 100))}%` }}
        />
        {filteredEvents.map((ev) => {
          const leftPct = Math.min(97, Math.max(0, (ev.startTime / safeDur) * 100));
          const widthPct = Math.max(2.2, ((ev.endTime - ev.startTime) / safeDur) * 100);
          return (
            <button
              type="button"
              key={ev.id}
              title={`${ev.peakTime.toFixed(2)}s · ${prettyStroke(ev.confirmedStroke)} (${ev.source})`}
              className={`timeline-marker ${ev.source} ${ev.accepted ? '' : 'rejected'} ${
                selectedEventId === ev.id ? 'active' : ''
              }`}
              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
              onClick={(e) => {
                e.stopPropagation();
                onSeek(ev.peakTime);
                onSelectEvent(ev);
              }}
            />
          );
        })}
      </div>

      {/* Filters Row */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        {(['all', 'forehand', 'backhand', 'serve'] as StrokeFilter[]).map((f) => (
          <button
            type="button"
            key={f}
            className={`rally-chip ${strokeFilter === f ? 'active' : ''}`}
            onClick={() => setStrokeFilter(f)}
          >
            {f === 'all' ? 'All Shots' : f[0].toUpperCase() + f.slice(1) + 's'}
          </button>
        ))}
        {(['all', 'auto', 'manual'] as SourceFilter[]).map((sf) => (
          <button
            type="button"
            key={sf}
            className={`rally-chip ${sourceFilter === sf ? 'active' : ''}`}
            onClick={() => setSourceFilter(sf)}
          >
            {sf === 'all' ? 'Auto + Manual' : sf === 'auto' ? 'Auto Only' : 'Manual Only'}
          </button>
        ))}
      </div>

      {/* Rally Segments Row */}
      {rallies.length > 0 && (
        <div className="rally-chips" aria-label="Rally segments">
          <button
            type="button"
            className={`rally-chip ${rallyFilter === 'all' ? 'active' : ''}`}
            onClick={() => setRallyFilter('all')}
          >
            All Rallies ({events.length})
          </button>
          {rallies.map((r, idx) => (
            <span key={r.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <button
                type="button"
                className={`rally-chip ${rallyFilter === r.id ? 'active' : ''}`}
                onClick={() => {
                  setRallyFilter(r.id);
                  onSeek(r.startTime);
                }}
              >
                {r.label} ({r.startTime.toFixed(1)}–{r.endTime.toFixed(1)}s)
              </button>
              {idx > 0 && (
                <button
                  type="button"
                  className="text-button"
                  style={{ fontSize: 11, padding: '2px 4px' }}
                  onClick={() => mergeRallyWithPrevious(r.id)}
                  title="Merge with previous rally"
                >
                  Merge←
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      {/* Timestamped Shot List */}
      <div className="shot-list">
        {filteredEvents.length === 0 ? (
          <p className="subtle" style={{ margin: '8px 0' }}>
            No shots match this filter. Click &ldquo;+ Mark Shot at {currentTime.toFixed(1)}s&rdquo; to
            log one manually.
          </p>
        ) : (
          filteredEvents.map((ev, idx) => {
            const isSel = selectedEventId === ev.id;
            return (
              <div
                key={ev.id}
                className={`shot-item ${isSel ? 'active' : ''}`}
                onClick={() => {
                  onSeek(ev.peakTime);
                  onSelectEvent(ev);
                }}
              >
                <div style={{ flex: '1 1 200px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <strong>@{ev.peakTime.toFixed(2)}s</strong>
                    <span>{prettyStroke(ev.confirmedStroke)}</span>
                    <span className={`shot-badge ${ev.source}`}>{ev.source}</span>
                    <small className="subtle">{strokeFamily(ev.confirmedStroke)}</small>
                  </div>
                  <small className="subtle">
                    Window {ev.startTime.toFixed(2)}s–{ev.endTime.toFixed(2)}s
                    {ev.elbowAtPeak !== null ? ` · Elbow ~${ev.elbowAtPeak}°` : ''}
                    {ev.shoulderTurnDeg ? ` · Turn ~${ev.shoulderTurnDeg}°` : ''}
                  </small>
                </div>

                <div
                  style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <select
                    aria-label={`Change stroke at ${ev.peakTime.toFixed(2)}s`}
                    value={ev.confirmedStroke}
                    style={{ width: 'auto', margin: 0, padding: '5px 8px', fontSize: 12, minHeight: 'auto' }}
                    onChange={(e) => updateShot(ev.id, { confirmedStroke: e.target.value })}
                  >
                    {THETIS_LABELS.map((l) => (
                      <option key={l} value={l}>
                        {prettyStroke(l)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="secondary"
                    style={{ padding: '4px 8px', fontSize: 11 }}
                    onClick={() =>
                      updateShot(ev.id, { accepted: !ev.accepted })
                    }
                  >
                    {ev.accepted ? 'Accepted' : 'Ignored'}
                  </button>
                  {idx > 0 && (
                    <button
                      type="button"
                      className="secondary"
                      style={{ padding: '4px 8px', fontSize: 11 }}
                      onClick={() => splitRallyBeforeShot(ev)}
                      title="Start a new rally segment at this shot"
                    >
                      Split Rally
                    </button>
                  )}
                  <button
                    type="button"
                    className="text-button"
                    style={{ fontSize: 12, padding: '2px 6px' }}
                    onClick={() => deleteShot(ev.id)}
                    aria-label="Remove shot"
                  >
                    Remove
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
