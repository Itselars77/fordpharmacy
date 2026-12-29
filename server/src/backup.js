import bcrypt from 'bcryptjs';
import path from 'node:path';
import { mkdir, readdir, readFile, writeFile, access, unlink } from 'node:fs/promises';

const dir = 'backups';
// Parents first when restoring, children first when deleting
const tables = ['category', 'supplier', 'medicine', 'batch', 'sale', 'saleItem', 'purchase', 'expense'];
const safe = /^(auto|manual|before-restore|backup)-[\w-]+\.json$/;
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');

export default function backups(app, db) {
  async function save(name) {
    const data = {};
    await db.$transaction(async (tx) => { for (const t of tables) data[t] = await tx[t].findMany(); }, { isolationLevel: 'RepeatableRead', timeout: 60000 });
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, name), JSON.stringify(data));
    return name;
  }

  // One automatic backup per day; the newest 30 are kept
  async function daily() {
    try {
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Dar_es_Salaam' }).format(new Date());
      const name = `auto-${day}.json`;
      try { await access(path.join(dir, name)); } catch { await save(name); }
      const old = (await readdir(dir)).filter((f) => f.startsWith('auto-')).sort().slice(0, -30);
      for (const f of old) await unlink(path.join(dir, f));
    } catch (e) { console.error('Automatic backup failed:', e.message); }
  }
  daily();
  setInterval(daily, 3600e3);

  app.get('/api/backups', async (req, res) => {
    await mkdir(dir, { recursive: true });
    res.json((await readdir(dir)).filter((f) => safe.test(f)).sort((a, b) => b.replace(/^\D+/, '').localeCompare(a.replace(/^\D+/, ''))));
  });
  app.post('/api/backups', async (req, res) => res.json({ file: await save(`manual-${stamp()}.json`) }));
  app.get('/api/backups/:file', (req, res) => {
    if (!safe.test(req.params.file)) throw fail('Unknown backup');
    res.download(path.resolve(dir, req.params.file));
  });

  app.post('/api/restore', async (req, res) => {
    const { file, password } = req.body;
    if (!safe.test(String(file))) throw fail('Choose a backup');
    const user = await db.user.findUnique({ where: { id: req.userId } });
    if (!(await bcrypt.compare(String(password), user.passwordHash))) throw fail('Wrong password');
    const data = JSON.parse(await readFile(path.join(dir, file), 'utf8'));
    if (!tables.every((t) => Array.isArray(data[t]))) throw fail('This backup file is not complete');

    await save(`before-restore-${stamp()}.json`);
    await db.$transaction(async (tx) => {
      for (const t of [...tables].reverse()) await tx[t].deleteMany();
      for (const t of tables) if (data[t].length) await tx[t].createMany({ data: data[t] });
      await tx.$executeRawUnsafe('SELECT setval(\'"Sale_receiptNo_seq"\', COALESCE((SELECT MAX("receiptNo") FROM "Sale"), 0) + 1, false)');
    }, { timeout: 120000 });
    res.json({ ok: true });
  });
}