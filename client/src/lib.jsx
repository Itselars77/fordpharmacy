import { useState } from 'react';
export const tzs = (n) => `TZS ${Math.round(Number(n)).toLocaleString('en-US')}`;
export const day = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Africa/Dar_es_Salaam' });
export async function api(path, body, method = body ? 'POST' : 'GET') {
  const r = await fetch(`/api${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || 'Cannot reach the server'), { status: r.status });
  return data;
}
export function Form({ fields, values = {}, button, onSave }) {
  const [msg, setMsg] = useState('');
  async function submit(e) {
    e.preventDefault();
    const form = e.target;
    try { await onSave(Object.fromEntries(new FormData(form))); form.reset(); setMsg('Saved'); }
    catch (err) { setMsg(err.message); }
  }
  return (
    <form className="card" onSubmit={submit}>
      {fields.map(([name, label, type = 'text', options]) => (
        <label key={name}>{label}
          {type === 'select'
            ? <select name={name} defaultValue={values[name] ?? ''}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
            : <input name={name} type={type} step="any" defaultValue={values[name] ?? ''} required={!['phone', 'address'].includes(name)} />}
        </label>
      ))}
      <button className="primary">{button}</button>
      <p role="status">{msg}</p>
    </form>
  );
}
export function Table({ head, rows }) {
  const [q, setQ] = useState('');
  const shown = rows.filter((r) => r.search.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="card">
      <input aria-label="Search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="scroll"><table>
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{shown.map((r) => <tr key={r.id}>{r.cells.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
      </table></div>
      {!shown.length && <p>Nothing to show yet.</p>}
    </div>
  );
}
