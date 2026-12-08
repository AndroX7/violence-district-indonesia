/**
 * App shell: persistent WebGL ambient background, page curtain, nav + mobile
 * menu, footer, custom cursor and the global tilt / magnetic interactions.
 */
import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AmbientContext, useSeo } from '../hooks';
import { finePointer, PAGES, prefersReducedMotion, site } from '../lib/site';
import { createAmbient, type Ambient } from '../three/ambient';
import { DiscordButton, LightboxProvider, SocialLinks, TransitionLink } from './ui';

export default function Layout() {
  const ambientCanvas = useRef<HTMLCanvasElement>(null);
  const ambient = useRef<Ambient | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { pathname } = useLocation();
  // Top-level section ("killers" for /killers/the-veil): switching killers must not reset scroll.
  const section = pathname.split('/')[1] ?? '';
  useSeo();
  const isActive = (to: string) => (to === '/' ? pathname === '/' : `/${section}` === to);

  /* ambient background lives for the whole session */
  useEffect(() => {
    ambient.current = createAmbient(ambientCanvas.current!);
    return () => {
      ambient.current?.dispose();
      ambient.current = null;
    };
  }, []);

  /* curtain: fade out once loaded; after each route change, drop it and reset scroll */
  useEffect(() => {
    document.getElementById('boot')?.remove();
    const ready = () => requestAnimationFrame(() => document.body.classList.add('is-ready'));
    if (document.readyState === 'complete') ready();
    else addEventListener('load', ready, { once: true });
    const t = setTimeout(ready, 2500);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    document.body.classList.remove('is-leaving');
    setMenuOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (!location.hash) scrollTo(0, 0);
  }, [section]);

  useEffect(() => {
    const onScroll = () => setScrolled(scrollY > 30);
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    document.body.classList.toggle('menu-open', menuOpen);
    document.documentElement.style.overflow = menuOpen ? 'hidden' : '';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [menuOpen]);

  useGlobalInteractions();

  return (
    <AmbientContext.Provider value={ambient}>
      <LightboxProvider>
        <canvas id="ambient" ref={ambientCanvas} aria-hidden="true" />
        <div className="curtain" aria-hidden="true">
          {site.logo && <img src={site.logo} alt="" />}
        </div>

        <header className={`nav${scrolled ? ' is-scrolled' : ''}`}>
            <div className="wrap nav__inner">
              <TransitionLink className="brand" to="/" aria-label="VDID home">
                {site.logo && <img src={site.logo} alt="" width={40} height={40} />}
                <span>VDID</span>
              </TransitionLink>
              <nav className="nav__links" aria-label="Main">
                {PAGES.map((p) => (
                  <TransitionLink key={p.id} to={p.to} className={`nav__link${isActive(p.to) ? ' is-active' : ''}`} aria-current={isActive(p.to) ? 'page' : undefined}>
                    {p.label}
                  </TransitionLink>
                ))}
              </nav>
              <div className="nav__cta">
                <DiscordButton href={site.discord} label="Join Discord" size="sm" magnetic />
                <button
                  className="burger"
                  type="button"
                  aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                  aria-expanded={menuOpen}
                  aria-controls="menu"
                  onClick={() => setMenuOpen((o) => !o)}
                >
                  <span />
                  <span />
                  <span />
                </button>
              </div>
            </div>
          </header>

          <div className="menu" id="menu" aria-hidden={!menuOpen}>
            {PAGES.map((p, i) => (
              <TransitionLink key={p.id} to={p.to} className={`menu__link${isActive(p.to) ? ' is-active' : ''}`} style={{ transitionDelay: `${0.12 + i * 0.06}s` }} onClick={() => pathname === p.to && setMenuOpen(false)}>
                <small>0{i + 1}</small>
                {p.label}
              </TransitionLink>
            ))}
            <DiscordButton href={site.discord} label={site.cta} size="lg" />
            <SocialLinks className="menu__socials" />
          </div>

        <main id="main">
          <Outlet />
        </main>

        <Footer />
        {finePointer && !prefersReducedMotion && <Cursor />}
      </LightboxProvider>
    </AmbientContext.Provider>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer__grid">
          <div>
            <TransitionLink className="brand" to="/">
              {site.logo && <img src={site.logo} alt="" width={40} height={40} />}
              <span>VDID</span>
            </TransitionLink>
            <p className="footer__about">
              {site.tagline} {site.title} — a community for Violence District players in Indonesia.
            </p>
            <DiscordButton href={site.discord} label="Join our Discord" size="sm" />
            <SocialLinks className="footer__socials" />
          </div>
          <div>
            <h4>Explore</h4>
            <ul>
              {PAGES.map((p) => (
                <li key={p.id}>
                  <TransitionLink to={p.to}>{p.label}</TransitionLink>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4>Community</h4>
            <ul>
              <li>
                <a href={site.discord} target="_blank" rel="noopener">
                  Discord server
                </a>
              </li>
              {site.socials.map((s) => (
                <li key={s.url}>
                  <a href={s.url} target="_blank" rel="noopener me">
                    {s.label} {s.handle}
                  </a>
                </li>
              ))}
              <li>
                <TransitionLink to="/tournament">Tournament history</TransitionLink>
              </li>
              <li>
                <TransitionLink to="/killers">Killer guides</TransitionLink>
              </li>
              <li>
                <TransitionLink to="/items">Item guides</TransitionLink>
              </li>
            </ul>
          </div>
        </div>
        <div className="footer__bottom">
          <span>© {new Date().getFullYear()} Violence District Indonesia (VDID)</span>
          <span>Fan community · not affiliated with the game developers</span>
        </div>
      </div>
    </footer>
  );
}

function Cursor() {
  const ring = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let x = innerWidth / 2;
    let y = innerHeight / 2;
    let rx = x;
    let ry = y;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      if (dot.current) dot.current.style.transform = `translate(${x}px, ${y}px)`;
    };
    const onOver = (e: PointerEvent) => ring.current?.classList.toggle('is-hover', !!(e.target as Element).closest?.('a, button, [data-hover], input'));
    const tick = () => {
      rx += (x - rx) * 0.18;
      ry += (y - ry) * 0.18;
      if (ring.current) ring.current.style.transform = `translate(${rx}px, ${ry}px)`;
      raf = requestAnimationFrame(tick);
    };
    tick();
    addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerover', onOver);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerover', onOver);
    };
  }, []);
  return (
    <>
      <div className="cursor" ref={ring} aria-hidden="true" />
      <div className="cursor-dot" ref={dot} aria-hidden="true" />
    </>
  );
}

/** Delegated 3D tilt ([data-tilt]) and magnetic buttons ([data-magnetic]). */
function useGlobalInteractions() {
  useEffect(() => {
    if (!finePointer || prefersReducedMotion) return;
    let current: HTMLElement | null = null;
    const reset = (el: HTMLElement) => {
      el.classList.remove('is-tilting');
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    };
    const onMove = (e: PointerEvent) => {
      const el = (e.target as Element).closest?.<HTMLElement>('[data-tilt]') ?? null;
      if (current && current !== el) reset(current);
      current = el;
      if (el) {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        const max = Number(el.dataset.tilt) || 8;
        el.classList.add('is-tilting');
        el.style.setProperty('--ry', `${(px - 0.5) * max * 2}deg`);
        el.style.setProperty('--rx', `${(0.5 - py) * max * 2}deg`);
        el.style.setProperty('--gx', `${px * 100}%`);
        el.style.setProperty('--gy', `${py * 100}%`);
      }
      document.querySelectorAll<HTMLElement>('[data-magnetic]').forEach((m) => {
        const r = m.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        const reach = Math.max(r.width, r.height) * 0.9;
        m.style.transform = Math.hypot(dx, dy) < reach ? `translate(${dx * 0.22}px, ${dy * 0.3}px)` : '';
      });
    };
    document.addEventListener('pointermove', onMove);
    return () => document.removeEventListener('pointermove', onMove);
  }, []);
}
