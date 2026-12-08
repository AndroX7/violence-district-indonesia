import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon, type IconName } from '../components/Icon';
import { CountUp, DiscordButton, SocialLinks, TransitionLink } from '../components/ui';
import type { Killer } from '../data/types';
import { useAmbientColors, useReveal, useTransitionNavigate } from '../hooks';
import { slugOf } from '../seo/meta';
import { items, killers, sizes, site, tournament } from '../lib/site';
import { createHeroScene } from '../three/heroScene';

const teams = tournament.history.flatMap((t) => t.participants);
const players = teams.reduce((n, t) => n + t.members.length, 0);

const PILLARS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'users', title: 'Meet new teammates', text: 'Find people to queue with — from first-timers to veterans.' },
  { icon: 'crown', title: 'Climb the ranks together', text: 'Practice, share strategies and push higher as a squad.' },
  { icon: 'sparkle', title: 'Kick back with casual games', text: 'Join a community fun match when you just want to play.' },
  { icon: 'trophy', title: 'Bring your squad to a tournament', text: 'Compete on stage in VDID tournaments and collabs.' },
];

export default function Home() {
  useAmbientColors('#3fe3d2', '#3b6dff');
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);

  return (
    <div ref={root}>
      <Hero />

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="stats" data-reveal>
            {[
              { n: teams.length, label: 'Teams competed' },
              { n: players, label: 'Players on stage' },
              { n: killers.length, label: 'Killer guides' },
              { n: items.length, label: 'Item guides' },
            ].map((s) => (
              <div className="stat" key={s.label}>
                <span className="stat__num grad-text">
                  <CountUp to={s.n} />
                </span>
                <span className="stat__label">{s.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <Explore />

      <section className="section">
        <div className="wrap about">
          <div className="section-head" style={{ margin: 0 }}>
            <span className="eyebrow" data-reveal>
              Why VDID
            </span>
            <h2 className="h-display h-lg" data-reveal style={{ '--d': 1 } as React.CSSProperties}>
              There's a place <br />
              <span className="grad-text">for you here</span>
            </h2>
            <p className="lead" data-reveal style={{ '--d': 2 } as React.CSSProperties}>
              {site.intro}
            </p>
          </div>
          <div className="about__pillars">
            {PILLARS.map((p, i) => (
              <div className="card pillar" data-reveal="right" style={{ '--d': i } as React.CSSProperties} key={p.title}>
                <div className="pillar__icon">
                  <Icon name={p.icon} />
                </div>
                <div>
                  <h3>{p.title}</h3>
                  <p>{p.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section" id="join">
        <div className="wrap">
          <div className="discord-band" data-reveal="zoom">
            <div>
              <span className="eyebrow" style={{ color: '#aab3ff' }}>
                Discord
              </span>
              <h2 className="h-display h-lg">
                Find your squad.
                <br />
                Play your way.
              </h2>
              <p className="lead">Jump into the VDID Discord to find teammates, join community fun matches and get notified about the next tournament.</p>
              <div className="hero__actions" style={{ marginTop: 26 }}>
                <DiscordButton href={site.discord} label={site.cta} size="lg" magnetic />
              </div>
              <a className="discord-band__url" href={site.discord} target="_blank" rel="noopener">
                {site.discord.replace(/^https?:\/\//, '')}
              </a>
              <p className="discord-band__follow">Follow us for highlights, clips and tournament updates</p>
              <SocialLinks variant="cards" />
            </div>
            <a className="discord-band__logo" href={site.discord} target="_blank" rel="noopener" aria-label="Open the VDID Discord">
              <Icon name="discord" />
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}

function Hero() {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const [tipKiller, setTipKiller] = useState<Killer | null>(null);
  const [noGl, setNoGl] = useState(false);
  const go = useTransitionNavigate();

  useEffect(() => {
    if (!site.logo) return;
    const scene = createHeroScene(stage.current!, canvas.current!, {
      logo: site.logo,
      killers,
      sizes,
      onHover: (k, x, y) => {
        setTipKiller(k);
        if (k && tip.current) {
          tip.current.style.left = `${x}px`;
          tip.current.style.top = `${y}px`;
        }
      },
      onSelect: (k) => go(`/killers/${slugOf(k.id)}`),
    });
    if (!scene) setNoGl(true);
    return () => scene?.dispose();
  }, [go]);

  return (
    <section className="hero" id="top">
      <div className="hero__gl gl-stage" ref={stage}>
        <canvas ref={canvas} role="img" aria-label="Interactive 3D VDID emblem with orbiting killers. Drag to spin, click a killer to open its guide." />
        {noGl && site.logo && (
          <img
            src={site.logo}
            alt="VDID"
            style={{ position: 'absolute', right: '8%', top: '50%', width: 'min(38vw,420px)', transform: 'translateY(-50%)', borderRadius: '22%' }}
          />
        )}
      </div>
      <div className={`orbit-tip${tipKiller ? ' is-on' : ''}`} ref={tip} aria-hidden="true">
        <small>Open guide</small>
        {tipKiller?.name}
      </div>
      <div className="wrap hero__content">
        <div className="hero__text">
          <span className="eyebrow">Indonesia · Community</span>
          <h1 className="h-display hero__title">
            {['Violence', 'District', 'Indonesia'].map((w, i) => (
              // The trailing space keeps the heading readable as "Violence District Indonesia" for crawlers.
              <span className="line" key={w}>
                <span className={i === 1 ? 'grad-text' : undefined} style={{ '--d': i } as React.CSSProperties}>
                  {w}
                </span>{' '}
              </span>
            ))}
          </h1>
          <p className="hero__tagline">{site.tagline}</p>
          <p className="lead">{site.intro}</p>
          <div className="hero__actions">
            <DiscordButton href={site.discord} label={site.cta} size="lg" magnetic />
            <a className="btn btn--lg" href="#explore">
              Explore the District
            </a>
          </div>
        </div>
      </div>
      <div className="hero__hint" aria-hidden="true">
        <i />
        Scroll
      </div>
    </section>
  );
}

function Explore() {
  // Random trio of killers for the card, picked once per mount.
  const picks = useMemo(() => [...killers].filter((k) => k.icon).sort(() => Math.random() - 0.5).slice(0, 3), []);
  const cards = [
    {
      to: '/tournament',
      title: 'Tournament',
      text: `${tournament.history.length} tournaments, ${teams.length} teams and ${players} players. Champions, podiums and every roster.`,
      media: tournament.logo && <img src={tournament.logo} alt="VDID Tournament logo" loading="lazy" />,
    },
    {
      to: '/killers',
      title: 'Killers',
      text: `${killers.length} killers with lore, powers, perks and tips for both sides of the hunt.`,
      media: (
        <div className="stack">
          {picks.map((k) => (
            <img key={k.id} src={k.icon!} alt={k.name} loading="lazy" />
          ))}
        </div>
      ),
    },
    {
      to: '/items',
      title: 'Items',
      text: `${items.length} survivor items explained, from the Flashlight to the Twist of Fate.`,
      media: (
        <div className="tiles">
          {items.slice(0, 8).map((it, i) => (
            <img key={it.id} src={it.icon ?? ''} alt={it.name} style={{ '--n': i } as React.CSSProperties} loading="lazy" />
          ))}
        </div>
      ),
    },
  ];
  return (
    <section className="section" id="explore">
      <div className="wrap">
        <div className="section-head">
          <span className="eyebrow" data-reveal>
            Explore
          </span>
          <h2 className="h-display h-lg" data-reveal style={{ '--d': 1 } as React.CSSProperties}>
            Enter the <span className="grad-text">District</span>
          </h2>
          <p className="lead" data-reveal style={{ '--d': 2 } as React.CSSProperties}>
            Relive our tournaments, study every killer's power and perks, and master the items that keep survivors alive.
          </p>
        </div>
        <div className="explore">
          {cards.map((c, i) => (
            <TransitionLink key={c.to} className="card explore-card" to={c.to} data-tilt="7" data-reveal style={{ '--d': i } as React.CSSProperties}>
              <span className="explore-card__num">0{i + 1}</span>
              <div className="explore-card__media">{c.media}</div>
              <div className="explore-card__body">
                <h3>{c.title}</h3>
                <p>{c.text}</p>
                <span className="explore-card__go">
                  Open {c.title.toLowerCase()} <Icon name="arrowRight" />
                </span>
              </div>
            </TransitionLink>
          ))}
        </div>
      </div>
    </section>
  );
}
