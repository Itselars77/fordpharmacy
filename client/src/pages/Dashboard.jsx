import { day, tzs, medLabel, soonestExpiry } from '../lib.jsx';

const sum = (list, f) => list.reduce((n, x) => n + Number(f(x) || 0), 0);
const profitOf = (list) => sum(list.flatMap((s) => s.items || []), (i) => (i.unitPrice - i.unitCost) * i.quantity);

const Svg = ({ children }) => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

const icons = {
  sales: <Svg><path d="M3 3v18h18" /><path d="M7 15l4-4 3 3 5-6" /></Svg>,
  profit: <Svg><path d="M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" /></Svg>,
  stock: <Svg><path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z" /><path d="M3.3 7L12 12l8.7-5M12 22V12" /></Svg>,
  alerts: <Svg><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" /><path d="M12 9v4M12 17h.01" /></Svg>,
  cash: <Svg><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 12h.01M18 12h.01" /></Svg>,
  mobile: <Svg><rect x="6" y="2" width="12" height="20" rx="2" /><path d="M11 18h2" /></Svg>,
  card: <Svg><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></Svg>,
};

const Panel = ({ title, meta, children }) => (
  <div className="card dash-panel">
    <div className="panel-head">
      <h2>{title}</h2>
      {meta && <span className="panel-meta">{meta}</span>}
    </div>
    {children}
  </div>
);

const Mini = ({ head, rows, empty }) => !rows.length ? <p className="dash-empty">{empty}</p> : (
  <div className="scroll"><table><thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table></div>
);

export default function Dashboard({ sales, meds, batches, saleTable }) {
  const today = day(Date.now());
  const on = (d) => sales.filter((s) => day(s.createdAt) === d);
  const todays = on(today);
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = day(Date.now() - (6 - i) * 86400000);
    const list = on(d);
    return { d, label: i === 6 ? 'Today' : new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short' }), sales: sum(list, (s) => s.total), profit: profitOf(list) };
  });
  const max = Math.max(1, ...week.map((w) => w.sales));
  const revenue = sum(todays, (s) => s.total);
  const profit = profitOf(todays);
  const margin = revenue ? Math.round((profit / revenue) * 100) : 0;
  const stockValue = sum(batches.filter((b) => day(b.expiryDate) >= today), (b) => b.quantityRemaining * b.unitCost);

  const alerts = meds.flatMap((m) => [
    m.expired > 0 && [m, <span className="tag tag-bad">{m.expired} expired</span>],
    m.expiring > 0 && ((e) => e && [m, <span className={`tag ${e.today ? 'tag-bad' : 'tag-warn'}`}>{e.text}</span>])(soonestExpiry(batches, m.id)),
    m.isActive && m.stock <= m.minimumStock && [m, <span className="tag tag-warn">Low: {m.stock} left</span>],
  ].filter(Boolean));

  const best = {};
  sales.filter((s) => day(s.createdAt).startsWith(today.slice(0, 7))).flatMap((s) => s.items || []).forEach((i) => {
    const med = i.batch?.medicine;
    if (!med) return;
    const row = (best[med.id] ||= { name: med.name, category: med.category?.name || '-', qty: 0, money: 0 });
    row.qty += i.quantity; row.money += i.quantity * Number(i.unitPrice);
  });
  const top = Object.values(best).sort((a, b) => b.qty - a.qty).slice(0, 5);

  const pays = [
    ['CASH', 'Cash', icons.cash],
    ['MOBILE_MONEY', 'Mobile money', icons.mobile],
    ['CARD', 'Card', icons.card],
  ];

  // Line chart geometry: each point sits at the centre of its column
  const px = (i) => ((i + 0.5) / week.length) * 100;
  const py = (v) => 100 - (Math.max(0, v) / max) * 100;
  const line = (key) => week.map((w, i) => `${px(i)},${py(w[key])}`).join(' ');

  return (
    <>
      <div className="stats">
        {[
          ["Today's Sales", tzs(revenue), `${todays.filter((s) => !s.voidedAt).length} receipts today`, icons.sales],
          ["Today's Gross Profit", tzs(profit), `${margin}% margin today`, icons.profit],
          ['Stock Value (buying)', tzs(stockValue), 'Unexpired stock on hand', icons.stock],
          ['Needs Attention', alerts.length, alerts.length ? 'Items flagged for review' : 'All clear', icons.alerts],
        ].map(([l, v, foot, icon]) => (
          <div className="stat-card" key={l}>
            <div className="stat-top">
              <div className="stat-label">{l}</div>
              <span className="stat-icon">{icon}</span>
            </div>
            <div className="stat-val">{v}</div>
            <div className="stat-foot">{foot}</div>
          </div>
        ))}
      </div>
      <div className="dash-grid wide">
        <Panel title="Sales and profit, last 7 days" meta={<><span className="dash-legend"><i />Sales<i className="light" />Profit</span></>}>
          <div className="chart-body">
            <div className="chart-axis"><span>{tzs(max)}</span><span>0</span></div>
            <div className="line-wrap">
              <div className="line-chart">
                <svg className="line-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  <defs>
                    <linearGradient id="lineFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity=".3" />
                      <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <polygon fill="url(#lineFill)" points={`${px(0)},100 ${line('sales')} ${px(week.length - 1)},100`} />
                  <polyline className="line sales" points={line('sales')} vectorEffect="non-scaling-stroke" />
                  <polyline className="line profit" points={line('profit')} vectorEffect="non-scaling-stroke" />
                </svg>
                <div className="line-hits">
                  {week.map((w) => (
                    <div key={w.d} className={`line-hit ${w.d === today ? 'is-today' : ''}`}>
                      <i className="line-dot" style={{ bottom: `${100 - py(w.sales)}%` }} />
                      <div className="chart-tip"><strong>{tzs(w.sales)}</strong><span>Profit {tzs(w.profit)}</span></div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="line-x">
                {week.map((w) => <small key={w.d} className={w.d === today ? 'is-today' : ''}>{w.label}</small>)}
              </div>
            </div>
          </div>
        </Panel>
        <Panel title="Payment methods today" meta={<span className="panel-pill">{today}</span>}>
          {pays.map(([k, label, icon]) => {
            const amount = sum(todays.filter((s) => s.method === k), (s) => s.total);
            const pct = revenue ? Math.round((amount / revenue) * 100) : 0;
            return (
              <div className="dash-pay" key={k}>
                <div className="pay-top">
                  <span className="pay-label"><span className="pay-icon">{icon}</span>{label}</span>
                  <span className="pay-amt"><strong>{tzs(amount)}</strong><small>{pct}%</small></span>
                </div>
                <div className="track"><span style={{ width: `${pct}%` }} /></div>
              </div>
            );
          })}
          <div className="pay-total"><span>Total collected</span><strong>{tzs(revenue)}</strong></div>
        </Panel>
      </div>
      <div className="dash-grid">
        <Panel title="Stock and expiry alerts" meta={<span className={`panel-pill ${alerts.length ? 'warn' : ''}`}>{alerts.length} open</span>}>
          <Mini head={['Medicine', 'Status']} rows={alerts.map(([m, tag]) => [medLabel(m), tag])} empty="All stock is in good shape." />
        </Panel>
        <Panel title="Best sellers this month" meta={<span className="panel-meta-plain">Top 5 by units</span>}>
          <Mini head={['#', 'Medicine', 'Category', 'Sold', 'Revenue']} rows={top.map((t, i) => [<span className="rank" key={t.name}>{i + 1}</span>, t.name, t.category, t.qty, tzs(t.money)])} empty="No sales this month yet." />
        </Panel>
      </div>
      <div className="section-head"><span>Today's Recent Sales</span><span className="section-meta">{todays.length} transactions</span></div>
      {saleTable(todays.slice(0, 8))}
    </>
  );
}
