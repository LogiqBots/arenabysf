import { Link } from 'react-router-dom';
import { useSeo } from '../hooks/useSeo.js';
import { useApi } from '../hooks/useApi.js';
import { ProductGrid } from '../components/ProductCard.jsx';
import { useFadeIn } from '../components/ui.jsx';

export default function NotFound({ title, text }) {
  useSeo({ title: title || 'Page not found', noindex: true });
  const { data: picks } = useApi('/popular');
  useFadeIn([picks]);
  return (
    <div className="container">
      <div className="empty-state nf" style={{ margin: '60px auto 30px' }}>
        <img src="/assets/img/logo-icon.webp" width="96" height="96" alt="" />
        <h1>{title || 'This page left the arena'}</h1>
        <p className="muted">{text || 'We could not find the page you were looking for. It may have been moved, or the link may be wrong.'}</p>
        <div className="nf-ctas">
          <Link className="btn btn-primary" to="/shop">Browse the Collection</Link>
          <Link className="btn btn-outline" to="/">Back to Home</Link>
        </div>
      </div>
      {picks?.length > 0 && (
        <section className="section-sm">
          <h2 style={{ fontSize: '1.5rem' }}>Popular pieces</h2>
          <ProductGrid products={picks} />
        </section>
      )}
    </div>
  );
}
