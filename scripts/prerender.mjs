#!/usr/bin/env node
/**
 * Post-build SEO prerender.
 *
 * For every route in src/seo/meta.js, writes a static HTML file into ./dist with
 * route-specific <title>, description, canonical, Open Graph / Twitter tags,
 * JSON-LD, and a crawlable text snapshot of the page content inside #root
 * (React replaces it on mount). Also writes sitemap.xml, robots.txt and 404.html.
 *
 * Files are named for Vercel `cleanUrls`: /killers/the-veil → dist/killers/the-veil.html
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jsonLd, routes, SITE_NAME, slugOf } from '../src/seo/meta.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

// Production domain: explicit SITE_URL, else Vercel's production domain (custom domain if set), else the default.
const SITE_URL = (
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) ||
  'https://violence-district-indonesia.vercel.app'
).replace(/\/+$/, '');

const data = JSON.parse(await readFile(path.join(ROOT, 'node_modules', '.cache', 'vdid', 'data.json'), 'utf8'));
const template = await readFile(path.join(DIST, 'index.html'), 'utf8');

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const abs = (p) => (p.startsWith('http') ? p : SITE_URL + p);
const paras = (text) =>
  String(text)
    .split(/\n+/)
    .map((l) => l.trim().replace(/^[-•–]\s*/, ''))
    .filter(Boolean)
    .map((l) => `<p>${esc(l)}</p>`)
    .join('');

/* ---------- head ---------- */
function head(route, { noindex = false } = {}) {
  const url = abs(route.path);
  const tags = [
    `<title>${esc(route.title)}</title>`,
    `<meta name="description" content="${esc(route.description)}" />`,
    noindex ? `<meta name="robots" content="noindex, follow" />` : `<meta name="robots" content="index, follow, max-image-preview:large" />`,
    noindex ? '' : `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${esc(SITE_NAME)}" />`,
    `<meta property="og:locale" content="en_US" />`,
    `<meta property="og:title" content="${esc(route.title)}" />`,
    `<meta property="og:description" content="${esc(route.description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${abs('/og-image.jpg')}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="VDID — Violence District Indonesia" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(route.title)}" />`,
    `<meta name="twitter:description" content="${esc(route.description)}" />`,
    `<meta name="twitter:image" content="${abs('/og-image.jpg')}" />`,
    noindex ? '' : `<script type="application/ld+json">${JSON.stringify(jsonLd(data, route, SITE_URL)).replace(/</g, '\\u003c')}</script>`,
  ];
  return tags.filter(Boolean).join('\n    ');
}

/* ---------- crawlable content snapshots ---------- */
const nav = `<nav aria-label="Main"><a href="/">Home</a> · <a href="/tournament">Tournament</a> · <a href="/killers">Killers</a> · <a href="/items">Items</a> · <a href="/script-checker">Script Checker</a> · <a href="${esc(data.site.discord)}">Discord</a>${(data.site.socials || []).map((s) => ` · <a href="${esc(s.url)}">${esc(`${s.label} ${s.handle}`)}</a>`).join('')}</nav>`;
const crumbs = (route) =>
  route.breadcrumb.length
    ? `<nav aria-label="Breadcrumb"><a href="/">Home</a>${route.breadcrumb.map((b) => ` › <a href="${b.path}">${esc(b.name)}</a>`).join('')}</nav>`
    : '';
const killerLinks = () => `<ul>${data.killers.map((k) => `<li><a href="/killers/${slugOf(k.id)}">${esc(k.name)}</a></li>`).join('')}</ul>`;
const itemLinks = () => `<ul>${data.items.map((i) => `<li><a href="/items/${slugOf(i.id)}">${esc(i.name)}</a></li>`).join('')}</ul>`;
const tips = (sections) =>
  sections.map((s) => `<h3>${esc(s.title)}</h3><ul>${s.items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`).join('');

function content(route) {
  const { site, tournament, killers, items } = data;
  const p = route.path;

  if (p === '/') {
    return `<h1>${esc(site.title)}</h1>
      <p>${esc(site.tagline)}</p><p>${esc(site.intro)}</p>
      <p><a href="${esc(site.discord)}">${esc(site.cta)}</a></p>
      <h2>Tournament</h2><p><a href="/tournament">VDID tournament history, champions and teams</a></p>
      <h2>Violence District killers</h2>${killerLinks()}
      <h2>Violence District items</h2>${itemLinks()}`;
  }

  if (p === '/tournament') {
    return `<h1>VDID Tournament — Hall of Champions</h1>
      ${tournament.history
        .map(
          (t) => `<section><h2>${esc(t.name)}</h2><p>${esc(t.subtitle)}</p>
          ${t.status === 'tba' ? '<p>To be updated.</p>' : ''}
          ${t.winners.length ? `<h3>Winners</h3><ul>${t.winners.map((w) => `<li><img src="${w.image}" alt="${esc(`${t.name} ${w.label}`)}" loading="lazy" width="320" /> ${esc(w.label)}</li>`).join('')}</ul>` : ''}
          ${t.participants.length ? `<h3>Teams</h3><ul>${t.participants.map((team) => `<li>${esc(team.name)} — ${team.members.length} players</li>`).join('')}</ul>` : ''}
        </section>`,
        )
        .join('')}`;
  }

  if (p === '/killers') {
    return `<h1>Violence District Killers</h1>
      <p>Lore, powers, perks and tips for every killer in Violence District.</p>
      ${killers
        .map((k) => `<section><h2><a href="/killers/${slugOf(k.id)}">${esc(k.name)}</a></h2>${k.description[0] ? `<p>${esc(k.description[0])}</p>` : ''}<p>Power: ${esc(k.skills.map((s) => s.name).join(', '))}. Perks: ${esc(k.perks.map((x) => x.name).join(', '))}.</p></section>`)
        .join('')}`;
  }

  if (p.startsWith('/killers/')) {
    const k = killers.find((x) => `/killers/${slugOf(x.id)}` === p);
    return `<h1>${esc(k.name)}</h1>
      ${k.icon ? `<img src="${k.icon}" alt="${esc(k.name)} — Violence District killer" width="400" />` : ''}
      ${k.description.length ? `<h2>Lore</h2>${k.description.map((d) => `<p>${esc(d)}</p>`).join('')}` : ''}
      <h2>Powers</h2>
      ${k.skills
        .map(
          (s) => `<h3>${esc(s.name)}</h3>${s.meta.cooldown ? `<p>Cooldown: ${esc(s.meta.cooldown)}</p>` : ''}${paras(s.text)}
          ${s.variants.map((v) => `<h4>${esc(v.name)} — ${esc(v.title)}</h4>${paras(v.text)}`).join('')}`,
        )
        .join('')}
      <h2>Perks</h2>
      ${k.perks.map((x) => `<h3>${esc(x.name)}</h3>${paras(x.text)}${x.quote ? `<blockquote>${esc(x.quote)}</blockquote>` : ''}`).join('')}
      ${k.tips.length ? `<h2>Tips &amp; tricks</h2>${tips(k.tips)}` : ''}
      <h2>Other killers</h2>${killerLinks()}`;
  }

  if (p === '/items') {
    return `<h1>Violence District Items</h1>
      <p>Every survivor item in Violence District, what it does and how to use it.</p>
      ${items.map((i) => `<section><h2><a href="/items/${slugOf(i.id)}">${esc(i.name)}</a></h2>${i.description.map((d) => `<p>${esc(d)}</p>`).join('')}</section>`).join('')}`;
  }

  if (p.startsWith('/items/')) {
    const it = items.find((x) => `/items/${slugOf(x.id)}` === p);
    return `<h1>${esc(it.name)}</h1>
      ${it.icon ? `<img src="${it.icon}" alt="${esc(it.name)} — Violence District item" width="128" height="128" />` : ''}
      ${it.description.map((d) => `<p>${esc(d)}</p>`).join('')}
      ${it.quote ? `<blockquote>${esc(it.quote)}</blockquote>` : ''}
      ${it.tips.length ? `<h2>Tips &amp; tricks</h2>${tips(it.tips)}` : ''}
      <h2>Other items</h2>${itemLinks()}`;
  }
  if (p === '/script-checker') {
    const c = data.checker;
    return `<h1>VDID Script Checker — anti-cheat pre-match check</h1>
      <p>Prove your PC is clean before the match. The checker looks at programs running next to Roblox, executor folders, loaders and saved scripts, Roblox files and logs, loaded drivers, overlays and memory access. It never uploads your report, never reads passwords, cookies, chats or browser history, and never deletes or changes anything.</p>
      <p><a href="${esc(c.download)}">Download VDID Script Checker ${esc(c.version)}</a></p>
      <p>Contact: <a href="${esc(c.contact.url)}">${esc(c.contact.username)} on Discord</a></p>
      ${c.shots.map((s) => `<figure><img src="${s.image}" alt="${esc(`VDID Script Checker — ${s.title}`)}" loading="lazy" width="640" /><figcaption>${esc(s.step)}: ${esc(s.caption)}</figcaption></figure>`).join('')}`;
  }
  return '';
}

function page(route, body, opts) {
  const html = template
    .replace(/<!-- seo:start[\s\S]*?<!-- seo:end -->/, head(route, opts))
    .replace('<!-- seo:content -->', `<div class="seo-page wrap">${nav}${crumbs(route)}<main>${body}</main></div>`);
  if (html === template) throw new Error('SEO markers missing from dist/index.html');
  return html;
}

/* ---------- write ---------- */
const all = routes(data);
for (const route of all) {
  const file = route.path === '/' ? 'index.html' : `${route.path.slice(1)}.html`;
  const out = path.join(DIST, file);
  await mkdir(path.dirname(out), { recursive: true });
  await writeFile(out, page(route, content(route)));
}

await writeFile(
  path.join(DIST, '404.html'),
  page(
    { path: '/404', title: 'Page not found | VDID', description: 'This page does not exist. Explore VDID — Violence District Indonesia.', breadcrumb: [], image: '/og-image.jpg' },
    `<h1>Page not found</h1><p>The page you are looking for does not exist.</p><p><a href="/">Back to VDID home</a></p>`,
    { noindex: true },
  ),
);

const today = new Date().toISOString().slice(0, 10);
await writeFile(
  path.join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${all.map((r) => `  <url><loc>${abs(r.path)}</loc><lastmod>${today}</lastmod><priority>${r.priority.toFixed(1)}</priority></url>`).join('\n')}
</urlset>
`,
);
await writeFile(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);

console.log(`✔ prerendered ${all.length} routes + 404, sitemap.xml, robots.txt for ${SITE_URL}`);
