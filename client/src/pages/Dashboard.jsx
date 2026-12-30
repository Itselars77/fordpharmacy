import { day, tzs, medLabel, soonestExpiry } from '../lib.jsx';

const sum = (list, f) => list.reduce((n, x) => n + Number(f(x) || 0), 0);
const profitOf = (list) => sum(list.flatMap((s) => s.items || []), (i) => (i.unitPrice - i.unitCost) * i.quantity);
const Panel = ({ title, children }) => <div className="card dash-panel"><h2>{title}</h2>{children}</div>;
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

  return (
    <>
      <div className="stats">
        {[["Today's Sales", tzs(revenue)], ["Today's Gross Profit", tzs(profitOf(todays))], ['Stock Value (buying)', tzs(stockValue)], ['Needs Attention', alerts.length]].map(([l, v]) => (
          <div className="stat-card" key={l}><div className="stat-label">{l}</div><div className="stat-val">{v}</div></div>
        ))}
      </div>
      <div className="dash-grid wide">
        <Panel title="Sales and profit, last 7 days">
          <div className="dash-legend"><i />Sales<i className="light" />Profit</div>
          <div className="dash-chart">{week.map((w) => (
            <div key={w.d} title={`${w.d}: sales ${tzs(w.sales)}, profit ${tzs(w.profit)}`}>
              <div className="bars"><span style={{ height: `${(w.sales / max) * 100}%` }} /><span className="light" style={{ height: `${(Math.max(0, w.profit) / max) * 100}%` }} /></div>
              <small>{w.label}</small>
            </div>
          ))}</div>
        </Panel>
        <Panel title="Payment methods today">
          {[['CASH', 'Cash'], ['MOBILE_MONEY', 'Mobile money'], ['CARD', 'Card']].map(([k, label]) => {
            const amount = sum(todays.filter((s) => s.method === k), (s) => s.total);
            return <div className="dash-pay" key={k}><div><span>{label}</span><strong>{tzs(amount)}</strong></div><div className="track"><span style={{ width: `${revenue ? (amount / revenue) * 100 : 0}%` }} /></div></div>;
          })}
        </Panel>
      </div>
      <div className="dash-grid">
        <Panel title="Stock and expiry alerts"><Mini head={['Medicine', 'Status']} rows={alerts.map(([m, tag]) => [medLabel(m), tag])} empty="All stock is in good shape." /></Panel>
        <Panel title="Best sellers this month"><Mini head={['Medicine', 'Category', 'Sold', 'Revenue']} rows={top.map((t) => [t.name, t.category, t.qty, tzs(t.money)])} empty="No sales this month yet." /></Panel>
      </div>
      <div className="section-head"><span>Today's Recent Sales</span></div>
      {saleTable(todays.slice(0, 8))}
    </>
  );
}