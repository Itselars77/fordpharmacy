import { useEffect, useState } from 'react';
import { Form, api } from '../lib.jsx';

const label = ({ file, time }) => {
  const when = new Date(time).toLocaleString('en-GB', { timeZone: 'Africa/Dar_es_Salaam', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  if (file === 'undo.json') return `Undo: records before last restore or Start afresh (${when})`;
  const date = new Date(`${file.slice(4, 14)}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return `${date} (saved ${when.split(/, | at /).pop()})`;
};

export default function Backup({ reload }) {
  const [files, setFiles] = useState([]);
  const [msg, setMsg] = useState('');
  const load = () => api('/backups').then(setFiles).catch((e) => setMsg(e.message));
  useEffect(() => { load(); }, []);

  async function backupNow() {
    setMsg('Saving...');
    try { await api('/backups', {}); await load(); setMsg('Backup saved'); } catch (e) { setMsg(e.message); }
  }

  const latest = files.find((f) => f.file.startsWith('day-'));

  return (
    <div className="card" style={{ maxWidth: 420 }}>
      <h2>Backup and Restore</h2>
      <p style={{ marginBottom: 12 }}>One backup per day, updated every hour and when the system is closed. Keep a copy on a flash drive.</p>
      <button className="primary" style={{ width: 'auto' }} onClick={backupNow}>Back up now</button>
      {msg && <p>{msg}</p>}
      {latest && <p style={{ margin: '10px 0' }}><a href={`/api/backups/${latest.file}`}>Download latest: {label(latest)}</a></p>}
      {files.length > 0 && (
        <Form key={files[0].file} button="Restore this backup"
          fields={[['file', 'Go back to (newest first)', 'select', files.map((f) => [f.file, label(f)])], ['confirm', 'Type RESTORE to confirm'], ['password', 'Your password', 'password']]}
          onSave={async (d) => {
            if (d.confirm !== 'RESTORE') throw new Error('Type RESTORE to confirm');
            const chosen = files.find((f) => f.file === d.file);
            if (!confirm(`Go back to: ${label(chosen)}?\nAnything recorded after that time will disappear.`)) throw new Error('Restore cancelled');
            await api('/restore', d); await reload(); await load();
          }} />
      )}
    </div>
  );
}