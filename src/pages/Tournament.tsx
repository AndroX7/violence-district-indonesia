import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { DiscordButton, SocialLinks, Tabs, useLightbox } from '../components/ui';
import type { Team, TournamentEvent, Winner } from '../data/types';
import { replaceHash, useAmbientColors, useReveal } from '../hooks';
import { site, sizes, tournament } from '../lib/site';
import { createCarousel, type Carousel } from '../three/carousel3d';
import { createTournamentEmblem } from '../three/tournamentEmblem';

const events = tournament.history;
const allTeams = events.flatMap((t) => t.participants);
const allPlayers = allTeams.reduce((n, t) => n + t.members.length, 0);
const css = (vars: Record<string, string | number>) => vars as React.CSSProperties;

export default function Tournament() {
  useAmbientColors('#3fe3d2', '#f7c65a');
  const { hash } = useLocation();
  const [eventId, setEventId] = useState(() => (events.find((t) => `#${t.id}` === hash) ?? events[0]).id);
  const event = events.find((t) => t.id === eventId)!;
  const root = useRef<HTMLDivElement>(null);
  useReveal(root, [eventId]);

  const select = (id: string) => {
    setEventId(id);
    replaceHash(id);
  };

  return (
    <div ref={root}>
      <section className="page-hero">
        <div className="wrap page-hero__grid">
          <div className="page-hero__text">
            <span className="eyebrow" data-reveal>
              VDID Tournament
            </span>
            <h1 className="h-display h-xl" data-reveal style={css({ '--d': 1 })}>
              Hall of <br />
              <span className="grad-text">Champions</span>
            </h1>
            <p className="lead" data-reveal style={css({ '--d': 2 })}>
              Every squad that stepped into the district, every podium finish and every MVP. Pick a tournament, then spin through each team's roster.
            </p>
            <div className="t-meta" data-reveal style={css({ '--d': 3, justifyContent: 'flex-start' })}>
              <span className="chip">
                <Icon name="trophy" />
                <b>{events.length}</b>&nbsp;tournaments
              </span>
              <span className="chip">
                <Icon name="users" />
                <b>{allTeams.length}</b>&nbsp;teams
              </span>
              <span className="chip">
                <Icon name="sparkle" />
                <b>{allPlayers}</b>&nbsp;players
              </span>
            </div>
            <div className="hero__actions" data-reveal style={css({ '--d': 4 })}>
              <a className="btn btn--primary btn--lg" href="#history">
                View history
              </a>
              <DiscordButton href={site.discord} label="Get updates" size="lg" />
            </div>
            <div data-reveal style={css({ '--d': 5 })}>
              <SocialLinks filter={(s) => /tournament/i.test(s.handle) || s.platform === 'youtube'} />
            </div>
          </div>
          <Emblem />
        </div>
      </section>

      <section className="section" id="history" style={{ paddingTop: 'clamp(30px, 5vw, 60px)' }}>
        <div className="wrap">
          <div className="section-head section-head--center">
            <span className="eyebrow" data-reveal>
              Tournament history
            </span>
            <h2 className="h-display h-lg" data-reveal style={css({ '--d': 1 })}>
              {event.name}
            </h2>
            <p className="lead" data-reveal style={css({ '--d': 2 })}>
              {event.subtitle}
            </p>
          </div>
          <div className="t-switch" data-reveal style={css({ '--d': 3 })}>
            <Tabs label="Tournaments" value={eventId} onChange={select} items={events.map((t) => ({ id: t.id, label: `${t.name}${t.status === 'tba' ? ' · Soon' : ''}` }))} />
          </div>
          <div aria-live="polite" key={event.id}>
            {event.status === 'complete' ? <Completed event={event} /> : <Tba event={event} />}
          </div>
        </div>
      </section>
    </div>
  );
}

function Emblem() {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [noGl, setNoGl] = useState(false);
  useEffect(() => {
    const logo = tournament.logo;
    if (!logo) return;
    const scene = createTournamentEmblem(stage.current!, canvas.current!, logo, sizes[logo] ?? [1, 1]);
    if (!scene) setNoGl(true);
    return () => scene?.dispose();
  }, []);
  return (
    <div className="page-hero__gl gl-stage" ref={stage} data-reveal="zoom">
      <canvas ref={canvas} role="img" aria-label="3D VDID Tournament emblem. Drag to rotate." />
      {noGl && tournament.logo && <img src={tournament.logo} alt="VDID Tournament" style={{ width: '80%', height: '100%', objectFit: 'contain', margin: 'auto' }} />}
    </div>
  );
}

/* ---------- completed tournament ---------- */
function WinnerCard({ w, n }: { w: Winner; n: number }) {
  const lightbox = useLightbox();
  return (
    <button className="winner" type="button" data-rank={w.rank} data-tilt="6" style={css({ '--n': n })} aria-label={`View ${w.label} full size`} onClick={() => lightbox(w.image, w.label)}>
      <div className="winner__img">
        <img src={w.image} alt={`${w.label} — team photo`} loading="lazy" />
      </div>
      <div className="winner__foot">
        <span className="winner__place">{w.label}</span>
        <span className="medal">{w.rank === 4 ? <Icon name="skull" /> : w.rank === 1 ? <Icon name="crown" /> : w.rank}</span>
      </div>
    </button>
  );
}

function Completed({ event }: { event: TournamentEvent }) {
  const byRank = Object.fromEntries(event.winners.map((w) => [w.rank, w])) as Record<number, Winner | undefined>;
  const podium = [2, 1, 3].filter((r) => byRank[r]);
  const mvp = byRank[4];
  return (
    <>
      {podium.length > 0 && (
        <div>
          <div className="section-head section-head--center" style={{ marginBottom: 32 }}>
            <span className="eyebrow" data-reveal>
              Podium
            </span>
            <h3 className="h-display h-md" data-reveal style={css({ '--d': 1 })}>
              The <span className="grad-text">winners</span>
            </h3>
          </div>
          <div className="podium">
            {podium.map((r, i) => (
              <div data-rank={r} data-reveal style={css({ '--d': i + 1 })} key={r}>
                <WinnerCard w={byRank[r]!} n={i} />
                <div className="podium__step" aria-hidden="true">
                  {r}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {mvp && (
        <div className="card mvp" data-reveal>
          <div>
            <span className="eyebrow" style={{ color: 'var(--blood)' }}>
              Special award
            </span>
            <h3 className="h-display h-md">
              MVP <span style={{ color: 'var(--blood)' }}>Killer</span>
            </h3>
            <p className="lead">The most feared player of the tournament — the killer who dominated the most rounds.</p>
          </div>
          <WinnerCard w={mvp} n={3} />
        </div>
      )}
      {event.participants.length > 0 && <Spotlight teams={event.participants} />}
    </>
  );
}

/** Team picker + the WebGL members carousel. */
function Spotlight({ teams }: { teams: Team[] }) {
  const lightbox = useLightbox();
  const [teamIdx, setTeamIdx] = useState(0);
  const [member, setMember] = useState(0);
  const [auto, setAuto] = useState(true);
  const [noGl, setNoGl] = useState(false);
  const stageEl = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const carousel = useRef<Carousel | null>(null);
  const spotlightEl = useRef<HTMLDivElement>(null);
  const team = teams[teamIdx];
  const teamRef = useRef(team);
  teamRef.current = team;

  useEffect(() => {
    const c = createCarousel(stageEl.current!, canvas.current!, {
      onChange: (i) => setMember(i),
      onOpen: (i, url) => lightbox(url, `${teamRef.current.name} — member ${i + 1}`),
    });
    if (!c) setNoGl(true);
    carousel.current = c;
    setAuto(c?.auto ?? false);
    return () => {
      c?.dispose();
      carousel.current = null;
    };
  }, [lightbox]);

  useEffect(() => {
    setMember(0);
    carousel.current?.setItems(team.members, 0);
  }, [team]);

  // CSS fallback auto-advance when WebGL is unavailable.
  const step = useCallback(
    (d: number) => {
      if (carousel.current) d > 0 ? carousel.current.next() : carousel.current.prev();
      else setMember((m) => (m + d + team.members.length) % team.members.length);
    },
    [team],
  );
  useEffect(() => {
    if (!noGl || !auto) return;
    const t = setInterval(() => step(1), 3000);
    return () => clearInterval(t);
  }, [noGl, auto, step]);

  const toggleAuto = () => {
    carousel.current?.setAuto(!auto);
    setAuto(!auto);
  };

  return (
    <div style={{ marginTop: 'clamp(70px,9vw,120px)' }}>
      <div className="section-head section-head--center">
        <span className="eyebrow" data-reveal>
          Participants
        </span>
        <h3 className="h-display h-lg" data-reveal style={css({ '--d': 1 })}>
          Team <span className="grad-text">spotlight</span>
        </h3>
        <p className="lead" data-reveal style={css({ '--d': 2 })}>
          {teams.length} teams entered. Pick a team and spin through its roster — drag, swipe or use the arrows.
        </p>
      </div>
      <div className="spotlight" data-reveal ref={spotlightEl}>
        <div className="card spotlight__panel">
          <div className="spotlight__logo" key={team.id}>
            {team.logo ? (
              <img src={team.logo} alt={`${team.name} logo`} />
            ) : (
              <>
                <span className="monogram">{team.name[0]}</span>
                <small>Logo coming soon</small>
              </>
            )}
          </div>
          <div>
            <h4 className="spotlight__name">{team.name}</h4>
            <div className="spotlight__counter" aria-live="polite">
              <span>Member</span>
              <b>{member + 1}</b>
              <span>/ {team.members.length}</span>
            </div>
          </div>
          <p className="lead" style={{ fontSize: '.95rem' }}>
            Click the front card to view the full image.
          </p>
          <div className="spotlight__controls">
            <button className="icon-btn" type="button" aria-label="Previous member" onClick={() => step(-1)}>
              <Icon name="chevronLeft" />
            </button>
            <button className="icon-btn" type="button" aria-label="Next member" onClick={() => step(1)}>
              <Icon name="chevronRight" />
            </button>
            <button className="icon-btn spin-toggle" type="button" aria-pressed={auto} aria-label="Toggle auto spin" onClick={toggleAuto}>
              <Icon name={auto ? 'pause' : 'play'} />
            </button>
          </div>
        </div>
        <div className="spotlight__stage">
          <div className="gl-stage" ref={stageEl} tabIndex={0}>
            <canvas ref={canvas} role="img" aria-label="Rotating 3D carousel of team members. Drag or swipe to spin." />
            {noGl && (
              <div className="css-carousel">
                <img src={team.members[member]} alt={`${team.name} member ${member + 1}`} onClick={() => lightbox(team.members[member], `${team.name} — member ${member + 1}`)} />
              </div>
            )}
          </div>
          <div className="dots">
            {team.members.map((_, k) => (
              <button key={k} type="button" aria-label={`Member ${k + 1}`} aria-current={k === member} onClick={() => (carousel.current ? carousel.current.goTo(k) : setMember(k))} />
            ))}
          </div>
          <span className="stage-hint">
            <Icon name="drag" /> Drag to spin
          </span>
        </div>
      </div>
      <div className="team-rail" role="group" aria-label="Choose a team">
        {teams.map((p, i) => (
          <button
            key={p.id}
            className="team-chip"
            type="button"
            aria-pressed={i === teamIdx}
            aria-label={p.name}
            data-reveal
            style={css({ '--d': i % 8 })}
            onClick={() => {
              setTeamIdx(i);
              if (innerWidth < 1100) spotlightEl.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }}
          >
            {p.logo ? <img src={p.logo} alt="" loading="lazy" /> : <span className="mono">{p.name[0]}</span>}
            <span className="label">{p.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------- upcoming / TBA ---------- */
function Tba({ event }: { event: TournamentEvent }) {
  const organizer = event.subtitle.match(/organized by (.+)$/i)?.[1];
  return (
    <div className="card tba" data-reveal="zoom">
      <span className="stamp">To be updated</span>
      <h3 className="h-display h-md">{event.name}</h3>
      <p className="lead">
        {organizer ? (
          <>
            Organized by <b style={{ color: 'var(--text)' }}>{organizer}</b>.
          </>
        ) : (
          'Details for this tournament are on the way.'
        )}{' '}
        Brackets, teams and results will appear here once they are announced.
      </p>
      <DiscordButton href={site.discord} label="Get notified on Discord" size="lg" />
      <SocialLinks variant="cards" filter={(s) => /tournament/i.test(s.handle) || s.platform === 'youtube'} />
    </div>
  );
}
