import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, Form, Table, day, tzs } from './lib.jsx';
import Records from './pages/Records.jsx';
import Medicines from './pages/Medicines.jsx';
import Pos from './pages/Pos.jsx';
import Purchases from './pages/Purchases.jsx';
import Reports from './pages/Reports.jsx';
import './style.css';

const pages = ['Dashboard', 'Medicines', 'Categories', 'Suppliers', 'Purchases', 'Point of Sale', 'Sales History', 'Inventory & Stock', 'Expenses', 'Reports', 'Notifications', 'Settings'];
const sources = ['/medicines', '/categories', '/suppliers', '/expenses', '/batches', '/sales', '/purchases'];

function App() {
  const [data, setData] = useState(null);
  const [page, setPage] = useState('Dashboard');
  const [error, setError] = useState('');
  async function reload() {
    try {
      const [meds, categories, suppliers, expenses, batches, sales, purchases] = await Promise.all(sources.map((s) => api(s)));
      setData({ meds, categories, suppliers, expenses, batches, sales, purchases }); setError('');
    } catch (e) { if (e.status === 401) setData(null); else setError(e.message); }
  }
  useEffect(() => { reload(); }, []);

  if (!data) return (
    <div className="login">
      <h1>FORDPHARMACY</h1>
      <Form button="Sign in" fields={[['username', 'Username'], ['password', 'Password', 'password']]} onSave={async (d) => { await api('/login', d); await reload(); }} />
      <p>{error}</p>
    </div>
  );

  const { meds, categories, suppliers, expenses, batches, sales, purchases } = data;
  const today = day(Date.now());
  const todays = sales.filter((s) => day(s.createdAt) === today);
  const profit = todays.flatMap((s) => s.items).reduce((n, i) => n + (i.unitPrice - i.unitCost) * i.quantity, 0);
  const alerts = meds.filter((m) => m.isActive).flatMap((m) => [
    m.expired > 0 && [`${m.name}-x`, 'High', `${m.name}: ${m.expired} expired units`],
    m.expiring > 0 && [`${m.name}-e`, 'High', `${m.name}: ${m.expiring} units expire within 90 days`],
    m.stock <= m.minimumStock && [`${m.name}-l`, 'Medium', `${m.name}: low stock (${m.stock} left)`],
  ].filter(Boolean));
  const alertTable = <Table head={['Priority', 'Alert']} rows={alerts.map(([id, level, text]) => ({ id, search: text, cells: [level, text] }))} />;
  const saleTable = (list) => <Table head={['Receipt', 'Date', 'Items', 'Payment', 'Total']} rows={list.map((s) => {
    const items = s.items.map((i) => `${i.batch.medicine.name} x${i.quantity}`).join(', ');
    return { id: s.id, search: `${s.receiptNo} ${items}`, cells: [s.receiptNo, new Date(s.createdAt).toLocaleString(), items, s.method.replace('_', ' '), tzs(s.total)] };
  })} />;
  const records = (path, rows, fields) => <Records key={path} path={path} rows={rows} fields={fields} reload={reload} />;

  const views = {
    'Dashboard': <>
      <div className="stats">{[["Today's sales", tzs(todays.reduce((n, s) => n + Number(s.total), 0))], ['Estimated gross profit', tzs(profit)],
        ['Active medicines', meds.filter((m) => m.isActive).length], ['Units in stock', meds.reduce((n, m) => n + m.stock, 0)], ['Alerts', alerts.length]]
        .map(([label, value]) => <div className="card" key={label}>{label}<p className="big">{value}</p></div>)}</div>
      <h2>Alerts</h2>{alertTable}
      <h2>Recent sales</h2>{saleTable(sales.slice(0, 5))}
    </>,
    'Medicines': <Medicines meds={meds} categories={categories} reload={reload} />,
    'Categories': records('categories', categories, [['name', 'Category name']]),
    'Suppliers': records('suppliers', suppliers, [['name', 'Supplier name'], ['phone', 'Phone'], ['address', 'Address']]),
    'Purchases': <Purchases purchases={purchases} suppliers={suppliers} meds={meds} reload={reload} />,
    'Point of Sale': <Pos meds={meds} reload={reload} />,
    'Sales History': saleTable(sales),
    'Inventory & Stock': <div className="split">
      <Table head={['Medicine', 'Batch', 'Expiry', 'Left', 'Unit cost']} rows={batches.map((b) => ({ id: b.id, search: `${b.medicine.name} ${b.batchNumber}`,
        cells: [b.medicine.name, b.batchNumber, <span className={day(b.expiryDate) < today ? 'bad' : ''}>{day(b.expiryDate)}</span>, b.quantityRemaining, tzs(b.unitCost)] }))} />
      <div><h2>Add opening stock</h2>
        <Form button="Add stock" onSave={async (d) => { await api('/stock', d); await reload(); }} fields={[['medicineId', 'Medicine', 'select', meds.map((m) => [m.id, m.name])],
          ['batchNumber', 'Batch number'], ['expiryDate', 'Expiry date', 'date'], ['quantity', 'Quantity in units', 'number'], ['unitCost', 'Cost per unit', 'number']]} />
      </div>
    </div>,
    'Expenses': records('expenses', expenses, [['description', 'Description'], ['amount', 'Amount', 'number'], ['spentOn', 'Date', 'date']]),
    'Reports': <Reports {...data} />,
    'Notifications': alertTable,
    'Settings': <div className="login"><h2>Change password</h2>
      <Form button="Change password" fields={[['current', 'Current password', 'password'], ['next', 'New password (8+ characters)', 'password']]} onSave={(d) => api('/password', d, 'PUT')} />
    </div>,
  };

  return (
    <div className="shell">
      <aside>
        <strong>FORDPHARMACY</strong>
        <nav>{pages.map((p) => <button key={p} aria-current={page === p} onClick={() => setPage(p)}>{p}</button>)}</nav>
        <button onClick={async () => { await api('/logout', {}); setData(null); }}>Sign out</button>
      </aside>
      <main><h1>{page}</h1>{error && <p className="bad">{error}</p>}{views[page]}</main>
    </div>
  );
}
createRoot(document.getElementById('root')).render(<App />);
