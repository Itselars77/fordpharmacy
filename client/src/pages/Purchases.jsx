import { useState } from 'react';
import ReportSheet from '../components/ReportSheet.jsx';
import { Table, tzs, day } from '../lib.jsx';

export const purchaseRows = (list) => list.flatMap((p) => (p.lines || []).map((l, i) => ({
  id: `${p.id}-${i}`, search: `${p.invoiceNumber} ${p.supplierName} ${l.name} ${l.category} ${l.batchNumber}`,
  cells: [<strong>{p.invoiceNumber}</strong>, day(p.createdAt), l.name, l.category || '-', l.quantity, tzs(l.unitCost),
    <strong>{tzs(l.quantity * l.unitCost)}</strong>, l.batchNumber,
    p.supplierName === 'Not specified' ? '-' : p.supplierName],
})));
export const purchaseHead = ['Reference', 'Date', 'Medicine', 'Category', 'Quantity', 'Unit Cost', 'Total Cost', 'Batch No.', 'Supplier'];

export default function Purchases({ purchases = [], selectedDate }) {
  const activeDate = selectedDate || day(Date.now());
  const shown = purchases.filter((p) => day(p.createdAt) === activeDate);
  const sum = (list) => list.reduce((n, p) => n + Number(p.total || 0), 0);
  const [printing, setPrinting] = useState(false);
  return (
    <div>
      <div className="print-actions"><button className="primary" style={{ width: 'auto' }} disabled={!shown.length} onClick={() => setPrinting(true)}>Print / Save PDF</button></div>
      {printing && <ReportSheet title="Purchases Report" period={activeDate} onDone={() => setPrinting(false)} summary={[['Records', purchaseRows(shown).length], ['Total amount', tzs(sum(shown))]]} head={purchaseHead} rows={purchaseRows(shown).map((r) => r.cells)} />}
      <div className="stats">
        {[[`Purchases for ${activeDate}`, tzs(sum(shown))], ['All-Time Purchases', tzs(sum(purchases))]].map(([l, v]) => (
          <div className="stat-card" key={l}><div className="stat-label">{l}</div><div className="stat-val">{v}</div></div>
        ))}
      </div>
      <Table head={purchaseHead} rows={purchaseRows(shown)} empty="No purchases on this date. Add stock in Inventory & Stock." />
    </div>
  );
}