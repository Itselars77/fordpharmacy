import { useState } from 'react';
import PrintSheet from '../components/PrintSheet.jsx';
import { Table, tzs, day, receiptNumbers } from '../lib.jsx';
import { purchaseRows, purchaseHead } from './Purchases.jsx';

export default function Reports({ sales = [], expenses = [], batches = [], meds = [], purchases = [], selectedDate }) {
  const [range, setRange] = useState('all');
  const [printing, setPrinting] = useState(false);
  const numbers = receiptNumbers(sales);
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
  // Unsold units of expired batches are a loss, dated the day after expiry
  const losses = batches.filter((b) => b.quantityRemaining > 0 && day(b.expiryDate) < today)
    .map((b) => ({ lostOn: day(new Date(b.expiryDate).getTime() + 86400000), value: b.quantityRemaining * Number(b.unitCost || 0) }));
  const inRange = (d) => range === 'all' || (range === 'month' ? d.startsWith(monthStr) : d <= activeDate && d >= (range === 'week' ? monStr : activeDate));
  const expiredLoss = losses.filter((l) => inRange(l.lostOn)).reduce((n, l) => n + l.value, 0);
  const netProfit = grossProfit - totalExpenses - expiredLoss;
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
  losses.forEach((l) => { const m = monthOf(l.lostOn); m.lost = (m.lost || 0) + l.value; });
  const monthRows = Object.keys(months).sort().reverse().map((key) => {
    const m = months[key], gross = m.sales - m.cost, lost = m.lost || 0, net = gross - m.expenses - lost;
    const name = new Date(`${key}-15T12:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    return { id: key, search: name, cells: [
      <strong>{name}</strong>, tzs(m.sales), tzs(m.cost), tzs(gross), tzs(m.expenses), tzs(lost),
      <strong className={net < 0 ? 'bad' : ''}>{net < 0 ? `Net Loss ${tzs(-net)}` : tzs(net)}</strong>
    ] };
  });

  function exportCSV() {
    const csv = 'Receipt,Date,Items,Payment,Total\n' + filteredSales.map((s) => `"${numbers[s.id]}","${day(s.createdAt)}","${s.items?.length || 0} items","${s.method}","${s.total}"`).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `sales-report-${range}.csv`; a.click();
  }

  return (
    <div>
      <div className="row" style={{ marginBottom: 14 }}>
        <div className="segmented" role="tablist" aria-label="Report range">
          {[
            ['today', 'Today'],
            ['week', 'This Week'],
            ['month', 'This Month'],
            ['all', 'All']
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={range === k}
              className={`seg-btn ${range === k ? 'active' : ''}`}
              onClick={() => setRange(k)}
            >
              {label}
            </button>
          ))}
        </div>
        <button className="btn-sm" onClick={exportCSV}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M7 10l5 5 5-5" /><path d="M12 15V3" />
          </svg>
          Export Sales CSV
        </button>
        <button className="primary" style={{ width: 'auto' }} onClick={() => setPrinting(true)}>Print / Save PDF</button>
      </div>

      <div className="stats">
        {[
          ['Sales Revenue', tzs(totalSales)],
          ['Cost of Goods', tzs(costOfGoods)],
          [grossProfit < 0 ? 'Gross Loss' : 'Gross Profit', <span className={grossProfit < 0 ? 'bad' : ''}>{tzs(Math.abs(grossProfit))}</span>],
          ['Total Expenses', tzs(totalExpenses)],
          ['Expired Stock Loss', tzs(expiredLoss)],
          [netProfit < 0 ? 'Est. Net Loss' : 'Est. Net Profit', <span className={netProfit < 0 ? 'bad' : ''}>{tzs(Math.abs(netProfit))}</span>],
          ['Inventory Value (now)', tzs(stockValue)]
        ].map(([k, v]) => (
          <div key={k} className="stat-card"><div className="stat-label">{k}</div><div className="stat-val">{v}</div></div>
        ))}
      </div>

      {printing && (
        <PrintSheet name={`Fordpharmacy-${{ today: `Daily-Report-${activeDate}`, week: `Weekly-Report-${monStr}-to-${activeDate}`, month: `Monthly-Report-${new Date(`${monthStr}-15T12:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }).replace(' ', '-')}`, all: `Full-Report-as-of-${today}` }[range]}`} page="size: A4; margin: 0" onDone={() => setPrinting(false)}>
          <div className="report">
            <div className="report-head">
              <h1>FORD PHARMACY</h1>
              <h2>{{ today: 'Business Daily Report', week: 'Business Weekly Report', month: `Business Monthly Report - ${new Date(`${monthStr}-15T12:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }).toUpperCase()}`, all: 'Business Report - ALL TIME' }[range]}</h2>
              <p>Period: {{ today: activeDate, week: `${monStr} to ${activeDate}`, month: monthStr, all: 'All time' }[range]} | Generated: {new Date().toLocaleString('en-GB', { timeZone: 'Africa/Dar_es_Salaam' })}</p>
            </div>
            <h3>Summary</h3>
            <table><thead><tr><th>Metric</th><th>Value</th></tr></thead><tbody>
              {[['Sales transactions', filteredSales.length], ['Sales revenue', tzs(totalSales)], ['Cost of goods', tzs(costOfGoods)], [grossProfit < 0 ? 'Gross loss' : 'Gross profit', tzs(Math.abs(grossProfit))], ['Expenses', tzs(totalExpenses)], ['Expired stock loss', tzs(expiredLoss)], [netProfit < 0 ? 'Net loss' : 'Net profit', tzs(Math.abs(netProfit))], ['Expired or expiring batches', expiredBatches.length]].map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}
            </tbody></table>
            <h3>Sales Records</h3>
            <table><thead><tr><th>Date</th><th>Receipt</th><th>Items</th><th>Payment</th><th>Total</th></tr></thead><tbody>
              {filteredSales.map((s) => <tr key={s.id}><td>{day(s.createdAt)}</td><td>#{numbers[s.id]}</td><td>{s.items?.map((i) => `${i.batch?.medicine?.name || 'Item'} x${i.quantity}`).join(', ')}</td><td>{s.method.replace('_', ' ')}</td><td>{tzs(s.total)}</td></tr>)}
            </tbody></table>
            <h3>Expenses</h3>
            <table><thead><tr><th>Date</th><th>Description</th><th>Amount</th></tr></thead><tbody>
              {filteredExpenses.map((e) => <tr key={e.id}><td>{day(e.spentOn)}</td><td>{e.description}</td><td>{tzs(e.amount)}</td></tr>)}
            </tbody></table>
            <h3>Monthly Profit &amp; Loss</h3>
            <table><thead><tr>{['Month', 'Sales', 'Cost', 'Gross', 'Expenses', 'Expired', 'Net'].map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>
              {monthRows.filter((r) => range !== 'month' || r.id === monthStr).map((r) => <tr key={r.id}>{r.cells.map((c, i) => <td key={i}>{c}</td>)}</tr>)}
            </tbody></table>
          </div>
        </PrintSheet>
      )}

      <h2>Monthly Profit &amp; Loss</h2>
      <Table head={['Month', 'Sales', 'Cost of Medicines Sold', 'Gross Profit', 'Expenses', 'Expired Loss', 'Net Profit / Loss']} rows={monthRows} />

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