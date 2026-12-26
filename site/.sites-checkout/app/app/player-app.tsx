'use client';

import { useEffect, useRef, useState } from 'react';
import {
  analyzePrecomputedPose,
  analyzeVideoClip,
  computePhaseWindows,
  type AnalyzedReport,
  type RallySegment,
  type ShotEvent,
} from '../../lib/pose-pipeline';
import {
  computeCourtHomography,
  projectVideoToCourt,
  type CourtBounce,
  type CourtCalibration,
  type CourtPoint,
} from '../../lib/court-calibration';
import { THETIS_LABELS } from '../../lib/stroke-classifier';
import {
  buildForehandPatternSummary,
  buildStructuredCoachingReport,
  explainStroke,
  prettyStroke,
  qualityFlagMessage,
  strokeFamily,
  type DrillDurationMinutes,
  type PracticeSetup,
} from '../../lib/tennis-coaching';
import VideoReviewDeck, { type VideoClickMode } from './components/VideoReviewDeck';
import ShotTimelinePanel from './components/ShotTimelinePanel';
import CourtBounceMap from './components/CourtBounceMap';
import SynchronizedRetestCard from './components/SynchronizedRetestCard';

type Profile = { name: string; hand: 'left' | 'right'; setup: PracticeSetup; goal: string };
type Row = { time: number; angle: number | null; wristSpeed?: number; inferenceMs: number };
type Report = AnalyzedReport;
type Quota = {
  planTier: string;
  subscriptionStatus: string;
  usedAccepted: number;
  limitAccepted: number;
  remaining: number;
  withheldCount: number;
};
type Session = {
  id: string;
  title: string;
  createdAt: string;
  report: Report;
  completed: number[];
  hasVideo: boolean;
};

const defaults: Profile = { name: '', hand: 'right', setup: 'solo', goal: 'Consistency' };

async function api(path: string, method = 'GET', body?: unknown) {
  const res = await fetch('/api/service/' + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data: any = await res.json();
  if (!res.ok) throw new Error(data.error || 'Please try again.');
  return data;
}

function download(name: string, content: string, type = 'text/csv') {
  const u = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}

function Chart({ rows }: { rows: Row[] }) {
  const width = 700;
  const height = 190;
  const minT = Math.min(...rows.map((r) => r.time), 0);
  const maxT = Math.max(...rows.map((r) => r.time), minT + 1);
  const span = Math.max(0.3, maxT - minT);
  let drawing = false;
  let path = '';
  for (const r of rows) {
    if (r.angle === null) {
      drawing = false;
      continue;
    }
    path += `${drawing ? 'L' : 'M'}${(((r.time - minT) / span) * width).toFixed(2)},${(
      height -
      (r.angle / 180) * height
    ).toFixed(2)} `;
    drawing = true;
  }
  return (
    <div className="angle-chart">
      <div className="chart-label">
        <span>180°</span>
        <span>Estimated 3D elbow angle</span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Estimated elbow angle over video time">
        <path d={`M0 ${height / 2}H${width} M0 ${height}H${width}`} stroke="#ccd5c8" fill="none" />
        <path d={path} fill="none" stroke="#1b6b43" strokeWidth="3" />
      </svg>
      <div className="chart-label">
        <span>0° · {minT.toFixed(1)}s</span>
        <span>{maxT.toFixed(1)}s</span>
      </div>
    </div>
  );
}

function drawSkeleton(
  canvas: HTMLCanvasElement | null,
  video: HTMLVideoElement | null,
  landmarks: any[] | undefined,
  hand: 'left' | 'right'
) {
  if (!canvas || !video) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.width = video.videoWidth || 640;
  canvas.height = video.videoHeight || 480;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!landmarks) return;

  const bodyPairs: Array<[number, number]> = [
    [11, 12],
    [11, 23],
    [12, 24],
    [23, 24],
    [23, 25],
    [25, 27],
    [24, 26],
    [26, 28],
    [11, 13],
    [13, 15],
    [12, 14],
    [14, 16],
  ];
  ctx.strokeStyle = 'rgba(248, 247, 242, 0.72)';
  ctx.lineWidth = Math.max(2, canvas.width / 220);
  for (const [a, b] of bodyPairs) {
    const pa = landmarks[a];
    const pb = landmarks[b];
    if (!pa || !pb || (pa.visibility ?? 0) < 0.35 || (pb.visibility ?? 0) < 0.35) continue;
    ctx.beginPath();
    ctx.moveTo(pa.x * canvas.width, pa.y * canvas.height);
    ctx.lineTo(pb.x * canvas.width, pb.y * canvas.height);
    ctx.stroke();
  }

  const armIds = hand === 'left' ? [11, 13, 15] : [12, 14, 16];
  ctx.strokeStyle = '#c8e667';
  ctx.lineWidth = Math.max(4, canvas.width / 130);
  ctx.beginPath();
  armIds.forEach((id, i) => {
    const p = landmarks[id];
    if (!p) return;
    if (i === 0) ctx.moveTo(p.x * canvas.width, p.y * canvas.height);
    else ctx.lineTo(p.x * canvas.width, p.y * canvas.height);
  });
  ctx.stroke();
}

export default function PlayerApp() {
  const [profile, setProfile] = useState<Profile>(defaults);
  const [savedProfile, setSavedProfile] = useState(false);
  const [isGuest, setIsGuest] = useState(true);
  const [hasAccount, setHasAccount] = useState(false);
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [quota, setQuota] = useState<Quota | null>(null);
  const [hasVideoStorage, setHasVideoStorage] = useState(false);

  const [sessions, setSessions] = useState<Session[]>([]);
  const [view, setView] = useState('dashboard');
  const [selected, setSelected] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Upload, Trim & Interactive Tracking state
  const [file, setFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [videoDuration, setVideoDuration] = useState(0);
  const [playheadTime, setPlayheadTime] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [sampleInfo, setSampleInfo] = useState<{ stem: string; label: string } | null>(null);
  const [retestTarget, setRetestTarget] = useState<Session | null>(null);
  const [title, setTitle] = useState('');
  const [ready, setReady] = useState(false);
  const [progress, setProgress] = useState(0);
  const [saveVideo, setSaveVideo] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [playerRoi, setPlayerRoi] = useState<{ x: number; y: number } | null>(null);
  const [clickMode, setClickMode] = useState<VideoClickMode>('none');
  const [pendingCorners, setPendingCorners] = useState<CourtPoint[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [drillMinutes, setDrillMinutes] = useState<DrillDurationMinutes>(15);

  // Saved session interactive playback state
  const savedVideo = useRef<HTMLVideoElement>(null);
  const savedCanvas = useRef<HTMLCanvasElement>(null);
  const [savedTime, setSavedTime] = useState(0);
  const [savedDuration, setSavedDuration] = useState(0);

  // Account auth forms (OnCourtAI-style pill onboarding + guardian safety)
  const [authMode, setAuthMode] = useState<'signup' | 'signin'>('signup');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authPlayerName, setAuthPlayerName] = useState('');
  const [authHand, setAuthHand] = useState<'right' | 'left'>('right');
  const [authSetup, setAuthSetup] = useState<PracticeSetup>('solo');
  const [authSkillLevel, setAuthSkillLevel] = useState<'Beginner' | 'Club / JV' | 'Varsity' | 'Tournament'>('Club / JV');
  const [authAgeBand, setAuthAgeBand] = useState<'13_to_17_guardian' | '18_plus' | 'under_13'>(
    '13_to_17_guardian'
  );
  const [authParentEmail, setAuthParentEmail] = useState('');
  const [authConsent, setAuthConsent] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);

  // Feedback & session states
  const [rating, setRating] = useState(4);
  const [feedback, setFeedback] = useState('');
  const [helpedNote, setHelpedNote] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cancel = useRef<AbortController | null>(null);
  const reportAnchor = useRef<HTMLDivElement>(null);

  async function refreshAccountAndSessions() {
    const [a, b] = await Promise.all([api('account'), api('sessions')]);
    setProfile(a.profile || defaults);
    setSavedProfile(Boolean(a.profile));
    setIsGuest(Boolean(a.isGuest));
    setHasAccount(Boolean(a.hasAccount));
    setAccountEmail(a.email || null);
    setQuota(a.quota || null);
    setHasVideoStorage(Boolean(a.hasVideoStorage));
    setSessions(b.sessions);
    return a;
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedTab = params.get('tab');
    if (requestedTab && ['dashboard', 'upload', 'history', 'settings', 'account', 'feedback'].includes(requestedTab)) {
      setView(requestedTab);
    }
    refreshAccountAndSessions()
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    return () => cancel.current?.abort();
  }, []);

  useEffect(() => {
    if (!file) {
      if (!sampleInfo) setVideoUrl('');
      return;
    }
    const u = URL.createObjectURL(file);
    setVideoUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file, sampleInfo]);

  function navigate(next: string, opts?: { keepRetest?: boolean }) {
    if (busy) return;
    setView(next);
    setError('');
    setNotice('');
    setClickMode('none');
    setPendingCorners([]);
    setConfirmDelete(false);
    setConfirmDeleteAccount(false);
    if (next === 'upload') {
      setReport(null);
      setReady(false);
      setFile(null);
      setSampleInfo(null);
      setVideoUrl('');
      setVideoDuration(0);
      setPlayheadTime(0);
      setTrimStart(0);
      setTrimEnd(0);
      setPlayerRoi(null);
      setSelectedEventId(null);
      setTitle(opts?.keepRetest && retestTarget ? `Retest · ${retestTarget.title}` : '');
      setProgress(0);
      if (!opts?.keepRetest) setRetestTarget(null);
    }
  }

  function startRetestFrom(baseline: Session) {
    setRetestTarget(baseline);
    setView('upload');
    setClickMode('none');
    setPendingCorners([]);
    setReport(null);
    setReady(false);
    setFile(null);
    setSampleInfo(null);
    setVideoUrl('');
    setVideoDuration(0);
    setPlayheadTime(0);
    setTrimStart(0);
    setTrimEnd(0);
    setPlayerRoi(null);
    setSelectedEventId(null);
    setTitle(`Retest · ${baseline.title}`);
    setProgress(0);
    setError('');
    setNotice(`Upload or select a retest clip to compare against "${baseline.title}".`);
  }

  function jumpVideoTo(t: number, isSavedSession = false) {
    const targetVid = isSavedSession ? savedVideo.current : video.current;
    if (!targetVid) return;
    targetVid.pause();
    const clamped = Math.max(0, Math.min(targetVid.duration || t, t));
    targetVid.currentTime = clamped;
    if (isSavedSession) setSavedTime(clamped);
    else setPlayheadTime(clamped);
  }

  function previewTrimWindow() {
    const v = video.current;
    if (!v) return;
    v.currentTime = trimStart;
    v.play().catch(() => {});
    const onTime = () => {
      if (v.currentTime >= trimEnd) {
        v.pause();
        v.removeEventListener('timeupdate', onTime);
      }
    };
    v.addEventListener('timeupdate', onTime);
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const x = await api('account', 'PUT', profile);
      setProfile(x.profile);
      setSavedProfile(true);
      setNotice('Your training preferences are saved.');
      setView('dashboard');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function buildFullReport(
    base: Omit<AnalyzedReport, 'setup' | 'goal'>,
    strokeOverride?: string,
    setupOverride?: PracticeSetup,
    contactOverride?: number | null,
    minutesOverride?: DrillDurationMinutes
  ): Report {
    const setup = setupOverride || profile.setup;
    const mins = minutesOverride ?? base.drillMinutes ?? drillMinutes;
    const confirmed = strokeOverride || base.confirmedStroke || base.classification?.prediction || 'forehand_flat';
    const phaseWindows =
      contactOverride !== undefined
        ? computePhaseWindows(base.rows as any, base.trimStart ?? 0, base.trimEnd ?? base.duration, contactOverride)
        : base.phaseWindows || computePhaseWindows(base.rows as any, base.trimStart ?? 0, base.trimEnd ?? base.duration);

    const coaching = base.classification
      ? buildStructuredCoachingReport(
          confirmed,
          base.classification,
          phaseWindows,
          base.qualityFlags || [],
          setup,
          profile.goal,
          mins
        )
      : undefined;

    return {
      ...base,
      setup,
      goal: profile.goal,
      drillMinutes: mins,
      phaseWindows,
      confirmedStroke: confirmed,
      coaching,
      parentSessionId: retestTarget?.id || base.parentSessionId || null,
    };
  }

  function captureVideoThumbnail(vid: HTMLVideoElement | null): string | null {
    if (!vid || !vid.videoWidth) return null;
    try {
      const off = document.createElement('canvas');
      const w = 420;
      const h = Math.round((w * (vid.videoHeight || 360)) / Math.max(1, vid.videoWidth));
      off.width = w;
      off.height = h;
      const ctx = off.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(vid, 0, 0, w, h);
      return off.toDataURL('image/jpeg', 0.72);
    } catch {
      return null;
    }
  }

  async function run() {
    if (!video.current || !file) return;
    const trimDur = trimEnd - trimStart;
    if (trimDur < 0.3 || trimDur > 30) {
      setError('Set a trim window between 0.3 and 30 seconds covering a stroke or short rally.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('Loading SmartCourt v3 stroke classifier and pose model…');
    setProgress(0.02);
    cancel.current = new AbortController();
    try {
      video.current.pause();
      const result = await analyzeVideoClip(video.current, profile.hand, {
        trimStart,
        trimEnd,
        playerRoi,
        signal: cancel.current.signal,
        onProgress: (p, label) => {
          setProgress(p);
          setNotice(label);
        },
        onFrame: (landmarks) => {
          drawSkeleton(canvas.current, video.current, landmarks, profile.hand);
        },
      });
      const full = buildFullReport(result);
      // Seek to primary contact timestamp and snapshot Camera Reference Frame if readable
      const targetTime = full.phaseWindows?.peak_wrist_timestamp ?? trimStart;
      video.current.currentTime = targetTime;
      setPlayheadTime(targetTime);
      const refThumb = captureVideoThumbnail(video.current);
      if (refThumb) full.referenceFrameDataUrl = refThumb;

      setReport(full);
      setSelectedEventId(full.events?.[0]?.id || null);
      setNotice(
        full.classification?.status === 'insufficient_pose'
          ? 'Tracking visibility was too low — see reshoot tips below. No trial analysis credit was used.'
          : 'Shot timeline, pose overlay, cue, and drill ready below.'
      );
      setTimeout(() => reportAnchor.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    } catch (e: any) {
      setError(
        e.name === 'AbortError' ? 'Analysis cancelled. Your video was not uploaded.' : e.message
      );
      setNotice('');
    } finally {
      setBusy(false);
      cancel.current = null;
    }
  }

  async function runSampleClip(sampleId: 'flat' | 'kick' | 'review') {
    if (busy) return;
    setBusy(true);
    setError('');
    setFile(null);
    setProgress(0.25);
    setNotice('Running SmartCourt v3 on sample THETIS landmarks (free sample — 0 credits used)…');
    try {
      const samples: Array<{ id: string; stem: string; label: string; pose: number[][][] }> =
        await (await fetch('/courtside/samples.json')).json();
      const s = samples.find((item) => item.id === sampleId);
      if (!s) throw new Error('Sample clip not found.');

      setSampleInfo({ stem: s.stem, label: s.label });
      setVideoUrl(`/courtside/${s.id}.mp4`);
      setVideoDuration(2.0);
      setTrimStart(0);
      setTrimEnd(2.0);
      setTitle(retestTarget ? `Retest · Sample ${prettyStroke(s.label)}` : `Sample · ${prettyStroke(s.label)}`);

      const result = await analyzePrecomputedPose(s.pose, profile.hand, 2.0);
      const full = buildFullReport(result);
      setProgress(1);
      setReport(full);
      setSelectedEventId(full.events?.[0]?.id || null);
      setNotice(
        `Sample analyzed (${s.stem} · dataset label: ${prettyStroke(
          s.label
        )}). Review the timestamped cue and drill below.`
      );
      setTimeout(() => reportAnchor.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    } catch (e: any) {
      setError(e.message || 'Could not run sample clip.');
      setNotice('');
    } finally {
      setBusy(false);
    }
  }

  async function saveSession() {
    if (!report) return;
    setBusy(true);
    setError('');
    try {
      const defaultTitle = report.confirmedStroke
        ? `${prettyStroke(report.confirmedStroke)} practice`
        : 'Tennis practice';
      const data = await api('sessions', 'POST', {
        title: title || defaultTitle,
        report,
        isSample: Boolean(sampleInfo),
      });
      const session: Session = data.session;
      if (data.quota) setQuota(data.quota);

      if (saveVideo && file && hasVideoStorage) {
        const res = await fetch(`/api/service/sessions/${session.id}/video`, {
          method: 'PUT',
          headers: { 'Content-Type': file.type },
          body: file,
        });
        if (!res.ok) {
          const x: any = await res.json();
          setNotice('Measurements saved. Video was not saved: ' + (x.error || 'Please try again.'));
        } else {
          session.hasVideo = true;
          setNotice('Session, cue, drill plan, and video saved privately.');
        }
      } else {
        setNotice(
          data.creditCharged
            ? 'Session saved to your history (1 accepted clip recorded).'
            : 'Session saved (0 analysis credits used).'
        );
      }

      setSessions((s) => [session, ...s]);
      setSelected(session);
      setView('session');
      setReport(null);
      setSampleInfo(null);
      setRetestTarget(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function updateReportChoice(
    patch: {
      confirmedStroke?: string;
      setup?: PracticeSetup;
      manualContactTime?: number;
      drillMinutes?: DrillDurationMinutes;
    },
    isSavedSession: boolean
  ) {
    const target = isSavedSession ? selected?.report : report;
    if (!target) return;

    const nextStroke = patch.confirmedStroke ?? target.confirmedStroke ?? target.classification?.prediction ?? 'forehand_flat';
    const nextSetup = patch.setup ?? target.setup ?? 'solo';
    const nextMinutes = patch.drillMinutes ?? target.drillMinutes ?? drillMinutes;
    if (patch.drillMinutes) setDrillMinutes(patch.drillMinutes);
    const nextContact =
      patch.manualContactTime !== undefined
        ? patch.manualContactTime
        : target.phaseWindows?.manual_contact_override;

    const rebuilt = buildFullReport(target, nextStroke, nextSetup, nextContact, nextMinutes);

    if (!isSavedSession) {
      setReport(rebuilt);
      return;
    }
    if (selected) {
      setSelected({ ...selected, report: rebuilt });
      setSessions((list) =>
        list.map((item) => (item.id === selected.id ? { ...item, report: rebuilt } : item))
      );
      try {
        await api('sessions/' + selected.id, 'PATCH', {
          confirmedStroke: nextStroke,
          setup: nextSetup,
          drillMinutes: nextMinutes,
          phaseWindows: rebuilt.phaseWindows,
          coaching: rebuilt.coaching,
        });
      } catch (e: any) {
        setError(e.message);
      }
    }
  }

  async function updateEventsAndRallies(
    nextEvents: ShotEvent[],
    nextRallies: RallySegment[],
    isSavedSession: boolean
  ) {
    if (!isSavedSession) {
      setReport((prev) => (prev ? { ...prev, events: nextEvents, rallies: nextRallies } : prev));
      return;
    }
    if (!selected) return;
    const updatedReport = { ...selected.report, events: nextEvents, rallies: nextRallies };
    const updated = { ...selected, report: updatedReport };
    setSelected(updated);
    setSessions((list) => list.map((item) => (item.id === updated.id ? updated : item)));
    try {
      await api('sessions/' + selected.id, 'PATCH', {
        events: nextEvents,
        rallies: nextRallies,
      });
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function updateCourtAndBounces(
    patch: { courtCalibration?: CourtCalibration | null; bounces?: CourtBounce[]; referenceFrameDataUrl?: string },
    isSavedSession: boolean
  ) {
    if (!isSavedSession) {
      setReport((prev) => (prev ? { ...prev, ...patch } : prev));
      return;
    }
    if (!selected) return;
    const updatedReport = { ...selected.report, ...patch };
    const updated = { ...selected, report: updatedReport };
    setSelected(updated);
    setSessions((list) => list.map((item) => (item.id === updated.id ? updated : item)));
    try {
      await api('sessions/' + selected.id, 'PATCH', patch);
    } catch (e: any) {
      setError(e.message);
    }
  }

  function handleCanvasClickPoint(normX: number, normY: number, isSavedSession: boolean, curTime: number) {
    const activeReport = isSavedSession ? selected?.report : report;
    if (clickMode === 'select_player') {
      setPlayerRoi({ x: normX, y: normY });
      setReport((prev) => (prev ? { ...prev, playerRoi: { x: normX, y: normY } } : prev));
      setClickMode('none');
      setNotice('Player target selected. Click Analyze (or Re-Analyze) to follow that player.');
      return;
    }

    if (clickMode === 'calibrate_court') {
      const next = [...pendingCorners, { x: normX, y: normY }];
      if (next.length < 4) {
        setPendingCorners(next);
        return;
      }
      const cal: CourtCalibration = {
        corners: [next[0], next[1], next[2], next[3]],
      };
      setPendingCorners([]);
      setClickMode('none');
      setNotice('Singles court calibrated! Click "Mark Bounce on Frame" to plot bounces onto the 2D diagram.');
      void updateCourtAndBounces({ courtCalibration: cal }, isSavedSession);
      return;
    }

    if (clickMode === 'mark_bounce' && activeReport?.courtCalibration?.corners) {
      const H = computeCourtHomography(activeReport.courtCalibration.corners);
      if (!H) {
        setError('Could not solve homography from these corners—reset and pick 4 spread-out court corners.');
        setClickMode('none');
        return;
      }
      const mapped = projectVideoToCourt(H, normX, normY);
      if (!mapped) {
        setError('Could not map this point onto the court plane.');
        return;
      }
      const newBounce: CourtBounce = {
        id: `b-${Date.now().toString(36)}`,
        time: Number(curTime.toFixed(2)),
        videoX: normX,
        videoY: normY,
        courtU: mapped.u,
        courtV: mapped.v,
        inBounds: mapped.inBounds,
        label: `Bounce @ ${curTime.toFixed(2)}s`,
        source: 'manual',
      };
      const nextBounces = [...(activeReport.bounces || []), newBounce];
      setNotice(`Mapped bounce @ ${curTime.toFixed(2)}s (${mapped.inBounds ? 'inside singles' : 'wide/long'}).`);
      void updateCourtAndBounces({ bounces: nextBounces }, isSavedSession);
    }
  }

  async function submitDrillHelped(choice: 'yes' | 'somewhat' | 'no') {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      const updatedReport = {
        ...selected.report,
        drillHelped: choice,
        drillHelpedNote: helpedNote,
      };
      await api('sessions/' + selected.id, 'PATCH', {
        drillHelped: choice,
        drillHelpedNote: helpedNote,
      });
      const updated = { ...selected, report: updatedReport };
      setSelected(updated);
      setSessions((s) => s.map((item) => (item.id === updated.id ? updated : item)));
      setNotice('Saved your drill outcome feedback. Thank you—this helps validate which drills work.');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveHelpedNote() {
    if (!selected?.report.drillHelped) return;
    if ((selected.report.drillHelpedNote || '') === helpedNote) return;
    await submitDrillHelped(selected.report.drillHelped);
  }

  async function toggleTask(index: number) {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      const list = selected.completed.includes(index)
        ? selected.completed.filter((x) => x !== index)
        : [...selected.completed, index];
      const x = await api('sessions/' + selected.id, 'PATCH', { completed: list });
      const updated = { ...selected, completed: x.completed };
      setSelected(updated);
      setSessions((s) => s.map((item) => (item.id === updated.id ? updated : item)));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeSession() {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      await api('sessions/' + selected.id, 'DELETE');
      setSessions((s) => s.filter((item) => item.id !== selected.id));
      setSelected(null);
      setView('history');
      setNotice('Session and any saved original video deleted.');
      setConfirmDelete(false);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitAuth(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (authMode === 'signup') {
        await api('auth/signup', 'POST', {
          email: authEmail,
          password: authPassword,
          playerName: authPlayerName || profile.name,
          hand: authHand,
          setup: authSetup,
          skillLevel: authSkillLevel,
          ageBand: authAgeBand,
          parentEmail: authParentEmail,
          guardianConsent: authConsent,
        });
        setNotice('Account created and your existing sessions were linked.');
      } else {
        await api('auth/signin', 'POST', {
          email: authEmail,
          password: authPassword,
        });
        setNotice('Signed in to your SmartCourt account.');
      }
      setAuthPassword('');
      await refreshAccountAndSessions();
      setView('dashboard');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function signOutAccount() {
    setBusy(true);
    setError('');
    try {
      await api('auth/signout', 'POST');
      await refreshAccountAndSessions();
      setNotice('Signed out. Switched back to local browser guest mode.');
      setView('dashboard');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteFullAccount() {
    setBusy(true);
    setError('');
    try {
      await api('auth/account', 'DELETE');
      await refreshAccountAndSessions();
      setConfirmDeleteAccount(false);
      setNotice('Your account, saved sessions, and measurements were permanently deleted.');
      setView('dashboard');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const completed = sessions.reduce((s, x) => s + x.completed.length, 0);
  const strokeCounts = sessions.reduce<Record<string, number>>((acc, s) => {
    const stroke = s.report.confirmedStroke || s.report.classification?.prediction;
    if (stroke) acc[stroke] = (acc[stroke] || 0) + 1;
    return acc;
  }, {});
  const topLoggedStrokes = Object.entries(strokeCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);

  const sessionCards = () =>
    sessions.length ? (
      <div className="session-list">
        {sessions.map((s) => {
          const strokeName = prettyStroke(
            s.report.confirmedStroke || s.report.classification?.prediction
          );
          const shotCount = s.report.events?.length || 1;
          return (
            <div
              key={s.id}
              className="session-row"
              style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}
            >
              <button
                type="button"
                style={{
                  background: 'transparent',
                  border: 0,
                  padding: 0,
                  textAlign: 'left',
                  flex: '1 1 240px',
                  justifyContent: 'flex-start',
                }}
                onClick={() => {
                  setSelected(s);
                  setSavedTime(s.report.trimStart || 0);
                  setSelectedEventId(s.report.events?.[0]?.id || null);
                  setHelpedNote(s.report.drillHelpedNote || '');
                  navigate('session');
                }}
              >
                <span className="session-symbol">◉</span>
                <span>
                  <strong style={{ display: 'block' }}>
                    {s.title} {s.report.parentSessionId ? '· RETEST' : ''}
                  </strong>
                  <small>
                    {new Date(s.createdAt).toLocaleDateString()} · {strokeName} · {shotCount}{' '}
                    {shotCount === 1 ? 'shot' : 'shots'} · {s.report.duration.toFixed(1)}s · {s.report.setup}
                  </small>
                </span>
              </button>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span className="session-meta" style={{ textAlign: 'right' }}>
                  {Math.round(s.report.coverage * 100)}% coverage
                  <small style={{ display: 'block' }}>{s.completed.length}/3 steps</small>
                </span>
                <button
                  type="button"
                  className="secondary"
                  style={{ padding: '7px 12px', fontSize: 12 }}
                  onClick={() => startRetestFrom(s)}
                >
                  Retest
                </button>
              </div>
            </div>
          );
        })}
      </div>
    ) : (
      <div className="empty">
        <span className="empty-symbol">◎</span>
        <h3>Your first session starts here.</h3>
        <p>
          Upload a short tennis clip (or try a bundled sample) to get one clear coaching cue, a
          Solo/Partner/Group drill, and a baseline you can retest.
        </p>
        <button onClick={() => navigate('upload')}>Analyze First Clip</button>
      </div>
    );

  const renderCoachingReport = (
    r: Report,
    isSavedSession: boolean,
    checklist?: { completed: number[]; onToggle: (i: number) => void }
  ) => {
    const cls = r.classification;
    const activeStroke = r.confirmedStroke || cls?.prediction || 'forehand_flat';
    const activeSetup: PracticeSetup = ['solo', 'partner', 'group'].includes(r.setup)
      ? r.setup
      : 'solo';
    const activeMinutes: DrillDurationMinutes = [10, 15, 25].includes(Number(r.drillMinutes))
      ? (Number(r.drillMinutes) as DrillDurationMinutes)
      : drillMinutes;
    const explanation = cls ? explainStroke(activeStroke, cls, r.side) : null;
    const pw = r.phaseWindows || computePhaseWindows(r.rows as any, r.trimStart ?? 0, r.trimEnd ?? r.duration);
    const structured =
      r.coaching ||
      (cls
        ? buildStructuredCoachingReport(
            activeStroke,
            cls,
            pw,
            r.qualityFlags || [],
            activeSetup,
            r.goal,
            activeMinutes
          )
        : null);
    const drill = structured?.drill;
    const flags = (r.qualityFlags || []).filter(Boolean);
    const fhPattern = activeStroke.startsWith('forehand_')
      ? buildForehandPatternSummary(r.events, cls)
      : null;

    return (
      <div ref={!isSavedSession ? reportAnchor : undefined}>
        {cls && cls.status === 'ok' && (
          <div className="stroke-hero">
            <div>
              <span className="pill light">
                SMARTCOURT V3 · {strokeFamily(activeStroke).toUpperCase()}
              </span>
              <h2>{prettyStroke(activeStroke)}</h2>
              <p>{explanation?.headline}</p>
              {sampleInfo && !isSavedSession && (
                <p>
                  <small style={{ color: '#d7eeae' }}>
                    Sample {sampleInfo.stem} · Dataset ground-truth label:{' '}
                    <strong>{prettyStroke(sampleInfo.label)}</strong>
                    {cls.prediction === sampleInfo.label
                      ? ' (Model matched)'
                      : ' (Model missed — switch confirmed stroke below to plan from the true shot)'}
                  </small>
                </p>
              )}
              <div className="stroke-confirm">
                <label htmlFor="confirm-stroke">Confirmed stroke:</label>
                <select
                  id="confirm-stroke"
                  value={activeStroke}
                  disabled={busy}
                  onChange={(e) =>
                    updateReportChoice({ confirmedStroke: e.target.value }, isSavedSession)
                  }
                >
                  {THETIS_LABELS.map((lbl) => (
                    <option key={lbl} value={lbl}>
                      {prettyStroke(lbl)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <span className="eyebrow" style={{ color: '#d7eeae', display: 'block', marginBottom: 10 }}>
                TOP 3 CANDIDATES ({cls.confidenceBand.toUpperCase()} MATCH)
              </span>
              <div className="ranked-bars">
                {cls.ranked.map((item) => {
                  const pct = Math.round(item.share * 100);
                  const isActive = activeStroke === item.stroke;
                  return (
                    <button
                      type="button"
                      key={item.stroke}
                      className={`ranked-item ${isActive ? 'active' : ''}`}
                      onClick={() =>
                        updateReportChoice({ confirmedStroke: item.stroke }, isSavedSession)
                      }
                    >
                      <div className="ranked-top">
                        <span>{prettyStroke(item.stroke)}</span>
                        <span>{pct}% share</span>
                      </div>
                      <div className="bar-track">
                        <div className="bar-fill" style={{ width: `${Math.max(6, pct)}%` }} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {cls && cls.status === 'insufficient_pose' && (
          <div className="message error" role="alert">
            <strong>
              Tracking withheld ({Math.round(cls.coverage * 100)}% pose visibility) — 0 analysis
              credits charged.
            </strong>{' '}
            Fewer than half of sampled frames showed a clear body pose. Adjust camera distance or
            lighting using the tips below and retry for free.
          </div>
        )}

        {structured?.rubric && (
          <div className="rubric-card">
            <div className="rubric-ring" aria-label={`Mechanics index ${structured.rubric.score} out of 100`}>
              <svg width="72" height="72" viewBox="0 0 72 72">
                <circle cx="36" cy="36" r="30" fill="none" stroke="#c1c9bc" strokeWidth="6" />
                <circle
                  cx="36"
                  cy="36"
                  r="30"
                  fill="none"
                  stroke="#1b6b43"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 30}
                  strokeDashoffset={2 * Math.PI * 30 * (1 - structured.rubric.score / 100)}
                  transform="rotate(-90 36 36)"
                />
              </svg>
              <span>{structured.rubric.score}</span>
            </div>
            <div style={{ flex: '1 1 280px' }}>
              <p className="eyebrow" style={{ marginBottom: 4 }}>
                5-Category Pose Mechanics Index (Pitch Deck Appendix A)
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {structured.rubric.categories.map((c) => (
                  <span className="pill" key={c.name} style={{ background: '#ffffff' }}>
                    {c.name}: {c.score}/20
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {flags.length > 0 && (
          <div className="product-card">
            <p className="eyebrow">Clip Quality Checks</p>
            <ul className="obs-list">
              {flags.map((flag) => (
                <li key={flag}>{qualityFlagMessage(flag)}</li>
              ))}
            </ul>
          </div>
        )}

        {structured && (
          <div className="cue-card">
            <span className="pill light">ONE CUE FOR NEXT PRACTICE</span>
            <h3>{structured.suggested_cue.title}</h3>
            <p style={{ fontSize: 18, fontWeight: 600 }}>{structured.suggested_cue.cue}</p>
            <div className="pattern-split">
              <div className="pattern-box">
                <p className="eyebrow" style={{ color: '#d7eeae', fontSize: 11, marginBottom: 6 }}>
                  Observed Movement Pattern
                </p>
                <p style={{ margin: 0, fontSize: 14 }}>
                  {fhPattern ? fhPattern.observedPattern : structured.observations[0]?.detail}
                </p>
                {fhPattern && fhPattern.usableReps.length > 0 && (
                  <div className="timestamp-pills" style={{ marginBottom: 0, marginTop: 10 }}>
                    {fhPattern.usableReps.slice(0, 6).map((rep, i) => (
                      <button
                        type="button"
                        key={rep.id}
                        style={{ padding: '4px 10px', fontSize: 12 }}
                        onClick={() => jumpVideoTo(rep.peakTime, isSavedSession)}
                      >
                        ▶ Rep {i + 1} @ {rep.peakTime.toFixed(2)}s
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="pattern-box explanation">
                <p className="eyebrow" style={{ color: '#c8e667', fontSize: 11, marginBottom: 6 }}>
                  Coach-Reviewed Explanation
                </p>
                <p style={{ margin: 0, fontSize: 14 }}>
                  {fhPattern ? fhPattern.coachExplanation : structured.suggested_cue.hypothesis}
                </p>
              </div>
            </div>
            <small style={{ color: '#d7eeae' }}>
              Retest check: {structured.retest_metric.label} (
              {structured.retest_metric.value !== null
                ? `${structured.retest_metric.value}${structured.retest_metric.unit}`
                : 'unavailable'}
              )
            </small>
          </div>
        )}

        {structured && (
          <div className="product-card">
            <p className="eyebrow">Replay &amp; Timestamped Evidence</p>
            <h3>Jump to swing phases</h3>
            {!isSavedSession && videoUrl ? (
              <div className="timestamp-pills">
                {structured.evidence_timestamps.map((ev) => (
                  <button type="button" key={ev.label} onClick={() => jumpVideoTo(ev.time)}>
                    ▶ {ev.label} · {ev.time.toFixed(2)}s
                  </button>
                ))}
              </div>
            ) : (
              <p className="subtle">
                Detected windows: Prep {pw.preparation[0]}–{pw.preparation[1]}s · Forward swing{' '}
                {pw.forward_swing[0]}–{pw.forward_swing[1]}s · Contact window{' '}
                {pw.contact_window[0]}–{pw.contact_window[1]}s · Finish {pw.follow_through[0]}–
                {pw.follow_through[1]}s.
              </p>
            )}

            <div className="trim-box">
              <label htmlFor="manual-contact">
                Adjust contact time manually (fallback if peak speed wasn’t contact):{' '}
                <strong>{pw.peak_wrist_timestamp.toFixed(2)}s</strong>
              </label>
              <input
                id="manual-contact"
                type="range"
                min={r.trimStart ?? 0}
                max={r.trimEnd ?? r.duration}
                step={0.05}
                value={pw.peak_wrist_timestamp}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!isSavedSession) jumpVideoTo(val);
                  updateReportChoice({ manualContactTime: val }, isSavedSession);
                }}
              />
            </div>

            <ul className="obs-list">
              {structured.observations.map((obs) => (
                <li key={obs.label}>
                  <strong>
                    {obs.label} ({obs.timestamp.toFixed(2)}s):
                  </strong>{' '}
                  {obs.detail}
                </li>
              ))}
            </ul>
            {explanation && (
              <div className="limits-box">
                <strong>Measurement scope:</strong> {explanation.limitsNote}
              </div>
            )}
          </div>
        )}

        <div className="metric-grid">
          <div className="metric">
            <span>Accepted pose samples</span>
            <strong>
              {r.accepted}/{r.total}
            </strong>
            <small>{Math.round(r.coverage * 100)}% full-arm visibility</small>
          </div>
          <div className="metric">
            <span>Estimated elbow range</span>
            <strong>{r.min === null ? 'Withheld' : `${r.min.toFixed(0)}–${r.max?.toFixed(0)}°`}</strong>
            <small>{r.min === null ? 'Needs clearer framing' : 'MediaPipe 3D world estimate'}</small>
          </div>
          <div className="metric">
            <span>Shoulder turn &amp; speed</span>
            <strong>{cls ? `~${cls.kinematics.shoulderTurnDeg}°` : `${r.meanMs.toFixed(0)} ms`}</strong>
            <small>
              {cls
                ? `${r.meanMs.toFixed(0)} ms/frame · ${cls.kinematics.dominantHand}-side active`
                : 'On-device inference'}
            </small>
          </div>
        </div>

        <div className="product-card">
          <h3>Your movement timeline</h3>
          <Chart rows={r.rows} />
          <p className="subtle">
            Gaps mark occluded frames. Estimated angles describe movement on this device; they are not
            a calibrated 3D laboratory measurement or a technique score.
          </p>
        </div>

        {drill && (
          <div className="product-card">
            <p className="eyebrow">One Drill ({drill.totalMinutes} min)</p>
            <h3>{drill.drillTitle}</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', marginBottom: 14 }}>
              <div className="setup-switch" style={{ margin: 0 }} role="group" aria-label="Who is practicing">
                {(['solo', 'partner', 'group'] as PracticeSetup[]).map((mode) => (
                  <button
                    type="button"
                    key={mode}
                    className={activeSetup === mode ? 'active' : ''}
                    onClick={() => updateReportChoice({ setup: mode }, isSavedSession)}
                  >
                    {mode === 'solo' ? 'Solo' : mode === 'partner' ? 'Partner' : 'Group'}
                  </button>
                ))}
              </div>
              <div className="setup-switch" style={{ margin: 0 }} role="group" aria-label="Time available">
                {([10, 15, 25] as DrillDurationMinutes[]).map((mins) => (
                  <button
                    type="button"
                    key={mins}
                    className={activeMinutes === mins ? 'active' : ''}
                    onClick={() => updateReportChoice({ drillMinutes: mins }, isSavedSession)}
                  >
                    {mins} min
                  </button>
                ))}
              </div>
            </div>
            <div className="drill-banner">
              <span className="eyebrow">Key Coaching Cue</span>
              <h3>{drill.focusCue}</h3>
              <p style={{ margin: 0 }}>
                <strong>Goal target:</strong> {drill.targetSummary}
              </p>
            </div>

            {r.referenceFrameDataUrl && (
              <div className="limits-box" style={{ marginBottom: 16 }}>
                <strong>Retest Camera Reference Frame:</strong> {drill.whatToFilmNext}
                <img
                  className="ref-thumb"
                  src={r.referenceFrameDataUrl}
                  alt="Saved camera angle reference frame"
                />
              </div>
            )}

            <div className="practice-list">
              {drill.steps.map((task, index) => {
                const isDone = checklist ? checklist.completed.includes(index) : false;
                return (
                  <div className={`practice-card ${isDone ? 'done' : ''}`} key={task.title}>
                    {checklist && (
                      <input
                        type="checkbox"
                        aria-label={`Complete ${task.title}`}
                        checked={isDone}
                        disabled={busy}
                        onChange={() => checklist.onToggle(index)}
                      />
                    )}
                    <div>
                      <span className="eyebrow">
                        {task.tag} · {task.minutes} MINUTES
                      </span>
                      <h3>{task.title}</h3>
                      <p>{task.detail}</p>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="subtle" style={{ marginTop: 14, marginBottom: 0 }}>
              {drill.sourceNote}
            </p>
          </div>
        )}
      </div>
    );
  };

  const baselineForSelected =
    selected?.report.parentSessionId
      ? sessions.find((s) => s.id === selected.report.parentSessionId) || null
      : null;

  return (
    <div className="player-shell">
      <aside className="sidebar">
        <a className="product-brand" href="/">
          <img src="/assets/Smart_Court_Logo.png" alt="" />
          SmartCourt
        </a>
        <span className="eyebrow">Your training space</span>
        <nav aria-label="Player navigation">
          {[
            ['dashboard', 'Overview'],
            ['upload', 'New Session'],
            ['history', 'Session History'],
            ['settings', 'Training Preferences'],
            ['account', hasAccount ? 'Account & Plan' : 'Sign Up / Plan'],
            ['feedback', 'Give Feedback'],
          ].map(([key, label]) => (
            <button
              disabled={busy}
              className={view === key ? 'active' : ''}
              key={key}
              onClick={() => navigate(key)}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <span className="pill">v3 Pure-Pose Beta</span>
          <p>
            One cue. One drill.
            <br />
            One retest.
          </p>
          <a href="/courtside/index.html">Offline Judge Demo</a>
          <a href="/evidence/index.html">Methods &amp; Evidence</a>
          <a href="/plans">Plans &amp; Pricing</a>
        </div>
      </aside>

      <main className="player-main">
        <div className="workspace-top">
          <span>
            {hasAccount ? accountEmail : 'GUEST PLAYER'} ·{' '}
            {quota
              ? `${quota.usedAccepted}/${quota.limitAccepted} ${
                  quota.planTier === 'trial' ? 'TRIAL CLIPS USED' : 'MONTHLY CLIPS USED'
                }`
              : 'SMARTCOURT V3'}
          </span>
          <button
            type="button"
            className="text-button"
            style={{ padding: 0, fontSize: 12 }}
            onClick={() => navigate('account')}
          >
            {hasAccount ? 'Manage Account' : 'Create Free Account →'}
          </button>
        </div>

        {error && (
          <div className="message error" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="message" role="status">
            {notice}
          </div>
        )}

        {loading ? (
          <div className="empty">
            <h2>Opening your court…</h2>
            <p>Loading saved sessions and preferences.</p>
          </div>
        ) : (
          <>
            {view === 'dashboard' && (
              <>
                <div className="page-heading">
                  <div>
                    <p className="eyebrow">One cue · One drill · One retest</p>
                    <h1>
                      {profile.name
                        ? `Let’s get to work, ${profile.name}.`
                        : 'Make your next practice count.'}
                    </h1>
                    <p>
                      Film one stroke, get one timestamped cue and a Solo/Partner/Group drill, then
                      upload a retest clip to see what changed.
                    </p>
                  </div>
                  <button onClick={() => navigate('upload')}>New Session</button>
                </div>

                {!hasAccount && (
                  <div className="message" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                    <span>
                      You’re in instant Guest Mode. Create a free account anytime to keep your history
                      and retests across devices.
                    </span>
                    <button
                      type="button"
                      className="secondary"
                      style={{ padding: '8px 14px', fontSize: 13 }}
                      onClick={() => navigate('account')}
                    >
                      Create Free Account
                    </button>
                  </div>
                )}

                <div className="dashboard-hero">
                  <div>
                    <span className="pill light">YOUR CURRENT FOCUS</span>
                    <h2>{profile.goal}</h2>
                    <p>
                      {profile.setup === 'solo'
                        ? 'Training on your own'
                        : profile.setup === 'partner'
                          ? 'Practicing with a partner'
                          : 'Training with a group'}{' '}
                      · {profile.hand === 'left' ? 'Left' : 'Right'}-handed
                    </p>
                    <div className="button-row" style={{ margin: '18px 0 0' }}>
                      <button className="light-button" onClick={() => navigate('upload')}>
                        New Analysis
                      </button>
                      {sessions[0] && (
                        <button
                          type="button"
                          className="secondary"
                          style={{ color: '#f8f7f2', borderColor: '#c8e667' }}
                          onClick={() => startRetestFrom(sessions[0])}
                        >
                          Retest: {sessions[0].title}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="court-art" aria-hidden="true">
                    <i />
                    <b />
                  </div>
                </div>

                <div className="metric-grid">
                  <div className="metric">
                    <span>Saved sessions</span>
                    <strong>{sessions.length}</strong>
                  </div>
                  <div className="metric">
                    <span>Trial / Plan clips left</span>
                    <strong>{quota ? `${quota.remaining}/${quota.limitAccepted}` : '3/3'}</strong>
                    <small>Failed tracking never uses a credit</small>
                  </div>
                  <div className="metric">
                    <span>Practice steps done</span>
                    <strong>{completed}</strong>
                  </div>
                </div>

                {topLoggedStrokes.length > 0 && (
                  <div className="product-card">
                    <p className="eyebrow">Playstyle Profile (from your saved clips)</p>
                    <h3>Strokes reviewed so far</h3>
                    <div className="sample-bar">
                      {topLoggedStrokes.map(([stroke, count]) => (
                        <span className="pill" key={stroke}>
                          {prettyStroke(stroke)} · {count}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="section-heading">
                  <h2>Recent sessions</h2>
                  <button className="text-button" onClick={() => navigate('history')}>
                    View History
                  </button>
                </div>
                {sessionCards()}
              </>
            )}

            {view === 'account' && (
              <>
                <div className="page-heading">
                  <div>
                    <p className="eyebrow">Account, Consent &amp; Trial Allowance</p>
                    <h1>{hasAccount ? 'Your SmartCourt account.' : 'Save your progress across devices.'}</h1>
                    <p>
                      3 free accepted clips to start. Tracking failures never consume a credit.
                    </p>
                  </div>
                </div>

                {quota && (
                  <div className="metric-grid">
                    <div className="metric">
                      <span>Current plan</span>
                      <strong className="text-metric">{quota.planTier.replace('_', ' ')}</strong>
                    </div>
                    <div className="metric">
                      <span>Accepted clips used</span>
                      <strong>
                        {quota.usedAccepted}/{quota.limitAccepted}
                      </strong>
                      <small>{quota.withheldCount} withheld (0 credits charged)</small>
                    </div>
                    <div className="metric">
                      <span>Plans &amp; Upgrade</span>
                      <strong className="text-metric">$19.99/mo</strong>
                      <small>
                        <a href="/plans">View Stripe sandbox &amp; billing</a>
                      </small>
                    </div>
                  </div>
                )}

                {hasAccount ? (
                  <div className="product-card form-card">
                    <h3>Signed in as {accountEmail}</h3>
                    <p>
                      Your sessions, retests, and drill feedback stay scoped to your private account.
                    </p>
                    <div className="button-row">
                      <a className="button" href="/plans">
                        Billing &amp; Plan Options
                      </a>
                      <button type="button" className="secondary" disabled={busy} onClick={signOutAccount}>
                        Sign Out
                      </button>
                    </div>
                    <div className="delete-zone">
                      {confirmDeleteAccount ? (
                        <>
                          <p>
                            Permanently delete your account, all saved sessions, and measurements? This
                            cannot be undone.
                          </p>
                          <button disabled={busy} onClick={deleteFullAccount}>
                            Delete Account Permanently
                          </button>
                          <button
                            type="button"
                            className="secondary"
                            onClick={() => setConfirmDeleteAccount(false)}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => setConfirmDeleteAccount(true)}
                        >
                          Delete Account &amp; Data
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <form className="product-card form-card" onSubmit={submitAuth}>
                    <div className="setup-switch">
                      <button
                        type="button"
                        className={authMode === 'signup' ? 'active' : ''}
                        onClick={() => setAuthMode('signup')}
                      >
                        Create Free Account
                      </button>
                      <button
                        type="button"
                        className={authMode === 'signin' ? 'active' : ''}
                        onClick={() => setAuthMode('signin')}
                      >
                        Sign In
                      </button>
                    </div>

                    <label htmlFor="auth-email">Email</label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      placeholder="player@example.com"
                    />

                    <label htmlFor="auth-pass">Password (8+ characters)</label>
                    <input
                      id="auth-pass"
                      type="password"
                      required
                      minLength={8}
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                    />

                    {authMode === 'signup' && (
                      <>
                        <label htmlFor="auth-name">Player first name / nickname</label>
                        <input
                          id="auth-name"
                          maxLength={40}
                          value={authPlayerName}
                          onChange={(e) => setAuthPlayerName(e.target.value)}
                          placeholder="Jordan"
                        />

                        <label>Playing hand</label>
                        <div className="oc-seg-pills">
                          {(['right', 'left'] as const).map((h) => (
                            <button
                              type="button"
                              key={h}
                              className={`oc-seg-pill ${authHand === h ? 'active' : ''}`}
                              onClick={() => setAuthHand(h)}
                            >
                              {h === 'right' ? 'Right-handed' : 'Left-handed'}
                            </button>
                          ))}
                        </div>

                        <label>Skill level</label>
                        <div className="oc-seg-pills">
                          {(['Beginner', 'Club / JV', 'Varsity', 'Tournament'] as const).map((lvl) => (
                            <button
                              type="button"
                              key={lvl}
                              className={`oc-seg-pill ${authSkillLevel === lvl ? 'active' : ''}`}
                              onClick={() => setAuthSkillLevel(lvl)}
                            >
                              {lvl}
                            </button>
                          ))}
                        </div>

                        <label>Usual practice partner</label>
                        <div className="oc-seg-pills">
                          {(['solo', 'partner', 'group'] as const).map((sp) => (
                            <button
                              type="button"
                              key={sp}
                              className={`oc-seg-pill ${authSetup === sp ? 'active' : ''}`}
                              onClick={() => setAuthSetup(sp)}
                            >
                              {sp === 'solo' ? 'Solo / Wall' : sp === 'partner' ? '1 Partner' : 'Group / Team'}
                            </button>
                          ))}
                        </div>

                        <label htmlFor="age-band">Player age group</label>
                        <select
                          id="age-band"
                          value={authAgeBand}
                          onChange={(e) => setAuthAgeBand(e.target.value as any)}
                        >
                          <option value="13_to_17_guardian">Ages 13–17 (Parent/guardian payer)</option>
                          <option value="18_plus">18 or older</option>
                          <option value="under_13">Under 13 (Parent-managed required)</option>
                        </select>

                        {authAgeBand === '13_to_17_guardian' && (
                          <>
                            <label htmlFor="parent-email">Parent or guardian email</label>
                            <input
                              id="parent-email"
                              type="email"
                              required
                              value={authParentEmail}
                              onChange={(e) => setAuthParentEmail(e.target.value)}
                              placeholder="parent@example.com"
                            />
                            <label className="checkbox-line">
                              <input
                                type="checkbox"
                                checked={authConsent}
                                onChange={(e) => setAuthConsent(e.target.checked)}
                              />
                              <span>
                                A parent or legal guardian approves this account and understands this
                                beta stores pose measurements privately (no public profile).
                              </span>
                            </label>
                          </>
                        )}
                      </>
                    )}

                    <div className="button-row">
                      <button disabled={busy}>
                        {authMode === 'signup' ? 'Create Account & Keep Sessions' : 'Sign In'}
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}

            {view === 'settings' && (
              <>
                <div className="page-heading">
                  <div>
                    <p className="eyebrow">{savedProfile ? 'Make it yours' : 'Start with your game'}</p>
                    <h1>Your training preferences.</h1>
                    <p>Choose your dominant hand, usual setup, and focus.</p>
                  </div>
                </div>
                <form className="product-card form-card" onSubmit={saveSettings}>
                  <label htmlFor="player-name">
                    What should we call you? <small>Optional nickname</small>
                  </label>
                  <input
                    id="player-name"
                    maxLength={40}
                    value={profile.name}
                    onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                  />
                  <div className="form-split">
                    <div>
                      <label htmlFor="hand">Hitting arm</label>
                      <select
                        id="hand"
                        value={profile.hand}
                        onChange={(e) =>
                          setProfile({
                            ...profile,
                            hand: e.target.value === 'left' ? 'left' : 'right',
                          })
                        }
                      >
                        <option value="right">Right</option>
                        <option value="left">Left</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="setup">Usually practicing</label>
                      <select
                        id="setup"
                        value={profile.setup}
                        onChange={(e) =>
                          setProfile({ ...profile, setup: e.target.value as PracticeSetup })
                        }
                      >
                        <option value="solo">On my own (Solo)</option>
                        <option value="partner">With one partner</option>
                        <option value="group">With a group / team</option>
                      </select>
                    </div>
                  </div>
                  <label htmlFor="goal">Your current goal</label>
                  <select
                    id="goal"
                    value={profile.goal}
                    onChange={(e) => setProfile({ ...profile, goal: e.target.value })}
                  >
                    {['Consistency', 'Movement', 'Serve practice', 'All-round development'].map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </select>
                  <button disabled={busy}>Save Preferences</button>
                </form>
              </>
            )}

            {view === 'history' && (
              <>
                <div className="page-heading">
                  <div>
                    <p className="eyebrow">Your practice record</p>
                    <h1>Session &amp; retest history.</h1>
                    <p>Revisit any analyzed stroke, run a retest, or log whether a drill helped.</p>
                  </div>
                  <button onClick={() => navigate('upload')}>New Session</button>
                </div>
                {sessionCards()}
              </>
            )}

            {view === 'upload' && (
              <>
                <div className="page-heading">
                  <div>
                    <p className="eyebrow">Step 1 · Film, Upload &amp; Trim</p>
                    <h1>{retestTarget ? 'Upload your retest clip.' : 'Analyze your tennis stroke.'}</h1>
                    <p>
                      Supported view: side or 45° diagonal angle, one full player, one complete swing.
                    </p>
                  </div>
                </div>

                {retestTarget && (
                  <div className="message" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                    <span>
                      <strong>Retest linked to:</strong> {retestTarget.title} (
                      {prettyStroke(
                        retestTarget.report.confirmedStroke ||
                          retestTarget.report.classification?.prediction
                      )}
                      ) — film from the same camera spot for a fair comparison.
                    </span>
                    <button
                      type="button"
                      className="secondary"
                      style={{ padding: '6px 12px', fontSize: 13 }}
                      onClick={() => setRetestTarget(null)}
                    >
                      Unlink Retest
                    </button>
                  </div>
                )}

                <div className="guide-steps">
                  <div className="guide-step">
                    <strong>1. Side / 45° Camera View</strong>
                    Set your phone on a tripod or fence 10–15 ft away so head, hips, and ankles stay in view.
                  </div>
                  <div className="guide-step">
                    <strong>2. 60 fps if available</strong>
                    Use 60 fps on your phone camera when possible (30 fps also works cleanly).
                  </div>
                  <div className="guide-step">
                    <strong>3. Trim to 1 swing</strong>
                    Upload a longer library clip and drag the trim sliders around one full stroke (0.3–15s).
                  </div>
                </div>

                <div className="upload-grid">
                  <div className="product-card">
                    <label className="upload-zone" htmlFor="clip">
                      <span className="empty-symbol">＋</span>
                      <strong>{file ? file.name : 'Choose from phone library or files'}</strong>
                      <span>MP4, MOV, WebM · Up to 50 MB (trim down to 1 swing)</span>
                      <input
                        id="clip"
                        type="file"
                        accept="video/*"
                        disabled={busy}
                        onChange={(e) => {
                          const f = e.target.files?.[0] || null;
                          if (f && f.size > 50000000) {
                            setError('Choose a clip smaller than 50 MB.');
                            return;
                          }
                          setSampleInfo(null);
                          setFile(f);
                          setReady(false);
                          setReport(null);
                          setError('');
                          setNotice('');
                        }}
                      />
                    </label>

                    <div className="sample-bar">
                      <span className="subtle">Test for free (0 credits):</span>
                      <button
                        type="button"
                        className="secondary"
                        disabled={busy}
                        onClick={() => runSampleClip('flat')}
                      >
                        Clip A · Flat Forehand
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        disabled={busy}
                        onClick={() => runSampleClip('kick')}
                      >
                        Clip B · Kick Serve
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        disabled={busy}
                        onClick={() => runSampleClip('review')}
                      >
                        Challenge · 2H Backhand
                      </button>
                    </div>

                    {videoUrl && (
                      <VideoReviewDeck
                        videoRef={video}
                        canvasRef={canvas}
                        videoUrl={videoUrl}
                        busy={busy}
                        hand={profile.hand}
                        duration={videoDuration}
                        currentTime={playheadTime}
                        onTimeUpdate={setPlayheadTime}
                        onLoadedData={() => {
                          if (sampleInfo) return;
                          const d = video.current?.duration || 0;
                          setVideoDuration(d);
                          const initialEnd = Number(Math.min(d, 15).toFixed(2));
                          setTrimStart(0);
                          setTrimEnd(initialEnd);
                          setReady(d >= 0.3);
                          if (d < 0.3) setError('Choose a clip at least 0.3 seconds long.');
                        }}
                        onError={() => {
                          setReady(false);
                          setError('This browser could not read the video. Try H.264 MP4 or MOV.');
                        }}
                        overlayFrames={report?.overlayFrames}
                        playerRoi={playerRoi ?? report?.playerRoi}
                        courtCalibration={report?.courtCalibration}
                        pendingCorners={pendingCorners}
                        bounces={report?.bounces}
                        events={report?.events}
                        clickMode={clickMode}
                        onChangeClickMode={(m) => {
                          setPendingCorners([]);
                          setClickMode(m);
                        }}
                        onCanvasClickPoint={(nx, ny) =>
                          handleCanvasClickPoint(nx, ny, false, playheadTime)
                        }
                        onCaptureReferenceFrame={(url) => {
                          setNotice('Captured Camera Reference Frame for your next retest.');
                          void updateCourtAndBounces({ referenceFrameDataUrl: url }, false);
                        }}
                      />
                    )}

                    {file && videoDuration > 0.3 && !sampleInfo && (
                      <div className="trim-box">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                          <strong>
                            Trim clip / rally window: {trimStart.toFixed(1)}s – {trimEnd.toFixed(1)}s (
                            {(trimEnd - trimStart).toFixed(1)}s)
                          </strong>
                          <button
                            type="button"
                            className="secondary"
                            style={{ padding: '6px 12px', fontSize: 13 }}
                            onClick={previewTrimWindow}
                          >
                            ▶ Preview Trim
                          </button>
                        </div>
                        <div className="trim-row">
                          <div>
                            <label htmlFor="trim-start">Start ({trimStart.toFixed(1)}s)</label>
                            <input
                              id="trim-start"
                              type="range"
                              min={0}
                              max={Math.max(0, videoDuration - 0.4)}
                              step={0.1}
                              value={trimStart}
                              onChange={(e) => {
                                const s = Number(e.target.value);
                                setTrimStart(s);
                                if (trimEnd - s < 0.3) setTrimEnd(Math.min(videoDuration, s + 0.5));
                                if (trimEnd - s > 30) setTrimEnd(Math.min(videoDuration, s + 30));
                                jumpVideoTo(s);
                              }}
                            />
                          </div>
                          <div>
                            <label htmlFor="trim-end">End ({trimEnd.toFixed(1)}s)</label>
                            <input
                              id="trim-end"
                              type="range"
                              min={Math.min(videoDuration, trimStart + 0.3)}
                              max={videoDuration}
                              step={0.1}
                              value={trimEnd}
                              onChange={(e) => {
                                const end = Number(e.target.value);
                                setTrimEnd(end);
                                if (end - trimStart > 30) setTrimStart(Math.max(0, end - 30));
                                jumpVideoTo(end);
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    <label htmlFor="session-title">Session name</label>
                    <input
                      id="session-title"
                      maxLength={80}
                      placeholder="Saturday forehand practice"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                    />

                    {hasVideoStorage ? (
                      <label className="checkbox-line">
                        <input
                          type="checkbox"
                          checked={saveVideo}
                          disabled={busy || Boolean(sampleInfo)}
                          onChange={(e) => setSaveVideo(e.target.checked)}
                        />
                        <span>
                          Also save the trimmed/original video privately to my account. I have
                          permission to upload it.
                        </span>
                      </label>
                    ) : (
                      <p className="subtle">
                        Your video stays privately in your browser and is never uploaded. Measurements,
                        cues, and drill choices save to your history.
                      </p>
                    )}

                    <div className="button-row">
                      {file && (
                        <button disabled={!ready || busy} onClick={run}>
                          {busy ? 'Analyzing…' : report ? 'Re-Analyze Trim' : 'Analyze Stroke'}
                        </button>
                      )}
                      {busy && (
                        <button className="secondary" onClick={() => cancel.current?.abort()}>
                          Cancel
                        </button>
                      )}
                      {report && (
                        <button disabled={busy} onClick={saveSession}>
                          Save Session &amp; Drill Plan
                        </button>
                      )}
                    </div>
                    {busy && <progress max={1} value={progress} aria-label="Analysis progress" />}
                  </div>

                  <div className="product-card recording-tips">
                    <span className="pill">WHAT YOU GET</span>
                    <h3>One cue. One drill. One retest.</h3>
                    <ul>
                      <li>12-stroke SmartCourt v3 prediction + easy stroke override</li>
                      <li>Timestamped replay buttons (Prep, Contact, Finish)</li>
                      <li>Forehand-first mechanics cue + Solo / Partner / Group drill</li>
                      <li>Failed tracking never deducts a trial credit</li>
                    </ul>
                    <hr />
                    <p className="subtle">
                      THETIS research accuracy: 72.5% (v3 pure-pose). Ball speed, spin, and court
                      bounce geometry are deferred until detector validation.
                    </p>
                  </div>
                </div>

                {report && (
                  <div className="review-workspace">
                    {report.events && (
                      <div className="review-timeline-pane">
                        <ShotTimelinePanel
                          duration={videoDuration || report.duration}
                          currentTime={playheadTime}
                          events={report.events}
                          rallies={report.rallies || []}
                          selectedEventId={selectedEventId}
                          onSeek={(t) => jumpVideoTo(t, false)}
                          onSelectEvent={(ev) => setSelectedEventId(ev.id)}
                          onUpdateEvents={(evts, rals) =>
                            void updateEventsAndRallies(evts, rals, false)
                          }
                        />
                      </div>
                    )}

                    <div className="review-report-pane">
                      {renderCoachingReport(report, false)}
                      {videoUrl && (
                        <CourtBounceMap
                          courtCalibration={report.courtCalibration || null}
                          pendingCorners={pendingCorners}
                          bounces={report.bounces || []}
                          clickMode={clickMode}
                          onStartCalibrate={() => {
                            setPendingCorners([]);
                            setClickMode(
                              clickMode === 'calibrate_court' ? 'none' : 'calibrate_court'
                            );
                          }}
                          onClearCalibration={() =>
                            void updateCourtAndBounces(
                              { courtCalibration: null, bounces: [] },
                              false
                            )
                          }
                          onStartMarkBounce={() =>
                            setClickMode(clickMode === 'mark_bounce' ? 'none' : 'mark_bounce')
                          }
                          onSeekToBounce={(t) => jumpVideoTo(t, false)}
                          onRemoveBounce={(id) =>
                            void updateCourtAndBounces(
                              {
                                bounces: (report.bounces || []).filter((b) => b.id !== id),
                              },
                              false
                            )
                          }
                        />
                      )}
                    </div>
                  </div>
                )}
              </>
            )}

            {view === 'session' && selected && (
              <>
                <div className="page-heading">
                  <div>
                    <p className="eyebrow">
                      {new Date(selected.createdAt).toLocaleDateString()} · SAVED SESSION
                    </p>
                    <h1>{selected.title}</h1>
                    <p>Review your cue, finish your drill, then upload a retest to compare.</p>
                  </div>
                  <div className="button-row" style={{ margin: 0 }}>
                    <button onClick={() => startRetestFrom(selected)}>
                      Upload Retest Clip
                    </button>
                    <button
                      className="secondary"
                      onClick={() =>
                        download(
                          'smartcourt-session.csv',
                          'time_s,estimated_3d_elbow_angle_deg,wrist_speed,inference_ms\n' +
                            selected.report.rows
                              .map((r) => `${r.time},${r.angle ?? ''},${r.wristSpeed ?? 0},${r.inferenceMs}`)
                              .join('\n')
                        )
                      }
                    >
                      Export CSV
                    </button>
                    <button
                      className="secondary"
                      onClick={() =>
                        download(
                          'smartcourt-report.json',
                          JSON.stringify(selected, null, 2),
                          'application/json'
                        )
                      }
                    >
                      Export JSON
                    </button>
                  </div>
                </div>

                {baselineForSelected && (
                  <SynchronizedRetestCard
                    baseline={baselineForSelected}
                    retest={selected}
                  />
                )}

                <div className={`review-workspace ${selected.hasVideo ? 'split-desktop' : ''}`}>
                  {selected.hasVideo && !baselineForSelected && (
                    <div className="review-video-pane product-card">
                      <VideoReviewDeck
                        videoRef={savedVideo}
                        canvasRef={savedCanvas}
                        videoUrl={`/api/service/sessions/${selected.id}/video`}
                        busy={busy}
                        hand={selected.report.side}
                        duration={savedDuration || selected.report.duration}
                        currentTime={savedTime}
                        onTimeUpdate={setSavedTime}
                        onLoadedData={() => {
                          if (savedVideo.current) {
                            setSavedDuration(savedVideo.current.duration || selected.report.duration);
                          }
                        }}
                        overlayFrames={selected.report.overlayFrames}
                        playerRoi={selected.report.playerRoi}
                        courtCalibration={selected.report.courtCalibration}
                        pendingCorners={pendingCorners}
                        bounces={selected.report.bounces}
                        events={selected.report.events}
                        clickMode={clickMode}
                        onChangeClickMode={(m) => {
                          setPendingCorners([]);
                          setClickMode(m);
                        }}
                        onCanvasClickPoint={(nx, ny) =>
                          handleCanvasClickPoint(nx, ny, true, savedTime)
                        }
                        onCaptureReferenceFrame={(url) => {
                          setNotice('Updated Camera Reference Frame.');
                          void updateCourtAndBounces({ referenceFrameDataUrl: url }, true);
                        }}
                      />
                    </div>
                  )}

                  {selected.report.events && (
                    <div className="review-timeline-pane">
                      <ShotTimelinePanel
                        duration={savedDuration || selected.report.duration}
                        currentTime={savedTime}
                        events={selected.report.events}
                        rallies={selected.report.rallies || []}
                        selectedEventId={selectedEventId}
                        onSeek={(t) => jumpVideoTo(t, true)}
                        onSelectEvent={(ev) => setSelectedEventId(ev.id)}
                        onUpdateEvents={(evts, rals) =>
                          void updateEventsAndRallies(evts, rals, true)
                        }
                      />
                    </div>
                  )}

                  <div className="review-report-pane">
                    {renderCoachingReport(selected.report, true, {
                      completed: selected.completed,
                      onToggle: toggleTask,
                    })}

                    {(selected.hasVideo || (selected.report.bounces?.length || 0) > 0) && (
                      <CourtBounceMap
                        courtCalibration={selected.report.courtCalibration || null}
                        pendingCorners={pendingCorners}
                        bounces={selected.report.bounces || []}
                        clickMode={clickMode}
                        onStartCalibrate={() => {
                          setPendingCorners([]);
                          setClickMode(
                            clickMode === 'calibrate_court' ? 'none' : 'calibrate_court'
                          );
                        }}
                        onClearCalibration={() =>
                          void updateCourtAndBounces(
                            { courtCalibration: null, bounces: [] },
                            true
                          )
                        }
                        onStartMarkBounce={() =>
                          setClickMode(clickMode === 'mark_bounce' ? 'none' : 'mark_bounce')
                        }
                        onSeekToBounce={(t) => jumpVideoTo(t, true)}
                        onRemoveBounce={(id) =>
                          void updateCourtAndBounces(
                            {
                              bounces: (selected.report.bounces || []).filter(
                                (b) => b.id !== id
                              ),
                            },
                            true
                          )
                        }
                      />
                    )}
                  </div>
                </div>

                <div className="product-card">
                  <p className="eyebrow">Drill Outcome Check</p>
                  <h3>Did this drill help your next practice?</h3>
                  <div className="helped-row">
                    {[
                      ['yes', 'Yes, felt cleaner'],
                      ['somewhat', 'Somewhat'],
                      ['no', 'Not yet'],
                    ].map(([val, label]) => (
                      <button
                        type="button"
                        key={val}
                        className={`secondary ${
                          selected.report.drillHelped === val ? 'active' : ''
                        }`}
                        disabled={busy}
                        onClick={() => submitDrillHelped(val as any)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <label htmlFor="helped-note">Optional note (what felt easier or still tricky?)</label>
                  <div className="button-row" style={{ marginTop: 6, marginBottom: 0 }}>
                    <input
                      id="helped-note"
                      maxLength={500}
                      value={helpedNote}
                      onChange={(e) => setHelpedNote(e.target.value)}
                      onBlur={() => {
                        void saveHelpedNote();
                      }}
                      placeholder="Contact felt cleaner on crosscourt feeds"
                      style={{ flex: '1 1 240px', marginBottom: 0 }}
                    />
                    {selected.report.drillHelped && (
                      <button
                        type="button"
                        className="secondary"
                        disabled={busy}
                        onClick={() => void saveHelpedNote()}
                      >
                        Save Note
                      </button>
                    )}
                  </div>
                </div>

                <div className="delete-zone">
                  {confirmDelete ? (
                    <>
                      <p>Delete this session, its measurements, checklist, and any saved original video?</p>
                      <button disabled={busy} onClick={removeSession}>
                        Delete Permanently
                      </button>
                      <button className="secondary" onClick={() => setConfirmDelete(false)}>
                        Keep Session
                      </button>
                    </>
                  ) : (
                    <button className="text-button" onClick={() => setConfirmDelete(true)}>
                      Delete This Session
                    </button>
                  )}
                </div>
              </>
            )}

            {view === 'feedback' && (
              <>
                <div className="page-heading">
                  <div>
                    <p className="eyebrow">Help build a better court</p>
                    <h1>How did it go?</h1>
                    <p>Tell us what worked, what felt confusing, or what stopped you from using SmartCourt.</p>
                  </div>
                </div>
                <form
                  className="product-card form-card"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setBusy(true);
                    setError('');
                    try {
                      await api('feedback', 'POST', { rating, message: feedback });
                      setFeedback('');
                      setNotice('Your feedback was saved privately. Thank you.');
                    } catch (e: any) {
                      setError(e.message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <label htmlFor="rating">Overall experience</label>
                  <select
                    id="rating"
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} / 5{n === 1 ? ' · Frustrating' : n === 5 ? ' · Very useful' : ''}
                      </option>
                    ))}
                  </select>
                  <label htmlFor="feedback">Your experience</label>
                  <textarea
                    id="feedback"
                    required
                    maxLength={2000}
                    rows={6}
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="What were you trying to do, and what happened?"
                  />
                  <p className="subtle">
                    Do not include personal contact information. Feedback is saved to the service and is not
                    published as a testimonial.
                  </p>
                  <button disabled={busy}>Send Feedback</button>
                </form>
                <p>
                  <a href="/research/index.html">Answer the coaching-access questionnaire</a>
                </p>
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
