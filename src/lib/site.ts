import data from '../data/generated';

export { data };
export const { site, tournament, killers, items, sizes } = data;

export type PageId = 'home' | 'tournament' | 'killers' | 'items';

export const PAGES: { id: PageId; to: string; label: string }[] = [
  { id: 'home', to: '/', label: 'Home' },
  { id: 'tournament', to: '/tournament', label: 'Tournament' },
  { id: 'killers', to: '/killers', label: 'Killers' },
  { id: 'items', to: '/items', label: 'Items' },
];

export const finePointer = matchMedia('(pointer: fine)').matches;
export const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Wrap-around index. */
export const wrap = (i: number, n: number) => ((i % n) + n) % n;
