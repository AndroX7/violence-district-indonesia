import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Rich, SplitTitle, Tabs } from '../components/ui';
import type { Killer, Skill } from '../data/types';
import { replaceHash, useAmbientColors, useArrowKeys, useBodyVar, useDocumentTitle, useReveal } from '../hooks';
import { blocks, inline, tipCount } from '../lib/format';
import { killers, prefersReducedMotion, sizes, wrap } from '../lib/site';
import { createKillerStage, type KillerStage } from '../three/killerStage';

/* Presentation-only accent per killer (falls back to a hue from the id). */
const ACCENTS: Record<string, string> = {
  the_abysswalker: '#8b5cff',
  the_butcher: '#ff3b3b',
  the_cure: '#3ddc84',
  the_hidden: '#ff6a3d',
  the_killer: '#ff2e4d',
  the_mask: '#ffb020',
  the_slasher: '#6fb7ff',
  the_stalker: '#d4213f',
  the_veil: '#c9d4ff',
};
export function accentOf(k: Killer) {
  if (ACCENTS[k.id]) return ACCENTS[k.id];
  let h = 0;
  for (const c of k.id) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 85% 60%)`;
}

const css = (vars: Record<string, string | number>) => vars as React.CSSProperties;
const indexFromHash = (hash: string) => Math.max(0, killers.findIndex((k) => `#${k.id}` === hash));

function summary(k: Killer) {
  if (k.description.length) return k.description.length > 3 ? k.description.slice(0, 2).join(' ') : k.description[0];
  return `Power: ${k.skills.map((s) => s.name).join(' & ')}. Personal perks: ${k.perks.map((p) => p.name).join(', ')}.`;
}

type TabId = 'lore' | 'power' | 'perks' | 'tips';
const TABS: { id: TabId; label: string }[] = [
  { id: 'lore', label: 'Lore' },
  { id: 'power', label: 'Power' },
  { id: 'perks', label: 'Perks' },
  { id: 'tips', label: 'Tips & Tricks' },
];

export default function Killers() {
  const { hash } = useLocation();
  const [index, setIndex] = useState(() => indexFromHash(hash));
  const [tab, setTab] = useState<TabId>('lore');
  const k = killers[index];
  const accent = accentOf(k);

  useDocumentTitle(`${k.name} — VDID Killers`);
  useAmbientColors(accent, '#12060c');
  useBodyVar('--k', accent);

  const select = useCallback((i: number) => {
    const n = wrap(i, killers.length);
    setIndex(n);
    replaceHash(killers[n].id);
  }, []);
  const indexRef = useRef(index);
  indexRef.current = index;
  const prev = useCallback(() => select(indexRef.current - 1), [select]);
  const next = useCallback(() => select(indexRef.current + 1), [select]);
  useArrowKeys(prev, next);

  // Router-driven hash changes (e.g. clicking a killer in the landing orbit).
  useEffect(() => {
    const i = killers.findIndex((x) => `#${x.id}` === hash);
    if (i > -1) setIndex(i);
  }, [hash]);

  const root = useRef<HTMLDivElement>(null);
  useReveal(root, [index, tab]);

  return (
    <div className="killers-page" ref={root}>
      <section className="wrap k-hero" aria-label="Selected killer">
        <Stage killer={k} accent={accent} onSwipe={(d) => select(index + d)} />
        <div className="k-info">
          <div className="k-index" aria-hidden="true">
            <span>{String(index + 1).padStart(2, '0')}</span>
            <span className="bar">
              <i style={css({ '--p': (index + 1) / killers.length })} />
            </span>
            <span>{String(killers.length).padStart(2, '0')}</span>
          </div>
          <h1 className="h-display k-name" aria-live="polite" key={k.id}>
            <SplitTitle text={k.name} />
          </h1>
          <p className="k-summary">{summary(k)}</p>
          <div className="k-quick">
            <span className="chip">
              <Icon name="bolt" />
              <b>{k.skills.length}</b> {k.skills.length === 1 ? 'power' : 'powers'}
            </span>
            <span className="chip">
              <Icon name="sparkle" />
              <b>{k.perks.length}</b> perks
            </span>
            <span className="chip">
              <Icon name="eye" />
              <b>{tipCount(k.tips)}</b> tips
            </span>
          </div>
          <div className="k-actions">
            <button className="icon-btn" type="button" aria-label="Previous killer" onClick={() => select(index - 1)}>
              <Icon name="chevronLeft" />
            </button>
            <button className="icon-btn" type="button" aria-label="Next killer" onClick={() => select(index + 1)}>
              <Icon name="chevronRight" />
            </button>
            <a className="btn btn--lg" href="#dossier">
              Open dossier
            </a>
          </div>
        </div>
      </section>

      <Roster index={index} onSelect={select} />

      <section className="section dossier" id="dossier">
        <div className="wrap">
          <div className="dossier__head">
            <div className="section-head" style={{ margin: 0 }}>
              <span className="eyebrow" style={{ color: 'var(--k)' }}>
                Dossier
              </span>
              <h2 className="h-display h-lg">{k.name}</h2>
            </div>
            <Tabs label="Dossier sections" items={TABS} value={tab} onChange={(id) => setTab(id as TabId)} />
          </div>
          <div role="tabpanel" aria-label={TABS.find((t) => t.id === tab)!.label}>
            <div className="panel" key={`${k.id}-${tab}`}>
              {tab === 'lore' && <LorePanel k={k} />}
              {tab === 'power' && <PowerPanel k={k} />}
              {tab === 'perks' && <PerksPanel k={k} />}
              {tab === 'tips' && <TipsPanel k={k} />}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ---------- stage ---------- */
function Stage({ killer, accent, onSwipe }: { killer: Killer; accent: string; onSwipe(d: 1 | -1): void }) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<KillerStage | null>(null);
  const swipe = useRef(onSwipe);
  swipe.current = onSwipe;
  const [noGl, setNoGl] = useState(false);

  useEffect(() => {
    const s = createKillerStage(host.current!, canvas.current!, { sizes, onSwipe: (d) => swipe.current(d) });
    if (!s) setNoGl(true);
    stage.current = s;
    return () => {
      s?.dispose();
      stage.current = null;
    };
  }, []);

  useEffect(() => {
    stage.current?.show(killer, accent);
    // Warm the texture cache for neighbours so switching feels instant.
    const i = killers.indexOf(killer);
    [i - 1, i + 1].forEach((j) => {
      const n = killers[wrap(j, killers.length)];
      if (n.icon) new Image().src = n.icon;
    });
  }, [killer, accent]);

  return (
    <div className="k-stage">
      <div className="k-bgname" aria-hidden="true">
        {killer.name.replace(/^The /, '')}
      </div>
      <div className="gl-stage" ref={host}>
        <canvas ref={canvas} role="img" aria-label="3D killer showcase. Swipe or drag sideways to switch killers." />
        {noGl && killer.icon && <img className="k-fallback" src={killer.icon} alt="" />}
      </div>
    </div>
  );
}

function Roster({ index, onSelect }: { index: number; onSelect(i: number): void }) {
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = rail.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    el.querySelector<HTMLElement>(`[data-i="${index}"]`)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [index]);
  return (
    <section className="wrap k-rail-wrap" aria-label="Killer roster">
      <div className="k-rail" role="list" ref={rail} style={css({ '--n': killers.length })}>
        {killers.map((k, i) => (
          <button key={k.id} className="k-thumb" type="button" role="listitem" data-i={i} style={css({ '--c': accentOf(k) })} aria-label={k.name} aria-current={i === index} onClick={() => onSelect(i)}>
            {k.icon && <img src={k.icon} alt="" loading="lazy" />}
            <span>{k.name.replace(/^The /, '')}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

/* ---------- panels ---------- */
function Portrait({ k }: { k: Killer }) {
  if (!k.icon) return null;
  return (
    <div className="lore__portrait" data-tilt="6" data-reveal="right">
      <img src={k.icon} alt={k.name} loading="lazy" />
    </div>
  );
}

function LorePanel({ k }: { k: Killer }) {
  if (!k.description.length) {
    return (
      <div className="lore">
        <div className="card lore__text">
          <p>The full story of {k.name} hasn't been recorded yet.</p>
          <p>{summary(k)}</p>
        </div>
        <Portrait k={k} />
      </div>
    );
  }
  const verse = k.description.length > 3 && k.description.every((p) => p.length < 120);
  return (
    <div className="lore">
      <div className={`card lore__text${verse ? ' is-verse' : ''}`} data-reveal>
        {k.description.map((p, i) => (
          <p key={i} dangerouslySetInnerHTML={{ __html: inline(p) }} />
        ))}
      </div>
      <Portrait k={k} />
    </div>
  );
}

function PowerPanel({ k }: { k: Killer }) {
  if (!k.skills.length) return <div className="card empty">No powers recorded for {k.name} yet.</div>;
  return (
    <div className="abilities">
      {k.skills.map((s, i) => (
        <AbilityWithVariants key={s.id} s={s} i={i} />
      ))}
    </div>
  );
}

function AbilityWithVariants({ s, i }: { s: Skill; i: number }) {
  return (
    <>
      <article className="card ability" data-tilt="3" data-reveal style={css({ '--d': i })}>
        <div className="ability__head">
          <div className="hex">{s.icon ? <img src={s.icon} alt="" loading="lazy" /> : <Icon name="bolt" />}</div>
          <div>
            <div className="ability__tag">
              Power {i + 1}
              {s.meta.cooldown && (
                <>
                  {' · '}
                  <Icon name="clock" size={12} style={{ verticalAlign: -1 }} /> {s.meta.cooldown} cooldown
                </>
              )}
            </div>
            <h3>{s.name}</h3>
          </div>
        </div>
        <Rich html={blocks(s.text)} />
      </article>
      {s.variants.length > 0 && <Roulette skill={s} />}
    </>
  );
}

/** Browse each variant, or roll a random one (never the same twice in a row, like in-game). */
function Roulette({ skill }: { skill: Skill }) {
  const vs = skill.variants;
  const [cur, setCur] = useState(() => Math.max(0, vs.findIndex((v) => /default/i.test(v.title))));
  const [flash, setFlash] = useState<number | null>(null);
  const [rolling, setRolling] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const roll = () => {
    if (rolling) return;
    let pick: number;
    do pick = Math.floor(Math.random() * vs.length);
    while (vs.length > 1 && pick === cur);
    const steps = prefersReducedMotion ? 0 : 14 + Math.floor(Math.random() * 6);
    let n = 0;
    let i = cur;
    setRolling(true);
    const spin = () => {
      if (n >= steps) {
        setFlash(null);
        setRolling(false);
        setCur(pick);
        return;
      }
      i = n === steps - 1 ? pick : (i + 1 + Math.floor(Math.random() * (vs.length - 1))) % vs.length;
      setFlash(i);
      n++;
      timer.current = window.setTimeout(spin, 40 + n * n * 0.6);
    };
    spin();
  };

  const v = vs[cur];
  return (
    <section className="card roulette" data-reveal>
      <div>
        <span className="eyebrow" style={{ color: 'var(--k)' }}>
          {skill.name} · {vs.length} variants
        </span>
        <h3 className="h-display h-md" style={{ margin: '10px 0 18px' }}>
          Roulette
        </h3>
        <div className="roulette__grid" role="group" aria-label={`${skill.name} variants`}>
          {vs.map((x, i) => (
            <button
              key={x.id}
              className={`mask-btn${flash === i ? ' is-flash' : ''}`}
              type="button"
              aria-pressed={i === cur && flash === null}
              aria-label={`${x.name}: ${x.title}`}
              onClick={() => !rolling && setCur(i)}
            >
              {x.icon ? <img src={x.icon} alt="" loading="lazy" /> : <Icon name="sparkle" />}
              <small>{x.name}</small>
            </button>
          ))}
        </div>
      </div>
      <div className="roulette__detail" aria-live="polite">
        <span className="who">{v.name} mask</span>
        <h4>{v.title}</h4>
        <Rich html={blocks(v.text)} />
        <div>
          <button className="btn btn--sm" type="button" onClick={roll} disabled={rolling}>
            <Icon name="shuffle" />
            <span>Roll a random {skill.name.toLowerCase()}</span>
          </button>
        </div>
      </div>
    </section>
  );
}

// Perk tier is remembered across killers for the session.
let lastTier = '3';

function PerksPanel({ k }: { k: Killer }) {
  const [tier, setTier] = useState(lastTier);
  const hasTiers = k.perks.some((p) => /\d\s*\/\s*\d+\s*\/\s*\d/.test(p.text));
  return (
    <div data-tier={tier}>
      {hasTiers && (
        <div className="tips-head">
          <div className="tier-toggle">
            <span>Perk tier</span>
            <Tabs
              label="Perk tier"
              value={tier}
              onChange={(t) => {
                lastTier = t;
                setTier(t);
              }}
              items={[
                { id: '1', label: 'I' },
                { id: '2', label: 'II' },
                { id: '3', label: 'III' },
              ]}
            />
          </div>
        </div>
      )}
      <div className="perks">
        {k.perks.map((p, i) => (
          <article className="card perk" data-tilt="5" data-reveal style={css({ '--d': i })} key={p.id}>
            <div className="diamond">{p.icon ? <img src={p.icon} alt="" loading="lazy" /> : <Icon name="sparkle" />}</div>
            <h3>{p.name}</h3>
            <Rich html={blocks(p.text)} />
            {p.quote && <blockquote>“{p.quote}”</blockquote>}
          </article>
        ))}
      </div>
    </div>
  );
}

function TipsPanel({ k }: { k: Killer }) {
  const [sec, setSec] = useState('0');
  const list = useRef<HTMLOListElement>(null);
  useReveal(list, [sec]);
  if (!k.tips.length) return <div className="card empty">No tips recorded for {k.name} yet.</div>;
  const s = k.tips[+sec] ?? k.tips[0];
  return (
    <div style={css({ '--hl': s.role === 'survivor' ? 'var(--accent)' : 'var(--k)' })}>
      {k.tips.length > 1 && (
        <div className="tips-head">
          <Tabs
            label="Tips for"
            className="role-switch"
            value={sec}
            onChange={setSec}
            items={k.tips.map((t, i) => ({
              id: String(i),
              label: (
                <>
                  {t.role === 'killer' && <Icon name="skull" size={15} style={{ verticalAlign: -2, marginRight: 6 }} />}
                  {t.title}
                </>
              ),
            }))}
          />
        </div>
      )}
      <ol className={`tips${s.items.length < 3 ? ' tips--single' : ''}`} ref={list} key={sec}>
        {s.items.map((t, j) => (
          <li className="card tip" data-reveal style={css({ '--d': j % 6 })} key={j} dangerouslySetInnerHTML={{ __html: inline(t) }} />
        ))}
      </ol>
    </div>
  );
}
