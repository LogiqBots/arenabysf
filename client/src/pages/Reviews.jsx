import { Link, useSearchParams } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { useSeo } from '../hooks/useSeo.js';
import { useApi } from '../hooks/useApi.js';
import { countryFlag, initials } from '../lib/format.js';
import { Stars, Pagination, Loading, useFadeIn } from '../components/ui.jsx';

export default function Reviews() {
  const [params] = useSearchParams();
  const page = Math.max(1, parseInt(params.get('page'), 10) || 1);
  useSeo({ title: 'Customer Reviews' + (page > 1 ? ` – Page ${page}` : ''), description: 'Read reviews of ARENA by SF show jackets and western show shirts from riders, and share your own after your next show.', canonical: page > 1 ? `/reviews?page=${page}` : '/reviews' });
  const { settings } = useStore();
  const { data } = useApi(`/reviews?page=${page}`);
  useFadeIn([data]);
  const etsy = settings.etsy_url;
  return (
    <>
      <section className="page-hero"><div className="container">
        <nav className="breadcrumb"><Link to="/">Home</Link><span className="sep">›</span><span>Reviews</span></nav>
        <h1>Customer Reviews</h1>
        {data?.total ? <p><Stars rating={data.avg} /> <b className="gold">{data.avg.toFixed(1)}</b> average from {data.total} review{data.total === 1 ? '' : 's'} — riders in the USA, UK, Canada, Australia &amp; beyond.</p> : <p>Reviews from riders will appear here.</p>}
      </div></section>
      {!data ? <Loading /> : (
        <div className="container" style={{ padding: '40px 0 80px' }}>
          {!data.total && (
            <div className="empty-state"><div className="ei">⭐</div><h2>No reviews on this site yet</h2><p className="muted">Bought a piece from us? Open its product page and leave the first review.</p>
              <Link className="btn btn-primary" to="/shop">Browse the Collection</Link>
              {etsy && <a className="btn btn-outline" href={etsy} target="_blank" rel="noopener noreferrer">Read our reviews on Etsy ↗</a>}</div>
          )}
          <div className="review-grid" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(280px,1fr))' }}>
            {data.reviews.map(r => (
              <div key={r.id} className="review-card fade-in">
                <Stars rating={r.rating} />
                <p>“{r.comment}”</p>
                {r.photo && <img src={r.photo} alt="Customer photo" style={{ borderRadius: 8 }} loading="lazy" />}
                {r.admin_reply && <div className="review-reply"><b className="gold">Reply:</b> {r.admin_reply}</div>}
                <div className="reviewer"><span className="avatar-init">{initials(r.reviewer_name)}</span>
                  <div><b>{r.reviewer_name} · {countryFlag(r.country)} {r.country}</b>
                    {r.product_name && <small><Link to={`/product/${r.product_slug}`}>{r.product_name}</Link></small>}</div></div>
              </div>
            ))}
          </div>
          {data.total > 0 && etsy && <p className="center" style={{ marginTop: 30 }}><a className="gold" href={etsy} target="_blank" rel="noopener noreferrer">More verified reviews on our Etsy shop ↗</a></p>}
          <Pagination page={data.page} pages={data.pages} to={i => (i > 1 ? `/reviews?page=${i}` : '/reviews')} />
        </div>
      )}
    </>
  );
}
