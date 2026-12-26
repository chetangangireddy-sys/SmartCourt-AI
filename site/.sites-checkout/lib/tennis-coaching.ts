import type { AnalyzedReport, PhaseWindows, ShotEvent } from './pose-pipeline';
import type { ClassificationResult, PoseKinematics } from './stroke-classifier';

export type PracticeSetup = 'solo' | 'partner' | 'group';
export type DrillDurationMinutes = 10 | 15 | 25;

export interface PracticeStep {
  title: string;
  detail: string;
  minutes: number;
  tag: string;
}

export interface DrillPlan {
  setup: PracticeSetup;
  strokeLabel: string;
  drillTitle: string;
  focusCue: string;
  targetSummary: string;
  whatToFilmNext: string;
  totalMinutes: number;
  steps: PracticeStep[];
  sourceNote: string;
}

export interface StructuredObservation {
  timestamp: number;
  label: string;
  detail: string;
  metric_name: string;
  metric_value: number | null;
  unit: string;
}

export interface StructuredCue {
  id: string;
  title: string;
  cue: string;
  hypothesis: string;
  evidence_needed: string;
  withhold_when: string;
}

export interface RetestMetric {
  key: string;
  label: string;
  value: number | null;
  unit: string;
  target_direction: 'increase' | 'maintain' | 'range';
}

export interface MechanicsRubric {
  score: number; // 0..100 per DECA Pitch Deck Slide 19 S = 20 * sum(r_k)
  categories: Array<{ name: string; score: number }>; // each 0..20
}

export interface StructuredCoachingReport {
  stroke: string | null;
  confirmed_stroke: string;
  phase_windows: PhaseWindows;
  observations: StructuredObservation[];
  evidence_timestamps: Array<{ label: string; time: number }>;
  quality_flags: string[];
  suggested_cue: StructuredCue;
  drill: DrillPlan;
  retest_metric: RetestMetric;
  rubric?: MechanicsRubric | null;
  model_version: 'smartcourt-v3-pose';
}

export interface RetestComparison {
  comparable: boolean;
  reasons: string[];
  metricLabel: string;
  baselineValue: string;
  retestValue: string;
  deltaText: string;
  summary: string;
  sideMetrics: Array<{
    label: string;
    baseline: string;
    retest: string;
  }>;
}

export interface StrokeExplanation {
  strokeLabel: string;
  familyLabel: string;
  headline: string;
  observations: string[];
  mechanicsSummary: string;
  limitsNote: string;
}

const STROKE_NAMES: Record<string, string> = {
  backhand: 'One-Handed Backhand',
  backhand2hands: 'Two-Handed Backhand',
  backhand_slice: 'Backhand Slice',
  backhand_volley: 'Backhand Volley',
  flat_service: 'Flat Serve',
  forehand_flat: 'Flat Forehand',
  forehand_openstands: 'Open-Stance Forehand',
  forehand_slice: 'Forehand Slice',
  forehand_volley: 'Forehand Volley',
  kick_service: 'Kick Serve',
  slice_service: 'Slice Serve',
  smash: 'Overhead Smash',
};

const STROKE_FAMILIES: Record<string, string> = {
  backhand: 'Backhand Groundstroke',
  backhand2hands: 'Backhand Groundstroke',
  backhand_slice: 'Backhand Slice',
  backhand_volley: 'Net Volley',
  flat_service: 'Serve',
  forehand_flat: 'Forehand Groundstroke',
  forehand_openstands: 'Forehand Groundstroke',
  forehand_slice: 'Forehand Slice',
  forehand_volley: 'Net Volley',
  kick_service: 'Serve',
  slice_service: 'Serve',
  smash: 'Overhead',
};

export function prettyStroke(id: string | null | undefined): string {
  if (!id) return 'Withheld';
  return STROKE_NAMES[id] ?? id.replaceAll('_', ' ');
}

export function strokeFamily(id: string | null | undefined): string {
  if (!id) return 'Unclassified';
  return STROKE_FAMILIES[id] ?? 'Stroke';
}

export function qualityFlagMessage(flag: string): string {
  switch (flag) {
    case 'low_pose_coverage':
      return 'Fewer than half of sampled frames showed a full body pose. Step the phone back 4–5 feet so head, shoulders, hips, and ankles stay in view.';
    case 'arm_visibility_partial':
      return 'Your hitting arm dropped below visibility threshold in several frames. Film from a clear 45°–90° side angle without fence posts blocking your arm.';
    case 'tracking_continuity_gap':
      return 'Tracking dropped for 4+ consecutive frames. Keep one player centered in steady lighting and avoid someone walking past the lens.';
    case 'edge_framing_clipped':
      return 'Part of your body reached the edge of the frame. Leave extra court margin around your swing and finish.';
    case 'handedness_mismatch':
      return 'Wrist excursion was higher on your opposite arm than your profile setting—check if the camera mirrored your clip or if both arms swung together.';
    case 'close_stroke_margin':
      return 'Top two stroke candidates scored closely; confirm the stroke label before saving your drill.';
    case 'trim_window_wide':
      return 'Trim window is longer than 8 seconds. Tighter single-stroke trimming (1–4 seconds) gives cleaner phase timing.';
    default:
      return flag.replaceAll('_', ' ');
  }
}

interface StrokeDrillSpec {
  title: string;
  cue: string;
  solo: { title: string; detail: string; target: string };
  partner: { title: string; detail: string; target: string };
  group: { title: string; detail: string; target: string };
}

const DRILL_LIBRARY: Record<string, StrokeDrillSpec> = {
  forehand_flat: {
    title: 'Clean Contact & Balanced Finish',
    cue: 'Turn shoulders early, contact out in front of the lead hip, and catch the racket smoothly across your shoulder.',
    solo: {
      title: 'Shadow-to-Wall Rhythm Forehands',
      detail:
        'Start with 8 slow shadow swings checking early shoulder turn, then hit 2 sets of 10 controlled forehands against a practice wall (or drop-feed over the net) aiming above a 3-foot line.',
      target: '16 of 20 shots clear the target zone with balanced finish',
    },
    partner: {
      title: 'Cooperative Crosscourt Depth Rally',
      detail:
        'Rally cooperatively crosscourt from the baseline. Aim deep past the service line and call "turn" as the ball bounces on your partner’s side to keep preparation early.',
      target: '2 sets of 10 consecutive rallies past the service line',
    },
    group: {
      title: '3-Player Feed, Hit & Target Rotation',
      detail:
        'Player A hand-feeds or racket-feeds waist-high balls, Player B hits 8 controlled flat forehands to a cone zone past the service line, and Player C tracks target hits. Rotate every 8 balls.',
      target: 'Each player completes 3 rounds of 8 balls',
    },
  },
  forehand_openstands: {
    title: 'Load Outside Hip & Recover Fast',
    cue: 'Sink into the outside knee, uncoil the hips and shoulders together, and push off immediately back toward the center mark.',
    solo: {
      title: 'Outside-Leg Load + Split-Step Shadow & Drop-Hit',
      detail:
        'Mark a sideline cone 3 steps wide. Shuffle out, load the outside leg, execute an open-stance forehand (shadow or self-drop), and shuffle back to center before your next split-step.',
      target: '3 sets of 8 wide recoveries with stable knee bend',
    },
    partner: {
      title: 'Wide-Ball Recovery Exchange',
      detail:
        'Partner feeds or rallies moderately wide to your forehand corner. Hit an open-stance forehand back through the middle or crosscourt, then recover to the center hash before the next ball.',
      target: '3 sets of 8 wide balls with on-time center recovery',
    },
    group: {
      title: 'Wide-Corner Shuffle Rotation',
      detail:
        'Feeder sends alternating middle and wide forehands; hitter uses neutral stance in the middle and open stance on the wide ball while the third player calls "recover!" and counts deep returns.',
      target: 'Rotate every 8 balls for 3 full team cycles',
    },
  },
  forehand_slice: {
    title: 'High-to-Low Control & Low Bounce',
    cue: 'Keep the wrist firm, brush smoothly under the ball from shoulder height down to waist height, and hold your balance.',
    solo: {
      title: 'Wall / Drop-Feed Low Target Forehand Slice',
      detail:
        'Drop-feed or wall-rally soft forehand slices, keeping your off-hand balanced and finishing with the racket face slightly open and forward.',
      target: '2 sets of 10 low-skidding slices landing past the service line',
    },
    partner: {
      title: 'Deep Defensive Slice & Reset',
      detail:
        'Partner hits medium pace to your forehand; respond with a controlled slice aimed deep down the middle to buy recovery time, then reset to neutral.',
      target: '12 deep middle slices out of 16 feeds',
    },
    group: {
      title: 'Stretch-and-Reset Slice Relay',
      detail:
        'Feeder pushes the hitter slightly wide; hitter floats a deep slice to buy time while the observer scores depth beyond the service line. Rotate after 8 balls.',
      target: '3 rounds of 8 defensive slices per player',
    },
  },
  backhand: {
    title: 'Shoulder Coil & Forward Extension',
    cue: 'Coil the hitting shoulder behind the ball, keep your non-dominant hand on the throat until forward swing, and finish tall.',
    solo: {
      title: 'Pause-and-Extend One-Hander',
      detail:
        'Rehearse 8 shadow swings pausing at the unit turn so your chest faces the side fence, then hit 12 self-drop one-handed backhands extending forward toward a target cone.',
      target: '2 sets of 10 clean front-hip contacts',
    },
    partner: {
      title: 'Backhand-to-Backhand Groove',
      detail:
        'Rally cooperatively from the ad-court/backhand corner. Partner watches your non-dominant arm counterbalance behind you at the finish to prevent over-rotation.',
      target: '2 sets of 10 steady rallies without rushing the finish',
    },
    group: {
      title: 'One-Hander Rhythm & Cue Rotation',
      detail:
        'Feeder tosses waist-high balls to the backhand hip; observer checks early shoulder turn before bounce; hitter aims crosscourt. Swap roles every 8 swings.',
      target: '3 cycles of 8 clean extensions per player',
    },
  },
  backhand2hands: {
    title: 'Two-Hand Unit Turn & Smooth Uncoil',
    cue: 'Keep both hands relaxed on the grip, turn both shoulders early, and let your non-dominant hand drive cleanly through contact.',
    solo: {
      title: 'Left-Hand-Lead Wall / Drop-Hit Drill',
      detail:
        'Hit 8 shadow swings focusing on both hands moving together as a single unit, followed by 16 drop-hits (or wall hits) keeping your elbows comfortably spaced away from your ribs.',
      target: '14 of 16 swings with connected two-hand follow-through',
    },
    partner: {
      title: 'Crosscourt Two-Hand Consistency Ladder',
      detail:
        'Cooperative backhand crosscourt rally with your partner. Start aiming for 6 in a row, then 8, then 10—focusing on compact preparation before the ball bounces.',
      target: 'Climb from 6 to 10 consecutive deep backhands',
    },
    group: {
      title: '8-Ball Backhand Target Loop',
      detail:
        'Feeder delivers steady balls to the backhand wing; hitter aims deep past the service line; observer checks early two-hand turn and calls "ready." Rotate every 8 balls.',
      target: '3 rotations of 8 backhands per player',
    },
  },
  backhand_slice: {
    title: 'Stay Sideways & Glide Through Contact',
    cue: 'Start high at the shoulder, keep your chest sideways through contact, and spread your arms apart cleanly on the finish.',
    solo: {
      title: 'Sideways-Hold Slice Wall / Drop Drill',
      detail:
        'Drop balls softly onto your backhand side and carve smoothly forward-and-down, holding your sideways finish for one full second to stop yourself from pulling off early.',
      target: '2 sets of 10 balanced, low-trajectory slices',
    },
    partner: {
      title: 'Slice Approach & Neutralize Rally',
      detail:
        'Partner feeds medium groundstrokes; hit 4 deep neutral slices, then step in on a shorter ball with a low approach slice toward the backhand corner.',
      target: '3 sets of 6 slices keeping the ball low over the net',
    },
    group: {
      title: 'Deep Slice & Approach Rotation',
      detail:
        'Feeder alternates 1 deep ball and 1 short ball; hitter neutralizes the deep ball with slice and attacks the short ball while the third player marks court depth.',
      target: 'Rotate every 8 balls across 3 rounds',
    },
  },
  forehand_volley: {
    title: 'Short Backswing & Forward Step',
    cue: 'Keep the racket head visible in front of your shoulder, step with the opposite foot, and punch cleanly without swinging back.',
    solo: {
      title: 'Close-Range Wall Volley Reflexes',
      detail:
        'Stand 6–8 feet from a practice wall (or do shadow split-step volleys). Tap gentle, continuous forehand volleys keeping your elbow in front of your torso.',
      target: '3 sets of 12 compact wall volleys or shadow punches',
    },
    partner: {
      title: 'Volley-to-Volley Cooperative Touch',
      detail:
        'Both players stand near the service line and volley softly back and forth. Keep the racket head up and recover to ready position after every contact.',
      target: '2 sets of 15 controlled volleys without dropping the racket head',
    },
    group: {
      title: 'Split-Step Volley Box',
      detail:
        'Feeder hits firm groundstrokes from the baseline; net player executes 8 forehand volleys angled into the open court while observer cues the split-step timing.',
      target: 'Each player takes 3 rounds of 8 volleys',
    },
  },
  backhand_volley: {
    title: 'Lead with the Edge & Punch Front',
    cue: 'Keep both hands on the throat until the split-step, turn slightly sideways, and punch forward in front of your lead hip.',
    solo: {
      title: 'Wall-Hold Backhand Volley Control',
      detail:
        'Stand 6–8 feet from a wall and keep 10–12 backhand volleys alive with zero backswing—focus on pushing through the ball with a steady wrist.',
      target: '3 sets of 10 compact backhand volleys',
    },
    partner: {
      title: 'Service-Line Backhand Volley Exchange',
      detail:
        'Partner gently feeds to your backhand side while you stand inside the service box. Punch deep toward the baseline and freeze your finish for half a second.',
      target: '2 sets of 10 deep backhand volleys',
    },
    group: {
      title: 'Net-Pressure Backhand Rotation',
      detail:
        'Baseline feeder sends medium balls to the net player’s backhand wing; observer checks that the racket never passes behind the body before contact. Rotate every 8 balls.',
      target: '3 rounds of 8 clean front-of-body contacts',
    },
  },
  flat_service: {
    title: 'Trophy Pause & Upward Reach',
    cue: 'Keep the toss in front of your hitting shoulder, reach a balanced trophy position, and drive upward into full extension.',
    solo: {
      title: 'Toss-Consistency + Target-Cone Serves',
      detail:
        'Place two target cones in the deuce and ad boxes (one wide, one T). Hit 8 shadow/towel motions checking trophy balance, then serve 16 balls tracking first-serve percentage.',
      target: 'Hit 10 of 16 serves cleanly into your target half',
    },
    partner: {
      title: 'Serve + First-Ball Recovery Pattern',
      detail:
        'Serve 8 balls per box while your partner returns cooperatively down the middle so you immediately practice your post-serve split-step and recovery.',
      target: '2 rounds of 8 serves per side with split-step on return',
    },
    group: {
      title: 'Server, Returner & Target Tracker',
      detail:
        'Server hits 8 serves to a chosen target (T or wide), returner practices clean block returns, and third player tracks target hits and balance on landing. Rotate every 8 serves.',
      target: '3 rotations of 8 serves per player',
    },
  },
  kick_service: {
    title: 'Brush Upward & Stay Sideways Longer',
    cue: 'Toss slightly back over your head/non-hitting shoulder, stay coiled sideways a beat longer, and accelerate upward through the ball.',
    solo: {
      title: 'Knee-Drive & Upward-Brush Second Serves',
      detail:
        'Set a cone 2 feet inside the baseline for net clearance. Serve 2 sets of 8 second-serve motions focusing on brushing upward rather than slapping flat.',
      target: '12 of 16 serves clear the net with high arc into the box',
    },
    partner: {
      title: 'Second-Serve Margin Challenge',
      detail:
        'Serve only kick/topspin second serves while your partner calls out bounce height ("high" vs "flat") and returns neutrally so you build second-serve trust.',
      target: 'Land 10 of 12 second serves safely without double-faulting',
    },
    group: {
      title: 'High-Clearance Second-Serve Rotation',
      detail:
        'Server hits 8 second serves aiming 3+ feet above the net; returner tries to stay behind the baseline; third player counts safe box landings. Rotate every 8 serves.',
      target: 'Each player runs 3 sets of 8 second serves',
    },
  },
  slice_service: {
    title: 'Carve the Outside Edge to Target',
    cue: 'Toss slightly to your hitting-side diagonal and sweep around the outer edge of the ball toward the sideline.',
    solo: {
      title: 'Wide-Box Slice Target Practice',
      detail:
        'Place a cone near the sideline junction of the service box. Practice 16 slice serves focusing on smooth rhythm and landing balanced inside the baseline.',
      target: '10 of 16 slice serves pull toward the sideline target',
    },
    partner: {
      title: 'Stretch-Wide Serve & Follow-Up',
      detail:
        'Serve wide slice serves to pull your partner off the court, then prepare for an open-court next ball on the cooperative return.',
      target: '2 sets of 8 wide serves + first-ball recovery',
    },
    group: {
      title: 'Target-Zone Serve Rotation',
      detail:
        'Server aims slice serves to the wide cone; returner blocks crosscourt; tracker scores wide-zone accuracy. Switch every 8 serves.',
      target: '3 rotations of 8 serves per player',
    },
  },
  smash: {
    title: 'Early Side-Shuffle & High Contact',
    cue: 'Turn sideways immediately, point up with your non-hitting hand to track the ball, and swing smoothly up and through in front.',
    solo: {
      title: 'High-Toss Overhead Rhythm',
      detail:
        'Toss a ball high above your lead shoulder, turn sideways with your tracking hand up, shuffle beneath it, and hit controlled overheads deep into the court.',
      target: '2 sets of 8 balanced overheads without falling backward',
    },
    partner: {
      title: 'Lob-and-Smash Footwork',
      detail:
        'Stand near the service line; partner sends medium-high lobs. Side-shuffle back behind the ball, stay balanced, and place your overhead cleanly into the open half.',
      target: '2 sets of 8 clean contacts in front of the hitting shoulder',
    },
    group: {
      title: 'Lob, Smash & Reset Rotation',
      detail:
        'Feeder tosses or hits lobs from the baseline; smasher closes from the service line and finishes into target zones while the third player collects and tracks balance.',
      target: 'Rotate every 6 overheads for 3 cycles',
    },
  },
};

export function buildDrillPlan(
  strokeId: string,
  setup: PracticeSetup,
  goal: string,
  coverage: number,
  customCue?: string,
  drillMinutes: DrillDurationMinutes = 15
): DrillPlan {
  const spec = DRILL_LIBRARY[strokeId] ?? DRILL_LIBRARY.forehand_flat;
  const strokeLabel = prettyStroke(strokeId);
  const chosen = spec[setup];
  const activeCue = customCue || spec.cue;

  const prepMin = drillMinutes === 10 ? 2 : drillMinutes === 25 ? 4 : 3;
  const retestMin = drillMinutes === 10 ? 2 : drillMinutes === 25 ? 4 : 3;
  const coreMin = drillMinutes - prepMin - retestMin;
  const timeNuance =
    drillMinutes === 10
      ? ' Quick 10-minute focus: run 2 crisp sets of 6 reps with 20s breather.'
      : drillMinutes === 25
        ? ' Extended 25-minute block: complete 4 sets, then add 4 minutes of alternating crosscourt/down-the-line finishes.'
        : '';

  const goalNuance =
    goal === 'Movement'
      ? ' Add a crisp split-step and recovery shuffle after every repetition.'
      : goal === 'Serve practice'
        ? ' Track your clean target landings out of 8 or 10 repetitions.'
        : goal === 'All-round development'
          ? ' Pair each rep with a clean recovery step to stay ready for the next ball.'
          : ' Prioritize repeatability and relaxed tempo over maximum swing speed.';

  const whatToFilmNext =
    'Film 1 short 2–5s clip matching the saved Camera Reference Frame angle after completing this drill so SmartCourt can compare your before-and-after swings side by side.';

  const step1: PracticeStep =
    coverage < 0.9
      ? {
          title: 'Adjust camera framing & prime your cue',
          detail: `This clip had ${Math.round(coverage * 100)}% full-arm visibility. Step the phone back 3–4 feet so your whole body stays inside the frame, then rehearse 6 slow shadow swings focusing on: ${activeCue}`,
          minutes: prepMin,
          tag: 'Setup + Cue',
        }
      : {
          title: `Prime the ${strokeLabel} cue`,
          detail: `Warm up gently and rehearse 6–8 slow shadow swings focusing on one cue: ${activeCue}`,
          minutes: prepMin,
          tag: 'Warm-up Cue',
        };

  const step2: PracticeStep = {
    title: chosen.title,
    detail: `${chosen.detail}${goalNuance}${timeNuance} Target: ${chosen.target}.`,
    minutes: coreMin,
    tag: `${setup.toUpperCase()} · ${drillMinutes}M`,
  };

  const step3: PracticeStep = {
    title: 'Record your retest clip & check progress',
    detail: whatToFilmNext,
    minutes: retestMin,
    tag: 'Retest',
  };

  return {
    setup,
    strokeLabel,
    drillTitle: chosen.title,
    focusCue: activeCue,
    targetSummary: chosen.target,
    whatToFilmNext,
    totalMinutes: drillMinutes,
    steps: [step1, step2, step3],
    sourceNote:
      'Coach-reviewed rule-based cue and drill matched to observable pose features and your practice setup. Not a medical or guaranteed match-outcome diagnosis.',
  };
}

function selectForehandCue(k: PoseKinematics): {
  cue: StructuredCue;
  retest: RetestMetric;
} {
  const peakElb = k.dominantElbowPeak !== null ? Math.round(k.dominantElbowPeak) : null;
  const shTurn = Math.round(k.shoulderTurnDeg);
  const kneeMin = k.kneeFlexMin !== null ? Math.round(k.kneeFlexMin) : null;

  if (peakElb !== null && peakElb < 115) {
    return {
      cue: {
        id: 'fh-spacing-extension',
        title: 'Create hitting-zone spacing out in front',
        cue: 'Contact the ball slightly farther in front of your lead hip with relaxed arm extension rather than letting your elbow jam into your ribs.',
        hypothesis: `Your estimated dominant elbow measured ~${peakElb}° near peak wrist speed; creating more spacing out in front often lets the racket release more freely.`,
        evidence_needed: 'Full hitting arm visible through preparation and peak wrist speed.',
        withhold_when: 'Arm visibility drops below 50% or camera is directly behind an opaque fence.',
      },
      retest: {
        key: 'elbow_at_peak',
        label: 'Estimated elbow angle near contact window',
        value: peakElb,
        unit: '°',
        target_direction: 'increase',
      },
    };
  }

  if (shTurn < 65) {
    return {
      cue: {
        id: 'fh-unit-turn',
        title: 'Complete your shoulder unit turn earlier',
        cue: 'Turn both shoulders together toward the side fence before the ball bounces so your torso drives the forward swing.',
        hypothesis: `Estimated shoulder-line rotation spanned ~${shTurn}° across this window; an earlier unit turn typically gives you more time and steadier contact.`,
        evidence_needed: 'Both shoulders visible across preparation and forward swing.',
        withhold_when: 'Shoulder landmarks are occluded or clip starts mid-swing.',
      },
      retest: {
        key: 'shoulder_turn',
        label: 'Estimated shoulder-line rotation',
        value: shTurn,
        unit: '°',
        target_direction: 'increase',
      },
    };
  }

  if (kneeMin !== null && kneeMin > 158) {
    return {
      cue: {
        id: 'fh-knee-load',
        title: 'Load into your knees before swinging forward',
        cue: 'Soften and bend your knees as you set up so you push up from the court instead of swinging tall.',
        hypothesis: `Minimum estimated knee angle stayed relatively straight (~${kneeMin}°); lowering your base helps absorb pace and stabilize your finish.`,
        evidence_needed: 'Hips, knees, and ankles visible in frame.',
        withhold_when: 'Lower body is cropped out of the camera frame.',
      },
      retest: {
        key: 'knee_flex_min',
        label: 'Minimum estimated knee angle (lower = deeper bend)',
        value: kneeMin,
        unit: '°',
        target_direction: 'range',
      },
    };
  }

  return {
    cue: {
      id: 'fh-repeatable-rhythm',
      title: 'Keep smooth contact spacing & balanced finish',
      cue: 'Maintain the same front-of-hip contact spacing and hold a balanced finish for half a beat before recovering.',
      hypothesis: `Your clip showed solid shoulder coil (~${shTurn}°) and ${peakElb !== null ? `~${peakElb}° elbow angle` : 'steady arm timing'} near peak speed—focus on repeating that rhythm under rally pace.`,
      evidence_needed: 'Complete swing from unit turn through follow-through.',
      withhold_when: 'Pose coverage falls below 50%.',
    },
    retest: {
      key: 'elbow_at_peak',
      label: 'Estimated elbow angle near contact window',
      value: peakElb,
      unit: '°',
      target_direction: 'maintain',
    },
  };
}

export function buildStructuredCoachingReport(
  strokeId: string,
  classification: ClassificationResult,
  phaseWindows: PhaseWindows,
  qualityFlags: string[],
  setup: PracticeSetup,
  goal: string,
  drillMinutes: DrillDurationMinutes = 15
): StructuredCoachingReport {
  const k = classification.kinematics;
  const isForehand = strokeId.startsWith('forehand_');
  const peakTime = phaseWindows.contact_window[0] + (phaseWindows.contact_window[1] - phaseWindows.contact_window[0]) / 2;
  const prepTime = phaseWindows.preparation[0] + (phaseWindows.preparation[1] - phaseWindows.preparation[0]) * 0.5;
  const finTime = phaseWindows.follow_through[0] + (phaseWindows.follow_through[1] - phaseWindows.follow_through[0]) * 0.6;

  const observations: StructuredObservation[] = [
    {
      timestamp: Number(peakTime.toFixed(2)),
      label: 'Contact window (peak wrist speed)',
      detail:
        k.dominantElbowPeak !== null
          ? `At ~${peakTime.toFixed(2)}s, active ${k.dominantHand}-side wrist speed peaked with estimated elbow angle ~${Math.round(k.dominantElbowPeak)}° (full swing range ${k.dominantElbowRange ? `${Math.round(k.dominantElbowRange[0])}°–${Math.round(k.dominantElbowRange[1])}°` : '—'}).`
          : `Peak wrist motion occurred around ~${peakTime.toFixed(2)}s.`,
      metric_name: 'elbow_at_peak',
      metric_value: k.dominantElbowPeak !== null ? Math.round(k.dominantElbowPeak) : null,
      unit: '°',
    },
    {
      timestamp: Number(prepTime.toFixed(2)),
      label: 'Preparation & torso coil',
      detail: `Across preparation (~${prepTime.toFixed(2)}s) into the forward swing, estimated shoulder rotation spanned ~${Math.round(k.shoulderTurnDeg)}°${k.kneeFlexMin !== null ? ` with minimum knee angle ${Math.round(k.kneeFlexMin)}°` : ''}.`,
      metric_name: 'shoulder_turn',
      metric_value: Math.round(k.shoulderTurnDeg),
      unit: '°',
    },
    {
      timestamp: Number(finTime.toFixed(2)),
      label: 'Finish & wrist height',
      detail:
        k.peakWristAboveNose > 0.15
          ? `By ~${finTime.toFixed(2)}s, the active wrist rose above head height (typical of serves/overheads or high finishes).`
          : `By ~${finTime.toFixed(2)}s, the active wrist stayed near or slightly above shoulder height.`,
      metric_name: 'elbow_finish',
      metric_value: k.dominantElbowFinish !== null ? Math.round(k.dominantElbowFinish) : null,
      unit: '°',
    },
  ];

  const evidence_timestamps = [
    { label: 'Preparation', time: Number(prepTime.toFixed(2)) },
    { label: 'Contact window', time: Number(peakTime.toFixed(2)) },
    { label: 'Finish', time: Number(finTime.toFixed(2)) },
  ];

  let suggested_cue: StructuredCue;
  let retest_metric: RetestMetric;

  if (isForehand) {
    const picked = selectForehandCue(k);
    suggested_cue = picked.cue;
    retest_metric = picked.retest;
  } else {
    const spec = DRILL_LIBRARY[strokeId] ?? DRILL_LIBRARY.forehand_flat;
    const peakElb = k.dominantElbowPeak !== null ? Math.round(k.dominantElbowPeak) : null;
    suggested_cue = {
      id: `stroke-${strokeId}`,
      title: spec.title,
      cue: spec.cue,
      hypothesis: `Observed ${prettyStroke(strokeId)} movement with ~${Math.round(k.shoulderTurnDeg)}° shoulder turn${peakElb !== null ? ` and ~${peakElb}° elbow angle near peak wrist speed` : ''}; rehearsing this cue builds a repeatable contact window.`,
      evidence_needed: 'Full body visible across preparation, contact window, and finish.',
      withhold_when: 'Pose coverage falls below 50%.',
    };
    retest_metric = {
      key: 'shoulder_turn',
      label: 'Estimated shoulder-line rotation',
      value: Math.round(k.shoulderTurnDeg),
      unit: '°',
      target_direction: 'maintain',
    };
  }

  const drill = buildDrillPlan(
    strokeId,
    setup,
    goal,
    classification.coverage,
    suggested_cue.cue,
    drillMinutes
  );

  return {
    stroke: classification.prediction,
    confirmed_stroke: strokeId,
    phase_windows: phaseWindows,
    observations,
    evidence_timestamps,
    quality_flags: qualityFlags,
    suggested_cue,
    drill,
    retest_metric,
    rubric: computeMechanicsRubric(classification),
    model_version: 'smartcourt-v3-pose',
  };
}

export function computeMechanicsRubric(
  classification: ClassificationResult
): MechanicsRubric | null {
  if (classification.coverage < 0.5 || classification.status !== 'ok') return null;
  const k = classification.kinematics;
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  const torso = Math.round(20 * clamp01(k.shoulderTurnDeg / 75));
  const knee =
    k.kneeFlexMin !== null
      ? Math.round(20 * clamp01((168 - k.kneeFlexMin) / 40))
      : 10;
  const spacing =
    k.dominantElbowPeak !== null
      ? Math.round(20 * clamp01(1 - Math.abs(k.dominantElbowPeak - 135) / 65))
      : 10;
  const finish = Math.round(
    20 *
      clamp01(
        k.dominantElbowFinish !== null
          ? 0.5 + (k.dominantElbowFinish - 80) / 110
          : 0.65
      )
  );
  const visibility = Math.round(20 * clamp01(classification.coverage));
  const total = Math.max(0, Math.min(100, torso + knee + spacing + finish + visibility));
  return {
    score: total,
    categories: [
      { name: 'Torso Load', score: torso },
      { name: 'Knee Bend', score: knee },
      { name: 'Arm Spacing', score: spacing },
      { name: 'Follow-Through', score: finish },
      { name: 'Tracking Coverage', score: visibility },
    ],
  };
}

export function compareRetestSessions(
  baseline: AnalyzedReport,
  retest: AnalyzedReport
): RetestComparison {
  const bStroke = baseline.confirmedStroke || baseline.classification?.prediction || 'forehand_flat';
  const rStroke = retest.confirmedStroke || retest.classification?.prediction || 'forehand_flat';
  const reasons: string[] = [];

  if (strokeFamily(bStroke) !== strokeFamily(rStroke)) {
    reasons.push(
      `Stroke family changed (${prettyStroke(bStroke)} vs ${prettyStroke(rStroke)}). Confirm matching strokes to compare mechanics directly.`
    );
  }
  if (baseline.side !== retest.side) {
    reasons.push(`Hitting arm setting changed (${baseline.side} vs ${retest.side}).`);
  }
  if (baseline.coverage < 0.5 || retest.coverage < 0.5) {
    reasons.push('At least one clip had under 50% pose visibility.');
  }
  const durRatio =
    Math.max(baseline.duration, retest.duration) /
    Math.max(0.3, Math.min(baseline.duration, retest.duration));
  if (durRatio > 3.0) {
    reasons.push('Trim windows differ sharply in length; trim both clips tightly around one swing.');
  }

  const comparable = reasons.length === 0;
  const bKin = baseline.classification?.kinematics;
  const rKin = retest.classification?.kinematics;

  const metricKey =
    baseline.coaching?.retest_metric.key || retest.coaching?.retest_metric.key || 'elbow_at_peak';
  const metricLabel =
    baseline.coaching?.retest_metric.label || 'Estimated elbow angle near contact window';

  const getMetric = (rep: AnalyzedReport, key: string): number | null => {
    const kin = rep.classification?.kinematics;
    if (!kin) return null;
    if (key === 'shoulder_turn') return Math.round(kin.shoulderTurnDeg);
    if (key === 'knee_flex_min')
      return kin.kneeFlexMin !== null ? Math.round(kin.kneeFlexMin) : null;
    return kin.dominantElbowPeak !== null ? Math.round(kin.dominantElbowPeak) : null;
  };

  const bVal = getMetric(baseline, metricKey);
  const rVal = getMetric(retest, metricKey);
  const delta = bVal !== null && rVal !== null ? rVal - bVal : null;

  let deltaText = 'Not compared (setup mismatch)';
  let summary =
    'Camera setup or stroke category differs between clips. Re-film from the same side angle to compare the same metric directly.';

  if (comparable) {
    if (delta !== null) {
      deltaText = `${delta >= 0 ? '+' : ''}${delta}°`;
      summary = `Comparable ${prettyStroke(rStroke)} sessions (${Math.round(baseline.coverage * 100)}% vs ${Math.round(retest.coverage * 100)}% pose coverage). ${metricLabel} shifted by ${deltaText} (${bVal}° → ${rVal}°).`;
    } else {
      deltaText = 'Unavailable';
      summary = 'Both clips are comparable in setup, though key landmarks were missing at peak speed.';
    }
  }

  const sideMetrics = [
    {
      label: 'Confirmed stroke',
      baseline: prettyStroke(bStroke),
      retest: prettyStroke(rStroke),
    },
    {
      label: 'Pose coverage',
      baseline: `${Math.round(baseline.coverage * 100)}%`,
      retest: `${Math.round(retest.coverage * 100)}%`,
    },
    {
      label: 'Elbow near contact window',
      baseline:
        bKin?.dominantElbowPeak !== null && bKin?.dominantElbowPeak !== undefined
          ? `${Math.round(bKin.dominantElbowPeak)}°`
          : '—',
      retest:
        rKin?.dominantElbowPeak !== null && rKin?.dominantElbowPeak !== undefined
          ? `${Math.round(rKin.dominantElbowPeak)}°`
          : '—',
    },
    {
      label: 'Shoulder rotation',
      baseline: bKin ? `~${Math.round(bKin.shoulderTurnDeg)}°` : '—',
      retest: rKin ? `~${Math.round(rKin.shoulderTurnDeg)}°` : '—',
    },
    {
      label: 'Minimum knee angle',
      baseline:
        bKin?.kneeFlexMin !== null && bKin?.kneeFlexMin !== undefined
          ? `${Math.round(bKin.kneeFlexMin)}°`
          : '—',
      retest:
        rKin?.kneeFlexMin !== null && rKin?.kneeFlexMin !== undefined
          ? `${Math.round(rKin.kneeFlexMin)}°`
          : '—',
    },
  ];

  return {
    comparable,
    reasons,
    metricLabel,
    baselineValue: bVal !== null ? `${bVal}°` : '—',
    retestValue: rVal !== null ? `${rVal}°` : '—',
    deltaText,
    summary,
    sideMetrics,
  };
}

export function explainStroke(
  strokeId: string,
  classification: ClassificationResult,
  profileHand: string
): StrokeExplanation {
  const k = classification.kinematics;
  const strokeLabel = prettyStroke(strokeId);
  const familyLabel = strokeFamily(strokeId);

  const observations: string[] = [];
  if (k.dominantElbowRange) {
    const [minE, maxE] = k.dominantElbowRange;
    const prep = k.dominantElbowPrep !== null ? `${Math.round(k.dominantElbowPrep)}°` : '—';
    const peak = k.dominantElbowPeak !== null ? `${Math.round(k.dominantElbowPeak)}°` : '—';
    const fin = k.dominantElbowFinish !== null ? `${Math.round(k.dominantElbowFinish)}°` : '—';
    observations.push(
      `Active ${k.dominantHand}-side arm moved through an estimated ${Math.round(minE)}°–${Math.round(maxE)}° elbow range (prep ${prep} → peak-speed zone ${peak} → finish ${fin}).`
    );
  }
  observations.push(
    `Estimated shoulder-line rotation spanned ~${k.shoulderTurnDeg}° across the clip${
      k.kneeFlexMin !== null && k.kneeFlexMax !== null
        ? `, with minimum knee angle reaching ${Math.round(k.kneeFlexMin)}° (range ${Math.round(k.kneeFlexMin)}°–${Math.round(k.kneeFlexMax)}°).`
        : '.'
    }`
  );
  if (k.peakWristAboveNose > 0.15) {
    observations.push(
      'The active wrist climbed well above head level, consistent with an overhead contact zone (serve or smash).'
    );
  } else if (k.peakWristAboveShoulder > 0.05) {
    observations.push(
      'The active wrist rose above shoulder height during the swing/finish without a sustained overhead trophy peak.'
    );
  } else {
    observations.push(
      'The active wrist stayed at or below shoulder height, typical of compact volleys, slices, or waist-level groundstrokes.'
    );
  }
  if (k.minTwoHandDistance < 0.35) {
    observations.push(
      'Both wrists came close together during preparation/contact, a common pattern in two-handed backhands or two-handed unit turns.'
    );
  }
  if (k.dominantHand !== profileHand) {
    observations.push(
      `Note: your profile is set to ${profileHand}-handed, while wrist excursion was higher on the ${k.dominantHand} side.`
    );
  }

  const isOverridden = Boolean(classification.prediction && classification.prediction !== strokeId);
  let headline = `Matched ${strokeLabel} (${Math.round(classification.coverage * 100)}% pose coverage).`;
  if (isOverridden && classification.prediction) {
    headline = `Model predicted ${prettyStroke(
      classification.prediction
    )}; switched to ${strokeLabel} for your cues and drill.`;
  } else if (classification.confidenceBand === 'close' && classification.ranked.length > 1) {
    headline = `Close match between ${strokeLabel} and ${prettyStroke(
      classification.ranked[1].stroke
    )} — confirm which shot you hit below.`;
  } else if (classification.confidenceBand === 'moderate' && classification.ranked.length > 1) {
    headline = `Leaned toward ${strokeLabel}, with ${prettyStroke(
      classification.ranked[1].stroke
    )} as the closest alternative.`;
  }

  const mechanicsByStroke: Record<string, string> = {
    forehand_flat:
      'A flat forehand pairs an early unit turn with a level-to-slightly-upward swing path through contact and a relaxed across-the-shoulder finish.',
    forehand_openstands:
      'An open-stance forehand loads onto the outside hip and drives rotational power up through the torso without stepping forward into a closed stance.',
    forehand_slice:
      'A forehand slice keeps the hitting arm quieter with a high-to-low chopping path and shorter follow-through to absorb pace or stay low.',
    forehand_volley:
      'A forehand volley uses a compact punch in front of the body with minimal backswing and a stable elbow angle.',
    backhand:
      'A one-handed backhand relies on a full shoulder coil, a clean forward extension away from the body, and a high, balanced finish.',
    backhand2hands:
      'A two-handed backhand keeps both hands connected through the hitting zone, driving rotation from the hips and non-dominant arm.',
    backhand_slice:
      'A backhand slice starts with the shoulder turned and glides forward-and-down across the ball while the non-dominant arm counterbalances behind.',
    backhand_volley:
      'A backhand volley punches forward out in front of the lead hip with a short backswing and firm wrist.',
    flat_service:
      'A flat serve builds from a coiled trophy position into upward leg drive and full overhead extension at peak wrist speed.',
    kick_service:
      'A kick serve keeps the torso coiled slightly longer and brushes sharply up and across behind the head before pronating through the finish.',
    slice_service:
      'A slice serve curves around the outside edge of the contact zone with smooth lateral torso rotation and controlled follow-through.',
    smash:
      'An overhead smash tracks early with a compact trophy prep, eyes up, and an accelerating downward snap in front of the lead shoulder.',
  };

  return {
    strokeLabel,
    familyLabel,
    headline,
    observations,
    mechanicsSummary:
      mechanicsByStroke[strokeId] ??
      'Focus on balanced preparation, clean contact in front of the body, and a repeatable recovery step.',
    limitsNote:
      'Pose classification recognizes body movement patterns on trimmed single-stroke clips (72.5% accuracy on the 12-label THETIS benchmark). It cannot directly see the ball, spin, speed, court bounce depth, or grip—switch the confirmed stroke if needed.',
  };
}

export interface ForehandRepSummary {
  usableReps: ShotEvent[];
  observedPattern: string;
  coachExplanation: string;
}

export function buildForehandPatternSummary(
  events: ShotEvent[] | undefined,
  classification: ClassificationResult | undefined
): ForehandRepSummary {
  const usable = (events || []).filter(
    (e) => e.accepted && e.confirmedStroke.startsWith('forehand_')
  );
  if (!usable.length) {
    const sh = classification ? Math.round(classification.kinematics.shoulderTurnDeg) : 0;
    const elb =
      classification?.kinematics.dominantElbowPeak !== null &&
      classification?.kinematics.dominantElbowPeak !== undefined
        ? `${Math.round(classification.kinematics.dominantElbowPeak)}°`
        : '—';
    return {
      usableReps: [],
      observedPattern: `Single analyzed window showed ~${elb} contact elbow angle and ~${sh}° shoulder rotation.`,
      coachExplanation:
        'Coach-reviewed rule: prioritize one clear forehand cue before speeding up rally pace.',
    };
  }
  const elbows = usable.map((r) => r.elbowAtPeak).filter((v): v is number => v !== null);
  const turns = usable.map((r) => r.shoulderTurnDeg);
  const avgElbow = elbows.length ? Math.round(elbows.reduce((a, b) => a + b, 0) / elbows.length) : null;
  const avgTurn = turns.length ? Math.round(turns.reduce((a, b) => a + b, 0) / turns.length) : 0;

  let observedPattern = `Across ${usable.length} usable forehand ${usable.length === 1 ? 'rep' : 'reps'}, estimated shoulder rotation averaged ~${avgTurn}°`;
  if (avgElbow !== null) {
    observedPattern += ` and contact elbow angle averaged ~${avgElbow}°`;
  }
  observedPattern += '.';

  let coachExplanation =
    'Possible explanation: maintaining this repeatable turn and hitting-zone distance lets the racket accelerate smoothly in front of the lead hip.';
  if (avgElbow !== null && avgElbow < 115) {
    coachExplanation =
      'Possible explanation (coach-reviewed): an elbow under 115° at peak wrist speed often reflects hitting slightly tight/late near the ribs—making earlier contact out in front usually frees the swing.';
  } else if (avgTurn < 45) {
    coachExplanation =
      'Possible explanation (coach-reviewed): under 45° of measured torso coil often happens when arm-swinging starts before a full early shoulder unit turn.';
  }

  return {
    usableReps: usable,
    observedPattern,
    coachExplanation,
  };
}
