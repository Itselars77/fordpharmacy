import { useEffect, useState } from 'react';
import { Table, Modal, Form, api, toast } from '../lib.jsx';

const fields = [
  ['username', 'Login name (letters, numbers, dot, dash)'],
  ['fullName', 'Full name'],
  ['phone', 'Phone'],
  ['role', 'Role', 'select', [['seller', 'Seller — sells only'], ['owner', 'Owner — full control']]],
];

export default function Users({ me }) {
  const [users, setUsers] = useState([]);
  const [open, setOpen] = useState(false);
  const [creds, setCreds] = useState(null);
  const [busy, setBusy] = useState('');

  async function load() {
    try { setUsers(await api('/users')); } catch (e) { toast(e.message, 'error'); }
  }
  useEffect(() => { load(); }, []);

  async function run(id, job) {
    setBusy(id);
    try { await job(); await load(); }
    catch (e) { toast(e.message, 'error'); }
    finally { setBusy(''); }
  }

  const resetPassword = (u) => run(u.id, async () => {
    const { password } = await api(`/users/${u.id}/password`, {}, 'POST');
    setCreds({ title: 'New password ready', user: u, password, note: 'The old password and all their signed-in devices stop working now.' });
  });

  const toggle = (u) => run(u.id, async () => {
    await api(`/users/${u.id}`, { fullName: u.fullName, phone: u.phone, role: u.role, isActive: !u.isActive }, 'PUT');
    toast(u.isActive ? `${u.username} can no longer sign in` : `${u.username} can sign in again`);
  });

  const remove = (u) => run(u.id, async () => {
    if (!confirm(`Delete ${u.username} for good?`)) return;
    await api(`/users/${u.id}`, null, 'DELETE');
    toast('User deleted');
  });

  const owners = users.filter((u) => u.role === 'owner' && u.isActive).length;

  return (
    <div>
      <div className="stats">
        {[
          ['Staff accounts', `${users.length}`],
          ['Owners', `${owners} active`],
          ['Sellers', `${users.filter((u) => u.role === 'seller').length}`],
          ['Signed in now', `${users.filter((u) => u.online).length}`],
        ].map(([l, v]) => (
          <div className="stat-card" key={l}><div className="stat-label">{l}</div><div className="stat-val">{v}</div></div>
        ))}
      </div>

      <div className="toolbar">
        <div className="toolbar-info">
          <strong>Who works on this database</strong>
          <span>Each person signs in with their own password. Sellers never see buying prices.</span>
        </div>
        <div className="toolbar-actions">
          <button className="primary" style={{ width: 'auto' }} onClick={() => setOpen(true)}>+ Add user</button>
        </div>
      </div>

      <Table
        head={['Login name', 'Full name', 'Phone', 'Role', 'Status', 'Sales made', 'Actions']}
        rows={users.map((u) => ({
          id: u.id,
          search: `${u.username} ${u.fullName} ${u.phone} ${u.role}`,
          cells: [
            <strong>{u.username}{u.id === me.id && <span className="tag" style={{ marginLeft: 8 }}>You</span>}</strong>,
            u.fullName || '-',
            u.phone || '-',
            <span className={`tag ${u.role === 'owner' ? 'tag-owner' : ''}`}>{u.role === 'owner' ? 'Owner' : 'Seller'}</span>,
            <span className={`tag ${u.isActive ? 'tag-ok' : 'tag-bad'}`}>{u.isActive ? (u.online ? 'Signed in' : 'Active') : 'Disabled'}</span>,
            u.sales,
            <div className="row-actions">
              <button className="btn-sm" disabled={busy === u.id} onClick={() => resetPassword(u)}>{u.id === me.id ? 'New password' : 'Reset password'}</button>
              <button className="btn-sm" disabled={busy === u.id || u.id === me.id} onClick={() => toggle(u)}>{u.isActive ? 'Disable' : 'Enable'}</button>
              <button className="btn-sm btn-bad" disabled={busy === u.id || u.id === me.id} onClick={() => remove(u)}>Delete</button>
            </div>,
          ],
        }))}
      />

      {open && (
        <Modal title="Add a user" subtitle="A seller gets Point of Sale, Sales History and Expenses" onClose={() => setOpen(false)}>
          <Form
            bare
            onCancel={() => setOpen(false)}
            button="Create account"
            fields={fields}
            onSave={async (d) => {
              const { user, password } = await api('/users', d, 'POST');
              setOpen(false);
              setCreds({ title: 'Account created', user, password, note: 'The password is shown only once. Write it down and give it to them personally.' });
            }}
          />
        </Modal>
      )}

      {creds && (
        <Modal title={creds.title} subtitle={creds.user.fullName || creds.user.username} onClose={() => setCreds(null)}>
          <div className="cred-row"><span>Login name</span><strong>{creds.user.username}</strong></div>
          <div className="cred-row"><span>Password</span><strong className="cred-pass">{creds.password}</strong></div>
          <p className="cred-note">{creds.note}</p>
          <div className="form-foot">
            <button type="button" className="btn-ghost" onClick={() => setCreds(null)}>Done</button>
            <button
              type="button"
              className="primary"
              onClick={async () => {
                try { await navigator.clipboard.writeText(`${creds.user.username} / ${creds.password}`); toast('Copied'); }
                catch { toast('Copy by hand, please', 'error'); }
              }}
            >
              Copy
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
