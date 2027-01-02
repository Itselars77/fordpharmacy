import { useState } from 'react';
import ReportSheet from '../components/ReportSheet.jsx';
import { Table, Form, Modal, api, tzs, day, toast } from '../lib.jsx';

export default function Expenses({ expenses = [], reload, selectedDate, canDelete = false }) {
  const [open, setOpen] = useState(false);
  const [printing, setPrinting] = useState(false);
  const today = day(Date.now());
  const activeDate = selectedDate || today;
  const thisMonth = activeDate.slice(0, 7);

  const dayExpenses = expenses.filter((e) => day(e.spentOn) === activeDate);
  const dayTotal = dayExpenses.reduce((n, e) => n + Number(e.amount || 0), 0);
  const totalMonth = expenses.filter((e) => day(e.spentOn).startsWith(thisMonth)).reduce((n, e) => n + Number(e.amount || 0), 0);
  const totalAll = expenses.reduce((n, e) => n + Number(e.amount || 0), 0);

  const fields = [
    ['description', 'Expense Description'],
    ['amount', 'Amount (TZS)', 'number'],
    ['spentOn', 'Date', 'date']
  ];

  return (
    <div>
      <div className="stats">
        {[
          [activeDate === today ? "Today's Expenses" : `Expenses on ${activeDate}`, tzs(dayTotal)],
          ['This Month Expenses', tzs(totalMonth)],
          ['Total Expenses (All Time)', tzs(totalAll)],
          ['Records for Day', `${dayExpenses.length} records`]
        ].map(([l, v]) => (
          <div className="stat-card" key={l}><div className="stat-label">{l}</div><div className="stat-val">{v}</div></div>
        ))}
      </div>

      <div className="toolbar">
        <div className="toolbar-info">
          <strong>{dayExpenses.length} expense{dayExpenses.length === 1 ? '' : 's'} on {activeDate}</strong>
          <span>{tzs(dayTotal)} recorded for the day</span>
        </div>
        <div className="toolbar-actions">
          <button className="btn-sm" disabled={!dayExpenses.length} onClick={() => setPrinting(true)}>Print / Save PDF</button>
          <button className="primary" style={{ width: 'auto' }} onClick={() => setOpen(true)}>+ Record expense</button>
        </div>
      </div>
      {printing && <ReportSheet title="Expenses Report" period={activeDate} onDone={() => setPrinting(false)} summary={[['Records', dayExpenses.length], ['Day total', tzs(dayTotal)], ['This month', tzs(totalMonth)]]} head={['Date', 'Description', 'Recorded by', 'Amount']} rows={dayExpenses.map((e) => [day(e.spentOn), e.description, e.user?.fullName || e.user?.username || '-', tzs(e.amount)])} />}

      <Table
        head={['Date', 'Description', 'Recorded by', 'Amount (TZS)', 'Actions']}
        rows={dayExpenses.map((e) => ({
          id: e.id, search: `${e.description} ${day(e.spentOn)} ${e.user?.fullName || ''}`,
          cells: [
            day(e.spentOn),
            <strong>{e.description}</strong>,
            e.user?.fullName || e.user?.username || '-',
            <span style={{ fontWeight: 700, color: 'var(--ink)' }}>{tzs(e.amount)}</span>,
            // A seller may add and view expenses, but only the owner removes them
            canDelete
              ? <button className="btn-sm btn-bad" onClick={async () => { if (confirm('Delete this expense?')) { try { await api(`/expenses/${e.id}`, null, 'DELETE'); reload(); toast('Expense deleted'); } catch (err) { toast(err.message, 'error'); } } }}>Delete</button>
              : <span className="tag">View only</span>
          ]
        }))}
        foot={
          <tr className="table-total-row">
            <td colSpan="4">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="tag" style={{ background: 'var(--green)', color: '#fff' }}>DAY EXPENSES</span>
                <span>Total expenses recorded for <strong>{activeDate}</strong> ({dayExpenses.length} entries)</span>
              </div>
            </td>
            <td><span className="total-badge">{tzs(dayTotal)}</span></td>
          </tr>
        }
      />

      {open && (
        <Modal title="Add New Expense" subtitle="Record a business expense" onClose={() => setOpen(false)}>
          <Form bare onCancel={() => setOpen(false)} values={{ spentOn: today }} button="Save Expense" fields={fields} onSave={async (d) => { await api('/expenses', d); setOpen(false); reload(); toast('Expense recorded'); }} />
        </Modal>
      )}
    </div>
  );
}