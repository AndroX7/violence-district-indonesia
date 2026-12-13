import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon, type IconName } from '../components/Icon';
import { Tabs, useLightbox } from '../components/ui';
import { useAmbientColors, useArrowKeys, useReveal } from '../hooks';
import { checker, sizes, tournament } from '../lib/site';
import { createCheckerCore, type CheckerCore, type ScanPhase } from '../three/checkerCore';
import { createCheckerDeck, type CheckerDeck } from '../three/checkerDeck';

const css = (vars: Record<string, string | number>) => vars as React.CSSProperties;
const { shots, contact } = checker;

const LOOKS_AT = [
  'Programs running next to Roblox',
  'Executor folders, loaders & saved scripts',
  'Roblox files & logs, loaded drivers',
  'Overlays (also hidden ones) & memory access',
  'Your Roblox account ID (shown on screen only)',
];
const NEVER = [
  'Never uploads your report — it stays on your PC (only the scan code is checked online)',
  'No passwords, cookies, chats or browser history',
  'No screenshots, documents or personal files',
  "Doesn't delete, close or change anything",
];
const MODES: { name: string; time: string; badge: string; tone: 'gold' | 'accent' | 'blood'; text: string }[] = [
  { name: 'Quick Scan', time: '~ 1 min', badge: 'Limited', tone: 'gold', text: 'Fast pre-match check. Limited coverage: late injectors may be missed.' },
  { name: 'Full Scan', time: '~ 3 min', badge: 'Recommended', tone: 'accent', text: 'Recommended before every match. Balanced coverage.' },
  { name: 'Live Monitoring', time: 'No limit', badge: 'During match', tone: 'blood', text: 'Runs during the whole match. Press Stop when the match ends.' },
];
const CHECKS: { icon: IconName; name: string; text: string }[] = [
  { icon: 'terminal', name: 'Executors', text: 'No executor running or installed' },
  { icon: 'search', name: 'Loaders & scripts', text: 'No autoexec / workspace folders' },
  { icon: 'shield', name: 'Roblox integrity', text: 'Roblox files unchanged' },
  { icon: 'monitor', name: 'Memory access', text: 'No foreign write handles' },
  { icon: 'eye', name: 'Overlays', text: 'No unsigned overlay on Roblox' },
  { icon: 'bolt', name: 'Drivers', text: 'All loaded drivers look normal' },
  { icon: 'clock', name: 'Run history', text: 'No executor launched recently' },
  { icon: 'arrowRight', name: 'Live monitoring', text: 'No injection pattern during scan' },
  { icon: 'sparkle', name: 'Network', text: 'No proxy, interception or lag tool' },
  { icon: 'check', name: 'Checker uptime', text: 'Never paused' },
];
const STEPS = [
  { title: 'Download & open', text: 'Get the checker below and run it as Administrator for a full scan. Open Roblox first.' },
  { title: 'Enter the scan code', text: 'Type your name / Roblox username and the VDID-XXXX code the admin gives you, pick Full Scan.' },
  { title: 'Keep playing', text: 'Keep the window on your screen share. It takes about 3 minutes — play Roblox as normal.' },
  { title: 'Talk to the admin', text: 'Read out your report ID and explain any REVIEW item. REVIEW is not a ban — the admin decides.' },
];

export default function ScriptChecker() {
  useAmbientColors('#3fe3d2', '#3b7dff');
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);

  return (
    <div className="checker-page" ref={root}>
      <section className="page-hero">
        <div className="wrap page-hero__grid">
          <div className="page-hero__text">
            <span className="eyebrow" data-reveal>
              VDID Script Checker
            </span>
            <h1 className="h-display h-xl" data-reveal style={css({ '--d': 1 })}>
              Prove your <br />
              PC is <span className="grad-text">clean</span>
            </h1>
            <p className="lead" data-reveal style={css({ '--d': 2 })}>
              The official anti-cheat pre-match check for VDID tournaments. One scan before the match, shown on your screen share — your report never leaves your PC.
            </p>
            <div className="t-meta" data-reveal style={css({ '--d': 3, justifyContent: 'flex-start' })}>
              <span className="chip">
                <Icon name="sparkle" />
                <b>{checker.version}</b>
              </span>
              <span className="chip">
                <Icon name="monitor" />
                Windows x64
              </span>
              <span className="chip">
                <Icon name="clock" />
                <b>~3 min</b>&nbsp;full scan
              </span>
            </div>
            <div className="hero__actions" data-reveal style={css({ '--d': 4 })}>
              <DownloadButton />
              <a className="btn btn--lg" href="#contact">
                <Icon name="discord" />
                Contact
              </a>
            </div>
          </div>
          <ScanCore />
        </div>
      </section>

      <Walkthrough />

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="section-head section-head--center">
            <span className="eyebrow" data-reveal>
              Transparent by design
            </span>
            <h2 className="h-display h-lg" data-reveal style={css({ '--d': 1 })}>
              What it <span className="grad-text">checks</span>
            </h2>
          </div>
          <div className="c-scope">
            <article className="card c-scope__card" data-tilt="5" data-reveal="left">
              <h3>
                <Icon name="search" />
                What this checker looks at
              </h3>
              <ul>
                {LOOKS_AT.map((t) => (
                  <li key={t}>
                    <Icon name="chevronRight" />
                    {t}
                  </li>
                ))}
              </ul>
            </article>
            <article className="card c-scope__card c-scope__card--safe" data-tilt="5" data-reveal="right">
              <h3>
                <Icon name="shield" />
                What it never does
              </h3>
              <ul>
                {NEVER.map((t) => (
                  <li key={t}>
                    <Icon name="check" />
                    {t}
                  </li>
                ))}
              </ul>
            </article>
          </div>

          <div className="c-checks">
            {CHECKS.map((c, i) => (
              <div className="card c-check" key={c.name} data-reveal style={css({ '--d': i % 5 })}>
                <span className="c-check__icon">
                  <Icon name={c.icon} />
                </span>
                <span>
                  <b>{c.name}</b>
                  <small>{c.text}</small>
                </span>
                <em>PASS</em>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="section-head section-head--center">
            <span className="eyebrow" data-reveal>
              Scan modes
            </span>
            <h2 className="h-display h-lg" data-reveal style={css({ '--d': 1 })}>
              Pick your <span className="grad-text">coverage</span>
            </h2>
          </div>
          <div className="c-modes">
            {MODES.map((m, i) => (
              <article className={`card c-mode c-mode--${m.tone}`} key={m.name} data-tilt="10" data-reveal style={css({ '--d': i })}>
                <span className="c-mode__radio" aria-hidden="true" />
                <h3>{m.name}</h3>
                <div className="c-mode__meta">
                  <span>
                    <Icon name="clock" />
                    {m.time}
                  </span>
                  <span className="c-badge">{m.badge}</span>
                </div>
                <p>{m.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="section-head section-head--center">
            <span className="eyebrow" data-reveal>
              How it works
            </span>
            <h2 className="h-display h-lg" data-reveal style={css({ '--d': 1 })}>
              Four steps to <span className="grad-text">match ready</span>
            </h2>
          </div>
          <ol className="c-steps">
            {STEPS.map((s, i) => (
              <li className="card c-step" key={s.title} data-reveal style={css({ '--d': i })}>
                <span className="c-step__n">0{i + 1}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section c-cta" id="contact" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="card c-cta__card" data-reveal="zoom">
            <div className="c-cta__text">
              <span className="eyebrow">Get the checker</span>
              <h2 className="h-display h-lg">
                Ready for <span className="grad-text">match day?</span>
              </h2>
              <p className="lead">Download the latest build, then ask the admin for your scan code. Questions, false positives or bug reports — message the developer on Discord.</p>
              <div className="hero__actions">
                <DownloadButton />
              </div>
            </div>
            <ContactCard />
          </div>
        </div>
      </section>
    </div>
  );
}

function DownloadButton() {
  return (
    <a className="btn btn--primary btn--lg c-download" href={checker.download} target="_blank" rel="noopener" data-magnetic>
      <Icon name="download" />
      <span>Download {checker.version}</span>
    </a>
  );
}

function ContactCard() {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(t);
  }, [copied]);
  const copy = () => {
    navigator.clipboard?.writeText(contact.username).then(
      () => setCopied(true),
      () => {},
    );
  };
  return (
    <div className="c-contact" data-tilt="8">
      <span className="c-contact__label">Contact person</span>
      <div className="c-contact__who">
        <span className="c-contact__avatar">
          <Icon name="discord" />
          <i aria-hidden="true" />
        </span>
        <span>
          <b>{contact.username}</b>
          <small>Developer · VDID Script Checker</small>
        </span>
      </div>
      <div className="c-contact__actions">
        <a className="btn btn--discord" href={contact.url} target="_blank" rel="noopener">
          <Icon name="discord" />
          <span>Message on Discord</span>
        </a>
        <button className={`btn c-copy${copied ? ' is-copied' : ''}`} type="button" onClick={copy} aria-live="polite">
          <Icon name={copied ? 'check' : 'copy'} />
          <span>{copied ? 'Copied!' : 'Copy username'}</span>
        </button>
      </div>
    </div>
  );
}

/* ---------- hero scan core ---------- */
function ScanCore() {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pct = useRef<HTMLElement>(null);
  const status = useRef<HTMLElement>(null);
  const hud = useRef<HTMLDivElement>(null);
  const core = useRef<CheckerCore | null>(null);
  const [noGl, setNoGl] = useState(false);
  const logo = tournament.logo;

  useEffect(() => {
    if (!logo) return;
    let lastPct = -1;
    let lastPhase: ScanPhase | null = null;
    // Write straight to the DOM: this runs every frame.
    const onTick = (p: number, phase: ScanPhase) => {
      const n = Math.round(p * 100);
      if (n !== lastPct && pct.current) pct.current.textContent = String(n);
      if (phase !== lastPhase) {
        hud.current?.classList.toggle('is-clean', phase === 'clean');
        if (status.current) status.current.textContent = phase === 'clean' ? 'All checks passed' : 'Scanning…';
      }
      lastPct = n;
      lastPhase = phase;
    };
    const c = createCheckerCore(stage.current!, canvas.current!, logo, sizes[logo] ?? [1, 1], onTick);
    if (!c) setNoGl(true);
    core.current = c;
    return () => {
      c?.dispose();
      core.current = null;
    };
  }, [logo]);

  return (
    <div className="c-core" data-reveal="zoom">
      <div className="gl-stage page-hero__gl" ref={stage}>
        <canvas ref={canvas} role="img" aria-label="3D VDID scan core. Drag to spin, tap to rescan." />
        {noGl && logo && <img className="c-core__fallback" src={logo} alt="" />}
      </div>
      <div className="c-hud" ref={hud} aria-hidden="true">
        <span className="c-hud__dot" />
        <span>
          <b ref={pct}>0</b>%<small ref={status}>Scanning…</small>
        </span>
      </div>
      <span className="stage-hint">
        <Icon name="drag" />
        Drag to spin · tap to rescan
      </span>
    </div>
  );
}

/* ---------- 3D walkthrough of the app ---------- */
function Walkthrough() {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const deck = useRef<CheckerDeck | null>(null);
  const [index, setIndex] = useState(0);
  const [noGl, setNoGl] = useState(false);
  const lightbox = useLightbox();
  const shot = shots[index];

  useEffect(() => {
    const d = createCheckerDeck(
      stage.current!,
      canvas.current!,
      shots.map((s) => ({ image: s.image, aspect: sizes[s.image] ? sizes[s.image][0] / sizes[s.image][1] : 16 / 9 })),
      {
        onChange: setIndex,
        onOpen: (i) => lightbox(shots[i].image, `VDID Script Checker — ${shots[i].title}`),
      },
    );
    if (!d) setNoGl(true);
    deck.current = d;
    return () => {
      d?.dispose();
      deck.current = null;
    };
  }, [lightbox]);

  const go = useCallback((i: number) => {
    const n = Math.max(0, Math.min(shots.length - 1, i));
    if (deck.current) deck.current.goTo(n);
    else setIndex(n);
  }, []);
  const indexRef = useRef(index);
  indexRef.current = index;
  useArrowKeys(
    useCallback(() => go(indexRef.current - 1), [go]),
    useCallback(() => go(indexRef.current + 1), [go]),
  );

  if (!shots.length) return null;
  return (
    <section className="section c-walk" id="walkthrough" style={{ paddingTop: 'clamp(30px, 5vw, 60px)' }}>
      <div className="wrap">
        <div className="section-head section-head--center">
          <span className="eyebrow" data-reveal>
            Inside the app
          </span>
          <h2 className="h-display h-lg" data-reveal style={css({ '--d': 1 })}>
            See it <span className="grad-text">in action</span>
          </h2>
        </div>
        <div className="c-walk__tabs" data-reveal style={css({ '--d': 2 })}>
          <Tabs
            label="Checker screens"
            value={String(index)}
            onChange={(id) => go(+id)}
            items={shots.map((s, i) => ({ id: String(i), label: `${i + 1} · ${s.step}` }))}
          />
        </div>
      </div>
      <div className="c-walk__stage" data-reveal="zoom">
        <div className="gl-stage" ref={stage}>
          <canvas ref={canvas} role="img" aria-label={`3D screenshot gallery of the VDID Script Checker, showing: ${shot.title}. Drag to browse, click the front screen to enlarge.`} />
        </div>
        {noGl && (
          <button className="c-walk__fallback" type="button" onClick={() => lightbox(shot.image, shot.title)}>
            <img src={shot.image} alt={`VDID Script Checker — ${shot.title}`} />
          </button>
        )}
        <span className="stage-hint">
          <Icon name="drag" />
          Drag to browse · click to enlarge
        </span>
      </div>
      <div className="wrap">
        <div className="c-walk__caption" aria-live="polite" key={shot.id}>
          <button className="icon-btn" type="button" aria-label="Previous screen" onClick={() => go(index - 1)} disabled={index === 0}>
            <Icon name="chevronLeft" />
          </button>
          <div>
            <span className="c-walk__step">
              Step {index + 1} / {shots.length} · {shot.step}
            </span>
            <h3>{shot.title}</h3>
            <p>{shot.caption}</p>
          </div>
          <button className="icon-btn" type="button" aria-label="Next screen" onClick={() => go(index + 1)} disabled={index === shots.length - 1}>
            <Icon name="chevronRight" />
          </button>
        </div>
      </div>
    </section>
  );
}
