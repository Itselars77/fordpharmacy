import { Form, api } from '../lib.jsx';

export default function Reset({ reload }) {
  const fields = [
    ['scope', 'What to clear', 'select', [
      ['activity', 'Sales, purchases, expenses and stock'],
      ['all', 'Everything, including medicines, categories and suppliers']
    ]],
    ['confirm', 'Type RESET to confirm'],
    ['password', 'Your password', 'password']
  ];
  return (
    <div className="card" style={{ maxWidth: 420, borderColor: 'var(--bad-border)' }}>
      <h2 className="bad">Start afresh</h2>
      <p style={{ marginBottom: 12 }}>This deletes your shop records. A backup file is saved on the server first. Your login stays.</p>
      <Form button="Delete records" fields={fields} onSave={async (d) => { await api('/reset', d); await reload(); }} />
    </div>
  );
}