import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { loadScript } from '../lib/loadScript.js';
import { countryFlag, fmtDate } from '../lib/format.js';
import { useAdminGet, useQuery, Status, inrFmt } from './common.jsx';

function SalesChart({ chart }) {
  const ref = useRef(null);
  useEffect(() => {
    let inst = null, dead = false;
    loadScript('/assets/vendor/chart.umd.min.js').then(() => {
      if (dead || !ref.current || !window.Chart) return;
      inst = new window.Chart(ref.current, {
        data: {
          labels: chart.labels,
          datasets: [
            { type: 'bar', label: 'Revenue (₹)', data: chart.revenue, backgroundColor: 'rgba(201,162,75,.55)', borderColor: '#8F6A22', borderWidth: 1, borderRadius: 4, yAxisID: 'y' },
            { type: 'line', label: 'Orders', data: chart.orders, borderColor: '#2F8F8F', backgroundColor: '#4DB1B0', tension: 0.3, pointRadius: 2, yAxisID: 'y1' },
          ],
        },
        options: {
          maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
          scales: {
            y: { beginAtZero: true, position: 'left', ticks: { callback: v => '₹' + Number(v).toLocaleString('en-IN') }, grid: { color: 'rgba(60,40,20,.08)' } },
            y1: { beginAtZero: true, position: 'right', ticks: { precision: 0 }, grid: { drawOnChartArea: false } },
            x: { grid: { display: false }, ticks: { maxTicksLimit: 10 } },
          },
          plugins: { legend: { labels: { usePointStyle: true, font: { family: 'DM Sans' } } } },
        },
      });
    }).catch(() => {});
    return () => { dead = true; if (inst) inst.destroy(); };
  }, [chart]);
  return <canvas ref={ref} id="salesChart" role="img" aria-label={`Revenue and number of orders per day for the last ${chart.labels.length} days`} />;
}

export default function Dashboard() {
  const [q] = useQuery();
  const days = q.get('days') || '30';
  const { data: d } = useAdminGet(`/admin/dashboard?days=${days}`);
  if (!d) return <p className="muted">Loading…</p>;
  const s = d.stats, b = d.badges;
  return (
    <>
      <div className="stats stats-6">
        <Link className="stat" to="/admin/products"><span className="si" aria-hidden="true">🧥</span><small>Total Products</small><b>{s.totalProducts}</b><span className="sub">{s.hiddenProducts ? `${s.hiddenProducts} hidden` : 'all visible in the shop'}</span></Link>
        <Link className="stat" to="/admin/orders"><span className="si" aria-hidden="true">🧾</span><small>Total Orders</small><b>{s.totalOrders}</b><span className="sub">{b.pendingOrders ? <span className="status badge-pending">{b.pendingOrders} pending</span> : 'none pending'}</span></Link>
        <Link className="stat" to="/admin/orders?payment=paid"><span className="si" aria-hidden="true">💰</span><small>Total Revenue</small><b>{inrFmt(s.revenue)}</b><span className="sub">{inrFmt(s.revenueMonth)} this month</span></Link>
        <Link className="stat" to="/admin/users"><span className="si" aria-hidden="true">👥</span><small>Total Users</small><b>{s.totalUsers}</b><span className="sub">{s.usersMonth} new this month</span></Link>
        <Link className="stat turq" to="/admin/custom-requests?status=new"><span className="si" aria-hidden="true">✂️</span><small>New Custom Requests</small><b>{b.newRequests}</b><span className="sub">waiting for a quote</span></Link>
        <Link className="stat turq" to="/admin/orders?status=in_progress"><span className="si" aria-hidden="true">🪡</span><small>Orders in Production</small><b>{s.inProduction}</b><span className="sub">confirmed → quality check</span></Link>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>Sales — last {d.days} days</h2>
          <div className="seg-btns" role="group" aria-label="Chart range">
            {[7, 30, 90].map(n => <Link key={n} className={n === d.days ? 'on' : ''} to={`/admin?days=${n}`} aria-current={n === d.days ? 'true' : undefined}>{n} days</Link>)}
          </div>
        </div>
        <div className="chart-box"><SalesChart chart={d.chart} /></div>
        <p className="hint">Revenue counts paid orders only (INR). Cancelled orders are left out.</p>
      </div>

      <div className="card">
        <div className="card-head"><h2>Recent Orders</h2><Link className="btn btn-ghost btn-sm" to="/admin/orders">All orders →</Link></div>
        {!d.recent.length ? <p className="muted">No orders yet. They appear here as soon as a customer checks out.</p> : (
          <div className="tbl-wrap"><table className="cards">
            <thead><tr><th>Order #</th><th>Customer</th><th>Country</th><th>Total</th><th>Status</th><th>Date</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{d.recent.map(o => (
              <tr key={o.id}>
                <td data-label="Order #"><Link className="link" to={`/admin/orders/${o.id}`}>{o.order_number}</Link></td>
                <td data-label="Customer">{o.customer}</td>
                <td data-label="Country">{o.country}</td>
                <td data-label="Total">{inrFmt(o.total_amount)}</td>
                <td data-label="Status"><Status s={o.status} /></td>
                <td data-label="Date">{fmtDate(o.created_at)}</td>
                <td><Link className="btn btn-ghost btn-sm" to={`/admin/orders/${o.id}`}>View</Link></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>

      <div className="grid-3">
        <div className="card">
          <h2>Top Selling Products</h2>
          {!d.topProducts.length ? <p className="muted">No sales yet.</p> : (
            <ul className="mini-list">{d.topProducts.map((t, i) => <li key={i}><span>{t.name}<small>{t.price !== null ? inrFmt(t.price) : 'deleted product'}</small></span><b>{t.units} sold</b></li>)}</ul>
          )}
        </div>
        <div className="card">
          <h2>Orders by Country</h2>
          {!d.countries.length ? <p className="muted">No orders yet.</p> : (
            <ul className="mini-list">{d.countries.map(c => <li key={c.country}><span>{countryFlag(c.country)} {c.country}</span><b>{c.n}</b></li>)}</ul>
          )}
        </div>
        <div className="card">
          <h2>Pending Actions</h2>
          <ul className="mini-list">
            <li><Link className="link" to="/admin/reviews?show=pending">Reviews to approve</Link><b>{b.pendingReviews}</b></li>
            <li><Link className="link" to="/admin/custom-requests?status=new">New custom requests</Link><b>{b.newRequests}</b></li>
            <li><Link className="link" to="/admin/orders?payment=paid&status=pending">Paid orders not yet confirmed</Link><b>{s.paidUnconfirmed}</b></li>
            <li><Link className="link" to="/admin/messages?show=unread">Unread messages</Link><b>{b.unreadMessages}</b></li>
            <li><Link className="link" to="/admin/products?filter=low">Low stock (≤ {s.lowAt}, ready-to-ship)</Link><b>{d.lowStock.length}</b></li>
            {s.driveImages > 0 && <li><Link className="link" to="/admin/products?filter=drive">Products still loading images from Drive</Link><b>{s.driveImages}</b></li>}
          </ul>
          {d.lowStock.map(l => <small key={l.id}>⚠️ {l.name} — {l.stock} left</small>)}
        </div>
      </div>
    </>
  );
}
