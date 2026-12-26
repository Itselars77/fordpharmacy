import { useState } from 'react';
import { api, tzs } from '../lib.jsx';
const newKey = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
export default function Pos({ meds, reload }) {
  const [cart, setCart] = useState({});
  const [q, setQ] = useState('');
  const [method, setMethod] = useState('CASH');
  const [key, setKey] = useState(newKey);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const change = (next) => { setCart(next); setKey(newKey()); setMsg(''); };
  const setQty = (id, n) => { const next = { ...cart, [id]: n }; if (n < 1) delete next[id]; change(next); };
  const lines = meds.filter((m) => cart[m.id]);
  const total = lines.reduce((n, m) => n + m.sellingPrice * cart[m.id], 0);
  async function sell() {
    setBusy(true);
    try {
      const sale = await api('/sales', { key, method, items: lines.map((m) => ({ medicineId: m.id, quantity: cart[m.id] })) });
      change({}); setMsg(`Sale ${sale.receiptNo} saved: ${tzs(sale.total)}`); await reload();
    } catch (e) { setMsg(e.message); }
    setBusy(false);
  }
  return (
    <div className="split">
      <div className="card">
        <input aria-label="Search medicine" placeholder="Search medicine" value={q} onChange={(e) => setQ(e.target.value)} />
        {meds.filter((m) => m.isActive && m.name.toLowerCase().includes(q.toLowerCase())).map((m) => (
          <button className="row" key={m.id} disabled={(cart[m.id] || 0) >= m.stock} onClick={() => setQty(m.id, (cart[m.id] || 0) + 1)}>
            <span>{m.name} ({m.stock} left)</span><b>{tzs(m.sellingPrice)}</b>
          </button>
        ))}
      </div>
      <div className="card">
        <h2>Cart</h2>
        {lines.map((m) => (
          <label key={m.id}>{m.name}
            <input type="number" min="0" max={m.stock} value={cart[m.id]} onChange={(e) => setQty(m.id, Math.min(m.stock, Math.floor(+e.target.value)))} />
          </label>
        ))}
        <p className="big">{tzs(total)}</p>
        <select aria-label="Payment method" value={method} onChange={(e) => setMethod(e.target.value)}>
          <option value="CASH">Cash</option><option value="MOBILE_MONEY">Mobile money</option><option value="CARD">Card</option>
        </select>
        <button className="primary" disabled={!lines.length || busy} onClick={sell}>Complete sale</button>
        <p role="status">{msg}</p>
      </div>
    </div>
  );
}
