import { TransitionLink } from '../components/ui';
import { useAmbientColors } from '../hooks';

/** Rendered for unknown client-side routes; the server returns dist/404.html with a real 404 status. */
export default function NotFound() {
  useAmbientColors('#ff2e4d', '#3b6dff');
  return (
    <section className="section" style={{ minHeight: '70vh', display: 'grid', placeItems: 'center', textAlign: 'center' }}>
      <div className="wrap" style={{ display: 'grid', gap: 20, justifyItems: 'center', paddingTop: 'var(--nav-h)' }}>
        <span className="eyebrow">Error 404</span>
        <h1 className="h-display h-xl">
          Lost in the <span className="grad-text">district</span>
        </h1>
        <p className="lead">This page doesn't exist. The killer might have taken it.</p>
        <TransitionLink className="btn btn--primary btn--lg" to="/">
          Back to home
        </TransitionLink>
      </div>
    </section>
  );
}
