import type { SiteData } from '../data/types';

export interface RouteMeta {
  path: string;
  title: string;
  description: string;
  /** Public path of the share image. */
  image: string;
  breadcrumb: { name: string; path: string }[];
  list?: { name: string; path: string }[];
  /** sitemap.xml priority */
  priority: number;
}

export const SITE_NAME: string;
export const BRAND: string;
export function slugOf(id: string): string;
export function routes(data: SiteData): RouteMeta[];
export function metaFor(data: SiteData, pathname: string): RouteMeta;
export function jsonLd(data: SiteData, route: RouteMeta, siteUrl: string): Record<string, unknown>;
