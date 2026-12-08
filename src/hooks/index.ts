import { createContext, useCallback, useContext, useEffect, useLayoutEffect, type RefObject } from 'react';
import { useLocation, useNavigate, useParams, type To } from 'react-router-dom';
import type { Ambient } from '../three/ambient';
import { data, prefersReducedMotion, wrap } from '../lib/site';
import { metaFor, routes, slugOf } from '../seo/meta';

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

/* ---------- SEO ---------- */
function upsertHead(selector: string, create: () => HTMLElement, attr: string, value: string) {
  let el = document.head.querySelector<HTMLElement>(selector);
  if (!el) {
    el = create();
    document.head.append(el);
  }
  el.setAttribute(attr, value);
}
const metaTag = (key: 'name' | 'property', name: string, content: string) =>
  upsertHead(
    `meta[${key}="${name}"]`,
    () => {
      const m = document.createElement('meta');
      m.setAttribute(key, name);
      return m;
    },
    'content',
    content,
  );
const knownPaths = new Set(routes(data).map((r) => r.path));

/**
 * Keep <title>, description, canonical and OG tags in sync with the route during
 * client-side navigation (the prerendered HTML already has them for first load).
 */
export function useSeo() {
  const { pathname } = useLocation();
  useEffect(() => {
    const path = pathname.replace(/\/+$/, '') || '/';
    const known = knownPaths.has(path);
    const m = metaFor(data, path);
    const title = known ? m.title : 'Page not found | VDID';
    document.title = title;
    metaTag('name', 'description', m.description);
    metaTag('name', 'robots', known ? 'index, follow, max-image-preview:large' : 'noindex, follow');
    metaTag('property', 'og:title', title);
    metaTag('property', 'og:description', m.description);
    metaTag('property', 'og:url', location.origin + m.path);
    if (known) upsertHead('link[rel="canonical"]', () => Object.assign(document.createElement('link'), { rel: 'canonical' }), 'href', location.origin + m.path);
    else document.head.querySelector('link[rel="canonical"]')?.remove();
  }, [pathname]);
}

/**
 * Selection backed by a URL slug: /killers/the-veil. Returns the selected index,
 * a `select(i)` that updates the URL, and a redirect target for old `#id` links
 * or unknown slugs.
 */
export function useSlugSelection(list: { id: string }[], base: string) {
  const { slug } = useParams();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const found = slug ? list.findIndex((x) => slugOf(x.id) === slug) : 0;
  const legacy = !slug && hash ? list.find((x) => `#${x.id}` === hash) : undefined;
  const redirect = legacy ? `${base}/${slugOf(legacy.id)}` : found < 0 ? base : null;
  const select = useCallback(
    (i: number) => navigate(`${base}/${slugOf(list[wrap(i, list.length)].id)}`, { replace: true }),
    [navigate, list, base],
  );
  return { index: Math.max(0, found), select, redirect };
}

/* ---------- misc ---------- */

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
