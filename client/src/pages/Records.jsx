// Shared page for Categories, Suppliers and Expenses
import { useState } from 'react';
import { api, Form, Table, day, tzs } from '../lib.jsx';
export default function Records({ path, fields, rows, reload }) {
  const [edit, setEdit] = useState(null);
  const show = (row, [name, , type]) => type === 'date' ? day(row[name]) : name === 'amount' ? tzs(row[name]) : row[name];
  return (
    <div className="split">
      <Table head={[...fields.map((f) => f[1]), '']} rows={rows.map((r) => ({
        id: r.id, search: Object.values(r).join(' '),
        cells: [...fields.map((f) => show(r, f)), <button onClick={() => setEdit({ ...r, spentOn: r.spentOn?.slice(0, 10) })}>Edit</button>],
      }))} />
      <div>
        <h2>{edit ? 'Edit' : 'Add new'}</h2>
        <Form key={edit?.id || 'new'} fields={fields} values={edit || {}} button="Save" onSave={async (d) => {
          await api(`/${path}${edit ? `/${edit.id}` : ''}`, d, edit ? 'PUT' : 'POST');
          setEdit(null); await reload();
        }} />
        {edit && <button onClick={() => setEdit(null)}>Cancel</button>}
      </div>
    </div>
  );
}
