import { createContext, useCallback, useContext, useEffect, useLayoutEffect, type RefObject } from 'react';
import { useNavigate, type To } from 'react-router-dom';
import type { Ambient } from '../three/ambient';
import { prefersReducedMotion } from '../lib/site';

/* ---------- reveal on scroll ---------- */
const revealIO =
  typeof IntersectionObserver !== 'undefined'
    ? new IntersectionObserver(
        (entries) =>
          entries.forEach((e) => {
            if (e.isIntersecting) {
              e.target.classList.add('is-in');
              revealIO?.unobserve(e.target);
            }
          }),
        { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
      )
    : null;

/** Observe every [data-reveal] element inside `ref`; re-run when `deps` change. */
export function useReveal(ref: RefObject<HTMLElement | null>, deps: unknown[] = []) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const els = root.querySelectorAll<HTMLElement>('[data-reveal]:not(.is-in)');
    els.forEach((el) => (revealIO ? revealIO.observe(el) : el.classList.add('is-in')));
    return () => els.forEach((el) => revealIO?.unobserve(el));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/* ---------- ambient background ---------- */
export const AmbientContext = createContext<{ current: Ambient | null }>({ current: null });

/** Tint the shared WebGL background for the current page / selection. */
export function useAmbientColors(a: string, b: string) {
  const ref = useContext(AmbientContext);
  useEffect(() => {
    ref.current?.setColors(a, b);
  }, [ref, a, b]);
}

/* ---------- page transitions ---------- */
/** Navigate after the curtain fades in (same feel as the old multi-page site). */
export function useTransitionNavigate() {
  const navigate = useNavigate();
  return useCallback(
    (to: To) => {
      document.body.classList.add('is-leaving');
      setTimeout(() => navigate(to), prefersReducedMotion ? 0 : 380);
    },
    [navigate],
  );
}

/* ---------- misc ---------- */
export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = title;
  }, [title]);
}

/** Set a CSS custom property on <body> while mounted (per-page accent colours). */
export function useBodyVar(name: string, value: string) {
  useLayoutEffect(() => {
    document.body.style.setProperty(name, value);
  }, [name, value]);
  useEffect(
    () => () => {
      document.body.style.removeProperty(name);
    },
    [name],
  );
}

/** Global ←/→ keys, ignored while typing or inside tab lists (they use arrows themselves). */
export function useArrowKeys(onPrev: () => void, onNext: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.defaultPrevented || t.closest?.('.tabs, input, textarea, .gl-stage')) return;
      if (e.key === 'ArrowRight') onNext();
      if (e.key === 'ArrowLeft') onPrev();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onPrev, onNext]);
}

/** Replace the URL hash without a router navigation (selection state, not a page change). */
export const replaceHash = (id: string) => history.replaceState(history.state, '', `#${id}`);
