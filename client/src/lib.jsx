import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
export const tzs = (n) => `TZS ${Math.round(Number(n) || 0).toLocaleString('en-US')}`;
export const day = (d) => d ? new Date(d).toLocaleDateString('en-CA', { timeZone: 'Africa/Dar_es_Salaam' }) : '-';
export const medLabel = (m) => `${m.name}-${m.category?.name || 'No category'}`;
// Receipt numbers restart at 001 every day (Tanzania time)
export function receiptNumbers(sales) {
  const count = {}, numbers = {};
  [...sales].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)).forEach((s) => {
    const d = day(s.createdAt);
    // e.g. 291226-001 (day month year, then the sale of that day)
    numbers[s.id] = `${d.slice(8)}${d.slice(5, 7)}${d.slice(2, 4)}-${String((count[d] = (count[d] || 0) + 1)).padStart(3, '0')}`;
  });
  return numbers;
}
// Soonest expiry for one medicine: 0 days means it expires today
export function soonestExpiry(batches, medicineId) {
  const now = Date.parse(day(Date.now()));
  const list = batches.filter((b) => b.medicineId === medicineId && b.quantityRemaining > 0)
    .map((b) => ({ days: (Date.parse(day(b.expiryDate)) - now) / 864e5, units: b.quantityRemaining })).filter((b) => b.days >= 0);
  if (!list.length) return null;
  const days = Math.min(...list.map((b) => b.days));
  const units = list.filter((b) => b.days === days).reduce((n, b) => n + b.units, 0);
  return { days, units, today: days === 0, text: days === 0 ? `${units} units expire today` : `${units} units expire in ${days} ${days === 1 ? 'day' : 'days'}` };
}
export async function api(path, body, method = body ? 'POST' : 'GET') {
  const r = await fetch(`/api${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || 'Server error'), { status: r.status });
  return data;
}
let emitToast = null;
export function toast(text, kind = 'success') {
  if (emitToast) emitToast({ id: `${Date.now()}-${Math.random()}`, text, kind });
}
export function ToastHost() {
  const [list, setList] = useState([]);
  useEffect(() => {
    emitToast = (t) => {
      setList((l) => [...l, t]);
      setTimeout(() => setList((l) => l.filter((x) => x.id !== t.id)), 3600);
    };
    return () => { emitToast = null; };
  }, []);
  return (
    <div className="toast-host" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}>
          <span className="toast-icon">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {t.kind === 'error' ? <><path d="M18 6L6 18" /><path d="M6 6l12 12" /></> : <path d="M20 6L9 17l-5-5" />}
            </svg>
          </span>
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}
const OPTIONAL = ['phone', 'address', 'supplierName', 'invoiceNumber'];
export function Form({ fields, values = {}, button = 'Save', onSave, onCancel, bare }) {
  const [msg, setMsg] = useState({ t: '', ok: true });
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  async function submit(e) {
    e.preventDefault(); const form = e.target; if (busy) return; setBusy(true);
    try { await onSave(Object.fromEntries(new FormData(form))); form.reset(); setShow(false); setMsg({ t: 'Saved successfully', ok: true }); }
    catch (err) { setMsg({ t: err.message, ok: false }); }
    finally { setBusy(false); }
  }
  return (
    <form className={bare ? 'form-bare' : 'card'} onSubmit={submit}>
      <div className={bare ? 'form-grid' : undefined}>
        {fields.map(([name, label, type = 'text', options]) => {
          const optional = OPTIONAL.includes(name);
          return (
            <label key={name} className={bare ? 'field' : undefined}>
              {bare ? <span className="field-label">{label}{!optional && <i className="req">*</i>}</span> : label}
              {type === 'select' ? <select name={name} defaultValue={values[name] ?? ''} required><option value="" disabled>-- Choose --</option>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
              : <input name={name} type={type === 'password' && show ? 'text' : type} step="any" defaultValue={values[name] ?? ''} required={!optional} placeholder={label} />}
            </label>
          );
        })}
      </div>
      {fields.some(([, , type]) => type === 'password') && (
        <label className="show-pass"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show password</label>
      )}
      {bare ? (
        <div className="form-foot">
          {onCancel && <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>}
          <button className="primary" disabled={busy}>{busy ? 'Saving...' : button}</button>
        </div>
      ) : (
        <button className="primary" disabled={busy}>{busy ? 'Saving...' : button}</button>
      )}
      {msg.t && <p className={msg.ok ? 'tag' : 'bad'} style={{ marginTop: 8 }}>{msg.t}</p>}
    </form>
  );
}
export function Modal({ title, subtitle, onClose, size, children }) {
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = prev; };
  }, [onClose]);
  return createPortal(
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal ${size === 'lg' ? 'modal-lg' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <div className="modal-heading">
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>, document.body);
}
export function Table({ head, rows, foot, empty = 'Nothing to show yet.' }) {
  const [q, setQ] = useState('');
  const shown = rows.filter((r) => (r.search || '').toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="card">
      <input className="table-search" aria-label="Search" placeholder="Search..." value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="scroll"><table>
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{shown.map((r) => <tr key={r.id}>{r.cells.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
        {foot && <tfoot>{foot}</tfoot>}
      </table></div>
      {!shown.length && <p className="empty-note">{empty}</p>}
    </div>
  );
}