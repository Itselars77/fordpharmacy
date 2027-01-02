import bcrypt from 'bcryptjs';
import path from 'node:path';
import { mkdir, readdir, stat, readFile, writeFile, rename, unlink } from 'node:fs/promises';

const dir = 'backups';
// Parents first when restoring, children first when deleting
const tables = ['category', 'supplier', 'medicine', 'batch', 'sale', 'saleItem', 'purchase', 'expense'];
// One file per day, plus one "undo" copy made before a restore or Start afresh
const safe = /^(day-\d{4}-\d{2}-\d{2}|undo)\.json$/;
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const todayFile = () => `day-${new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Dar_es_Salaam' }).format(new Date())}.json`;

export default function backups(app, db, owner) {
  let queue = Promise.resolve();

  async function write(name) {
    const data = {};
    await db.$transaction(async (tx) => { for (const t of tables) data[t] = await tx[t].findMany(); }, { isolationLevel: 'RepeatableRead', timeout: 60000 });
    await mkdir(dir, { recursive: true });
    // Write beside the old file first, so a crash cannot leave half a backup
    const file = path.join(dir, name);
    await writeFile(`${file}.tmp`, JSON.stringify(data));
    await rename(`${file}.tmp`, file);
    const old = (await readdir(dir)).filter((f) => f.startsWith('day-') && safe.test(f)).sort().slice(0, -31);
    for (const f of old) await unlink(path.join(dir, f));
    return name;
  }
  // Saves run one at a time
  function save(name) {
    const job = queue.then(() => write(name));
    queue = job.catch(() => {});
    return job;
  }
  const auto = () => save(todayFile()).catch((e) => console.error('Automatic backup failed:', e.message));

  auto();
  setInterval(auto, 3600e3);

  // Back up once more when the backend is closed
  let closing = false;
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, async () => {
      if (closing) return;
      closing = true;
      setTimeout(() => process.exit(0), 10000).unref();
      await auto();
      process.exit(0);
    });
  }

  app.get('/api/backups', owner, async (req, res) => {
    await mkdir(dir, { recursive: true });
    const files = (await readdir(dir)).filter((f) => safe.test(f));
    const list = await Promise.all(files.map(async (file) => ({ file, time: (await stat(path.join(dir, file))).mtimeMs })));
    res.json(list.sort((a, b) => b.file.localeCompare(a.file)));
  });
  app.post('/api/backups', owner, async (req, res) => res.json({ file: await save(todayFile()) }));
  app.get('/api/backups/:file', owner, (req, res) => {
    if (!safe.test(req.params.file)) throw fail('Unknown backup');
    res.download(path.resolve(dir, req.params.file));
  });

  app.post('/api/restore', owner, async (req, res) => {
    const { file, password, confirm } = req.body;
    if (confirm !== 'RESTORE') throw fail('Type RESTORE to confirm');
    if (!safe.test(String(file))) throw fail('Choose a backup');
    const user = await db.user.findUnique({ where: { id: req.userId } });
    if (!(await bcrypt.compare(String(password), user.passwordHash))) throw fail('Wrong password');
    // Read the chosen file before the undo copy is replaced
    const data = JSON.parse(await readFile(path.join(dir, file), 'utf8'));
    if (!tables.every((t) => Array.isArray(data[t]))) throw fail('This backup file is not complete');

    // Each sale and expense keeps the name of whoever made it, as long as that account still exists
    const known = new Set((await db.user.findMany({ select: { id: true } })).map((u) => u.id));
    data.sale = data.sale.map((s) => ({ ...s, userId: known.has(s.userId) ? s.userId : req.userId }));
    data.expense = data.expense.map((e) => ({ ...e, userId: known.has(e.userId) ? e.userId : null }));
    await save('undo.json');
    await db.$transaction(async (tx) => {
      for (const t of [...tables].reverse()) await tx[t].deleteMany();
      for (const t of tables) if (data[t].length) await tx[t].createMany({ data: data[t] });
      await tx.$executeRawUnsafe('SELECT setval(\'"Sale_receiptNo_seq"\', COALESCE((SELECT MAX("receiptNo") FROM "Sale"), 0) + 1, false)');
    }, { timeout: 120000 });
    res.json({ ok: true });
  });
}