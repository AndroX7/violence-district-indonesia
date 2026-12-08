import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Rich, SplitTitle, Tabs } from '../components/ui';
import type { Item } from '../data/types';
import { replaceHash, useAmbientColors, useArrowKeys, useBodyVar, useDocumentTitle, useReveal } from '../hooks';
import { blocks, findCooldown, inline, tipCount } from '../lib/format';
import { items, prefersReducedMotion, wrap } from '../lib/site';
import { createItemRelic, type ItemRelic } from '../three/itemRelic';

const css = (vars: Record<string, string | number>) => vars as React.CSSProperties;
const haystack = items.map((it) => [it.name, ...it.description, it.quote, ...it.tips.flatMap((s) => s.items)].join(' ').toLowerCase());

export default function Items() {
  const { hash } = useLocation();
  const [index, setIndex] = useState(() => Math.max(0, items.findIndex((it) => `#${it.id}` === hash)));
  const [query, setQuery] = useState('');
  const it = items[index];
  const accent = it.accent ?? '#3fe3d2';

  useDocumentTitle(`${it.name} — VDID Items`);
  useAmbientColors(accent, '#0b1a2e');
  useBodyVar('--i', accent);

  const select = useCallback((i: number) => {
    const n = wrap(i, items.length);
    setIndex(n);
    replaceHash(items[n].id);
  }, []);
  const indexRef = useRef(index);
  indexRef.current = index;
  useArrowKeys(
    useCallback(() => select(indexRef.current - 1), [select]),
    useCallback(() => select(indexRef.current + 1), [select]),
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.map((_, i) => !q || haystack[i].includes(q));
  }, [query]);

  const text = it.description.join(' ');
  const cooldown = findCooldown(text);
  const uses = text.match(/(\d+)\s+uses/i)?.[1];

  const root = useRef<HTMLDivElement>(null);
  useReveal(root, [index]);
  const main = useRef<HTMLElement>(null);

  return (
    <div className="items-page" ref={root}>
      <section className="wrap i-hero" aria-label="Selected item" ref={main}>
        <Relic item={it} />
        <div className="i-detail" aria-live="polite">
          <span className="eyebrow">Survivor item</span>
          <h1 className="h-display i-name" key={it.id}>
            <SplitTitle text={it.name} varName="--i-n" />
          </h1>
          <div className="i-stats">
            {cooldown && (
              <span className="chip">
                <Icon name="clock" />
                Cooldown <b>{cooldown}</b>
              </span>
            )}
            {uses && (
              <span className="chip">
                <Icon name="sparkle" />
                <b>{uses}</b> uses
              </span>
            )}
            <span className="chip">
              <Icon name="eye" />
              <b>{tipCount(it.tips)}</b> tips
            </span>
          </div>
          <Rich className="i-desc" html={it.description.map(blocks).join('')} />
          {it.quote && <blockquote className="i-quote">“{it.quote}”</blockquote>}
          <div className="i-nav">
            <button className="icon-btn" type="button" aria-label="Previous item" onClick={() => select(index - 1)}>
              <Icon name="chevronLeft" />
            </button>
            <button className="icon-btn" type="button" aria-label="Next item" onClick={() => select(index + 1)}>
              <Icon name="chevronRight" />
            </button>
            <span className="count">
              {String(index + 1).padStart(2, '0')} / {String(items.length).padStart(2, '0')}
            </span>
            <a className="btn" href="#tips" style={{ marginLeft: 'auto' }}>
              Tips &amp; tricks
            </a>
          </div>
        </div>
      </section>

      <section className="section" id="arsenal" style={{ paddingTop: 'clamp(40px, 6vw, 80px)' }}>
        <div className="wrap">
          <div className="i-toolbar">
            <div className="section-head" style={{ margin: 0 }}>
              <span className="eyebrow" data-reveal>
                Arsenal
              </span>
              <h2 className="h-display h-lg" data-reveal style={css({ '--d': 1 })}>
                All <span className="grad-text">items</span>
              </h2>
            </div>
            <label className="search" data-reveal style={css({ '--d': 2 })}>
              <span className="sr-only">Search items</span>
              <Icon name="search" />
              <input type="search" placeholder="Search items, e.g. stun, heal…" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
          </div>
          <div className="i-grid">
            {items.map((x, i) => (
              <button
                key={x.id}
                className={`i-tile${visible[i] ? '' : ' is-hidden'}`}
                type="button"
                data-tilt="10"
                data-reveal
                style={css({ '--c': x.accent ?? '#3fe3d2', '--d': i % 6 })}
                aria-current={i === index}
                onClick={() => {
                  select(i);
                  main.current?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
                }}
              >
                {x.icon && <img src={x.icon} alt="" loading="lazy" width={84} height={84} />}
                <span>{x.name}</span>
              </button>
            ))}
            {!visible.some(Boolean) && <p className="no-results">No items match your search.</p>}
          </div>
        </div>
      </section>

      <section className="section i-tips" id="tips" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="section-head section-head--center">
            <span className="eyebrow" style={{ color: 'var(--i)' }}>
              Tips &amp; tricks
            </span>
            <h2 className="h-display h-lg">{it.name}</h2>
          </div>
          <Tips item={it} key={it.id} />
        </div>
      </section>
    </div>
  );
}

function Relic({ item }: { item: Item }) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const relic = useRef<ItemRelic | null>(null);
  const [noGl, setNoGl] = useState(false);
  useEffect(() => {
    const r = createItemRelic(host.current!, canvas.current!);
    if (!r) setNoGl(true);
    relic.current = r;
    return () => {
      r?.dispose();
      relic.current = null;
    };
  }, []);
  useEffect(() => {
    relic.current?.show(item);
  }, [item]);
  return (
    <div className="i-stage">
      <div className="gl-stage" ref={host}>
        <canvas ref={canvas} role="img" aria-label="3D item relic. Drag to spin it." />
        {noGl && item.icon && <img className="k-fallback" src={item.icon} alt="" />}
      </div>
      <span className="stage-hint">Drag to spin</span>
    </div>
  );
}

function Tips({ item }: { item: Item }) {
  const [sec, setSec] = useState('0');
  const list = useRef<HTMLOListElement>(null);
  useReveal(list, [sec]);
  if (!item.tips.length) return <div className="card empty">No tips recorded yet.</div>;
  const s = item.tips[+sec] ?? item.tips[0];
  return (
    <div>
      {item.tips.length > 1 && (
        <div className="tips-head">
          <Tabs label="Tip sections" value={sec} onChange={setSec} items={item.tips.map((t, i) => ({ id: String(i), label: t.title }))} />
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
