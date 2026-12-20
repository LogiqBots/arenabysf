import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useApi } from '../hooks/useApi.js';
import { useSeo } from '../hooks/useSeo.js';
import { useStore } from '../store.jsx';
import { price, SIZES, SHOP_COLORS } from '../lib/format.js';
import { ProductGrid } from '../components/ProductCard.jsx';
import { Pagination, useFadeIn, Loading } from '../components/ui.jsx';
import NotFound from './NotFound.jsx';

const SORTS = { newest: 'Newest', bestselling: 'Bestselling', rating: 'Top Rated', price_asc: 'Price: Low–High', price_desc: 'Price: High–Low' };

export default function Shop() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  useStore();                                           // re-render prices when the currency changes
  const qs = params.toString();
  const { data, error } = useApi('/shop?' + qs);
  const [range, setRange] = useState(30000);
  const [drawer, setDrawer] = useState(false);
  useEffect(() => { setRange(data?.filters.maxPrice ?? 30000); }, [data]);
  useEffect(() => { setDrawer(false); }, [qs]);
  useFadeIn([data]);

  const f = data?.filters;
  const cat = data?.category;
  const page = data?.page || 1;
  const search = params.get('search') || '';
  let title = cat ? cat.name : (search ? 'Search: ' + search : 'Shop Western Show Apparel');
  if (page > 1) title += ' – Page ' + page;
  const catDesc = (cat?.description || '').trim();
  let desc = cat ? catDesc + (catDesc.length < 120 ? ' Standard sizes or made to your measurements, shipped worldwide.' : '')
    : 'Shop handcrafted showmanship jackets, western show shirts, horsemanship jackets and show sets — custom sizing and free worldwide shipping.';
  if (page > 1) desc = `Page ${page} — ${desc}`;
  const filtered = !!(search || params.getAll('color').length || params.getAll('size').length || params.get('max_price') || params.get('ready') || params.get('mto') || params.get('badge') || (params.get('sort') && params.get('sort') !== 'newest'));
  const canon = '/shop' + ((cat || page > 1) ? '?' + new URLSearchParams(Object.fromEntries(Object.entries({ cat: cat?.slug, page: page > 1 ? page : null }).filter(([, v]) => v))).toString() : '');
  useSeo({ title, description: desc, canonical: canon, noindex: filtered });

  if (error?.status === 404) return <NotFound title="Collection not found" text={error.message} />;
  if (error) return <div className="container"><div className="alert alert-error" style={{ marginTop: 40 }}>{error.message}</div></div>;
  if (!data) return <Loading />;

  /** Build a shop URL from the current query with some values replaced ('' / [] removes). */
  const shopUrl = over => {
    const p = new URLSearchParams(qs);
    for (const [k, v] of Object.entries(over)) {
      p.delete(k);
      if (Array.isArray(v)) v.forEach(x => p.append(k, x));
      else if (v !== '' && v !== null && v !== undefined && !(k === 'page' && Number(v) === 1)) p.set(k, v);
    }
    if (!('page' in over)) p.delete('page');
    const s = p.toString();
    return '/shop' + (s ? '?' + s : '');
  };
  const toggleIn = (key, value, on) => {
    const cur = params.getAll(key);
    nav(shopUrl({ [key]: on ? [...cur, value] : cur.filter(x => x !== value), page: 1 }));
  };

  const offset = (page - 1) * data.perPage;
  const chips = [];
  if (search) chips.push(['Search: ' + search, shopUrl({ search: '' })]);
  if (f.badge) chips.push([f.badge === 'SALE' ? 'On Sale' : f.badge, shopUrl({ badge: '' })]);
  f.colors.forEach(c => chips.push([SHOP_COLORS[c][0], shopUrl({ color: f.colors.filter(x => x !== c) })]));
  f.sizes.forEach(s => chips.push(['Size ' + s, shopUrl({ size: f.sizes.filter(x => x !== s) })]));
  if (f.maxPrice < 30000) chips.push(['Under ' + price(f.maxPrice), shopUrl({ max_price: '' })]);

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <nav className="breadcrumb"><Link to="/">Home</Link><span className="sep">›</span>
            {cat ? <><Link to="/shop">Shop</Link><span className="sep">›</span><span>{cat.name}</span></> : <span>Shop</span>}</nav>
          <h1>{cat ? `${cat.icon || ''} ${cat.name}`.trim() : 'The Collection'}</h1>
          <p>{cat?.description || 'Showmanship jackets, rhinestone show shirts and horsemanship wear — handcrafted in India, worn in arenas worldwide.'}</p>
        </div>
      </section>

      {drawer && <div className="nav-overlay open" onClick={() => setDrawer(false)} />}
      <div className="container shop-layout">
        <aside className={`filters ${drawer ? 'open' : ''}`} id="filters" aria-label="Filters">
          <form id="filterForm" onSubmit={e => { e.preventDefault(); nav(shopUrl({ max_price: range < 30000 ? range : '', page: 1 })); }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Filters</h2>
              <button type="button" className="btn btn-ghost btn-sm filter-toggle" id="filterClose" onClick={() => setDrawer(false)} aria-label="Close filters">✕</button>
            </div>
            <div className="filter-block">
              <h3>Category</h3>
              <label className={`radio-row ${!cat ? 'on' : ''}`}><span><input type="radio" name="cat" checked={!cat} onChange={() => nav(shopUrl({ cat: '' }))} />All</span><small>{data.allCount}</small></label>
              {data.catList.map(c => (
                <label key={c.slug} className={`radio-row ${cat?.slug === c.slug ? 'on' : ''}`}>
                  <span><input type="radio" name="cat" checked={cat?.slug === c.slug} onChange={() => nav(shopUrl({ cat: c.slug }))} />{c.name}</span>
                  <small>{c.count}</small>
                </label>
              ))}
            </div>
            <div className="filter-block">
              <h3>Colour</h3>
              <div className="color-checks">
                {Object.entries(SHOP_COLORS).map(([slug, [label, bg]]) => (
                  <label key={slug} className="color-check" title={label}>
                    <input type="checkbox" aria-label={label} checked={f.colors.includes(slug)} onChange={e => toggleIn('color', slug, e.target.checked)} />
                    <span style={{ background: bg }}></span>
                  </label>
                ))}
              </div>
            </div>
            <div className="filter-block">
              <h3>Size</h3>
              <div className="size-chips">
                {SIZES.map(s => (
                  <label key={s} className="size-chip"><input type="checkbox" checked={f.sizes.includes(s)} onChange={e => toggleIn('size', s, e.target.checked)} /><span>{s}</span></label>
                ))}
              </div>
            </div>
            <div className="filter-block">
              <h3>Max Price: <span id="priceLabel" className="gold">{price(range)}</span></h3>
              <input type="range" aria-label="Maximum price" min="0" max="30000" step="500" value={range}
                onChange={e => setRange(Number(e.target.value))}
                onPointerUp={e => nav(shopUrl({ max_price: Number(e.currentTarget.value) < 30000 ? e.currentTarget.value : '' }))}
                onKeyUp={e => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) nav(shopUrl({ max_price: Number(e.currentTarget.value) < 30000 ? e.currentTarget.value : '' })); }} />
              <div className="range-labels"><span>{price(0)}</span><span>{price(30000)}</span></div>
            </div>
            <div className="filter-block">
              <h3>Availability</h3>
              <label className="check"><input type="checkbox" checked={f.badge === 'SALE'} onChange={e => nav(shopUrl({ badge: e.target.checked ? 'SALE' : '' }))} /> On Sale</label>
              <label className="check"><input type="checkbox" checked={f.ready} onChange={e => nav(shopUrl({ ready: e.target.checked ? 1 : '' }))} /> Ready to Ship</label>
              <label className="check"><input type="checkbox" checked={f.mto} onChange={e => nav(shopUrl({ mto: e.target.checked ? 1 : '' }))} /> Made to Order</label>
            </div>
            <button className="btn btn-primary btn-block" type="submit">Apply Filters</button>
            <Link className="btn btn-ghost btn-block" style={{ marginTop: 10 }} to="/shop">Clear All</Link>
          </form>
        </aside>

        <div>
          <form className="shop-search" onSubmit={e => { e.preventDefault(); const v = e.currentTarget.search.value.trim(); nav('/shop?' + new URLSearchParams(Object.fromEntries(Object.entries({ cat: cat?.slug, search: v }).filter(([, x]) => x))).toString()); }}>
            <input type="search" name="search" placeholder="Search all items…" defaultValue={search} key={search} aria-label="Search all items" />
            <button className="btn btn-primary" type="submit">Search</button>
          </form>
          <div className="shop-top">
            <div className="results">
              {data.total ? <>Showing <b>{offset + 1}–{Math.min(offset + data.perPage, data.total)}</b> of <b>{data.total}</b> results{cat && <> in <b>{cat.name}</b></>}</> : '0 results'}
            </div>
            <div className="shop-tools">
              <button className="btn btn-ghost btn-sm filter-toggle" id="filterToggle" type="button" onClick={() => setDrawer(true)}>☰ Filters</button>
              <select id="sortSelect" aria-label="Sort products" value={f.sort} onChange={e => nav(shopUrl({ sort: e.target.value === 'newest' ? '' : e.target.value }))}>
                {Object.entries(SORTS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
          </div>
          {chips.length > 0 && <div className="active-filters">{chips.map(([l, u]) => <Link key={l} to={u}>{l} ✕</Link>)}</div>}
          {!data.products.length ? (
            <div className="empty-state">
              <div className="ei">🔍</div>
              <h2>No products found</h2>
              <p className="muted">Try adjusting your filters — or tell us what you&apos;re dreaming of and we&apos;ll make it custom.</p>
              <Link className="btn btn-primary" to="/shop">Clear Filters</Link>
              <Link className="btn btn-outline" to="/custom-order">Request Custom Order</Link>
            </div>
          ) : (
            <>
              <ProductGrid products={data.products} eagerCount={3} />
              <Pagination page={page} pages={data.pages} to={i => shopUrl({ page: i })} />
            </>
          )}
        </div>
      </div>
    </>
  );
}
