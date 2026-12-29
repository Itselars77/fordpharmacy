import { useState } from 'react';
import { Form, api } from '../lib.jsx';

const Code = ({ value }) => (
  <div className="calc-box" role="status">
    <strong style={{ fontSize: 20, letterSpacing: 2 }}>{value}</strong>
    <p>Write this down now and keep it away from the shop computer. It will not be shown again.</p>
  </div>
);

// Settings: create (or replace) the recovery code
export function RecoveryCard() {
  const [code, setCode] = useState('');
  return (
    <div className="card" style={{ maxWidth: 420 }}>
      <h2>Recovery Code</h2>
      <p style={{ marginBottom: 12 }}>Use it if you forget your password. Creating a new code cancels the old one.</p>
      {code && <Code value={code} />}
      <Form button="Create recovery code" fields={[['password', 'Your password', 'password']]} onSave={async (d) => setCode((await api('/recovery-code', d)).code)} />
    </div>
  );
}

// Login screen: set a new password with the code
export function ForgotPassword({ onBack }) {
  const [code, setCode] = useState('');
  return (
    <div style={{ textAlign: 'left' }}>
      {code ? <><p>Password changed. Your old code no longer works. This is your new one:</p><Code value={code} /></>
        : <Form button="Set new password" fields={[['username', 'Username'], ['code', 'Recovery code'], ['password', 'New password (8+ characters)', 'password']]} onSave={async (d) => setCode((await api('/recover', d)).code)} />}
      <button type="button" className="btn-sm" onClick={onBack}>Back to sign in</button>
    </div>
  );
}