import { useState, useEffect, useRef } from 'react';
import PrintSheet from '../components/PrintSheet.jsx';
import { Table, api, tzs, day, medLabel, receiptNumbers } from '../lib.jsx';

export default function Pos({ meds = [], sales = [], reload, selectedDate }) {
  const [open, setOpen] = useState(false);
  const [cart, setCart] = useState([]);
  const [method, setMethod] = useState('CASH');
  const [customer, setCustomer] = useState('');
  const [tendered, setTendered] = useState('');
  const [selectedMedId, setSelectedMedId] = useState('');
  const [qtyInput, setQtyInput] = useState(1);
  const [receipt, setReceipt] = useState(null);
  const [err, setErr] = useState('');

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [printing, setPrinting] = useState(false);
  const saleKey = useRef(null);
  const panelRef = useRef(null);
  // Same sale retried = same key; a changed sale gets a new one
  useEffect(() => { saleKey.current = null; }, [cart, method]);
  useEffect(() => { if (open) panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [open]);

  const today = day(Date.now());
  const activeDate = selectedDate || today;
  const daySalesTotal = sales.filter((s) => day(s.createdAt) === activeDate).reduce((n, s) => n + Number(s.total || 0), 0);
  const activeMeds = meds.filter((m) => m.isActive && m.stock > 0);
  const totalStockUnits = activeMeds.reduce((n, m) => n + Number(m.stock || 0), 0);
  const totalStockValue = activeMeds.reduce((n, m) => n + (Number(m.stock || 0) * Number(m.sellingPrice || 0)), 0);

  const total = cart.reduce((n, i) => n + Number(i.price || 0) * Number(i.qty || 0), 0);
  const cartQty = cart.reduce((n, i) => n + Number(i.qty || 0), 0);
  const change = tendered ? Math.max(0, Number(tendered) - total) : 0;

  function add(m, q = 1) {
    if (!m) return;
    const price = Number(m.sellingPrice || 0);
    const ex = cart.find((i) => String(i.id) === String(m.id));
    const newQty = ex ? Number(ex.qty) + q : q;
    if (newQty > m.stock) { setErr(`Only ${m.stock} units available for ${m.name}`); return; }
    setErr(''); setReceipt(null);
    if (ex) setCart(cart.map((i) => (String(i.id) === String(m.id) ? { ...i, qty: newQty } : i)));
    else setCart([...cart, { id: String(m.id), name: medLabel(m), price, qty: Number(q), stock: m.stock }]);
  }

  function setQty(id, q) { setCart(cart.map((i) => (String(i.id) === String(id) ? { ...i, qty: q === '' ? '' : Math.min(i.stock, Math.max(1, Math.floor(Number(q)) || 1)) } : i))); }
  function remove(id) { setCart(cart.filter((i) => String(i.id) !== String(id))); }

  async function checkout() {
    if (!cart.length || busy) return;
    setBusy(true);
    try {
      setErr('');
      const payload = {
        key: saleKey.current || (saleKey.current = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`),
        customer: customer.trim(),
        method: method === 'CARD' ? 'CARD' : method === 'MOBILE_MONEY' ? 'MOBILE_MONEY' : 'CASH',
        items: cart.map((i) => ({ medicineId: String(i.id), quantity: Math.max(1, Math.round(Number(i.qty))) }))
      };
      const res = await api('/sales', payload);
      const number = receiptNumbers(await api('/sales'))[res.id];
      setReceipt({ ...res, receiptNo: number || res.receiptNo, items: [...cart], total, method, customer, tendered: tendered ? Number(tendered) : total, change, date: new Date().toLocaleString() });
      setCart([]); setTendered(''); setCustomer(''); reload();
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  }

  return (
    <div>
      <div className="stats">
        {[
          [activeDate === today ? "Today's POS Sales" : `Sales on ${activeDate}`, tzs(daySalesTotal)],
          ['Total Stock Value', tzs(totalStockValue)],
          ['Available In Stock', `${totalStockUnits} units`],
          ['Medicines Available', `${activeMeds.length} items`]
        ].map(([l, v]) => (
          <div className="stat-card" key={l}><div className="stat-label">{l}</div><div className="stat-val">{v}</div></div>
        ))}
      </div>

      <Table head={['Medicine', 'Category', 'Selling Price', 'In Stock', 'Action']} rows={activeMeds.map((m) => ({
        id: m.id, search: `${m.name} ${m.category?.name || ''}`,
        cells: [
          <strong>{m.name}</strong>, m.category?.name || '-', tzs(m.sellingPrice || 0),
          <span className={m.stock <= m.minimumStock ? 'bad' : ''}>{m.stock} units</span>,
          <button className="btn-sm" onClick={() => { add(m, 1); setOpen(true); }}>+ Add to sale</button>
        ]
      }))} />

      <div style={{ marginTop: 14 }}>
        {!open ? (
          <button className="primary" style={{ width: 'auto' }} onClick={() => setOpen(true)}>
            + New Sale Checkout {cart.length > 0 && `• ${cartQty} items — ${tzs(total)}`}
          </button>
        ) : (
          <div ref={panelRef} className="card" style={{ maxWidth: 640 }}>
            <div className="row" style={{ marginBottom: 10 }}>
              <h2>Sale & Dispensing Checkout</h2>
              <button className="btn-sm" onClick={() => { setOpen(false); setReceipt(null); setErr(''); }}>Close</button>
            </div>
            <div className="row" style={{ gap: 8, alignItems: 'flex-end', marginBottom: 10 }}>
              <label style={{ flex: 1, margin: 0 }}>Select Medicine
                <select value={selectedMedId} onChange={(e) => setSelectedMedId(e.target.value)}>
                  <option value="">-- Choose medicine --</option>
                  {activeMeds.map((m) => <option key={m.id} value={m.id}>{medLabel(m)} ({tzs(m.sellingPrice || 0)}) - {m.stock} left</option>)}
                </select>
              </label>
              <label style={{ width: 75, margin: 0 }}>Qty<input type="number" min="1" value={qtyInput} onFocus={(e) => e.target.select()} onChange={(e) => setQtyInput(e.target.value)} onBlur={() => { if (!(Number(qtyInput) >= 1)) setQtyInput(1); }} /></label>
              <button className="btn-sm" style={{ padding: '8px 12px' }} onClick={() => { const m = activeMeds.find((x) => String(x.id) === String(selectedMedId)); if (m) add(m, Math.max(1, Math.floor(Number(qtyInput)) || 1)); else setNotice('Please choose a medicine first.'); }}>Add</button>
            </div>
            {notice && (
              <div className="alert-back" onClick={() => setNotice('')}>
                <div className="alert-box" role="alertdialog" aria-label="Notice" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && setNotice('')}>
                  <h2>Choose a medicine</h2><p>{notice}</p>
                  <button className="primary" autoFocus onClick={() => setNotice('')}>OK</button>
                </div>
              </div>
            )}
            {err && <p className="bad" style={{ marginBottom: 8 }}>{err}</p>}
            <div className="scroll" style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}>
              {!cart.length ? <p style={{ color: '#777', padding: '10px 0' }}>No medicines added to this sale yet.</p> : (
                <table>
                  <thead><tr><th>Item</th><th>Price</th><th>Qty</th><th>Subtotal</th><th></th></tr></thead>
                  <tbody>
                    {cart.map((i) => (
                      <tr key={i.id}>
                        <td><strong>{i.name}</strong></td>
                        <td>{tzs(i.price)}</td>
                        <td><input type="number" min="1" max={i.stock} value={i.qty} onFocus={(e) => e.target.select()} onChange={(e) => setQty(i.id, e.target.value)} onBlur={() => { if (i.qty === '') setQty(i.id, 1); }} style={{ width: 55, padding: '4px' }} /></td>
                        <td><strong>{tzs(i.price * i.qty)}</strong></td>
                        <td><button className="btn-sm btn-bad" onClick={() => remove(i.id)}>×</button></td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan="2"><strong>Total ({cartQty} units)</strong></td><td></td>
                      <td><strong style={{ fontSize: 16, color: 'var(--green)' }}>{tzs(total)}</strong></td><td></td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>
            <div className="row" style={{ margin: '14px 0 10px' }}><strong>Total Payable Amount</strong><strong className="big" style={{ color: 'var(--green)' }}>{tzs(total)}</strong></div>
            <div className="row" style={{ gap: 10 }}>
              <label style={{ flex: 1 }}>Customer / Patient Name (Optional)<input placeholder="e.g. John Doe" value={customer} onChange={(e) => setCustomer(e.target.value)} /></label>
              <label style={{ flex: 1 }}>Payment Method
                <select value={method} onChange={(e) => setMethod(e.target.value)}>
                  <option value="CASH">Cash</option><option value="MOBILE_MONEY">Mobile Money (M-Pesa / Airtel)</option><option value="CARD">Card</option>
                </select>
              </label>
            </div>
            {method === 'CASH' && (
              <div className="calc-box">
                <div className="row">
                  <label style={{ flex: 1, margin: 0 }}>Cash Tendered (TZS)<input type="number" placeholder="Amount received" value={tendered} onChange={(e) => setTendered(e.target.value)} /></label>
                  <div style={{ textAlign: 'right' }}><span>{tendered && Number(tendered) < total ? 'Still owed:' : 'Change to return:'}</span><p className="big" style={{ color: tendered && Number(tendered) < total ? 'var(--bad)' : 'var(--green)' }}>{tzs(tendered && Number(tendered) < total ? total - Number(tendered) : change)}</p></div>
                </div>
              </div>
            )}
            <button className="primary" style={{ width: '100%', marginTop: 10 }} disabled={busy || !cart.length || (method === 'CASH' && tendered && Number(tendered) < total)} onClick={checkout}>
              {busy ? 'Processing...' : `Complete sale (${tzs(total)})`}
            </button>
            {receipt && (
              <div className="receipt" style={{ marginTop: 14 }}>
                {printing && (
                  <PrintSheet name={`Fordpharmacy-Receipt-${receipt.receiptNo}`} page={`size: 80mm ${80 + receipt.items.length * 10}mm; margin: 0`} onDone={() => setPrinting(false)}>
                    <div className="slip">
                      <strong>FORD PHARMACY</strong><br />0796091407<hr />
                      Receipt #{receipt.receiptNo || 'PAID'}<br />{receipt.date}<br />{receipt.method.replace('_', ' ')}
                      {receipt.customer && <><br />Customer: {receipt.customer}</>}<hr />
                      {receipt.items.map((i) => <div key={i.id} className="row"><span>{i.name} x{i.qty}</span><span>{tzs(i.price * i.qty)}</span></div>)}
                      <hr /><div className="row"><strong>TOTAL</strong><strong>{tzs(receipt.total)}</strong></div>
                      {receipt.method === 'CASH' && <><div className="row"><span>Paid</span><span>{tzs(receipt.tendered)}</span></div><div className="row"><span>Change</span><span>{tzs(receipt.change)}</span></div></>}
                      <hr />Thank you!
                    </div>
                  </PrintSheet>
                )}
                <div className="row"><strong>FORD PHARMACY</strong><button className="btn-sm no-print" onClick={() => setPrinting(true)}>Print</button></div>
                <p>Receipt: #{receipt.receiptNo || 'PAID'}<br />Date: {receipt.date}<br />Payment: {receipt.method.replace('_', ' ')}{receipt.customer && <><br />Customer: {receipt.customer}</>}</p><hr style={{ margin: '6px 0' }} />
                {receipt.items.map((i) => <div key={i.id} className="row"><span>{i.name} × {i.qty}</span><span>{tzs(i.price * i.qty)}</span></div>)}
                <hr style={{ margin: '6px 0' }} />
                <div className="row"><strong>TOTAL AMOUNT</strong><strong>{tzs(receipt.total)}</strong></div>
                {receipt.method === 'CASH' && <div className="row" style={{ fontSize: 11, color: '#555' }}><span>Paid: {tzs(receipt.tendered)}</span><span>Change: {tzs(receipt.change)}</span></div>}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}