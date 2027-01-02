import { useState } from 'react';
import { Table, Form, api, toast } from '../lib.jsx';

export default function Records({ path, rows, fields, reload }) {
  const [open, setOpen] = useState(false);
  const label = fields[0]?.[1] || 'record';
  return (
    <div>
      <div className="toolbar">
        <div className="toolbar-info">
          <strong>{rows.length} {label.toLowerCase()}{rows.length === 1 ? '' : 's'} recorded</strong>
          <span>Keep these tidy to organise your stock</span>
        </div>
        <div className="toolbar-actions">
          <button className="primary" style={{ width: 'auto' }} onClick={() => setOpen(true)}>+ Add {label.toLowerCase()}</button>
        </div>
      </div>
      <Table head={[...fields.map(([, l]) => l), 'Actions']} rows={rows.map((r) => ({
        id: r.id, search: Object.values(r).join(' '),
        cells: [...fields.map(([k]) => r[k] ?? '-'), <button className="btn-sm btn-bad" onClick={async () => { if (confirm('Delete this record?')) { try { await api(`/${path}/${r.id}`, null, 'DELETE'); reload(); toast('Record deleted'); } catch (e) { toast(e.message, 'error'); } } }}>Delete</button>]
      }))} />
      {open && (
        <div className="card" style={{ maxWidth: 460, marginTop: 14 }}>
          <div className="row" style={{ marginBottom: 10 }}><h2>Add new</h2><button className="btn-sm" onClick={() => setOpen(false)}>Cancel</button></div>
          <Form button="Save record" fields={fields} onSave={async (d) => { await api(`/${path}`, d); setOpen(false); reload(); toast('Record saved'); }} />
        </div>
      )}
    </div>
  );
}