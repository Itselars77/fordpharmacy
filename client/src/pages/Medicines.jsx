import { useState } from 'react';
import { api, Form, Table, tzs } from '../lib.jsx';
export default function Medicines({ meds, categories, reload }) {
  const [edit, setEdit] = useState(null);
  const fields = [['name', 'Name and strength'], ['categoryId', 'Category', 'select', [['', 'None'], ...categories.map((c) => [c.id, c.name])]],
    ['unitName', 'Smallest unit sold'], ['sellingPrice', 'Selling price per unit', 'number'], ['minimumStock', 'Low stock level', 'number'],
    ['isActive', 'Status', 'select', [['true', 'Active'], ['false', 'Inactive']]]];
  return (
    <div className="split">
      <Table head={['Medicine', 'Category', 'Unit', 'Price', 'Stock', 'Status', '']} rows={meds.map((m) => ({
        id: m.id, search: `${m.name} ${m.category?.name || ''}`,
        cells: [m.name, m.category?.name || '-', m.unitName, tzs(m.sellingPrice), m.stock,
          <span className={m.isActive ? 'tag' : 'tag off'}>{m.isActive ? 'Active' : 'Inactive'}</span>,
          <button onClick={() => setEdit({ ...m, categoryId: m.categoryId || '', isActive: String(m.isActive) })}>Edit</button>],
      }))} />
      <div>
        <h2>{edit ? 'Edit medicine' : 'Add medicine'}</h2>
        <Form key={edit?.id || 'new'} fields={fields} values={edit || { isActive: 'true' }} button="Save" onSave={async (d) => {
          await api(`/medicines${edit ? `/${edit.id}` : ''}`, d, edit ? 'PUT' : 'POST');
          setEdit(null); await reload();
        }} />
        {edit && <button onClick={() => setEdit(null)}>Cancel</button>}
      </div>
    </div>
  );
}
