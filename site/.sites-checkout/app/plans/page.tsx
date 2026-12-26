'use client';

import { useEffect, useState } from 'react';

interface BillingStatus {
  stripeMode: 'unconfigured' | 'test' | 'live';
  liveChargingEnabled: boolean;
  checkoutConfigured: boolean;
  webhookConfigured: boolean;
  signedInAccount: boolean;
  quota: {
    planTier: string;
    subscriptionStatus: string;
    usedAccepted: number;
    limitAccepted: number;
    remaining: number;
    withheldCount: number;
  } | null;
}

export default function PlansPage() {
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/billing/status')
      .then((r) => r.json())
      .then((d: any) => setStatus(d))
      .catch(() => {});
  }, []);

  async function startCheckout() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data: any = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not open Stripe sandbox checkout.');
        return;
      }
      if (data.url) window.location.href = data.url;
    } catch (e: any) {
      setError(e.message || 'Could not start Stripe checkout.');
    } finally {
      setBusy(false);
    }
  }

  async function openPortal() {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/billing/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data: any = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not open billing portal.');
        return;
      }
      if (data.url) window.location.href = data.url;
    } catch (e: any) {
      setError(e.message || 'Could not open Stripe portal.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="site-nav">
        <a className="product-brand" href="/">
          <img src="/assets/Smart_Court_Logo.png" alt="" />
          SmartCourt
        </a>
        <nav>
          <a href="/">Home</a>
          <a href="/courtside/index.html">Try the Demo</a>
          <a href="/evidence/index.html">Evidence</a>
          <a className="button" href="/app">
            Player Dashboard
          </a>
        </nav>
      </header>

      <main className="marketing">
        <section className="marketing-section" style={{ borderTop: 0, paddingTop: 42 }}>
          <p className="eyebrow">Plans, Usage Rules &amp; Sandbox Billing</p>
          <h1>Pay only after footage helps your practice.</h1>
          <p className="intro">
            Try SmartCourt for free on bundled footage or your own 3 accepted clips. Low-visibility
            clips that cannot be tracked never count against your allowance. Live card charging stays
            disabled until the guardian account owner finishes Stripe verification and approves launch.
          </p>

          {error && (
            <div className="message error" role="alert">
              {error}
            </div>
          )}
          {message && (
            <div className="message" role="status">
              {message}
            </div>
          )}

          <div className="plan-cards">
            <article className="plan-card">
              <span className="pill">FREE DEMO</span>
              <div className="plan-price">$0</div>
              <p className="subtle">No sign-up needed</p>
              <ul>
                <li>Instant Courtside demo &amp; 3 THETIS clips</li>
                <li>Home page interactive sample timeline</li>
                <li>Solo / Partner / Group drill explorer</li>
              </ul>
              <a className="button secondary" style={{ marginTop: 'auto' }} href="/courtside/index.html">
                Try the demo
              </a>
            </article>

            <article className="plan-card">
              <span className="pill">FREE TRIAL</span>
              <div className="plan-price">3 Clips</div>
              <p className="subtle">0 credits charged on failed tracking</p>
              <ul>
                <li>Upload your own clips (slow-mo &amp; frame step)</li>
                <li>Shot timeline, pose overlay &amp; rally groups</li>
                <li>Side-by-side before/after retest compare</li>
              </ul>
              <a className="button" style={{ marginTop: 'auto' }} href="/app?tab=upload">
                Analyze a clip
              </a>
            </article>

            <article className="plan-card featured">
              <span className="pill light">INDIVIDUAL · PROPOSED</span>
              <div className="plan-price" style={{ color: '#c8e667' }}>
                $19.99<span style={{ fontSize: 16, fontFamily: 'Inter,sans-serif' }}> /mo</span>
              </div>
              <p className="subtle" style={{ color: '#d7eeae' }}>
                Server-enforced 30 accepted clips / 30 days
              </p>
              <ul>
                <li>Full D1 history, retests &amp; camera ref frames</li>
                <li>Manual 4-corner court bounce mapping</li>
                <li>Stripe Checkout + Portal self-serve cancel</li>
              </ul>
              {status?.signedInAccount ? (
                <div className="button-row" style={{ marginTop: 'auto', marginBottom: 4 }}>
                  <button disabled={busy} onClick={startCheckout} style={{ width: '100%' }}>
                    {busy ? 'Opening…' : 'Open Stripe Sandbox Checkout'}
                  </button>
                  {status.quota?.planTier === 'individual_monthly' && (
                    <button
                      className="light-button"
                      disabled={busy}
                      onClick={openPortal}
                      style={{ width: '100%' }}
                    >
                      Manage Billing Portal
                    </button>
                  )}
                </div>
              ) : (
                <a className="button light-button" style={{ marginTop: 'auto' }} href="/app?tab=account">
                  Sign Up in /app First
                </a>
              )}
              <small style={{ color: '#c9d6c1', marginTop: 8 }}>
                Stripe mode: <strong>{status ? status.stripeMode : 'loading…'}</strong> · Live
                charging: <strong>{status?.liveChargingEnabled ? 'enabled' : 'disabled'}</strong>
              </small>
            </article>

            <article className="plan-card">
              <span className="pill">TEAM PILOT · FUTURE</span>
              <div className="plan-price">$699</div>
              <p className="subtle">Proposed 4-month high school / academy season</p>
              <ul>
                <li>Up to 20 player accounts (10 clips/player/mo)</li>
                <li>Coach-shared practice focus blocks</li>
                <li>Held until pilot validation finishes</li>
              </ul>
              <a className="button secondary" style={{ marginTop: 'auto' }} href="/research/index.html">
                Share Team Interest
              </a>
            </article>
          </div>
        </section>

        <section className="marketing-section">
          <p className="eyebrow">Plan comparison</p>
          <h2>What changes as you upgrade.</h2>
          <table className="compare-table">
            <thead>
              <tr>
                <th>Capability</th>
                <th>Free Demo</th>
                <th>Free Trial</th>
                <th>Individual ($19.99/mo)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Accepted uploaded clips</td>
                <td>Bundled samples only</td>
                <td>3 lifetime trial clips</td>
                <td>30 clips every 30 days</td>
              </tr>
              <tr>
                <td>Failed / low-visibility pose clips</td>
                <td>Unlimited sample checks</td>
                <td>0 credits consumed</td>
                <td>0 credits consumed</td>
              </tr>
              <tr>
                <td>Slow-mo, frame-step, overlay &amp; timeline</td>
                <td>Sample preview</td>
                <td>Included</td>
                <td>Included</td>
              </tr>
              <tr>
                <td>Synchronized retest comparison</td>
                <td>—</td>
                <td>Included</td>
                <td>Included (unlimited history)</td>
              </tr>
              <tr>
                <td>Privacy &amp; data deletion</td>
                <td>No account stored</td>
                <td>Account &amp; session delete</td>
                <td>Account delete + Stripe portal cancel</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section className="marketing-section">
          <p className="eyebrow">Owner Launch Checklist</p>
          <h2>Before live billing turns on</h2>
          <ul>
            <li>
              <strong>Guardian merchant setup:</strong> Legal guardian owns the Stripe account,
              completes business verification, and adds live{' '}
              <code>STRIPE_SECRET_KEY</code>, <code>STRIPE_TEST_PRICE_ID</code>,{' '}
              <code>STRIPE_WEBHOOK_SECRET</code>, and <code>LIVE_CHECKOUT_ENABLED=true</code>.
            </li>
            <li>
              <strong>Webhook endpoint:</strong> Configure{' '}
              <code>https://playsmartcourt.com/api/billing/webhook</code> for{' '}
              <code>checkout.session.completed</code>, <code>customer.subscription.updated</code>,{' '}
              <code>customer.subscription.deleted</code>, <code>invoice.payment_failed</code>, and{' '}
              <code>charge.refunded</code>.
            </li>
            <li>
              <strong>Junior protection:</strong> Accounts require age-band selection (`under_13`
              independent sign-ups blocked; ages `13–17` require parent/guardian email and consent).
            </li>
          </ul>
        </section>
      </main>
    </>
  );
}
