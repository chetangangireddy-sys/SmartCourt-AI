import OnCourtHeroPhone from './components/OnCourtHeroPhone';
import SampleReportWidget from './components/SampleReportWidget';

const DEMO_STATS = [
  { val: '12 Strokes', label: 'Forehands, backhands, serves & volleys' },
  { val: '72.5%', label: 'v3 pure-pose THETIS benchmark (261/360)' },
  { val: '3 Free Clips', label: 'With zero charge on low-pose failures' },
  { val: '10 / 15 / 25m', label: 'Drills adapted for Solo, Partner & Group' },
];

const SHOWCASE_PHONES = [
  {
    eyebrow: 'Analysis',
    pill: 'FOLLOW PLAYER + TIMELINE',
    metric: '78 / 100',
    metricLabel: 'Form index (5 categories)',
    title: 'Every stroke timed and broken down',
    desc: 'Tap the player to follow on court, inspect skeleton overlay in 0.25× slow motion, and review every auto or manual shot.',
    bullets: [
      '12 stroke classes + manual override',
      'Quality gate withdraws score if < 50% visible',
      'Clickable Prep → Contact → Finish timestamps',
    ],
  },
  {
    eyebrow: 'Practice',
    pill: 'NO COACH REQUIRED',
    metric: 'Solo · Partner · Group',
    metricLabel: 'Sized to 10, 15 or 25 min',
    title: 'One fix a session, not ten',
    desc: 'Connects the recurring pattern in your video to one clear cue and a drill built for wall work, a hitting partner, or team court.',
    bullets: [
      'Adapts to who can practice with you today',
      'Clear rep goals and next-film instructions',
      'Interactive 3-step session checklist',
    ],
  },
  {
    eyebrow: 'Retest & Trends',
    pill: 'BEFORE vs AFTER SYNC',
    metric: '+22° Shift',
    metricLabel: 'Same-angle baseline check',
    title: 'Prove the drill actually worked',
    desc: 'Save a Camera Reference Frame on day one, upload a matching angle next practice, and scrub both replays together.',
    bullets: [
      'Synchronized dual playback at 0.25× / 0.5×',
      'Automatic comparability check on camera & arm',
      'Log “Did this drill help?” outcomes over time',
    ],
  },
  {
    eyebrow: 'Court & Team',
    pill: 'STAGE 2 + COACHES',
    metric: '20 Players',
    metricLabel: 'High school season roster',
    title: 'From bounce maps to team rosters',
    desc: 'Calibrate four singles corners onto an interactive 2D court diagram and organize short rallies or shared team priorities.',
    bullets: [
      'Manual 4-corner planar homography map',
      'Split/merge rallies & export accepted shots',
      'Parent recap + $699/season high school model',
    ],
  },
];

const DIFFERENTIATORS = [
  {
    title: 'Solo, Partner & Group Drills',
    desc: 'Unlike apps that dump generic drills, every SmartCourt plan adapts immediately to wall practice, 1-on-1 feeds, or 3-player team rotations.',
  },
  {
    title: 'Time-Budgeted Workouts',
    desc: 'Switch any drill between 10, 15, or 25 minutes before stepping on court so homework fits between school and matches.',
  },
  {
    title: 'Zero-Waste Credit Guard',
    desc: 'If fence glare or framing blocks pose landmarks (<50% visibility), SmartCourt withholds fake scores and charges 0 trial credits.',
  },
  {
    title: 'Synchronized Before/After Sync',
    desc: 'Locks a Camera Reference Frame thumbnail on your baseline clip so your retest matches the angle for honest comparison.',
  },
  {
    title: 'Follow-Player Target Lock',
    desc: 'Tap directly on the player you want tracked when friends, coaches, or adjacent-court players share the frame.',
  },
  {
    title: 'Editable Shot & Rally Timeline',
    desc: 'Add missed strokes, fix labels, toggle auto vs. manual badges, and adjust rally boundaries without re-recording.',
  },
  {
    title: '12 Granular Shot Labels',
    desc: 'Separates flat vs. open-stance forehands, 1H vs. 2H backhands, kick/slice/flat serves, slices, volleys, and overheads.',
  },
  {
    title: 'Parent & School Channel Built-In',
    desc: 'Guardian approval workflow for ages 13–17 and clear $19.99/mo vs. $90–$125 private hourly lesson value.',
  },
];

const SAMPLE_REVIEWS = [
  {
    initials: 'MG',
    name: 'Marcus G. · Varsity Soph., Frisco ISD',
    role: 'Forehand & Serve Retest · Sample Preview Review',
    quote:
      'Seeing my elbow jammed at 104° on three rally forehands—and then watching the wall drill push it out to 131° in Saturday’s retest—beats guessing after practice.',
  },
  {
    initials: 'LP',
    name: 'Lydia P. · Tennis Parent, Prosper TX',
    role: 'Parent Payer View · Sample Preview Review',
    quote:
      'We cannot schedule $110 private lessons every week. Having my daughter spend $19.99/month to film after school, try three drills, and show me real progress makes total sense.',
  },
  {
    initials: 'CH',
    name: 'Coach Henderson · HS Team Coordinator',
    role: 'Group Practice Mode · Sample Preview Review',
    quote:
      'Most apps give players a score with nothing to run with two teammates. Switching one cue into a 15-minute 3-player rotation saves ten minutes of court setup.',
  },
];

export default function Home() {
  return (
    <>
      <header className="oc-nav">
        <div className="oc-wrap oc-nav-inner">
          <a className="product-brand" href="/">
            <img src="/assets/Smart_Court_Logo.png" alt="" />
            SmartCourt
          </a>
          <nav className="oc-nav-links" aria-label="Main">
            <a href="#how-it-works">How it works</a>
            <a href="#features">Features</a>
            <a href="#compare">
              vs. Others <span className="oc-badge-new">DECA</span>
            </a>
            <a href="#reviews">Reviews</a>
            <a href="/evidence/index.html">Evidence</a>
            <a href="/plans">Pricing</a>
          </nav>
          <div className="oc-nav-cta">
            <a className="oc-pill-btn secondary" href="/app?tab=account">
              Sign in
            </a>
            <a className="oc-pill-btn button" href="/app?tab=upload">
              Analyze clip
            </a>
          </div>
        </div>
      </header>

      <main>
        {/* Hero modeled directly on OnCourtAI dark split hero with 9:16 phone video bezel */}
        <section className="oc-hero">
          <div className="oc-wrap oc-hero-grid">
            <div className="oc-hero-copy">
              <div className="oc-status-pill">
                <span className="oc-status-dot" />
                <span>Tennis Web Studio · Phone, Tablet &amp; Desktop</span>
              </div>
              <h1>
                Upload a tennis clip.
                <span className="oc-hero-accent">Know what to practice next.</span>
              </h1>
              <p className="oc-hero-lead">
                SmartCourt tracks your pose in the browser across 12 strokes, pairs timestamps with
                coach-reviewed mechanics cues, builds drills for Solo, Partner, or Group practice,
                and checks your progress on synchronized before-and-after retests.
              </p>

              <div className="oc-cta-duo">
                <a className="oc-cta-card primary" href="/app?tab=upload">
                  <span>
                    Analyze a clip
                    <small>3 free accepted clips · No card needed</small>
                  </span>
                  <span>→</span>
                </a>
                <a className="oc-cta-card glass" href="/courtside/index.html">
                  <span>
                    Try the demo
                    <small>Offline judge mode · 3 bundled clips</small>
                  </span>
                  <span>▶</span>
                </a>
              </div>

              <div className="oc-trust-line">
                <span>✓ Works on any phone camera</span>
                <span>✓ Failed clips charge 0 credits</span>
                <span>✓ $19.99/mo vs. $90–$125/hr lessons</span>
              </div>

              <div className="oc-hero-stats">
                {DEMO_STATS.map((s) => (
                  <div className="oc-stat-tile" key={s.val}>
                    <strong>{s.val}</strong>
                    <span>{s.label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="oc-hero-media">
              <OnCourtHeroPhone />
            </div>
          </div>
        </section>

        {/* Mobile proof strip matching OnCourtAI <960px layout */}
        <div className="oc-proof-mobile">
          <div className="oc-hero-stats">
            {DEMO_STATS.map((s) => (
              <div className="oc-stat-tile" key={s.val}>
                <strong>{s.val}</strong>
                <span>{s.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* How It Works */}
        <section className="oc-sec" id="how-it-works">
          <div className="oc-wrap">
            <div className="oc-sec-head">
              <p className="eyebrow">How it works</p>
              <h2>Three steps to a purposeful practice</h2>
              <p>No sensors on your racket or special cameras. Just the phone already in your bag.</p>
            </div>
            <div className="oc-steps-grid">
              <article className="oc-step-card">
                <span className="oc-step-watermark">1</span>
                <div className="oc-step-icon">▶</div>
                <h3>Film &amp; lock onto a player</h3>
                <p>
                  Prop your phone side-on or 45° back at 30–60 fps. Upload from your photo library,
                  trim to a swing or short rally, and tap which player to follow.
                </p>
              </article>
              <article className="oc-step-card">
                <span className="oc-step-watermark">2</span>
                <div className="oc-step-icon">◎</div>
                <h3>Inspect the shot timeline &amp; rubric</h3>
                <p>
                  MediaPipe + SmartCourt v3 trace body landmarks on your clip, detect shots into an
                  editable rally timeline, and score 5 mechanics categories when visibility clears
                  50%.
                </p>
              </article>
              <article className="oc-step-card">
                <span className="oc-step-watermark">3</span>
                <div className="oc-step-icon">↻</div>
                <h3>Run the drill &amp; sync your retest</h3>
                <p>
                  Switch one cue into a 10, 15, or 25-minute Solo, Partner, or Group drill, match the
                  saved Camera Reference Frame next session, and play before/after replays side by
                  side.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* Inside the App: 4-Column Showcase + Live Interactive Sample Report */}
        <section className="oc-sec-alt" id="features">
          <div className="oc-wrap">
            <div className="oc-sec-head">
              <p className="eyebrow">Inside SmartCourt</p>
              <h2>A coach’s workflow on every video</h2>
              <p>
                Modeled on top video review platforms—plus the pitch-deck practice adaptation other
                apps skip.
              </p>
            </div>

            <div className="oc-phone-4col">
              {SHOWCASE_PHONES.map((col) => (
                <article className="oc-app-col" key={col.eyebrow}>
                  <div className="oc-mini-phone">
                    <span className="pill light">{col.pill}</span>
                    <div>
                      <div style={{ fontFamily: 'Anton,Arial,sans-serif', fontSize: 32, color: '#c8e667', lineHeight: 1.05 }}>
                        {col.metric}
                      </div>
                      <small style={{ color: '#dbe6d6' }}>{col.metricLabel}</small>
                    </div>
                  </div>
                  <p className="eyebrow" style={{ marginBottom: 4 }}>{col.eyebrow}</p>
                  <h3>{col.title}</h3>
                  <p style={{ fontSize: 14, color: '#3d4f43', marginBottom: 8 }}>{col.desc}</p>
                  <ul className="oc-check-list">
                    {col.bullets.map((b) => (
                      <li key={b}>✓ {b}</li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>

            <div style={{ marginTop: 42 }}>
              <SampleReportWidget />
            </div>

            <div className="oc-rail-grid">
              <div className="oc-rail-card">
                <strong>Player Dashboard</strong>
                <small>New Analysis, Current Practice Focus, and instant Retest launch cards.</small>
              </div>
              <div className="oc-rail-card">
                <strong>0.25× Slow-Mo &amp; Frame Step</strong>
                <small>Step -1f/+1f with skeleton overlay toggle &amp; manual contact slider.</small>
              </div>
              <div className="oc-rail-card">
                <strong>Stage 2 Court Bounce Map</strong>
                <small>Calibrate 4 singles corners and tap bounces to seek exact video frames.</small>
              </div>
              <div className="oc-rail-card">
                <strong>Accepted-Shot Highlights</strong>
                <small>Group swings into editable rallies and play accepted shots sequentially.</small>
              </div>
            </div>
          </div>
        </section>

        {/* Pitch-Deck Differentiators + Competitive Comparison Table */}
        <section className="oc-sec" id="compare">
          <div className="oc-wrap">
            <div className="oc-sec-head">
              <p className="eyebrow">Why SmartCourt stands apart</p>
              <h2>Everything other apps skip—built for juniors</h2>
              <p>
                SwingVision tracks points; OnCourtAI scores strokes. SmartCourt connects what
                happened in your video to the drill that fits who you have on court today.
              </p>
            </div>

            <div className="oc-feats-grid">
              {DIFFERENTIATORS.map((d) => (
                <article className="oc-feat-card" key={d.title}>
                  <h3>{d.title}</h3>
                  <p>{d.desc}</p>
                </article>
              ))}
            </div>

            <div className="product-card" style={{ marginTop: 32 }}>
              <p className="eyebrow">DECA Innovation Plan · Product Comparison</p>
              <h3>How SmartCourt compares across alternatives</h3>
              <table className="compare-table">
                <thead>
                  <tr>
                    <th>Platform</th>
                    <th>Price</th>
                    <th>Workout Adaptation</th>
                    <th>Tracking &amp; Retest Workflow</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ background: '#e5edda', fontWeight: 600 }}>
                    <td>SmartCourt (Web App)</td>
                    <td>Free demo + 3 clips · $19.99/mo</td>
                    <td>Solo, Partner &amp; Group × 10/15/25m drills</td>
                    <td>Pose overlay, timeline, quality gate, camera ref &amp; sync retest</td>
                  </tr>
                  <tr>
                    <td>OnCourtAI</td>
                    <td>Free (3/mo) · £8.99/mo · Coach £19.99/mo</td>
                    <td>Practice weekly focus + drills</td>
                    <td>Score/100 + AI Coach Chris chat (iOS + PWA)</td>
                  </tr>
                  <tr>
                    <td>SwingVision Pro</td>
                    <td>$24.99/mo or $179.99/yr</td>
                    <td>Auto stats &amp; goals (no partner/group switch)</td>
                    <td>Shot speed, depth, scoring, Apple-device focus</td>
                  </tr>
                  <tr>
                    <td>SevenSix / SportAI Open</td>
                    <td>$9.99–$14.99/mo / Free beta</td>
                    <td>Technique insights</td>
                    <td>Single-clip focus; limited multi-rep retest sync</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Example Reviews + Benchmark Research Card + Teams Banner */}
        <section className="oc-sec-alt" id="reviews">
          <div className="oc-wrap">
            <div className="oc-sec-head">
              <p className="eyebrow">Concept Showcase · Player, Parent &amp; Coach Feedback</p>
              <h2>Built for independent juniors and the families behind them</h2>
              <p>
                Illustrative DECA Innovation Plan demonstration reviews showing how players, parents,
                and high school coaches use the workflow.
              </p>
            </div>

            <div className="oc-reviews-grid">
              {SAMPLE_REVIEWS.map((rev) => (
                <article className="oc-review-card" key={rev.name}>
                  <div className="oc-stars" aria-label="5 out of 5 stars">★★★★★</div>
                  <p style={{ margin: 0, fontSize: 15, color: '#0e1712' }}>&ldquo;{rev.quote}&rdquo;</p>
                  <div className="oc-avatar-row">
                    <div className="oc-avatar">{rev.initials}</div>
                    <div>
                      <strong style={{ display: 'block', fontSize: 14 }}>{rev.name}</strong>
                      <small className="subtle">{rev.role}</small>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <div className="oc-research-card" style={{ marginTop: 36 }}>
              <div>
                <p className="eyebrow">Transparent Evidence &amp; Model Benchmarks</p>
                <h2 style={{ fontFamily: 'Anton,Arial,sans-serif', textTransform: 'uppercase', margin: '8px 0 12px' }}>
                  Verified THETIS stroke accuracy—with honest scope
                </h2>
                <p style={{ color: '#3d4f43' }}>
                  Evaluated on a strict player-separated 360-clip THETIS test split across 12
                  strokes. Speed estimates, spin, and automated ball tracking stay hidden until
                  validated on permissioned smartphone footage.
                </p>
                <a className="button secondary" href="/evidence/index.html">
                  Read Full Benchmark &amp; Limits →
                </a>
              </div>
              <div>
                <div className="oc-bar-row">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 14 }}>
                    <span>Full Python v2 Model (360 held-out clips)</span>
                    <span>73.6% (0.737 F1)</span>
                  </div>
                  <div className="oc-bar-track">
                    <div className="oc-bar-fill" style={{ width: '73.6%' }} />
                  </div>
                </div>
                <div className="oc-bar-row">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 14 }}>
                    <span>Browser Pure-Pose v3 Model (used in Web Studio)</span>
                    <span>72.5% (0.724 F1)</span>
                  </div>
                  <div className="oc-bar-track">
                    <div className="oc-bar-fill" style={{ width: '72.5%' }} />
                  </div>
                </div>
                <div className="oc-bar-row">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 14 }}>
                    <span>Compact Offline Courtside Demo Model</span>
                    <span>67.5% (0.673 F1)</span>
                  </div>
                  <div className="oc-bar-track">
                    <div className="oc-bar-fill muted" style={{ width: '67.5%' }} />
                  </div>
                </div>
              </div>
            </div>

            <div className="oc-teams-band">
              <div style={{ maxWidth: 620 }}>
                <p className="eyebrow" style={{ color: '#c8e667' }}>North Texas &amp; High School Tennis</p>
                <h2 style={{ fontFamily: 'Anton,Arial,sans-serif', fontSize: 'clamp(28px,3.6vw,42px)', textTransform: 'uppercase', margin: '6px 0 10px' }}>
                  Coaching a school team or junior squad?
                </h2>
                <p style={{ margin: 0, color: '#e5eee0' }}>
                  One $699 4-month season license equips up to 20 junior profiles with shared drills,
                  retest comparisons, and parent visibility—designed around Frisco &amp; North Texas
                  programs.
                </p>
                <div className="oc-teams-pills">
                  <span>20 Player Profiles</span>
                  <span>Solo · Partner · Group</span>
                  <span>Parent Progress Summary</span>
                  <span>DECA Innovation Plan</span>
                </div>
              </div>
              <a className="button" href="/plans">
                Explore Plans &amp; Sandbox →
              </a>
            </div>
          </div>
        </section>

        {/* FAQ Accordion */}
        <section className="oc-sec" id="faq">
          <div className="oc-wrap oc-faq-wrap">
            <div className="oc-sec-head" style={{ textAlign: 'center', margin: '0 auto 28px' }}>
              <p className="eyebrow">Frequently asked questions</p>
              <h2>Know what SmartCourt does before filming</h2>
            </div>

            <details className="oc-faq-item">
              <summary>What camera view do I need for good tracking?</summary>
              <p>
                Prop your phone 10–15 ft away at a side or 45° diagonal angle showing one full
                player from head to shoes. Target 60 fps if your phone supports it (30 fps also
                works cleanly). Use Follow Player if another player appears in the frame.
              </p>
            </details>
            <details className="oc-faq-item">
              <summary>How do free trial credits and failed clips work?</summary>
              <p>
                Every new account starts with 3 free accepted clip analyses (plus unlimited free
                playback on the Courtside demo and bundled sample clips). If pose visibility falls
                below 50% due to lighting or framing, SmartCourt withholds conclusions and charges 0
                credits.
              </p>
            </details>
            <details className="oc-faq-item">
              <summary>What makes SmartCourt different from SwingVision or OnCourtAI?</summary>
              <p>
                SmartCourt pairs pose-grounded video timestamps with one focus cue, adapts the drill
                to Solo (wall/shadow), Partner, or Group setups and your time budget (10/15/25 min),
                and saves a baseline Camera Reference Frame so your retest can sync before-and-after.
              </p>
            </details>
            <details className="oc-faq-item">
              <summary>Are ball speed, spin, or automatic bounce calls live right now?</summary>
              <p>
                Not yet automatically. Stage 2 gives you manual 4-corner singles court calibration and
                click-to-map bounce dots that jump straight to timestamps. Automated ball speed and
                commercial Apache-2.0 detector weights remain gated behind labeled phone footage.
              </p>
            </details>
            <details className="oc-faq-item">
              <summary>Can I delete my sessions and account data anytime?</summary>
              <p>
                Yes. Your uploaded video is processed locally inside your browser by default without
                leaving your device. Inside Account &amp; Plan, you can permanently delete individual
                sessions or erase your entire account and measurements in one click.
              </p>
            </details>
          </div>
        </section>

        {/* Final Gradient CTA Banner */}
        <section className="oc-cta-band">
          <div className="oc-wrap">
            <h2>Your next practice starts with one clip</h2>
            <p style={{ maxWidth: 560, margin: '0 auto 24px', color: '#e5eee0', fontSize: 17 }}>
              Upload from your phone library, inspect the shot timeline, run an adapted drill, and
              come back for your retest.
            </p>
            <div className="button-row" style={{ justifyContent: 'center', margin: 0 }}>
              <a className="button" href="/app?tab=upload">
                Analyze a clip free
              </a>
              <a className="button light-button" href="/app?tab=account">
                Create free account
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="oc-footer">
        <div className="oc-wrap">
          <div className="oc-footer-grid">
            <div className="oc-footer-brand">
              <a className="product-brand" href="/" style={{ color: '#f8f7f2', marginBottom: 12 }}>
                <img src="/assets/Smart_Court_Logo.png" alt="" />
                SmartCourt
              </a>
              <p style={{ fontSize: 14, color: '#b9cbb1', maxWidth: 320 }}>
                AI Assisted Tennis Coach built for independent junior players (Rock Hill High School ·
                Frisco, TX · DECA Innovation Plan).
              </p>
            </div>
            <div>
              <h4>Product</h4>
              <a href="/app?tab=upload">Video Studio</a>
              <a href="/app">Player Dashboard</a>
              <a href="/courtside/index.html">Courtside Demo</a>
              <a href="/plans">Pricing &amp; Sandbox</a>
            </div>
            <div>
              <h4>Engine &amp; Tracking</h4>
              <a href="/evidence/index.html">THETIS Benchmarks</a>
              <a href="#features">Shot Timeline &amp; Overlay</a>
              <a href="#compare">vs. Competitors</a>
              <a href="/research/index.html">Pilot Research</a>
            </div>
            <div>
              <h4>DECA &amp; Policies</h4>
              <a href="/poster/index.html">Project Poster</a>
              <a href="/app?tab=account">Account &amp; Guardian Consent</a>
              <a href="/plans">Launch Checklist</a>
            </div>
          </div>
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 20, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, fontSize: 13, color: '#9ab09e' }}>
            <span>SmartCourt · Your game. Your training plan.</span>
            <span>Staged prototype on playsmartcourt.com architecture</span>
          </div>
        </div>
      </footer>
    </>
  );
}
