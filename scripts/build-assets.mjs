#!/usr/bin/env node
/**
 * VDID asset pipeline.
 *
 * Scans ./assets, converts every image into an optimized WebP under ./public/media,
 * parses all .txt content and writes ./src/data/generated.ts — the typed data the
 * React app renders from. Drop a new killer / item / team folder into ./assets and
 * re-run `npm run assets` (also runs before `dev` and `build`); no app code changes.
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'assets');
const MEDIA = path.join(ROOT, 'public', 'media');

/* Display names that can't be derived from folder names. */
const NAME_OVERRIDES = {
  clwn: 'CLWN',
  b2w: 'B2W',
  nba_reborn: 'NBA Reborn',
  crb_phantom: 'CRB Phantom',
  our_first_tournament: 'VDID Tournament #1',
  collabs_with_brotherhood_as_their_organizer: 'BROTHERHOOD TOURNAMENT BY BROTHERHOOD COMMUNITY',
  collabs_with_kwa_limited_as_their_organizer: 'KWA FEST TOURNAMENT BY KWA LIMITED',
};
const TOURNAMENT_SUBTITLES = {
  our_first_tournament: 'Our first tournament',
  collabs_with_brotherhood_as_their_organizer: 'ORGANIZED BY STAFF VDID',
  collabs_with_kwa_limited_as_their_organizer: 'ORGANIZED BY STAFF VDID',
};
const PLACES = [
  { id: 'first_place', label: '1st Place', rank: 1 },
  { id: 'second_place', label: '2nd Place', rank: 2 },
  { id: 'third_place', label: '3rd Place', rank: 3 },
  { id: 'mvp_killer', label: 'MVP Killer', rank: 4 },
];

/* ---------- fs helpers ---------- */
const exists = (p) => stat(p).then(() => true, () => false);
const dirs = async (p) =>
  (await exists(p))
    ? (await readdir(p, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name).sort(natural)
    : [];
const files = async (p, ext) =>
  (await exists(p))
    ? (await readdir(p, { withFileTypes: true }))
        .filter((d) => d.isFile() && (!ext || d.name.toLowerCase().endsWith(ext)))
        .map((d) => d.name)
        .sort(natural)
    : [];
const text = async (p) => ((await exists(p)) ? (await readFile(p, 'utf8')).replace(/\r\n?/g, '\n').trim() : '');
function natural(a, b) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}
const md5 = async (p) => createHash('md5').update(await readFile(p)).digest('hex');

/* ---------- naming ---------- */
function prettify(id) {
  const key = id.toLowerCase();
  if (NAME_OVERRIDES[key]) return NAME_OVERRIDES[key];
  return id
    .split(/[_\-\s]+/)
    .filter(Boolean)
    .map((w) => (/^[A-Z0-9]+$/.test(w) && w.length <= 4 ? w : w[0].toUpperCase() + w.slice(1).toLowerCase()))
    .join(' ');
}
const stem = (f) => f.replace(/\.[^.]+$/, '');

/* ---------- images ---------- */
const imageJobs = [];
let placeholderHash = null;

/**
 * Queue a WebP conversion and return the public path.
 * `trim` removes transparent borders so subjects fill their frame.
 */
function image(src, { max = 1200, trim = true, quality = 82 } = {}) {
  // Spaces in source names ("result 1.png") become underscores so URLs stay clean.
  const rel = path.relative(ASSETS, src).replace(/\.[^.]+$/, '.webp').replace(/\s+/g, '_');
  const out = path.join(MEDIA, rel);
  imageJobs.push({ src, out, max, trim, quality });
  return '/media/' + rel.split(path.sep).join('/');
}

async function runImageJobs() {
  let i = 0;
  const meta = new Map();
  const worker = async () => {
    while (i < imageJobs.length) {
      const job = imageJobs[i++];
      await mkdir(path.dirname(job.out), { recursive: true });
      let pipeline = sharp(job.src, { limitInputPixels: false });
      const info = await pipeline.metadata();
      if (job.trim && info.hasAlpha) {
        // Trim fully transparent margins only (threshold keeps soft shadows).
        const trimmed = await sharp(job.src).trim({ threshold: 1 }).png().toBuffer().catch(() => null);
        if (trimmed) pipeline = sharp(trimmed);
      }
      const { width, height } = await pipeline
        .resize({ width: job.max, height: job.max, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: job.quality, alphaQuality: 90, effort: 5 })
        .toFile(job.out);
      meta.set(job.out, { w: width, h: height });
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return meta;
}

/* ---------- text parsing ---------- */

/** Pull a trailing flavor quote out of a perk/item text. */
function splitQuote(raw) {
  const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
  let quote = '';
  // A whole line that is a quote (starts with a quote mark).
  const qi = lines.findIndex((l, idx) => idx > 0 && /^["“]/.test(l));
  if (qi > -1) {
    quote = lines.splice(qi).join(' ');
  } else if (lines.length) {
    // Inline quote at the end of the last line: … sentence. "Quote here"
    const last = lines[lines.length - 1];
    const m = last.match(/^(.*[.!?%)])\s+["“]([^"”]+)["”]\s*$/);
    if (m) {
      lines[lines.length - 1] = m[1];
      quote = m[2];
    }
  }
  quote = quote.replace(/^["“]+|["”]+$/g, '').trim();
  // Strip a lone stray quote some descriptions end with.
  const body = lines.join('\n').replace(/"\s*$/, '').trim();
  return { body, quote };
}

/** Pull "Cooldown: 30 seconds" style metadata out of ability text. */
function splitMeta(raw, name) {
  const meta = {};
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter((l, idx) => !(idx === 0 && l.toLowerCase() === name.toLowerCase()));
  const kept = [];
  for (const l of lines) {
    const m = l.match(/^cooldown\s*:\s*(.+)$/i);
    if (m) meta.cooldown = m[1];
    else kept.push(l);
  }
  return { body: kept.join('\n').replace(/\n{3,}/g, '\n\n').trim(), meta };
}

const ROLE_HEADER = /^(?:for|as)\s+(killers?|survivors?)\s*:?\s*$/i;
const GENERIC_HEADER = /^(tips\s*(?:and|&)\s*tricks|mechanics)\s*:?\s*$/i;

/** Split tips into titled sections: [{ role, title, items[] }]. */
function parseTips(raw) {
  const sections = [];
  let cur = null;
  const push = (role, title) => {
    cur = { role, title, items: [] };
    sections.push(cur);
  };
  for (let line of raw.split('\n')) {
    line = line.trim();
    if (!line) continue;
    let m;
    if ((m = line.match(ROLE_HEADER))) {
      const role = m[1].toLowerCase().startsWith('killer') ? 'killer' : 'survivor';
      push(role, role === 'killer' ? 'As Killer' : 'As Survivor');
      continue;
    }
    if ((m = line.match(GENERIC_HEADER))) {
      const t = m[1].toLowerCase().startsWith('mech') ? 'Mechanics' : 'Tips & Tricks';
      push(t === 'Mechanics' ? 'mechanics' : 'general', t);
      continue;
    }
    if (!cur) push('general', 'Tips & Tricks');
    line = line.replace(/^(?:[•\-–*]|\d+[.)])\s*/, '').replace(/^["“](.*)["”]$/, '$1');
    if (line) cur.items.push(line);
  }
  return sections.filter((s) => s.items.length);
}

const paragraphs = (raw) =>
  raw
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean);

/* ---------- sections ---------- */

async function buildLanding() {
  const dir = path.join(ASSETS, 'landing_page');
  const lines = (await text(path.join(dir, 'description.txt'))).split('\n').map((l) => l.trim()).filter(Boolean);
  const logo = (await files(dir, '.png'))[0];
  return {
    title: lines[0] || 'Violence District Indonesia',
    tagline: lines[1] || '',
    intro: lines.slice(2, -1).join(' ') || '',
    cta: lines[lines.length - 1] || 'Join the Community',
    discord: 'https://discord.com/invite/P97Dv3cDqG',
    socials: [
      { platform: 'tiktok', label: 'TikTok', handle: '@vdid.official', note: 'Community', url: 'https://www.tiktok.com/@vdid.official' },
      { platform: 'tiktok', label: 'TikTok', handle: '@vdid.tournament', note: 'Tournaments', url: 'https://www.tiktok.com/@vdid.tournament' },
      { platform: 'youtube', label: 'YouTube', handle: '@vdidofficial', note: 'Videos', url: 'https://www.youtube.com/@vdidofficial' },
    ],
    logo: logo ? image(path.join(dir, logo), { max: 900, trim: false }) : null,
  };
}

async function buildTournament() {
  const dir = path.join(ASSETS, 'vdid_tournament');
  const logoFile = (await files(path.join(dir, 'logo'), '.png'))[0];
  const histDir = path.join(dir, 'tournament_history');

  // Any image identical to a "to_be_update" placeholder is treated as "not yet available".
  for (const t of await dirs(histDir)) {
    const ph = (await files(path.join(histDir, t))).find((f) => /to_be_update/i.test(f));
    if (ph) placeholderHash = await md5(path.join(histDir, t, ph));
  }
  const isPlaceholder = async (p) => placeholderHash && (await md5(p)) === placeholderHash;

  const history = [];
  for (const id of await dirs(histDir)) {
    const tDir = path.join(histDir, id);
    const entry = {
      id,
      name: prettify(id),
      subtitle: TOURNAMENT_SUBTITLES[id] || '',
      status: 'tba',
      winners: [],
      participants: [],
    };

    for (const place of PLACES) {
      const f = (await files(path.join(tDir, 'winner', place.id), '.png'))[0];
      if (f) entry.winners.push({ ...place, image: image(path.join(tDir, 'winner', place.id, f), { max: 1600 }) });
    }

    for (const team of await dirs(path.join(tDir, 'participant'))) {
      const teamDir = path.join(tDir, 'participant', team);
      const logo = (await files(path.join(teamDir, 'team_logo'), '.png'))[0];
      const logoPath = logo && path.join(teamDir, 'team_logo', logo);
      const members = [];
      for (const m of await files(path.join(teamDir, 'team_member'), '.png')) {
        members.push(image(path.join(teamDir, 'team_member', m), { max: 900 }));
      }
      entry.participants.push({
        id: team,
        name: prettify(team),
        logo: logoPath && !(await isPlaceholder(logoPath)) ? image(logoPath, { max: 640 }) : null,
        members,
      });
    }

    if (entry.winners.length || entry.participants.length) entry.status = 'complete';
    history.push(entry);
  }
  // Completed events first, then upcoming collabs.
  history.sort((a, b) => (a.status === b.status ? 0 : a.status === 'complete' ? -1 : 1));

  return {
    logo: logoFile ? image(path.join(dir, 'logo', logoFile), { max: 1000 }) : null,
    history,
  };
}

async function buildAbilities(dir) {
  const out = [];
  for (const f of await files(dir, '.txt')) {
    const id = stem(f);
    const png = path.join(dir, id + '.png');
    out.push({
      id,
      name: prettify(id),
      icon: (await exists(png)) ? image(png, { max: 160, trim: false, quality: 90 }) : null,
      raw: await text(path.join(dir, f)),
    });
  }
  return out;
}

async function buildKillers() {
  const root = path.join(ASSETS, 'killer_introduction');
  const killers = [];
  for (const id of await dirs(root)) {
    const kDir = path.join(root, id);
    const sub = await dirs(kDir);
    const find = (re) => sub.find((s) => re.test(s));

    const iconDir = find(/^icon/);
    const icon = iconDir && (await files(path.join(kDir, iconDir), '.png'))[0];

    const descDir = find(/^desc/);
    const description = descDir ? paragraphs(await text(path.join(kDir, descDir, 'description.txt'))) : [];

    // Skills: folder name is sometimes misspelled ("skills_and_explantion").
    const skillDir = find(/^skill/);
    const rawSkills = skillDir ? await buildAbilities(path.join(kDir, skillDir)) : [];
    // Variants: "mask_up_alex_type" belongs to "mask_up".
    const skills = [];
    for (const s of rawSkills) {
      const parent = rawSkills.find((p) => p !== s && s.id.startsWith(p.id + '_'));
      if (parent) continue;
      const { body, meta } = splitMeta(s.raw, s.name);
      skills.push({ id: s.id, name: s.name, icon: s.icon, text: body, meta, variants: [] });
    }
    for (const s of rawSkills) {
      const parent = skills.find((p) => s.id !== p.id && s.id.startsWith(p.id + '_'));
      if (!parent) continue;
      const lines = s.raw.split('\n').map((l) => l.trim()).filter(Boolean);
      const hasTitle = lines.length > 1 && /:$/.test(lines[0]);
      parent.variants.push({
        id: s.id,
        name: prettify(s.id.slice(parent.id.length + 1).replace(/_type$/, '')),
        icon: s.icon,
        title: hasTitle ? lines[0].replace(/:$/, '') : 'Default',
        text: (hasTitle ? lines.slice(1) : lines).join('\n'),
      });
    }

    const perkDir = find(/^perk/);
    const perks = (perkDir ? await buildAbilities(path.join(kDir, perkDir)) : []).map((p) => {
      const { body, quote } = splitQuote(p.raw);
      return { id: p.id, name: p.name, icon: p.icon, text: body, quote };
    });

    const tipsDir = find(/^tips/);
    const tips = tipsDir ? parseTips(await text(path.join(kDir, tipsDir, 'tips_and_tricks.txt'))) : [];

    killers.push({
      id,
      name: prettify(id),
      icon: icon ? image(path.join(kDir, iconDir, icon), { max: 1100 }) : null,
      description,
      skills,
      perks,
      tips,
    });
  }
  return killers;
}

async function buildItems() {
  const root = path.join(ASSETS, 'item_introduction');
  const items = [];
  for (const id of await dirs(root)) {
    const iDir = path.join(root, id);
    const logo = (await files(iDir, '.png'))[0];
    const { body, quote } = splitQuote(await text(path.join(iDir, 'description.txt')));
    let accent = null;
    if (logo) {
      // The tile background colour (green / purple / gold) drives the 3D relic glow.
      // Sample just inside the corner, then brighten so it reads as a light colour.
      const { channels } = await sharp(path.join(iDir, logo))
        .extract({ left: 10, top: 10, width: 16, height: 16 })
        .stats();
      const rgb = channels.slice(0, 3).map((c) => c.mean);
      const k = 225 / Math.max(...rgb, 1);
      accent = '#' + rgb.map((v) => Math.round(Math.min(255, v * k)).toString(16).padStart(2, '0')).join('');
    }
    items.push({
      id,
      name: prettify(id),
      icon: logo ? image(path.join(iDir, logo), { max: 256, trim: false, quality: 92 }) : null,
      accent,
      description: paragraphs(body),
      quote,
      tips: parseTips(await text(path.join(iDir, 'tips_and_tricks.txt'))),
    });
  }
  return items;
}

/* Script checker screenshots, in walkthrough order. Unknown files are appended after these. */
const CHECKER_SHOTS = {
  front: { step: 'Ready', title: 'Prove your PC is clean', caption: 'Pick a scan mode, type your name and the scan code from the admin, then press Start scan.' },
  'checking progress': { step: 'Scanning', title: 'Watching Roblox activity', caption: 'Live console, scan stages and event counters while you keep playing normally.' },
  'result 1': { step: 'Result', title: 'Everything checked', caption: 'Ten checks with PASS / REVIEW status and a report ID to read out to the admin.' },
  detected: { step: 'Needs review', title: 'Executor detected', caption: 'Found executors, their loader trail and every piece of evidence — reviewed with the admin, never an automatic ban.' },
};

async function buildChecker() {
  const dir = path.join(ASSETS, 'script_checker');
  const order = Object.keys(CHECKER_SHOTS);
  const pngs = (await files(dir)).filter((f) => /\.(png|jpe?g|webp)$/i.test(f));
  pngs.sort((a, b) => {
    const ia = order.indexOf(stem(a).toLowerCase());
    const ib = order.indexOf(stem(b).toLowerCase());
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || natural(a, b);
  });
  return {
    version: 'v0.5.0-rc.1',
    download: 'https://drive.google.com/file/d/10XaVvqu3I9__7X_DE9wNYDE7n9S5S8By/view?usp=drive_link',
    contact: { username: 'chenca98', url: 'https://discord.com/users/1190184167485476874' },
    shots: pngs.map((f) => {
      const id = stem(f).toLowerCase();
      const info = CHECKER_SHOTS[id] ?? { step: prettify(id), title: prettify(id), caption: '' };
      return { id: id.replace(/\s+/g, '_'), ...info, image: image(path.join(dir, f), { max: 2000, trim: false, quality: 86 }) };
    }),
  };
}

/* ---------- icons + share image ---------- */
async function buildIcons() {
  const dir = path.join(ASSETS, 'landing_page');
  const logoFile = (await files(dir, '.png'))[0];
  if (!logoFile) return;
  const logo = path.join(dir, logoFile);
  const pub = path.join(ROOT, 'public');
  // The logo has dark baked-in corners; crop 3% so icons get clean edges.
  const meta = await sharp(logo).metadata();
  const inset = Math.round(Math.min(meta.width, meta.height) * 0.03);
  const square = await sharp(logo)
    .extract({ left: inset, top: inset, width: meta.width - inset * 2, height: meta.height - inset * 2 })
    .resize(1024, 1024, { fit: 'cover' })
    .png()
    .toBuffer();
  for (const [name, size] of [
    ['favicon-32.png', 32],
    ['apple-touch-icon.png', 180],
    ['icon-192.png', 192],
    ['icon-512.png', 512],
  ]) {
    await sharp(square).resize(size, size).png({ compressionLevel: 9, palette: true, quality: 90 }).toFile(path.join(pub, name));
  }

  // 1200×630 social share image: logo on the site's dark gradient (no text, so no font dependency).
  const W = 1200;
  const H = 630;
  const bg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
      <defs>
        <radialGradient id="g" cx="50%" cy="45%" r="60%">
          <stop offset="0" stop-color="#0f3b4a"/><stop offset="0.55" stop-color="#081325"/><stop offset="1" stop-color="#04060b"/>
        </radialGradient>
        <radialGradient id="h" cx="50%" cy="50%" r="50%">
          <stop offset="0" stop-color="#3fe3d2" stop-opacity="0.45"/><stop offset="1" stop-color="#3b6dff" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="100%" height="100%" fill="url(#g)"/>
      <circle cx="${W / 2}" cy="${H / 2}" r="300" fill="url(#h)"/>
    </svg>`,
  );
  const L = 440;
  const rounded = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${L}"><rect width="${L}" height="${L}" rx="${L * 0.18}"/></svg>`);
  const logoTile = await sharp(square)
    .resize(L, L)
    .composite([{ input: rounded, blend: 'dest-in' }])
    .png()
    .toBuffer();
  await sharp(bg)
    .composite([{ input: logoTile, left: (W - L) / 2, top: (H - L) / 2 }])
    .jpeg({ quality: 86, mozjpeg: true })
    .toFile(path.join(pub, 'og-image.jpg'));
}

/* ---------- main ---------- */
async function main() {
  const t0 = Date.now();
  await rm(MEDIA, { recursive: true, force: true });

  const data = {
    site: await buildLanding(),
    tournament: await buildTournament(),
    killers: await buildKillers(),
    items: await buildItems(),
    checker: await buildChecker(),
  };

  const meta = await runImageJobs();
  // Attach intrinsic sizes so the pages can reserve layout space.
  const sizes = {};
  for (const [out, m] of meta) sizes['/media/' + path.relative(MEDIA, out).split(path.sep).join('/')] = [m.w, m.h];
  data.sizes = sizes;

  await mkdir(path.join(ROOT, 'src', 'data'), { recursive: true });
  await writeFile(
    path.join(ROOT, 'src', 'data', 'generated.ts'),
    `// AUTO-GENERATED by scripts/build-assets.mjs from ./assets — do not edit by hand.\n` +
      `import type { SiteData } from './types';\n\n` +
      `const data: SiteData = ${JSON.stringify(data, null, 2)};\n\nexport default data;\n`,
  );

  // Plain JSON copy for scripts/prerender.mjs (Node can't import the .ts file).
  const cache = path.join(ROOT, 'node_modules', '.cache', 'vdid');
  await mkdir(cache, { recursive: true });
  await writeFile(path.join(cache, 'data.json'), JSON.stringify(data));

  await buildIcons();

  const teams = data.tournament.history.reduce((n, t) => n + t.participants.length, 0);
  console.log(
    `✔ built in ${((Date.now() - t0) / 1000).toFixed(1)}s — ${imageJobs.length} images, ` +
      `${data.killers.length} killers, ${data.items.length} items, ${teams} teams`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
