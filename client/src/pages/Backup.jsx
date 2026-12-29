import { useEffect, useState } from 'react';
import { Form, api } from '../lib.jsx';

export default function Backup({ reload }) {
  const [files, setFiles] = useState([]);
  const [msg, setMsg] = useState('');
  const load = () => api('/backups').then(setFiles).catch((e) => setMsg(e.message));
  useEffect(() => { load(); }, []);

  async function backupNow() {
    try { await api('/backups', {}); setMsg('Backup saved'); load(); } catch (e) { setMsg(e.message); }
  }

  return (
    <div className="card" style={{ maxWidth: 420 }}>
      <h2>Backup and Restore</h2>
      <p style={{ marginBottom: 12 }}>A backup is made automatically each day. Download one regularly and keep it on a flash drive.</p>
      <button className="primary" style={{ width: 'auto' }} onClick={backupNow}>Back up now</button>
      {msg && <p>{msg}</p>}
      {files[0] && <p style={{ margin: '10px 0' }}>Latest: <a href={`/api/backups/${files[0]}`}>Download {files[0]}</a></p>}
      {files.length > 0 && (
        <Form key={files[0]} button="Restore this backup"
          fields={[['file', 'Backup to restore (replaces current records)', 'select', files.map((f) => [f, f])], ['password', 'Your password', 'password']]}
          onSave={async (d) => {
            if (!confirm('Replace all current records with this backup?')) throw new Error('Restore cancelled');
            await api('/restore', d); await reload(); load();
          }} />
      )}
    </div>
  );
}