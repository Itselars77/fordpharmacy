import { useState } from 'react';
import { Table, tzs, day } from '../lib.jsx';
import { purchaseRows, purchaseHead } from './Purchases.jsx';

export default function Reports({ sales = [], expenses = [], batches = [], meds = [], purchases = [], selectedDate }) {
  const [range, setRange] = useState('all');
  const today = day(Date.now());
  const activeDate = selectedDate || today;

  // Compute Monday of the current week for "This Week"
  const now = new Date(activeDate + 'T00:00:00');
  const dayOfWeek = (now.getDay() + 6) % 7; // 0 = Mon, 6 = Sun
  const mon = new Date(now);
  mon.setDate(now.getDate() - dayOfWeek);
  const monStr = day(mon);
  const monthStr = activeDate.slice(0, 7);

  const filteredSales = sales.filter((s) => {
    const sDay = day(s.createdAt);
    if (range === 'today') return sDay === activeDate;
    if (range === 'week') return sDay >= monStr && sDay <= activeDate;
    if (range === 'month') return sDay.startsWith(monthStr);
    return true; // 'all'
  });

  const filteredExpenses = expenses.filter((e) => {
    const eDay = day(e.spentOn);
    if (range === 'today') return eDay === activeDate;
    if (range === 'week') return eDay >= monStr && eDay <= activeDate;
    if (range === 'month') return eDay.startsWith(monthStr);
    return true;
  });

  const totalSales = filteredSales.reduce((n, s) => n + Number(s.total || 0), 0);
  const costOfGoods = filteredSales.flatMap((s) => s.items || []).reduce((n, i) => n + (i.unitCost || 0) * i.quantity, 0);
  const totalExpenses = filteredExpenses.reduce((n, e) => n + Number(e.amount || 0), 0);
  const grossProfit = totalSales - costOfGoods;
  const netProfit = grossProfit - totalExpenses;
  const expiredBatches = batches.filter((b) => b.quantityRemaining > 0 && day(b.expiryDate) <= day(Date.now() + 90 * 86400000));

  const inPeriod = (d) => range === 'all' || (range === 'today' ? day(d) === activeDate
    : range === 'week' ? day(d) >= monStr && day(d) <= activeDate : day(d).startsWith(monthStr));
  const stockValue = batches.filter((b) => day(b.expiryDate) >= today)
    .reduce((n, b) => n + b.quantityRemaining * Number(b.unitCost || 0), 0);

  // Profit and loss for every month that has sales or expenses
  const months = {};
  const monthOf = (d) => (months[day(d).slice(0, 7)] ||= { sales: 0, cost: 0, expenses: 0 });
  sales.forEach((s) => {
    const m = monthOf(s.createdAt);
    m.sales += Number(s.total || 0);
    (s.items || []).forEach((i) => { m.cost += Number(i.unitCost || 0) * i.quantity; });
  });
  expenses.forEach((e) => { monthOf(e.spentOn).expenses += Number(e.amount || 0); });
  const monthRows = Object.keys(months).sort().reverse().map((key) => {
    const m = months[key], gross = m.sales - m.cost, net = gross - m.expenses;
    const name = new Date(`${key}-15T12:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    return { id: key, search: name, cells: [
      <strong>{name}</strong>, tzs(m.sales), tzs(m.cost), tzs(gross), tzs(m.expenses),
      <strong className={net < 0 ? 'bad' : ''}>{net < 0 ? `Loss ${tzs(-net)}` : tzs(net)}</strong>
    ] };
  });

  function exportCSV() {
    const csv = 'Receipt,Date,Items,Payment,Total\n' + filteredSales.map((s) => `"${s.receiptNo}","${day(s.createdAt)}","${s.items?.length || 0} items","${s.method}","${s.total}"`).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `sales-report-${range}.csv`; a.click();
  }

  return (
    <div>
      <div className="row" style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', gap: 6 }}>
          {[
            ['today', 'Today'],
            ['week', 'This Week'],
            ['month', 'This Month'],
            ['all', 'All']
          ].map(([k, label]) => (
            <button
              key={k}
              className="btn-sm"
              style={{
                background: range === k ? 'var(--green-light)' : 'var(--card)',
                color: range === k ? 'var(--green)' : 'inherit',
                fontWeight: range === k ? 700 : 500,
                borderColor: range === k ? 'var(--green)' : 'var(--line)'
              }}
              onClick={() => setRange(k)}
            >
              {label}
            </button>
          ))}
        </div>
        <button className="btn-sm" onClick={exportCSV}>📥 Export Sales CSV</button>
      </div>

      <div className="stats">
        {[
          ['Sales Revenue', tzs(totalSales)],
          ['Cost of Goods', tzs(costOfGoods)],
          ['Gross Profit', tzs(grossProfit)],
          ['Total Expenses', tzs(totalExpenses)],
          ['Est. Net Profit', tzs(netProfit)],
          ['Inventory Value (now)', tzs(stockValue)]
        ].map(([k, v]) => (
          <div key={k} className="stat-card"><div className="stat-label">{k}</div><div className="stat-val">{v}</div></div>
        ))}
      </div>

      <h2>Monthly Profit &amp; Loss</h2>
      <Table head={['Month', 'Sales', 'Cost of Medicines Sold', 'Gross Profit', 'Expenses', 'Net Profit']} rows={monthRows} />

      <h2>Current Stock</h2>
      <Table head={['Medicine', 'Units in Stock', 'Expired Units']} rows={meds.map((m) => ({
        id: m.id, search: m.name, cells: [m.name, m.stock, m.expired]
      }))} />

      <h2>Purchase History ({range.toUpperCase()})</h2>
      <Table head={purchaseHead} rows={purchaseRows(purchases.filter((p) => inPeriod(p.createdAt)))} />

      <h2>Expired or Expiring Stock Batches</h2>
      <Table head={['Medicine', 'Batch No', 'Expiry Date', 'Units Left', 'Unit Cost']} rows={expiredBatches.map((b) => ({
        id: b.id, search: b.medicine?.name || '', cells: [<strong>{b.medicine?.name}</strong>, b.batchNumber, <span className={day(b.expiryDate) < today ? 'bad' : ''}>{day(b.expiryDate)}</span>, `${b.quantityRemaining} units`, tzs(b.unitCost)]
      }))} />

      <h2>Expenses Breakdown ({range.toUpperCase()})</h2>
      <Table head={['Date', 'Description', 'Amount']} rows={filteredExpenses.map((e) => ({
        id: e.id, search: e.description, cells: [day(e.spentOn), e.description, tzs(e.amount)]
      }))} />
    </div>
  );
}