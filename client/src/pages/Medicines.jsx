import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Table, Form, api, tzs, toast } from '../lib.jsx';

export default function Medicines({ meds, categories, reload }) {
  const [open, setOpen] = useState(false);
  const fields = [
    ['name', 'Medicine name'],
    ['unitName', 'Unit (e.g. tablet, bottle)'],
    ['categoryId', 'Category', 'select', categories.map((c) => [c.id, c.name])],
    ['sellingPrice', 'Selling price (TZS)', 'number'],
    ['minimumStock', 'Reorder minimum stock', 'number']
  ];

  const [editing, setEditing] = useState(null);
  const [printList, setPrintList] = useState(null);
  const active = meds.filter((m) => m.isActive);
  const low = active.filter((m) => m.stock <= m.minimumStock);

  useEffect(() => {
    if (!printList) return;
    document.body.classList.add('printing-list');
    const done = () => setPrintList(null);
    window.addEventListener('afterprint', done);
    const title = document.title;
    document.title = 'Fordpharmacy-Medicines';
    window.print();
    return () => { document.title = title; window.removeEventListener('afterprint', done); document.body.classList.remove('printing-list'); };
  }, [printList]);

  return (
    <div>
      <div className="toolbar">
        <div className="toolbar-info">
          <strong>{active.length} active medicine{active.length === 1 ? '' : 's'}</strong>
          <span>{low.length ? `${low.length} low on stock` : 'Stock levels healthy'}</span>
        </div>
        <div className="toolbar-actions">
          <button className="btn-sm" disabled={!active.length} onClick={() => setPrintList(active)}>Print all active</button>
          <button className="btn-sm" disabled={!low.length} onClick={() => setPrintList(low)}>Print low stock ({low.length})</button>
          <button className="primary" style={{ width: 'auto' }} onClick={() => { setOpen(true); setEditing(null); }}>+ Add medicine</button>
        </div>
      </div>
      <Table head={['Name', 'Category', 'Price', 'Stock', 'Status', 'Action']} rows={meds.map((m) => ({
        id: m.id, search: `${m.name} ${m.category?.name || ''}`,
        cells: [
          <strong>{m.name}</strong>, m.category?.name || '-', tzs(m.sellingPrice),
          <span className={m.stock <= m.minimumStock ? 'bad' : ''}>{m.stock} units</span>,
          <span className={`tag ${m.isActive ? '' : 'tag-bad'}`}>{m.isActive ? 'Active' : 'Disabled'}</span>,
          <div className="print-actions"><button className="btn-sm" onClick={() => { setEditing(m); setOpen(false); }}>Edit</button><button className="btn-sm" onClick={async () => { try { await api(`/medicines/${m.id}`, { isActive: !m.isActive }, 'PUT'); reload(); toast(m.isActive ? 'Medicine disabled' : 'Medicine enabled'); } catch (e) { toast(e.message, 'error'); } }}>{m.isActive ? 'Disable' : 'Enable'}</button></div>
        ]
      }))} />
      {editing && (
        <div className="card" style={{ maxWidth: 480, marginTop: 14 }} ref={(el) => el?.scrollIntoView({ block: 'nearest' })}>
          <div className="row" style={{ marginBottom: 10 }}><h2>Edit {editing.name}</h2><button className="btn-sm" onClick={() => setEditing(null)}>Cancel</button></div>
          <Form key={editing.id} button="Save changes" fields={fields} values={editing} onSave={async (d) => { await api(`/medicines/${editing.id}`, d, 'PUT'); setEditing(null); reload(); toast('Changes saved'); }} />
        </div>
      )}
      {printList && createPortal(
        <div className="buy-list">
          <h2>FORD PHARMACY: Medicines to buy</h2>
          <p>Date: {new Date().toLocaleDateString('en-GB')}</p>
          <table>
            <thead><tr><th>#</th><th>Medicine</th><th>Category</th><th>Unit</th><th>In stock</th><th>Qty to buy</th></tr></thead>
            <tbody>{printList.map((m, i) => <tr key={m.id}><td>{i + 1}</td><td>{m.name}</td><td>{m.category?.name || '-'}</td><td>{m.unitName}</td><td>{m.stock}</td><td></td></tr>)}</tbody>
          </table>
        </div>, document.body)}
      {open && (
        <div className="card" style={{ maxWidth: 480, marginTop: 14 }}>
          <div className="row" style={{ marginBottom: 10 }}><h2>Add medicine</h2><button className="btn-sm" onClick={() => setOpen(false)}>Cancel</button></div>
          <Form button="Add medicine" fields={fields} onSave={async (d) => { await api('/medicines', d); setOpen(false); reload(); toast('Medicine added'); }} />
        </div>
      )}
    </div>
  );
}