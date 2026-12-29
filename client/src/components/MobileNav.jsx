import { useEffect, useState } from 'react';
import NavIcon from './NavIcon.jsx';

// The three pages shown in the bottom bar; all others go under "More"
const main = { Dashboard: 'Home', Medicines: 'Medicines', 'Point of Sale': 'Sales' };

export default function MobileNav({ pages, page, onGo, name, photo, onLogout }) {
  const [open, setOpen] = useState(false);
  const go = (p) => { setOpen(false); onGo(p); window.scrollTo(0, 0); };
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, []);
  const rest = pages.filter((p) => !main[p]);

  return (
    <div className="mobile-nav">
      {open && (
        <div className="sheet-back" onClick={() => setOpen(false)}>
          <div className="sheet" role="dialog" aria-label="More pages" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              {photo ? <img src={photo} alt="" /> : <span className="sheet-initial">{name[0]?.toUpperCase()}</span>}
              <div><strong>{name}</strong><small>FORDPHARMACY</small></div>
              <button className="sheet-close" onClick={() => setOpen(false)} aria-label="Close">×</button>
            </div>
            {rest.map((p) => (
              <button key={p} className={`sheet-item ${p === 'Settings' ? 'split' : ''}`} aria-current={page === p} onClick={() => go(p)}>
                <NavIcon name={p} /><span>{p}</span><b>›</b>
              </button>
            ))}
            <button className="sheet-item split logout" onClick={onLogout}><span>Log Out</span></button>
          </div>
        </div>
      )}
      <div className="bottom-bar">
        {Object.entries(main).map(([p, label]) => (
          <button key={p} aria-current={page === p} onClick={() => go(p)}><NavIcon name={p} />{label}</button>
        ))}
        <button aria-current={open || !main[page]} onClick={() => setOpen(!open)}><NavIcon name="More" />More</button>
      </div>
    </div>
  );
}