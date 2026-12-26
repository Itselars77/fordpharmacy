import { useState } from 'react';
import { Table, day, tzs } from '../lib.jsx';

const sum = (list, value) => list.reduce((n, x) => n + Number(value(x)), 0);

export default function Reports({ sales, purchases, expenses, batches }) {
  const today = day(Date.now());
  const [type, setType] = useState('Sales');
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const within = (d) => day(d) >= from && day(d) <= to;

  const soldSales = sales.filter((s) => within(s.createdAt));
  const bought = purchases.filter((p) => within(p.createdAt));
  const spent = expenses.filter((e) => within(e.spentOn));
  const revenue = sum(soldSales, (s) => s.total);
  const cost = sum(soldSales.flatMap((s) => s.items), (i) => i.unitCost * i.quantity);
  const other = sum(spent, (e) => e.amount);

  const reports = {
    'Sales': { head: ['Date', 'Receipt', 'Payment', 'Total (TZS)'], total: revenue,
      rows: soldSales.map((s) => [day(s.createdAt), s.receiptNo, s.method.replace('_', ' '), Number(s.total)]) },
    'Profit': { head: ['Item', 'Amount (TZS)'], rows: [['Sales revenue', revenue], ['Cost of medicines sold', cost],
      ['Gross profit', revenue - cost], ['Expenses', other], ['Estimated net profit', revenue - cost - other]] },
    'Purchases': { head: ['Date', 'Supplier', 'Invoice', 'Total (TZS)'], total: sum(bought, (p) => p.total),
      rows: bought.map((p) => [day(p.createdAt), p.supplierName, p.invoiceNumber, Number(p.total)]) },
    'Expenses': { head: ['Date', 'Description', 'Amount (TZS)'], total: other,
      rows: spent.map((e) => [day(e.spentOn), e.description, Number(e.amount)]) },
    'Current stock': { head: ['Medicine', 'Batch', 'Expiry', 'Quantity', 'Value at cost (TZS)'],
      total: sum(batches, (b) => b.quantityRemaining * b.unitCost),
      rows: batches.filter((b) => b.quantityRemaining > 0).map((b) => [b.medicine.name, b.batchNumber, day(b.expiryDate), b.quantityRemaining, Math.round(b.quantityRemaining * b.unitCost)]) },
  };
  const report = reports[type];

  function download() {
    // The leading apostrophe stops spreadsheets running text as a formula
    const cell = (v) => `"${String(typeof v === 'string' && /^[=+\-@]/.test(v) ? `'${v}` : v).replaceAll('"', '""')}"`;
    const csv = [report.head, ...report.rows].map((r) => r.map(cell).join(',')).join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    link.download = `${type}-${type === 'Current stock' ? today : `${from}-to-${to}`}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return (
    <>
      <div className="card">
        <label>Report
          <select value={type} onChange={(e) => setType(e.target.value)}>{Object.keys(reports).map((r) => <option key={r}>{r}</option>)}</select>
        </label>
        {type !== 'Current stock' && <>
          <label>From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label>To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        </>}
        <button onClick={download}>Download CSV</button> <button onClick={() => window.print()}>Print or save PDF</button>
      </div>
      {report.total !== undefined && <p className="big">Total: {tzs(report.total)}</p>}
      <Table head={report.head} rows={report.rows.map((r, i) => ({ id: i, search: r.join(' '),
        cells: r.map((v, n) => (report.head[n].includes('TZS') ? tzs(v) : v)) }))} />
    </>
  );
}
