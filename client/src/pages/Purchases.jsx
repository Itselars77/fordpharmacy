import { useState } from 'react';
import { api, Table, day, tzs } from '../lib.jsx';

const blank = { medicineId: '', batchNumber: '', expiryDate: '', quantity: '', unitCost: '' };
const fields = [['batchNumber', 'Batch number', 'text'], ['expiryDate', 'Expiry date', 'date'],
  ['quantity', 'Quantity in units', 'number'], ['unitCost', 'Cost per unit', 'number']];

export default function Purchases({ purchases, suppliers, meds, reload }) {
  const [supplierId, setSupplier] = useState('');
  const [invoiceNumber, setInvoice] = useState('');
  const [lines, setLines] = useState([blank]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const update = (i, name, value) => setLines(lines.map((l, n) => (n === i ? { ...l, [name]: value } : l)));
  const total = lines.reduce((n, l) => n + l.quantity * l.unitCost, 0);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/purchases', { supplierId, invoiceNumber, lines });
      setSupplier(''); setInvoice(''); setLines([blank]); setMsg('Stock received');
      await reload();
    } catch (err) { setMsg(err.message); }
    setBusy(false);
  }

  return (
    <>
      <form className="card" onSubmit={save}>
        <label>Supplier
          <select required value={supplierId} onChange={(e) => setSupplier(e.target.value)}>
            <option value="">Choose supplier</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label>Invoice number
          <input required value={invoiceNumber} onChange={(e) => setInvoice(e.target.value)} />
        </label>
        {lines.map((line, i) => (
          <fieldset key={i}>
            <label>Medicine
              <select required value={line.medicineId} onChange={(e) => update(i, 'medicineId', e.target.value)}>
                <option value="">Choose medicine</option>
                {meds.filter((m) => m.isActive).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>
            {fields.map(([name, label, type]) => (
              <label key={name}>{label}
                <input required type={type} step="any" value={line[name]} onChange={(e) => update(i, name, e.target.value)} />
              </label>
            ))}
            {lines.length > 1 && <button type="button" onClick={() => setLines(lines.filter((_, n) => n !== i))}>Remove</button>}
          </fieldset>
        ))}
        <button type="button" onClick={() => setLines([...lines, blank])}>Add another medicine</button>
        <p className="big">{tzs(total)}</p>
        <button className="primary" disabled={busy}>Receive stock</button>
        <p role="status">{msg}</p>
      </form>

      <h2>Purchase history</h2>
      <Table head={['Date', 'Supplier', 'Invoice', 'Items', 'Total']} rows={purchases.map((p) => {
        const items = p.lines.map((l) => `${l.name} x${l.quantity}`).join(', ');
        return { id: p.id, search: `${p.supplierName} ${p.invoiceNumber} ${items}`,
          cells: [day(p.createdAt), p.supplierName, p.invoiceNumber, items, tzs(p.total)] };
      })} />
    </>
  );
}