import { useEffect, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { api, Form, Table, day, tzs, medLabel, receiptNumbers, soonestExpiry, ToastHost } from './lib.jsx';
import Dashboard from './pages/Dashboard.jsx';
import ReportSheet from './components/ReportSheet.jsx';
import Records from './pages/Records.jsx';
import Medicines from './pages/Medicines.jsx';
import Pos from './pages/Pos.jsx';
import Purchases from './pages/Purchases.jsx';
import Inventory from './pages/Inventory.jsx';
import Expenses from './pages/Expenses.jsx';
import Reports from './pages/Reports.jsx';
import { RecoveryCard, ForgotPassword } from './components/Recovery.jsx';
import Backup from './pages/Backup.jsx';
import Reset from './pages/Reset.jsx';
import PhotoUpload from './components/PhotoUpload.jsx';
import ThemeToggle from './components/ThemeToggle.jsx';
import MobileNav from './components/MobileNav.jsx';
import NavIcon from './components/NavIcon.jsx';
import ProfileMenu from './components/ProfileMenu.jsx';
import Users from './pages/Users.jsx';
import './style.css';
import './layout.css';

// 'Notifications' removed from pages list
const ownerGroups = [
  ['Overview', ['Dashboard']],
  ['Selling', ['Point of Sale', 'Sales History', 'Purchases', 'Expenses']],
  ['Stock', ['Medicines', 'Categories', 'Inventory & Stock']],
  ['Business', ['Reports']],
  ['Account', ['Users', 'Settings']],
];
// A seller only sells: the three pages they need, plus their own profile
const sellerGroups = [
  ['Selling', ['Point of Sale', 'Sales History', 'Expenses']],
  ['Account', ['Settings']],
];
// The server sends a seller no buying prices, so these are the only lists they may ask for
const sources = {
  owner: ['/medicines', '/categories', '/expenses', '/batches', '/sales', '/purchases'],
  seller: ['/medicines', '/expenses', '/sales'],
};
const dateFilterPages = ['Sales History', 'Purchases', 'Point of Sale', 'Expenses', 'Reports'];

function DateNavigator({ date, onChange }) {
  const inputRef = useRef(null);
  const d = new Date(date + 'T12:00:00');
  const todayStr = day(Date.now());
  const formatted = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const label = date === todayStr ? `Today · ${formatted}` : formatted;

  function shift(delta) {
    const next = new Date(d);
    next.setDate(next.getDate() + delta);
    onChange(day(next));
  }

  return (
    <div className="date-nav">
      <button className="date-nav-btn" onClick={() => shift(-1)} title="Previous day">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M15 18l-6-6 6-6" />
        </svg>
      </button>
      <div className="date-nav-main" onClick={() => inputRef.current?.showPicker?.()}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0a6847" strokeWidth="2.5">
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
        <span>{label}</span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M6 9l6 6 6-6" />
        </svg>
        <input ref={inputRef} type="date" className="date-nav-input" value={date} onChange={(e) => e.target.value && onChange(e.target.value)} />
      </div>
      <button className="date-nav-btn" onClick={() => shift(1)} title="Next day">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M9 18l6-6-6-6" />
        </svg>
      </button>
    </div>
  );
}

/* YouTube-Style Notification Bell Component */
function NotificationBell({ alerts = [], onNavigate }) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('all');
  const [readIds, setReadIds] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('ford_read_alerts') || '[]');
    } catch {
      return [];
    }
  });

  const bellRef = useRef(null);

  // Close when clicking outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (bellRef.current && !bellRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const unreadAlerts = alerts.filter(([id]) => id.endsWith('-x') || id.endsWith('-t-e') || !readIds.includes(id));

  const filtered = alerts.filter(([id, tag]) => {
    const tagText = String(tag.props?.children || '').toLowerCase();
    if (filter === 'expired') return tagText.includes('expired');
    if (filter === 'low') return tagText.includes('low') || tagText.includes('expiring');
    return true;
  });

  const markAllAsRead = () => {
    const allIds = alerts.map(([id]) => id);
    setReadIds(allIds);
    localStorage.setItem('ford_read_alerts', JSON.stringify(allIds));
  };

  const handleClickItem = (id, targetPage) => {
    if (!readIds.includes(id)) {
      const updated = [...readIds, id];
      setReadIds(updated);
      localStorage.setItem('ford_read_alerts', JSON.stringify(updated));
    }
    setOpen(false);
    if (onNavigate && targetPage) onNavigate(targetPage);
  };

  return (
    <div className="yt-notif-container" ref={bellRef}>
      <button className={`yt-bell-btn ${open ? 'active' : ''}`} onClick={() => setOpen(!open)} title="Notifications" aria-label="Notifications">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unreadAlerts.length > 0 && <span className="yt-bell-badge">{unreadAlerts.length > 99 ? '99+' : unreadAlerts.length}</span>}
      </button>

      {open && (
        <div className="yt-notif-dropdown">
          <div className="yt-notif-header">
            <div className="yt-notif-title-row">
              <h3>Notifications</h3>
              {unreadAlerts.length > 0 && <span className="yt-notif-unread-pill">{unreadAlerts.length} to check</span>}
            </div>
            {unreadAlerts.length > 0 && (
              <button className="yt-notif-clear-btn" onClick={markAllAsRead}>
                Mark all as read
              </button>
            )}
          </div>

          <div className="yt-notif-tabs">
            <button className={`yt-tab ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>
              All ({alerts.length})
            </button>
            <button className={`yt-tab ${filter === 'expired' ? 'active' : ''}`} onClick={() => setFilter('expired')}>
              Expired
            </button>
            <button className={`yt-tab ${filter === 'low' ? 'active' : ''}`} onClick={() => setFilter('low')}>
              Low / Expiring
            </button>
          </div>

          <div className="yt-notif-list">
            {filtered.length === 0 ? (
              <div className="yt-notif-empty">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.5">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
                <p>No notifications right now</p>
                <small>Your inventory and stocks are in good standing.</small>
              </div>
            ) : (
              filtered.map(([id, tag, text]) => {
                const isUnread = !readIds.includes(id);
                const isExpired = String(tag.props?.children || '')
                  .toLowerCase()
                  .includes('expired');
                const targetPage = isExpired || id.endsWith('-e') ? 'Inventory & Stock' : 'Medicines';

                return (
                  <div key={id} className={`yt-notif-item ${isUnread ? 'unread' : ''}`} onClick={() => handleClickItem(id, targetPage)}>
                    <div className="yt-notif-item-icon">
                      {isExpired ? (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#dc2626" strokeWidth="2.5">
                          <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                          <line x1="9" y1="9" x2="15" y2="15" />
                          <line x1="15" y1="9" x2="9" y2="15" />
                        </svg>
                      ) : (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#b45309" strokeWidth="2.5">
                          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                          <line x1="12" y1="9" x2="12" y2="13" />
                          <line x1="12" y1="17" x2="12.01" y2="17" />
                        </svg>
                      )}
                    </div>
                    <div className="yt-notif-item-body">
                      <div className="yt-notif-item-tag">{tag}</div>
                      <p className="yt-notif-item-text">{text}</p>
                      <span className="yt-notif-action-link">Open in {targetPage} →</span>
                    </div>
                    {isUnread && <span className="yt-notif-blue-dot" />}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function LoginPage({ onLogin, error }) {
  const [forgot, setForgot] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [remember, setRemember] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setLoading(true);
    await onLogin({ username, password, remember });
    setLoading(false);
  }

  return (
    <div className="login-wrap">
      <div className="login-body">
        <div>
          <img className="login-logo" src="/logo.png" alt="Ford Pharmacy. Your health, our priority" />
          <h1 className="hero-title">Run your pharmacy with <span>clarity and confidence.</span></h1>
          <p className="hero-p">Streamline your pharmacy operations, manage inventory, sales, and reports — all in one secure and easy-to-use platform.</p>
          <div className="feature-grid">
            <div className="feat-card">
              <div className="feat-icon">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z" />
                </svg>
              </div>
              <strong>Inventory Management</strong>
              <p>Track medicines, batches, expiry dates and stock in real-time.</p>
            </div>
            <div className="feat-card">
              <div className="feat-icon">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 12h6m-3-3v6m-7 4h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <strong>Expiry Alerts</strong>
              <p>See expired and soon-to-expire stock early.</p>
            </div>
            <div className="feat-card">
              <div className="feat-icon">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
              </div>
              <strong>Sales & Billing</strong>
              <p>Fast billing, receipt generation with complete accuracy.</p>
            </div>
            <div className="feat-card">
              <div className="feat-icon">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2m8-10a4 4 0 100-8 4 4 0 000 8zm11 10v-2a4 4 0 00-3-3.87m-4-12a4 4 0 010 7.75" />
                </svg>
              </div>
              <strong>Expense Tracking</strong>
              <p>Record shop costs and see real profit.</p>
            </div>
            <div className="feat-card">
              <div className="feat-icon">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 20V10m-6 10V4M6 20v-6" />
                </svg>
              </div>
              <strong>Reports & Analytics</strong>
              <p>Gain insights on revenue, gross profit, and cost of goods.</p>
            </div>
            <div className="feat-card">
              <div className="feat-icon">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
              </div>
              <strong>Secure & Reliable</strong>
              <p>Role-authenticated sessions with local database safety.</p>
            </div>
          </div>
          <div className="support-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 18v-6a9 9 0 0118 0v6M21 19a2 2 0 01-2 2h-1a2 2 0 01-2-2v-3a2 2 0 012-2h3zM3 19a2 2 0 002 2h1a2 2 0 002-2v-3a2 2 0 00-2-2H3z" />
              </svg>
              <div>
                <strong>Need Help?</strong>
                <div style={{ fontSize: 11, opacity: 0.85 }}>Our support team is here to help you.</div>
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div>
                <a href="mailto:johnkriford23@gmail.com">johnkriford23@gmail.com</a>
              </div>
              <div style={{ opacity: 0.9, fontWeight: 600 }}>0796091407</div>
            </div>
          </div>
        </div>

        <div className="auth-card">
          <img className="auth-logo-img" src="/logo.png" alt="" />
          <h2>Pharmacy Management System</h2>
          <p className="sub">Manage your pharmacy with ease and efficiency</p>
          {forgot ? <ForgotPassword onBack={() => setForgot(false)} /> : (
          <form onSubmit={submit}>
            <div className="field-box">
              <label>Email or Username</label>
              <div className="input-icon-wrap">
                <svg className="icon-left" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                  <path d="M22 6l-10 7L2 6" />
                </svg>
                <input required placeholder="your@email.com or username" value={username} onChange={(e) => setUsername(e.target.value)} />
              </div>
            </div>
            <div className="field-box">
              <label>Password</label>
              <div className="input-icon-wrap">
                <svg className="icon-left" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0110 0v4" />
                </svg>
                <input required type={showPass ? 'text' : 'password'} placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" className="eye-btn" onClick={() => setShowPass(!showPass)}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                </button>
              </div>
            </div>
            <div className="auth-meta">
              <label>
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Remember me for 7 days
              </label>
              <a
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  setForgot(true);
                }}
              >
                Forgot password?
              </a>
            </div>
            <button className="btn-submit" type="submit" disabled={loading}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M15 3h4a2 2 0 012 2v14a2 2 0 01-2 2h-4M10 17l5-5-5-5M15 12H3" />
              </svg>
              {loading ? 'Authenticating...' : 'Sign In'}
            </button>
            {error && (
              <p className="bad" style={{ marginTop: 8, fontSize: 12 }}>
                {error}
              </p>
            )}
          </form>
          )}
          <div className="trust-box">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0a6847" strokeWidth="2.5" style={{ flexShrink: 0, marginTop: 1 }}>
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
            <div>
              <strong>Secure. Reliable. Always Available.</strong>
              <p>Your data is safe with us. We ensure the highest standards of security and reliability.</p>
            </div>
          </div>
        </div>
      </div>
      <div className="login-foot-bar">© 2027 FORDPHARMACY Management System — All rights reserved.</div>
    </div>
  );
}

function App() {
  const [data, setData] = useState(null);
  const [checking, setChecking] = useState(true);
  // The asked-for page; what actually renders is narrowed down to the role below
  const [requestedPage, setPage] = useState('Dashboard');
  const [menu, setMenu] = useState(false);
  const [printSales, setPrintSales] = useState(false);
  const [voiding, setVoiding] = useState(null);
  const [error, setError] = useState('');
  const [selectedDate, setSelectedDate] = useState(day(Date.now()));
  const [time, setTime] = useState(new Date().toLocaleTimeString('en-GB', { timeZone: 'Africa/Dar_es_Salaam' }));
  const lastDayRef = useRef(day(Date.now()));

  useEffect(() => {
    const t = setInterval(() => {
      const nowEAT = new Date();
      setTime(nowEAT.toLocaleTimeString('en-GB', { timeZone: 'Africa/Dar_es_Salaam' }));
      const currentDay = day(nowEAT);
      if (currentDay !== lastDayRef.current) {
        lastDayRef.current = currentDay;
        setSelectedDate(currentDay);
        reload();
      }
    }, 1000);
    return () => clearInterval(t);
  }, []);

  async function reload() {
    try {
      const me = await api('/me');
      const paths = sources[me.role === 'owner' ? 'owner' : 'seller'];
      const results = await Promise.all(paths.map((p) => api(p)));
      // Keyed by path, so a seller's shorter list can never shift a value into the wrong slot
      const byPath = Object.fromEntries(paths.map((p, i) => [p, results[i]]));
      let sales = byPath['/sales'];
      // A void sale counts as zero everywhere; its original details are kept for history
      sales = (sales || []).map((s) => (s.voidedAt ? { ...s, original: { items: s.items, total: s.total }, items: [], total: 0, method: 'VOID' } : s));
      setData({
        meds: byPath['/medicines'] || [],
        categories: byPath['/categories'] || [],
        expenses: byPath['/expenses'] || [],
        batches: byPath['/batches'] || [],
        sales,
        purchases: byPath['/purchases'] || [],
        me,
      });
      setError('');
    } catch (e) {
      if (e.status === 401) setData(null);
      else setError(e.message);
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    reload();
  }, []);

  if (checking && !data) {
    return (
      <div className="splash">
        <img src="/logo.png" alt="Ford Pharmacy" />
        <span className="spinner" role="status" aria-label="Loading" />
      </div>
    );
  }

  if (!data) {
    return (
      <LoginPage
        error={error}
        onLogin={async (d) => {
          try {
            setError('');
            await api('/login', d);
            await reload();
          } catch (err) {
            setError(err.message);
          }
        }}
      />
    );
  }

  const { meds, categories, expenses, batches, sales, purchases, me } = data;
  const isOwner = me.role === 'owner';
  const groups = isOwner ? ownerGroups : sellerGroups;
  const allowed = groups.flatMap(([, list]) => list);
  // A seller can never land on a page that is not theirs
  const page = allowed.includes(requestedPage) ? requestedPage : allowed[0];
  const today = day(Date.now());
  const todays = sales.filter((s) => day(s.createdAt) === today);
  const profit = todays.flatMap((s) => s.items || []).reduce((n, i) => n + (i.unitPrice - i.unitCost) * i.quantity, 0);

  const filteredSales = sales.filter((s) => day(s.createdAt) === selectedDate);
  const filterTotal = filteredSales.reduce((n, s) => n + Number(s.total || 0), 0);
  const filterCash = filteredSales.filter((s) => s.method === 'CASH').reduce((n, s) => n + Number(s.total || 0), 0);
  const filterMobile = filteredSales.filter((s) => s.method === 'MOBILE_MONEY').reduce((n, s) => n + Number(s.total || 0), 0);
  const filterCard = filteredSales.filter((s) => s.method === 'CARD').reduce((n, s) => n + Number(s.total || 0), 0);

  const alerts = meds
    .flatMap((m) =>
      [
        m.expired > 0 && [`${m.id}-x`, <span className="tag tag-bad">Expired</span>, `${medLabel(m)}: ${m.expired} expired units in stock`],
        m.expiring > 0 && ((e) => e && [`${m.id}${e.today ? '-t' : ''}-e`, <span className={`tag ${e.today ? 'tag-bad' : 'tag-warn'}`}>{e.today ? 'Expiring today' : 'Expiring'}</span>, `${medLabel(m)}: ${e.text}`])(soonestExpiry(batches, m.id)),
        m.isActive && m.stock <= m.minimumStock && [`${m.id}-l`, <span className="tag tag-warn">Low Stock</span>, `${medLabel(m)}: ${m.stock} units left (reorder at ${m.minimumStock})`],
      ].filter(Boolean),
    );

  const alertTable = <Table head={['Priority', 'Stock Alert Message']} rows={alerts.map(([id, tag, text]) => ({ id, search: text, cells: [tag, text] }))} />;

  const numbers = receiptNumbers(sales);

  const saleTable = (list, foot = null) => (
    <Table
      head={isOwner
        ? ['Receipt No.', 'Date & Time', 'Sold by', 'Items Dispensed', 'Category', 'Payment Method', 'Total Amount', 'Action']
        : ['Receipt No.', 'Date & Time', 'Items Dispensed', 'Category', 'Payment Method', 'Total Amount', 'Action']}
      rows={list.map((s) => {
        const lines = s.original?.items || s.items;
        const items = lines?.map((i) => `${i.batch?.medicine?.name || 'Item'} x${i.quantity}`).join(', ') || '-';
        const cats = lines?.map((i) => i.batch?.medicine?.category?.name || '-').join(', ') || '-';
        return {
          id: s.id,
          search: `${numbers[s.id]} ${s.customer} ${items} ${cats} ${s.method}`,
          cells: [
            <>
              <strong>#{numbers[s.id]}</strong>
              {s.customer && <div>{s.customer}</div>}
            </>,
            new Date(s.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }),
            // A seller only ever sees their own sales, so the name is redundant for them
            ...(isOwner ? [s.user?.fullName || s.user?.username || '-'] : []),
            items,
            cats,
            <span className="tag">{s.method.replace('_', ' ')}</span>,
            s.voidedAt ? <del>{tzs(s.original.total)}</del> : <strong>{tzs(s.total)}</strong>,
            s.voidedAt ? <span className="tag tag-bad" title={s.voidReason}>Void: {s.voidReason}</span> : isOwner ? <button className="btn-sm btn-bad" onClick={() => setVoiding({ id: s.id, number: numbers[s.id], reason: '', error: '' })}>Void</button> : <span className="tag">{s.method === 'VOID' ? '-' : 'Completed'}</span>,
          ],
        };
      })}
      foot={foot}
    />
  );

  const records = (path, rows, fields) => <Records key={path} path={path} rows={rows} fields={fields} reload={reload} />;

  const views = {
    Dashboard: <Dashboard sales={sales} meds={meds} batches={batches} saleTable={saleTable} />,
    Medicines: <Medicines meds={meds} categories={categories} reload={reload} />,
    Categories: records('categories', categories, [['name', 'Category name']]),
    Purchases: <Purchases purchases={purchases} selectedDate={selectedDate} />,
    'Point of Sale': <Pos meds={meds} sales={sales} reload={reload} selectedDate={selectedDate} me={me} />,
    'Sales History': (
      <div>
        <div className="stats">
          {[
            [selectedDate === today ? "TODAY'S TOTAL SALES" : 'TOTAL SALES', tzs(filterTotal)],
            [selectedDate === today ? "TODAY'S TRANSACTIONS" : 'TRANSACTIONS', `${filteredSales.filter((s) => !s.voidedAt).length} receipts`],
            ['CASH TENDERED', tzs(filterCash)],
            ['MOBILE / CARD', tzs(filterMobile + filterCard)],
          ].map(([l, v]) => (
            <div className="stat-card" key={l}>
              <div className="stat-label">{l}</div>
              <div className="stat-val">{v}</div>
            </div>
          ))}
        </div>

        <div className="toolbar">
          <div className="toolbar-info">
            <strong>{filteredSales.length} transaction{filteredSales.length === 1 ? '' : 's'} on {selectedDate}</strong>
            <span>{filteredSales.filter((s) => !s.voidedAt).length} completed · {filteredSales.filter((s) => s.voidedAt).length} voided</span>
          </div>
          <div className="toolbar-actions">
            <button className="primary" style={{ width: 'auto' }} disabled={!filteredSales.filter((s) => !s.voidedAt).length} onClick={() => setPrintSales(true)}>Print / Save PDF</button>
          </div>
        </div>
        {printSales && (
          <ReportSheet title="Sales Report" period={selectedDate} onDone={() => setPrintSales(false)}
            summary={[['Transactions', filteredSales.length], ['Cash', tzs(filterCash)], ['Mobile money', tzs(filterMobile)], ['Card', tzs(filterCard)], ['Total sales', tzs(filterTotal)]]}
            head={['Receipt', 'Time', 'Items', 'Category', 'Payment', 'Total']}
            rows={filteredSales.map((s) => [`#${numbers[s.id]}`, new Date(s.createdAt).toLocaleTimeString('en-GB', { timeZone: 'Africa/Dar_es_Salaam' }), s.items?.map((i) => `${i.batch?.medicine?.name || 'Item'} x${i.quantity}`).join(', '), s.items?.map((i) => i.batch?.medicine?.category?.name || '-').join(', '), s.method.replace('_', ' '), tzs(s.total)])} />
        )}

        {saleTable(
          filteredSales,
          <tr className="table-total-row">
            <td colSpan={isOwner ? 6 : 5}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="tag" style={{ background: 'var(--green)', color: '#fff' }}>
                  DAY SETTLEMENT
                </span>
                <span>
                  Filtered Sales for <strong>{selectedDate}</strong> ({filteredSales.filter((s) => !s.voidedAt).length} transactions)
                </span>
              </div>
            </td>
            <td>
              <span className="total-badge">{tzs(filterTotal)}</span>
            </td>
            <td />
          </tr>,
        )}

        <div className="sales-total-card">
          <div>
            <div style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 700, color: 'var(--muted)' }}>
              End of Day Settlement • {new Date(selectedDate + 'T00:00:00').toLocaleDateString('en-GB', { dateStyle: 'full' })}
            </div>
            <div style={{ fontSize: 13, marginTop: 4, color: 'var(--ink)' }}>
              Cash: <strong>{tzs(filterCash)}</strong> &nbsp;•&nbsp; Mobile Money: <strong>{tzs(filterMobile)}</strong> &nbsp;•&nbsp; Card: <strong>{tzs(filterCard)}</strong>
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600, display: 'block' }}>TOTAL FOR DAY</span>
            <span className="sales-total-pill">{tzs(filterTotal)}</span>
          </div>
        </div>
      </div>
    ),
    'Inventory & Stock': <Inventory batches={batches} meds={meds} reload={reload} />,
    Expenses: <Expenses expenses={expenses} reload={reload} selectedDate={selectedDate} canDelete={isOwner} />,
    Reports: <Reports {...data} selectedDate={selectedDate} />,
    Users: <Users me={me} />,
    Settings: (
      <div className="settings-grid">
        <div className="card">
          <h2>Edit Profile</h2>
          <PhotoUpload photo={me.photo} reload={reload} />
          <Form
            button="Save profile"
            values={me}
            fields={[
              ['fullName', 'Full name'],
              ['phone', 'Phone'],
            ]}
            onSave={async (d) => {
              await api('/me', d, 'PUT');
              await reload();
            }}
          />
        </div>
        <div className="card">
          <h2>Change Password</h2>
          <Form
            button="Update Password"
            fields={[
              ['current', 'Current password', 'password'],
              ['next', 'New password (8+ characters)', 'password'],
            ]}
            onSave={(d) => api('/password', d, 'PUT')}
          />
        </div>
        <RecoveryCard />
        {/* Backups, restore and Start afresh stay with the owner */}
        {isOwner && (
          <>
            <Backup reload={reload} />
            <Reset reload={reload} />
          </>
        )}
      </div>
    ),
  };

  return (
    <div className={menu ? 'shell menu' : 'shell'}>
      <aside>
        <div className="logo-box">
          <img className="side-logo" src="/logo.png" alt="Ford Pharmacy" />
        </div>
        <nav>
          {groups.map(([label, list]) => (
            <div className="nav-group" key={label}>
              <span className="nav-label">{label}</span>
              {list.map((p) => (
                <button
                  key={p}
                  title={p}
                  aria-label={p}
                  aria-current={page === p}
                  onClick={() => {
                    setPage(p);
                    if (matchMedia('(max-width: 900px)').matches) setMenu(false);
                  }}
                >
                  <NavIcon name={p} />
                  <span>{p}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      {menu && <div className="backdrop" onClick={() => setMenu(false)} />}

      <main>
        <div className="topbar">
          <button className="menu-btn" onClick={() => setMenu(!menu)} aria-label="Toggle menu" title="Menu">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div className="topbar-title"><span>Ford Pharmacy</span><strong>{page}</strong></div>
          <div className="mobile-brand"><img src="/logo.png" alt="" /><strong>FORDPHARMACY</strong></div>
          <div className="topbar-actions">
            {dateFilterPages.includes(page) && <DateNavigator date={selectedDate} onChange={setSelectedDate} />}
            <div className="clock-tag">
              <span className="clock-live-dot" />
              <span>
                Dar es Salaam: <strong>{time}</strong>
              </span>
            </div>
            <button className="btn-sm btn-sync" onClick={reload} title="Sync database">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
              </svg>
              <span>Sync</span>
            </button>

            <ThemeToggle />

            {/* YouTube-Style Notification Bell (stock alerts are the owner's business) */}
            {isOwner && <NotificationBell alerts={alerts} onNavigate={(target) => setPage(target)} />}
            <ProfileMenu
              name={me.fullName || me.username}
              photo={me.photo}
              onSettings={() => setPage('Settings')}
              onLogout={async () => {
                await api('/logout', {});
                setData(null);
              }}
            />
          </div>
        </div>

        {error && (
          <p className="bad" style={{ marginBottom: 12 }}>
            {error}
          </p>
        )}
        <div className="page" key={page}>{views[page]}</div>
        {voiding && (
          <div className="alert-back">
            <form className="alert-box" onSubmit={async (e) => {
              e.preventDefault();
              try { await api(`/sales/${voiding.id}/void`, { reason: voiding.reason }); setVoiding(null); await reload(); }
              catch (err) { setVoiding({ ...voiding, error: err.message }); }
            }}>
              <h2>Void sale #{voiding.number}?</h2>
              <p>The medicines go back into stock. This cannot be undone.</p>
              <input required autoFocus maxLength={200} placeholder="Reason, e.g. wrong medicine" value={voiding.reason} onChange={(e) => setVoiding({ ...voiding, reason: e.target.value })} />
              {voiding.error && <p className="bad">{voiding.error}</p>}
              <div className="print-actions" style={{ justifyContent: 'center', marginTop: 12 }}>
                <button type="button" className="btn-sm" onClick={() => setVoiding(null)}>Cancel</button>
                <button className="btn-sm btn-bad">Void sale</button>
              </div>
            </form>
          </div>
        )}
        <MobileNav pages={allowed} page={page} onGo={setPage} name={me.fullName || me.username} photo={me.photo} />
        <ToastHost />
      </main>
    </div>
  );
}

// Browser tab icon
const icon = document.querySelector("link[rel~='icon']") || document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'icon' }));
icon.type = 'image/png';
icon.href = '/logo.png';

createRoot(document.getElementById('root')).render(<App />);