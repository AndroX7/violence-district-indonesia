# VDID — Violence District Indonesia

Website komunitas VDID — **React 19 + TypeScript + Vite + three.js (WebGL)**.

| Route | Sumber aset | Isi |
| --- | --- | --- |
| `/` | `assets/landing_page` | Hero 3D (emblem VDID + killer yang mengorbit, bisa di-drag & diklik), statistik, link Discord |
| `/tournament` | `assets/vdid_tournament` | Emblem turnamen 3D, podium juara + MVP Killer, **Team Spotlight**: carousel 3D berputar untuk foto member tiap tim |
| `/killers` | `assets/killer_introduction` | Stage 3D dengan efek burn/dissolve, roster, dossier: Lore · Power (+ Mask Roulette) · Perks (toggle Tier I/II/III) · Tips |
| `/items` | `assets/item_introduction` | Item sebagai relic 3D yang bisa diputar, pencarian, cooldown, tips |
| `/script-checker` | `assets/script_checker` | VDID Script Checker: scan core 3D (progress scan + laser), galeri screenshot 3D melengkung (drag / klik untuk zoom), mode scan, cara pakai, link download & kontak developer |

Setiap killer dan item punya URL sendiri: `/killers/the-veil`, `/items/flashlight` (link lama `#the_veil` otomatis dialihkan).

## Perintah

```bash
npm install
npm run dev        # proses aset + dev server → http://localhost:5173
npm run build      # proses aset + typecheck + build produksi + prerender SEO ke dist/
npm run preview    # serve hasil build
npm run typecheck
```

## Menambah / mengubah konten

Semua konten dibaca dari `assets/`. Tambah folder baru (killer, item, tim, atau turnamen) dengan struktur yang sama, lalu jalankan `npm run dev` / `npm run build` (atau `npm run assets` saja). `scripts/build-assets.mjs` akan:

- mengonversi gambar ke WebP yang sudah di-trim & dikompres ke `public/media/` (aset asli tidak diubah),
- membaca semua `.txt` dan menghasilkan `src/data/generated.ts` (bertipe sesuai `src/data/types.ts`).

Kedua output itu generated dan ada di `.gitignore`. Nama tampilan yang tidak bisa ditebak dari nama folder (mis. `clwn` → `CLWN`) diatur di `NAME_OVERRIDES` dalam `scripts/build-assets.mjs`.

## Struktur

```
src/
  main.tsx, App.tsx          entry + routing (halaman di-lazy-load)
  components/                Layout (nav, menu, footer, curtain, cursor, background), ui (Tabs, Lightbox, TransitionLink, …), Icon
  pages/                     Home, Tournament, Killers, Items
  three/                     scene WebGL: ambient, heroScene, tournamentEmblem, carousel3d, killerStage, itemRelic
  lib/                       gl.ts (helper three.js), format.ts (teks → HTML aman), site.ts (data + konfigurasi)
  hooks/                     useReveal, useAmbientColors, useTransitionNavigate, …
  data/                      types.ts + generated.ts
  styles/global.css          design system
```

Setiap scene three.js adalah fungsi `create…()` yang mengembalikan handle dengan `dispose()`; komponen React membuatnya di `useEffect` dan membersihkannya saat unmount, jadi konteks WebGL tidak bocor saat pindah halaman.

## SEO

`npm run build` menjalankan `scripts/prerender.mjs` setelah Vite. Script ini membuat file HTML statis untuk **setiap route** (home, tournament, 9 killer, 11 item, halaman daftar) berisi title, meta description, canonical, Open Graph/Twitter card, JSON-LD (Organization, WebSite, BreadcrumbList, ItemList) dan konten teks yang bisa dibaca crawler tanpa JavaScript. Ikut dibuat juga `sitemap.xml`, `robots.txt` dan `404.html` (status 404 asli, `noindex`).

- Metadata semua halaman ada di satu tempat: `src/seo/meta.js` (dipakai app dan prerender).
- Domain untuk canonical/sitemap diambil dari env `SITE_URL`, lalu dari domain produksi Vercel (`VERCEL_PROJECT_PRODUCTION_URL`, otomatis mengikuti custom domain), lalu fallback `https://violence-district-indonesia.vercel.app`.
- Favicon, apple-touch-icon, icon PWA dan `og-image.jpg` (1200×630) dibuat otomatis dari logo di `assets/landing_page`.

## Deploy

Deploy ke Vercel (preset Vite, output `dist`). `vercel.json` mengaktifkan `cleanUrls` sehingga `/killers/the-veil` dilayani dari `dist/killers/the-veil.html`, dan URL yang tidak ada mendapat `404.html`.
