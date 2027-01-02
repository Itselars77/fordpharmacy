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
          <div ref={panelRef} className="card checkout-card">
            <div className="row" style={{ marginBottom: 14 }}>
              <div>
                <h2 style={{ marginBottom: 2 }}>Sale &amp; Dispensing Checkout</h2>
                <p className="checkout-sub">{cartQty ? `${cartQty} unit${cartQty === 1 ? '' : 's'} in this sale` : 'Add medicines to start a sale'}</p>
              </div>
              <button className="btn-sm" onClick={() => { setOpen(false); setReceipt(null); setErr(''); }}>Close</button>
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

            <div className="checkout-grid">
              <div className="checkout-main">
                <div className="add-row">
                  <label>Select Medicine
                    <select value={selectedMedId} onChange={(e) => setSelectedMedId(e.target.value)}>
                      <option value="">-- Choose medicine --</option>
                      {activeMeds.map((m) => <option key={m.id} value={m.id}>{medLabel(m)} ({tzs(m.sellingPrice || 0)}) - {m.stock} left</option>)}
                    </select>
                  </label>
                  <label className="qty-field">Qty
                    <input type="number" min="1" value={qtyInput} onFocus={(e) => e.target.select()} onChange={(e) => setQtyInput(e.target.value)} onBlur={() => { if (!(Number(qtyInput) >= 1)) setQtyInput(1); }} />
                  </label>
                  <button className="btn-sm add-btn" onClick={() => { const m = activeMeds.find((x) => String(x.id) === String(selectedMedId)); if (m) add(m, Math.max(1, Math.floor(Number(qtyInput)) || 1)); else setNotice('Please choose a medicine first.'); }}>Add item</button>
                </div>

                <div className="scroll checkout-cart">
                  {!cart.length ? <p className="dash-empty">No medicines added to this sale yet.</p> : (
                    <table>
                      <thead><tr><th>Item</th><th>Price</th><th>Qty</th><th>Subtotal</th><th></th></tr></thead>
                      <tbody>
                        {cart.map((i) => (
                          <tr key={i.id}>
                            <td><strong>{i.name}</strong></td>
                            <td>{tzs(i.price)}</td>
                            <td><input type="number" min="1" max={i.stock} value={i.qty} onFocus={(e) => e.target.select()} onChange={(e) => setQty(i.id, e.target.value)} onBlur={() => { if (i.qty === '') setQty(i.id, 1); }} style={{ width: 60, padding: '5px 8px', minHeight: 32 }} /></td>
                            <td><strong>{tzs(i.price * i.qty)}</strong></td>
                            <td><button className="btn-sm btn-bad" onClick={() => remove(i.id)} aria-label="Remove item">×</button></td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr>
                          <td colSpan="2"><strong>Total ({cartQty} units)</strong></td><td></td>
                          <td><strong style={{ fontSize: 15, color: 'var(--green)' }}>{tzs(total)}</strong></td><td></td>
                        </tr>
                      </tfoot>
                    </table>
                  )}
                </div>
              </div>

              <aside className="checkout-side">
                <div className="sum-card">
                  <div className="sum-row"><span>Items</span><span>{cartQty} units</span></div>
                  <div className="sum-row total"><span>Total payable</span><strong>{tzs(total)}</strong></div>
                </div>

                <label>Customer / Patient Name (Optional)
                  <input placeholder="e.g. John Doe" value={customer} onChange={(e) => setCustomer(e.target.value)} />
                </label>

                <label>Payment Method
                  <div className="pay-methods">
                    {[['CASH', 'Cash'], ['MOBILE_MONEY', 'Mobile money'], ['CARD', 'Card']].map(([k, l]) => (
                      <button type="button" key={k} className={`pay-chip ${method === k ? 'active' : ''}`} onClick={() => setMethod(k)}>{l}</button>
                    ))}
                  </div>
                </label>

                {method === 'CASH' && (
                  <div className="calc-box">
                    <div className="row">
                      <label style={{ flex: 1, margin: 0 }}>Cash Tendered (TZS)<input type="number" placeholder="Amount received" value={tendered} onChange={(e) => setTendered(e.target.value)} /></label>
                      <div style={{ textAlign: 'right' }}><span>{tendered && Number(tendered) < total ? 'Still owed:' : 'Change to return:'}</span><p className="big" style={{ color: tendered && Number(tendered) < total ? 'var(--bad)' : 'var(--green)' }}>{tzs(tendered && Number(tendered) < total ? total - Number(tendered) : change)}</p></div>
                    </div>
                  </div>
                )}

                <button className="primary checkout-btn" disabled={busy || !cart.length || (method === 'CASH' && tendered && Number(tendered) < total)} onClick={checkout}>
                  {busy ? 'Processing...' : `Complete sale · ${tzs(total)}`}
                </button>
              </aside>
            </div>

            {receipt && (
              <div className="receipt-card">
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
                <div className="receipt-head">
                  <span className="receipt-check">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
                  </span>
                  <div>
                    <strong>Sale completed</strong>
                    <span>Receipt #{receipt.receiptNo || 'PAID'} · {receipt.method.replace('_', ' ')}{receipt.customer ? ` · ${receipt.customer}` : ''}</span>
                  </div>
                  <button className="btn-sm" onClick={() => setPrinting(true)}>Print receipt</button>
                </div>
                <div className="receipt">
                  <div className="receipt-brand">FORD PHARMACY</div>
                  <p>Receipt: #{receipt.receiptNo || 'PAID'}<br />Date: {receipt.date}<br />Payment: {receipt.method.replace('_', ' ')}{receipt.customer && <><br />Customer: {receipt.customer}</>}</p>
                  <hr style={{ margin: '8px 0' }} />
                  {receipt.items.map((i) => <div key={i.id} className="row"><span>{i.name} × {i.qty}</span><span>{tzs(i.price * i.qty)}</span></div>)}
                  <hr style={{ margin: '8px 0' }} />
                  <div className="row"><strong>TOTAL AMOUNT</strong><strong>{tzs(receipt.total)}</strong></div>
                  {receipt.method === 'CASH' && <div className="row" style={{ fontSize: 11, color: '#555' }}><span>Paid: {tzs(receipt.tendered)}</span><span>Change: {tzs(receipt.change)}</span></div>}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
