/**
 * Single source of SEO metadata, shared by the React app (client-side
 * title/description updates) and scripts/prerender.mjs (static HTML per route).
 * Plain JS + meta.d.ts so Node can import it at build time without a TS step.
 */

export const SITE_NAME = 'VDID — Violence District Indonesia';
export const BRAND = 'VDID';

/** URL slug for a killer / item id: "the_veil" → "the-veil". */
export const slugOf = (id) => id.replace(/_/g, '-').toLowerCase();

const clip = (s, n = 158) => {
  const t = String(s).replace(/\s+/g, ' ').trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, n - 1);
  return cut.slice(0, cut.lastIndexOf(' ')).replace(/[,.;:]$/, '') + '…';
};

function killerSummary(k) {
  if (k.description.length) return k.description.length > 3 ? k.description.slice(0, 2).join(' ') : k.description[0];
  return '';
}

/**
 * Every indexable route with its metadata.
 * @returns {import('./meta').RouteMeta[]}
 */
export function routes(data) {
  const { site, tournament, killers, items } = data;
  const teams = tournament.history.flatMap((t) => t.participants);
  const players = teams.reduce((n, t) => n + t.members.length, 0);
  const out = [];

  out.push({
    path: '/',
    title: 'VDID | Komunitas Violence District Indonesia',
    description: clip(
      `Violence District Indonesia (VDID) — komunitas Violence District (Roblox) Indonesia. ${site.tagline} Meet teammates, climb the ranks, join fun matches and tournaments.`,
    ),
    image: '/og-image.jpg',
    breadcrumb: [],
    priority: 1.0,
  });

  out.push({
    path: '/tournament',
    title: 'VDID Tournament — Champions, Teams & Results',
    description: clip(
      `VDID tournament history: podium winners, MVP killer and all ${teams.length} teams (${players} players) of Violence District Indonesia tournaments, plus upcoming collab events.`,
    ),
    image: tournament.logo || '/og-image.jpg',
    breadcrumb: [{ name: 'Tournament', path: '/tournament' }],
    priority: 0.8,
  });

  out.push({
    path: '/killers',
    title: 'Violence District Killers — Powers, Perks & Tips | VDID',
    description: clip(
      `All ${killers.length} Violence District killers: ${killers.map((k) => k.name.replace(/^The /, '')).join(', ')}. Lore, powers, perks with tier values, and tips for killer and survivor.`,
    ),
    image: '/og-image.jpg',
    breadcrumb: [{ name: 'Killers', path: '/killers' }],
    list: killers.map((k) => ({ name: k.name, path: `/killers/${slugOf(k.id)}` })),
    priority: 0.9,
  });
  for (const k of killers) {
    const powers = k.skills.map((s) => s.name).join(', ');
    const perks = k.perks.map((p) => p.name).join(', ');
    const lead = killerSummary(k);
    out.push({
      path: `/killers/${slugOf(k.id)}`,
      title: `${k.name} — Violence District Killer Guide | VDID`,
      description: clip(`${k.name} guide for Violence District. Power: ${powers}. Perks: ${perks}. ${lead}`),
      image: k.icon || '/og-image.jpg',
      breadcrumb: [
        { name: 'Killers', path: '/killers' },
        { name: k.name, path: `/killers/${slugOf(k.id)}` },
      ],
      priority: 0.7,
    });
  }

  out.push({
    path: '/items',
    title: 'Violence District Items — Survivor Item Guide | VDID',
    description: clip(
      `All ${items.length} Violence District survivor items: ${items.map((i) => i.name).join(', ')}. What each item does, cooldowns, and tips & tricks.`,
    ),
    image: '/og-image.jpg',
    breadcrumb: [{ name: 'Items', path: '/items' }],
    list: items.map((i) => ({ name: i.name, path: `/items/${slugOf(i.id)}` })),
    priority: 0.8,
  });
  for (const it of items) {
    out.push({
      path: `/items/${slugOf(it.id)}`,
      title: `${it.name} — Violence District Item Guide | VDID`,
      description: clip(`${it.name} in Violence District: ${it.description.join(' ')}`),
      image: it.icon || '/og-image.jpg',
      breadcrumb: [
        { name: 'Items', path: '/items' },
        { name: it.name, path: `/items/${slugOf(it.id)}` },
      ],
      priority: 0.6,
    });
  }

  out.push({
    path: '/script-checker',
    title: 'VDID Script Checker — Anti-Cheat Pre-Match Check | VDID',
    description: clip(
      `Download the VDID Script Checker (${data.checker.version}): an anti-cheat pre-match check for Violence District tournaments. Scans for executors, loaders, overlays and memory access — your report never leaves your PC.`,
    ),
    image: data.checker.shots[0]?.image || '/og-image.jpg',
    breadcrumb: [{ name: 'Script Checker', path: '/script-checker' }],
    priority: 0.8,
  });
  return out;
}

/** Metadata for a pathname (falls back to the home entry). */
export function metaFor(data, pathname) {
  const p = pathname.replace(/\/+$/, '') || '/';
  const all = routes(data);
  return all.find((r) => r.path === p) || all[0];
}

/** schema.org JSON-LD graph for a route. */
export function jsonLd(data, route, siteUrl) {
  const abs = (p) => (p.startsWith('http') ? p : siteUrl + p);
  const org = {
    '@type': 'Organization',
    '@id': `${siteUrl}/#organization`,
    name: BRAND,
    alternateName: 'Violence District Indonesia',
    url: `${siteUrl}/`,
    logo: abs('/icon-512.png'),
    sameAs: [data.site.discord, ...(data.site.socials || []).map((s) => s.url)],
  };
  const website = {
    '@type': 'WebSite',
    '@id': `${siteUrl}/#website`,
    name: SITE_NAME,
    alternateName: ['VDID', 'Violence District Indonesia'],
    url: `${siteUrl}/`,
    inLanguage: 'en',
    publisher: { '@id': `${siteUrl}/#organization` },
  };
  const page = {
    '@type': route.list ? 'CollectionPage' : 'WebPage',
    '@id': `${abs(route.path)}#webpage`,
    url: abs(route.path),
    name: route.title,
    description: route.description,
    isPartOf: { '@id': `${siteUrl}/#website` },
    primaryImageOfPage: abs(route.image),
    inLanguage: 'en',
  };
  const graph = [org, website, page];
  if (route.breadcrumb.length) {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: [{ name: 'Home', path: '/' }, ...route.breadcrumb].map((b, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: b.name,
        item: abs(b.path),
      })),
    });
  }
  if (route.list) {
    graph.push({
      '@type': 'ItemList',
      itemListElement: route.list.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, url: abs(x.path) })),
    });
  }
  return { '@context': 'https://schema.org', '@graph': graph };
}
