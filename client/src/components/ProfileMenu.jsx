import { useEffect, useRef, useState } from 'react';

const Icon = ({ d }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d={d} /></svg>
);
const user = 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8';
const lock = 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4';
const power = 'M12 2v10M18.4 6.6a9 9 0 1 1-12.8 0';

export default function ProfileMenu({ name, photo, onSettings, onLogout }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  // Close on outside click or Escape
  useEffect(() => {
    const click = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', click);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', click); document.removeEventListener('keydown', key); };
  }, []);

  const pick = (action) => () => { setOpen(false); action(); };

  return (
    <div className="profile" ref={ref}>
      <button className="profile-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="profile-avatar">{photo ? <img src={photo} alt="" /> : <Icon d={user} />}</span>
        <span className="profile-name">{name}</span>
        <Icon d="M6 9l6 6 6-6" />
      </button>
      {open && (
        <div className="profile-menu">
          <button onClick={pick(onSettings)}><Icon d={user} />Edit profile</button>
          <button onClick={pick(onSettings)}><Icon d={lock} />Change password</button>
          <button className="logout" onClick={pick(onLogout)}><Icon d={power} />Logout</button>
        </div>
      )}
    </div>
  );
}