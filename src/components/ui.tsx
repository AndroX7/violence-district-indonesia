/** Small shared UI building blocks. */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type AnchorHTMLAttributes,
  type ReactNode,
} from 'react';
import { Link, useLocation, type To } from 'react-router-dom';
import { useTransitionNavigate } from '../hooks';
import type { Social } from '../data/types';
import { prefersReducedMotion, site } from '../lib/site';
import { Icon } from './Icon';

/* ---------- TransitionLink ---------- */
/** Router link that plays the page curtain before navigating. */
export function TransitionLink({ to, children, ...rest }: { to: To; children: ReactNode } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  const go = useTransitionNavigate();
  const { pathname } = useLocation();
  return (
    <Link
      to={to}
      {...rest}
      onClick={(e) => {
        rest.onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        const target = typeof to === 'string' ? to : (to.pathname ?? pathname);
        if (target.split('#')[0] === pathname) return; // same page: let the router handle it
        e.preventDefault();
        go(to);
      }}
    >
      {children}
    </Link>
  );
}

/* ---------- Tabs ---------- */
export interface TabItem {
  id: string;
  label: ReactNode;
  ariaLabel?: string;
}
/** Accessible segmented tabs with a sliding pill (←/→/Home/End keyboard support). */
export function Tabs({ items, value, onChange, label, className = '' }: { items: TabItem[]; value: string; onChange(id: string): void; label: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);

  const movePill = useCallback(() => {
    const sel = ref.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    if (!sel || !pill.current) return;
    pill.current.style.width = `${sel.offsetWidth}px`;
    pill.current.style.transform = `translateX(${sel.offsetLeft}px)`;
  }, []);
  useLayoutEffect(movePill, [value, items, movePill]);
  useEffect(() => {
    const ro = new ResizeObserver(movePill);
    if (ref.current) ro.observe(ref.current);
    document.fonts?.ready.then(movePill);
    return () => ro.disconnect();
  }, [movePill]);

  const onKey = (e: React.KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const i = items.findIndex((t) => t.id === value);
    const n = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length;
    onChange(items[n].id);
    requestAnimationFrame(() => ref.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus());
  };

  return (
    <div className={`tabs ${className}`} role="tablist" aria-label={label} ref={ref} onKeyDown={onKey}>
      <span className="tabs__pill" ref={pill} aria-hidden="true" />
      {items.map((t) => (
        <button
          key={t.id}
          className="tab"
          role="tab"
          type="button"
          aria-selected={t.id === value}
          aria-label={t.ariaLabel}
          tabIndex={t.id === value ? 0 : -1}
          onClick={() => onChange(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/* ---------- Lightbox ---------- */
const LightboxContext = createContext<(src: string, caption?: string) => void>(() => {});
export const useLightbox = () => useContext(LightboxContext);

export function LightboxProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ src: string; caption: string } | null>(null);
  const [open, setOpen] = useState(false);
  const opener = useRef<Element | null>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  const show = useCallback((src: string, caption = '') => {
    opener.current = document.activeElement;
    setState({ src, caption });
    setOpen(true);
  }, []);
  const close = useCallback(() => {
    setOpen(false);
    (opener.current as HTMLElement | null)?.focus?.();
  }, []);

  useEffect(() => {
    if (!open) return;
    document.documentElement.style.overflow = 'hidden';
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    addEventListener('keydown', onKey);
    return () => {
      document.documentElement.style.overflow = '';
      removeEventListener('keydown', onKey);
    };
  }, [open, close]);

  return (
    <LightboxContext.Provider value={show}>
      {children}
      <div className={`lightbox${open ? ' is-open' : ''}`} role="dialog" aria-modal="true" aria-label="Image preview" aria-hidden={!open} onClick={(e) => e.target === e.currentTarget && close()}>
        <button className="icon-btn lightbox__close" type="button" aria-label="Close preview" onClick={close} ref={closeBtn}>
          <Icon name="close" />
        </button>
        <figure className="lightbox__frame" style={{ margin: 0 }}>
          {state && <img src={state.src} alt={state.caption} />}
          <figcaption className="lightbox__caption">{state?.caption}</figcaption>
        </figure>
      </div>
    </LightboxContext.Provider>
  );
}

/* ---------- Rich text ---------- */
/** Renders HTML produced by lib/format (already escaped). */
export function Rich({ html, className = 'rich', as: Tag = 'div' }: { html: string; className?: string; as?: 'div' | 'li' | 'p' }) {
  return <Tag className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

/* ---------- Animated title ---------- */
/** Title split into per-character spans (words never break). Re-keys to replay on change. */
export function SplitTitle({ text, varName = '--i' }: { text: string; varName?: string }) {
  let n = 0;
  return (
    <>
      {text.split(' ').map((word, wi) => (
        <span key={`${text}-${wi}`}>
          {wi > 0 && ' '}
          <span className="word">
            {[...word].map((c) => (
              <span key={n} className="char" style={{ [varName]: n++ } as React.CSSProperties}>
                {c}
              </span>
            ))}
          </span>
        </span>
      ))}
    </>
  );
}

/* ---------- Count up ---------- */
export function CountUp({ to, duration = 1400 }: { to: number; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [v, setV] = useState(prefersReducedMotion ? to : 0);
  useEffect(() => {
    if (prefersReducedMotion || !ref.current) return;
    let raf = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        const step = (now: number) => {
          const p = Math.min(1, (now - start) / duration);
          setV(Math.round(to * (1 - Math.pow(1 - p, 4))));
          if (p < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      },
      { threshold: 0.4 },
    );
    io.observe(ref.current);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [to, duration]);
  return <span ref={ref}>{v}</span>;
}

/* ---------- Social links ---------- */
/**
 * TikTok / YouTube links from the site data.
 * `variant="icons"`: round icon buttons; `variant="cards"`: icon + handle + note.
 */
export function SocialLinks({ variant = 'icons', filter, className = '' }: { variant?: 'icons' | 'cards'; filter?: (s: Social) => boolean; className?: string }) {
  const list = filter ? site.socials.filter(filter) : site.socials;
  return (
    <div className={`socials socials--${variant} ${className}`}>
      {list.map((s) => (
        <a
          key={s.url}
          className={`social social--${s.platform}`}
          href={s.url}
          target="_blank"
          rel="noopener me"
          aria-label={`VDID on ${s.label} (${s.handle})`}
          title={`${s.label} ${s.handle}`}
        >
          <Icon name={s.platform} />
          {variant === 'cards' && (
            <span>
              <b>{s.handle}</b>
              <small>
                {s.label} · {s.note}
              </small>
            </span>
          )}
        </a>
      ))}
    </div>
  );
}

/* ---------- Discord button ---------- */
export function DiscordButton({ href, label, size = '', magnetic = false }: { href: string; label: string; size?: '' | 'sm' | 'lg'; magnetic?: boolean }) {
  return (
    <a className={`btn btn--discord${size ? ` btn--${size}` : ''}`} href={href} target="_blank" rel="noopener" data-magnetic={magnetic || undefined}>
      <Icon name="discord" />
      <span>{label}</span>
    </a>
  );
}
