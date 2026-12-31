import express from 'express';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { PrismaClient, Prisma } from '@prisma/client';
import { z } from 'zod';
import { fileURLToPath } from 'node:url';
import purchases from './purchases.js';
import backups from './backup.js';

const db = new PrismaClient();
const app = express();
app.use(express.json(), cookieParser());
// In the shop the backend also serves the built app (client/dist)
app.use(express.static(fileURLToPath(new URL('../../client/dist', import.meta.url))));

const hash = (t) => crypto.createHash('sha256').update(t).digest('hex');
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Dar_es_Salaam' }).format(new Date());
const fail = (message, status = 400) => Object.assign(new Error(message), { status });

let tries = 0;
setInterval(() => (tries = 0), 15 * 60 * 1000);

app.post('/api/login', async (req, res) => {
  if (++tries > 10) throw fail('Too many attempts. Wait 15 minutes.', 429);
  const user = await db.user.findUnique({ where: { username: String(req.body.username) } });
  if (!user || !(await bcrypt.compare(String(req.body.password), user.passwordHash))) throw fail('Wrong username or password', 401);
  tries = 0;
  const keep = req.body.remember === true;
  const life = (keep ? 7 * 24 : 12) * 3600e3;
  const token = crypto.randomBytes(32).toString('hex');
  await db.session.create({ data: { tokenHash: hash(token), userId: user.id, expiresAt: new Date(Date.now() + life) } });
  res.cookie('sid', token, { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', ...(keep && { maxAge: life }) }).json({ ok: true });
});

app.post('/api/auth/login', (req, res) => res.redirect(307, '/api/login'));
// Recovery code: 12 easy-to-read characters, only its hash is stored
async function newRecoveryCode(userId) {
  const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const code = Array.from({ length: 12 }, () => letters[crypto.randomInt(letters.length)]).join('');
  await db.user.update({ where: { id: userId }, data: { recoveryHash: await bcrypt.hash(code, 10) } });
  return code.match(/.{4}/g).join('-');
}
// Must stay above the login check, because the user is signed out here
app.post('/api/recover', async (req, res) => {
  if (++tries > 10) throw fail('Too many attempts. Wait 15 minutes.', 429);
  const { username, code, password } = req.body;
  if (String(password).length < 8) throw fail('New password needs at least 8 characters');
  const user = await db.user.findUnique({ where: { username: String(username).trim() } });
  const typed = String(code).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!user?.recoveryHash || !(await bcrypt.compare(typed, user.recoveryHash))) throw fail('Wrong username or recovery code');
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(String(password), 12) } });
  await db.session.deleteMany({ where: { userId: user.id } });
  tries = 0;
  res.json({ code: await newRecoveryCode(user.id) });
});
app.use('/api', async (req, res, next) => {
  const s = req.cookies.sid && (await db.session.findUnique({ where: { tokenHash: hash(req.cookies.sid) } }));
  if (!s || s.expiresAt < new Date()) throw fail('Please sign in', 401);
  req.userId = s.userId;
  next();
});

app.post('/api/logout', async (req, res) => {
  await db.session.deleteMany({ where: { tokenHash: hash(req.cookies.sid) } });
  res.clearCookie('sid').json({ ok: true });
});

app.get('/api/medicines', async (req, res) => {
  const now = today();
  const soon = new Date(Date.parse(now) + 90 * 864e5).toISOString().slice(0, 10);
  const meds = await db.medicine.findMany({ orderBy: { name: 'asc' }, include: { category: true, batches: { where: { quantityRemaining: { gt: 0 } } } } });
  res.json(meds.map(({ batches, ...m }) => {
    const day = (b) => b.expiryDate.toISOString().slice(0, 10);
    const sum = (list) => list.reduce((n, b) => n + b.quantityRemaining, 0);
    return { ...m,
      stock: sum(batches.filter((b) => day(b) >= now)),
      expired: sum(batches.filter((b) => day(b) < now)),
      expiring: sum(batches.filter((b) => day(b) >= now && day(b) <= soon)) };
  }));
});

const text = z.string().trim().min(1);
const Medicine = z.object({ name: text, unitName: text, sellingPrice: z.coerce.number().positive(), minimumStock: z.coerce.number().int().min(0),
  categoryId: z.string().optional().transform((v) => v || null), isActive: z.enum(['true', 'false']).default('true').transform((v) => v === 'true') });
// Same name + same category = same medicine (ignores capitals and extra spaces)
const same = (t) => t.trim().replace(/\s+/g, ' ').toLowerCase();
async function checkMedicine(data, id) {
  if (!data.categoryId) throw Object.assign(new Error('Choose a category'), { status: 400 });
  const list = await db.medicine.findMany({ where: { categoryId: data.categoryId } });
  if (list.some((m) => m.id !== id && same(m.name) === same(data.name))) throw Object.assign(new Error('This medicine already exists in that category'), { status: 409 });
}
app.delete('/api/categories/:id', async (req, res) => {
  if (await db.medicine.count({ where: { categoryId: req.params.id } })) throw Object.assign(new Error('This category is used by medicines, so it cannot be deleted'), { status: 409 });
  res.json(await db.category.delete({ where: { id: req.params.id } }));
});
app.put('/api/medicines/:id', async (req, res) => {
  // Enable/Disable sends only isActive
  const data = Object.keys(req.body).join() === 'isActive' ? z.object({ isActive: z.boolean() }).parse(req.body) : Medicine.parse(req.body);
  if (data.name) {
    // Editing must not re-enable a disabled medicine
    if (req.body.isActive === undefined) delete data.isActive;
    await checkMedicine(data, req.params.id);
  }
  res.json(await db.medicine.update({ where: { id: req.params.id }, data }));
});
app.post('/api/medicines', async (req, res) => {
  const data = Medicine.parse(req.body);
  await checkMedicine(data);
  res.json(await db.medicine.create({ data }));
});

const SaleInput = z.object({
  key: text, customer: z.string().trim().max(100).default(''), method: z.enum(['CASH', 'MOBILE_MONEY', 'CARD']),
  items: z.array(z.object({ medicineId: text, quantity: z.number().int().positive() })).min(1),
});
app.post('/api/sales', async (req, res) => {
  const { key, customer, method, items } = SaleInput.parse(req.body);
  const sale = await db.$transaction(async (tx) => {
    const old = await tx.sale.findUnique({ where: { idempotencyKey: key } });
    if (old) return old;
    const lines = [];
    let total = new Prisma.Decimal(0);
    // Sorted so two sales always lock batches in the same order
    for (const item of [...items].sort((a, b) => a.medicineId.localeCompare(b.medicineId))) {
      const med = await tx.medicine.findUniqueOrThrow({ where: { id: item.medicineId } });
      const batches = await tx.$queryRaw`SELECT id, "quantityRemaining", "unitCost" FROM "Batch"
        WHERE "medicineId" = ${med.id} AND "quantityRemaining" > 0 AND "expiryDate" >= ${today()}::date
        ORDER BY "expiryDate", id FOR UPDATE`;
      if (!med.isActive) throw fail(`${med.name} is inactive`, 409);
      let need = item.quantity;
      for (const b of batches) {
        if (!need) break;
        const take = Math.min(need, b.quantityRemaining);
        need -= take;
        await tx.batch.update({ where: { id: b.id }, data: { quantityRemaining: { decrement: take } } });
        lines.push({ batchId: b.id, quantity: take, unitPrice: med.sellingPrice, unitCost: b.unitCost });
      }
      if (need) throw fail(`Not enough stock of ${med.name}`, 409);
      total = total.plus(med.sellingPrice.times(item.quantity));
    }
    return tx.sale.create({ data: { userId: req.userId, customer, method, total, idempotencyKey: key, items: { create: lines } } });
  });
  res.json(sale);
});

// Void a wrong sale: stock goes back to its batches, the sale stays in history
app.post('/api/sales/:id/void', async (req, res) => {
  const { reason } = z.object({ reason: text.max(200) }).parse(req.body);
  await db.$transaction(async (tx) => {
    const { count } = await tx.sale.updateMany({ where: { id: req.params.id, voidedAt: null }, data: { voidedAt: new Date(), voidReason: reason } });
    if (!count) throw fail('This sale is already void or does not exist', 409);
    const items = await tx.saleItem.findMany({ where: { saleId: req.params.id } });
    for (const i of items) await tx.batch.update({ where: { id: i.batchId }, data: { quantityRemaining: { increment: i.quantity } } });
  });
  res.json({ ok: true });
});

app.get('/api/sales/today', async (req, res) => {
  const from = new Date(`${today()}T00:00:00+03:00`);
  res.json(await db.sale.findMany({ where: { createdAt: { gte: from } }, orderBy: { createdAt: 'desc' } }));
});

purchases(app, db);
backups(app, db);

const resources = {
  categories: ['category', z.object({ name: text }), { name: 'asc' }],
  expenses: ['expense', z.object({ description: text, amount: z.coerce.number().positive(), spentOn: z.string().date().transform((d) => new Date(d)) }), { spentOn: 'desc' }],
};
for (const [path, [model, schema, orderBy]] of Object.entries(resources)) {
  app.get(`/api/${path}`, async (req, res) => res.json(await db[model].findMany({ orderBy })));
  app.post(`/api/${path}`, async (req, res) => res.json(await db[model].create({ data: schema.parse(req.body) })));
  app.put(`/api/${path}/:id`, async (req, res) => res.json(await db[model].update({ where: { id: req.params.id }, data: schema.parse(req.body) })));
  app.delete(`/api/${path}/:id`, async (req, res) => res.json(await db[model].delete({ where: { id: req.params.id } })));
}
app.get('/api/batches', async (req, res) => res.json(await db.batch.findMany({ include: { medicine: { include: { category: true } } }, orderBy: { expiryDate: 'asc' } })));
app.get('/api/sales', async (req, res) => res.json(await db.sale.findMany({ orderBy: { createdAt: 'desc' }, include: { items: { include: { batch: { include: { medicine: { include: { category: true } } } } } } } })));
const profile = { username: true, fullName: true, phone: true, photo: true };
app.get('/api/me', async (req, res) => res.json(await db.user.findUnique({ where: { id: req.userId }, select: profile })));
app.put('/api/me', async (req, res) => {
  const data = z.object({ fullName: z.string().trim().min(1), phone: z.string().trim().default('') }).parse(req.body);
  res.json(await db.user.update({ where: { id: req.userId }, data, select: profile }));
});
app.put('/api/me/photo', async (req, res) => {
  // Small JPEG prepared by the browser, or empty to remove it
  const { photo } = z.object({ photo: z.string().max(95000).regex(/^(data:image\/jpeg;base64,[A-Za-z0-9+/=]+)?$/) }).parse(req.body);
  res.json(await db.user.update({ where: { id: req.userId }, data: { photo }, select: profile }));
});
app.post('/api/recovery-code', async (req, res) => {
  const user = await db.user.findUnique({ where: { id: req.userId } });
  if (!(await bcrypt.compare(String(req.body.password), user.passwordHash))) throw fail('Wrong password');
  res.json({ code: await newRecoveryCode(user.id) });
});
app.put('/api/password', async (req, res) => {
  const { current, next } = z.object({ current: z.string(), next: z.string().min(8) }).parse(req.body);
  const user = await db.user.findUnique({ where: { id: req.userId } });
  if (!(await bcrypt.compare(current, user.passwordHash))) throw fail('Current password is wrong');
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(next, 12) } });
  res.json({ ok: true });
});

// Start afresh: password + typed confirmation, backup first, login is kept
app.post('/api/reset', async (req, res) => {
  const { password, confirm, scope } = z.object({ password: z.string(), confirm: z.string(), scope: z.enum(['activity', 'all']) }).parse(req.body);
  if (confirm !== 'RESET') throw fail('Type RESET to confirm');
  const user = await db.user.findUnique({ where: { id: req.userId } });
  if (!(await bcrypt.compare(password, user.passwordHash))) throw fail('Wrong password');

  const file = 'backups/undo.json';
  await db.$transaction(async (tx) => {
    const backup = {};
    for (const m of ['category', 'supplier', 'medicine', 'batch', 'sale', 'saleItem', 'purchase', 'expense']) backup[m] = await tx[m].findMany();
    await mkdir('backups', { recursive: true });
    await writeFile(file, JSON.stringify(backup, null, 2));

    // Order matters: rows that point to other rows go first
    const tables = ['saleItem', 'sale', 'batch', 'purchase', 'expense'];
    if (scope === 'all') tables.push('medicine', 'category', 'supplier');
    for (const m of tables) await tx[m].deleteMany();
    await tx.$executeRawUnsafe('ALTER SEQUENCE "Sale_receiptNo_seq" RESTART WITH 1');
  }, { timeout: 60000 });
  res.json({ ok: true, file });
});

app.use((err, req, res, next) => {
  const bad = err instanceof z.ZodError;
  if (!bad && !err.status) console.error(err);
  res.status(bad ? 400 : err.status || 500).json({ error: bad ? 'Check the form fields' : err.status ? err.message : 'Server error' });
});
// HOST=127.0.0.1 (set by the start file) keeps other computers out
app.listen(4000, process.env.HOST, () => console.log('API on http://localhost:4000'));