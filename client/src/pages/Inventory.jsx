import { useState } from 'react';
import { Table, Form, api, tzs, day, medLabel, toast } from '../lib.jsx';

export default function Inventory({ batches, meds, reload }) {
  const [open, setOpen] = useState(false);
  const today = day(Date.now());
  const fields = [
    ['medicineId', 'Medicine', 'select', meds.map((m) => [m.id, medLabel(m)])],
    ['batchNumber', 'Batch number'],
    ['purchaseDate', 'Purchase date', 'date'],
    ['expiryDate', 'Expiry date', 'date'],
    ['quantity', 'Quantity in units', 'number'],
    ['unitCost', 'Purchase price per unit (TZS)', 'number'],
    ['supplierName', 'Supplier name (optional)'],
    ['invoiceNumber', 'Invoice reference (optional)']
  ];

  const stockValue = batches.filter((b) => day(b.expiryDate) >= today)
    .reduce((n, b) => n + b.quantityRemaining * Number(b.unitCost || 0), 0);

  return (
    <div>
      <div className="stats">
        <div className="stat-card"><div className="stat-label">Remaining Stock Value (buying price, not expired)</div><div className="stat-val">{tzs(stockValue)}</div></div>
      </div>
      <div className="toolbar">
        <div className="toolbar-info">
          <strong>{batches.length} stock batch{batches.length === 1 ? '' : 'es'}</strong>
          <span>{batches.filter((b) => b.quantityRemaining > 0 && day(b.expiryDate) < today).length ? `${batches.filter((b) => b.quantityRemaining > 0 && day(b.expiryDate) < today).length} expired with stock left` : 'No expired stock on hand'}</span>
        </div>
        <div className="toolbar-actions">
          <button className="primary" style={{ width: 'auto' }} onClick={() => setOpen(true)}>+ Add stock</button>
        </div>
      </div>
      <Table head={['Medicine', 'Category', 'Batch No.', 'Expiry Date', 'Remaining', 'Unit Cost', 'Status']} rows={batches.map((b) => {
        const isExp = day(b.expiryDate) < today;
        const isOut = b.quantityRemaining <= 0;
        const isToday = day(b.expiryDate) === today;
        return {
          id: b.id, search: `${b.medicine?.name || ''} ${b.medicine?.category?.name || ''} ${b.batchNumber}`,
          cells: [
            <strong>{b.medicine?.name || '-'}</strong>, b.medicine?.category?.name || '-', b.batchNumber,
            <span className={isExp ? 'bad' : ''}>{day(b.expiryDate)}</span>,
            `${b.quantityRemaining} units`, tzs(b.unitCost),
            <span className={`tag ${isOut ? 'tag-warn' : isExp || isToday ? 'tag-bad' : ''}`}>{isOut ? 'Sold out' : isExp ? 'Expired' : isToday ? 'Expires today' : 'In Stock'}</span>
          ]
        };
      })} />
      {open && (
        <div className="card" style={{ maxWidth: 480, marginTop: 14 }}>
          <div className="row" style={{ marginBottom: 10 }}><h2>Add Stock</h2><button className="btn-sm" onClick={() => setOpen(false)}>Cancel</button></div>
          <Form button="Add stock" fields={fields} values={{ purchaseDate: today }} onSave={async (d) => { await api('/stock', d); setOpen(false); reload(); toast('Stock added'); }} />
        </div>
      )}
    </div>
  );
}