import { useState } from 'react';
import { api } from '../lib.jsx';

// 35 x 45 mm passport size at 300 dpi
const W = 413, H = 531;

async function toPassport(file) {
  const img = await createImageBitmap(file).catch(() => { throw new Error('Choose a JPG or PNG photo'); });
  if (img.width < 300 || img.height < 390) throw new Error('Photo is too small. Use at least 300 x 390 pixels');
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  const scale = Math.max(W / img.width, H / img.height);
  ctx.drawImage(img, (W - img.width * scale) / 2, (H - img.height * scale) / 2, img.width * scale, img.height * scale);
  let quality = 0.9, data = canvas.toDataURL('image/jpeg', quality);
  while (data.length > 95000 && quality > 0.4) data = canvas.toDataURL('image/jpeg', (quality -= 0.1));
  return data;
}

export default function PhotoUpload({ photo, reload }) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function save(make) {
    setBusy(true); setMsg('');
    try { await api('/me/photo', { photo: await make() }, 'PUT'); await reload(); }
    catch (e) { setMsg(e.message); }
    finally { setBusy(false); }
  }

  return (
    <div className="photo-row">
      <div className="photo-frame">{photo ? <img src={photo} alt="Your passport photo" /> : 'No photo'}</div>
      <div>
        <label>Passport photo
          <input type="file" accept="image/jpeg,image/png" disabled={busy}
            onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) save(() => toPassport(f)); }} />
        </label>
        {photo && <button type="button" className="btn-sm btn-bad" disabled={busy} onClick={() => save(async () => '')}>Remove photo</button>}
        {busy && <p>Saving...</p>}
        {msg && <p className="bad">{msg}</p>}
      </div>
    </div>
  );
}