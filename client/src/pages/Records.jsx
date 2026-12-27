import { useState } from 'react';
import { Table, Form, api } from '../lib.jsx';

export default function Records({ path, rows, fields, reload }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <Table head={[...fields.map(([, l]) => l), 'Actions']} rows={rows.map((r) => ({
        id: r.id, search: Object.values(r).join(' '),
        cells: [...fields.map(([k]) => r[k] ?? '-'), <button className="btn-sm btn-bad" onClick={async () => { if (confirm('Delete this record?')) { try { await api(`/${path}/${r.id}`, null, 'DELETE'); reload(); } catch (e) { alert(e.message); } } }}>Delete</button>]
      }))} />
      <div style={{ marginTop: 14 }}>
        {!open ? <button className="primary" style={{ width: 'auto' }} onClick={() => setOpen(true)}>+ Add record</button>
        : <div className="card" style={{ maxWidth: 460 }}>
            <div className="row" style={{ marginBottom: 10 }}><h2>Add new</h2><button className="btn-sm" onClick={() => setOpen(false)}>Cancel</button></div>
            <Form button="Save record" fields={fields} onSave={async (d) => { await api(`/${path}`, d); setOpen(false); reload(); }} />
          </div>}
      </div>
    </div>
  );
}