import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { imageUrl, srcset, onImgError, price } from '../lib/format.js';
import { Stars } from './ui.jsx';

export default function ProductCard({ p, eager = false }) {
  const { session, toggleWish, openQuick } = useStore();
  const [hovered, setHovered] = useState(false);
  const inWish = (session?.wishlist || []).includes(p.id);
  const url = `/product/${p.slug}`;
  const alt = p.name + (p.available_colors?.[0] ? ' — ' + p.available_colors[0] : '');
  const load = () => setHovered(true);
  return (
    <article className="product-card fade-in" onPointerEnter={load} onFocus={load}>
      <Link className="pc-media" to={url}>
        {p.badge && <span className={`badge badge-${p.badge.toLowerCase()}`}>{p.badge}</span>}
        <img className="pc-img" src={imageUrl(p.image_url, 480)} {...srcset(p.image_url, '(max-width: 600px) 46vw, (max-width: 1024px) 31vw, 300px')}
          alt={alt} width="480" height="640" {...(eager ? { fetchpriority: 'high' } : { loading: 'lazy' })} onError={onImgError} />
        {p.image_2 && <img className="pc-img2" src={hovered ? imageUrl(p.image_2, 800) : undefined} alt="" width="480" height="640" />}
      </Link>
      <button className={`wish-btn ${inWish ? 'on' : ''}`} type="button" onClick={() => toggleWish(p.id)} aria-label={`Add ${p.name} to wishlist`} aria-pressed={inWish}>{inWish ? '♥' : '♡'}</button>
      <span className="quick-wrap"><button className="quick-btn" type="button" onClick={() => openQuick(p.id)} aria-label={`Quick view: ${p.name}`}>Quick view</button></span>
      <div className="pc-body">
        <div className="pc-cat">{p.category_name}</div>
        <h3 className="pc-name"><Link to={url}>{p.name}</Link></h3>
        {p.review_count > 0 && <div className="pc-rating"><Stars rating={p.avg_rating} /> <small>({p.review_count})</small></div>}
        <div className="pc-price"><span className="price">{price(p.price)}</span>
          {p.old_price > p.price && <> <del>{price(p.old_price)}</del></>}
        </div>
        <Link className="btn btn-outline btn-sm btn-block" to={url}>Select Options</Link>
      </div>
    </article>
  );
}

export function ProductGrid({ products, eagerCount = 0 }) {
  return <div className="product-grid">{products.map((p, i) => <ProductCard key={p.id} p={p} eager={i < eagerCount} />)}</div>;
}
