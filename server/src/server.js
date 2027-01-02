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
  if (!user.isActive) throw fail('This account is disabled', 403);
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
  const s = req.cookies.sid && (await db.session.findUnique({ where: { tokenHash: hash(req.cookies.sid) }, include: { user: true } }));
  if (!s || s.expiresAt < new Date()) throw fail('Please sign in', 401);
  // A disabled account loses its sessions at once
  if (!s.user.isActive) {
    await db.session.deleteMany({ where: { userId: s.userId } });
    throw fail('This account is disabled', 403);
  }
  req.userId = s.userId;
  req.role = s.user.role;
  next();
});
// Everything a seller must not touch passes through here
const owner = (req, res, next) => { if (req.role !== 'owner') throw fail('Only the owner can do this', 403); next(); };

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
app.delete('/api/categories/:id', owner, async (req, res) => {
  if (await db.medicine.count({ where: { categoryId: req.params.id } })) throw Object.assign(new Error('This category is used by medicines, so it cannot be deleted'), { status: 409 });
  res.json(await db.category.delete({ where: { id: req.params.id } }));
});
app.put('/api/medicines/:id', owner, async (req, res) => {
  // Enable/Disable sends only isActive
  const data = Object.keys(req.body).join() === 'isActive' ? z.object({ isActive: z.boolean() }).parse(req.body) : Medicine.parse(req.body);
  if (data.name) {
    // Editing must not re-enable a disabled medicine
    if (req.body.isActive === undefined) delete data.isActive;
    await checkMedicine(data, req.params.id);
  }
  res.json(await db.medicine.update({ where: { id: req.params.id }, data }));
});
app.post('/api/medicines', owner, async (req, res) => {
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
app.post('/api/sales/:id/void', owner, async (req, res) => {
  const { reason } = z.object({ reason: text.max(200) }).parse(req.body);
  await db.$transaction(async (tx) => {
    const { count } = await tx.sale.updateMany({ where: { id: req.params.id, voidedAt: null }, data: { voidedAt: new Date(), voidReason: reason } });
    if (!count) throw fail('This sale is already void or does not exist', 409);
    const items = await tx.saleItem.findMany({ where: { saleId: req.params.id } });
    for (const i of items) await tx.batch.update({ where: { id: i.batchId }, data: { quantityRemaining: { increment: i.quantity } } });
  });
  res.json({ ok: true });
});

app.get('/api/sales/today', owner, async (req, res) => {
  const from = new Date(`${today()}T00:00:00+03:00`);
  res.json(await db.sale.findMany({ where: { createdAt: { gte: from } }, orderBy: { createdAt: 'desc' } }));
});

purchases(app, db, owner);
backups(app, db, owner);

// Categories belong to stock keeping, so only the owner works with them
const Category = z.object({ name: text });
app.get('/api/categories', owner, async (req, res) => res.json(await db.category.findMany({ orderBy: { name: 'asc' } })));
app.post('/api/categories', owner, async (req, res) => res.json(await db.category.create({ data: Category.parse(req.body) })));
app.put('/api/categories/:id', owner, async (req, res) => res.json(await db.category.update({ where: { id: req.params.id }, data: Category.parse(req.body) })));

// Expenses: both roles record them, only the owner may edit or remove one
const Expense = z.object({ description: text, amount: z.coerce.number().positive(), spentOn: z.string().date().transform((d) => new Date(d)) });
app.get('/api/expenses', async (req, res) => res.json(await db.expense.findMany({ orderBy: { spentOn: 'desc' }, include: { user: { select: { fullName: true, username: true } } } })));
app.post('/api/expenses', async (req, res) => res.json(await db.expense.create({ data: { ...Expense.parse(req.body), userId: req.userId } })));
app.put('/api/expenses/:id', owner, async (req, res) => res.json(await db.expense.update({ where: { id: req.params.id }, data: Expense.parse(req.body) })));
app.delete('/api/expenses/:id', owner, async (req, res) => res.json(await db.expense.delete({ where: { id: req.params.id } })));

app.get('/api/batches', owner, async (req, res) => res.json(await db.batch.findMany({ include: { medicine: { include: { category: true } } }, orderBy: { expiryDate: 'asc' } })));
app.get('/api/sales', async (req, res) => {
  // The owner sees the whole shop; a seller sees only the sales they made
  const list = await db.sale.findMany({
    where: req.role === 'owner' ? undefined : { userId: req.userId },
    orderBy: { createdAt: 'desc' },
    include: {
      user: { select: { fullName: true, username: true } },
      items: { include: { batch: { include: { medicine: { include: { category: true } } } } } },
    },
  });
  // A seller gets their own history, but never a buying price
  if (req.role === 'owner') return res.json(list);
  res.json(list.map((s) => ({ ...s, items: s.items.map((i) => ({ ...i, unitCost: undefined, batch: { ...i.batch, unitCost: undefined } })) })));
});
const profile = { username: true, fullName: true, phone: true, photo: true, role: true };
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
app.post('/api/reset', owner, async (req, res) => {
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

// Staff accounts: the owner creates sellers and hands them their password.
const staff = { id: true, username: true, fullName: true, phone: true, role: true, isActive: true };
const loginName = z.string().trim().toLowerCase().min(3).max(32).regex(/^[a-z0-9._-]+$/, 'Use letters, numbers, dot, dash or underscore');
const words = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newPassword = () => Array.from({ length: 10 }, () => words[crypto.randomInt(words.length)]).join('');

app.get('/api/users', owner, async (req, res) => {
  const now = new Date();
  const [users, live, sold] = await Promise.all([
    db.user.findMany({ select: staff, orderBy: { username: 'asc' } }),
    db.session.groupBy({ by: ['userId'], where: { expiresAt: { gt: now } }, _count: true }),
    db.sale.groupBy({ by: ['userId'], _count: true }),
  ]);
  const online = new Set(live.map((s) => s.userId));
  const counts = new Map(sold.map((s) => [s.userId, s._count]));
  res.json(users.map((u) => ({ ...u, online: online.has(u.id), sales: counts.get(u.id) || 0 })));
});

app.post('/api/users', owner, async (req, res) => {
  const { username, fullName, phone, role } = z.object({
    username: loginName, fullName: text, phone: z.string().trim().default(''),
    role: z.enum(['owner', 'seller']).default('seller'),
  }).parse(req.body);
  if (await db.user.findUnique({ where: { username } })) throw fail('That username is already taken', 409);
  // The server invents the password; the owner writes it down and hands it over
  const password = newPassword();
  const user = await db.user.create({ data: { username, fullName, phone, role, passwordHash: await bcrypt.hash(password, 12) }, select: staff });
  res.json({ user, password });
});

app.put('/api/users/:id', owner, async (req, res) => {
  const data = z.object({ fullName: text, phone: z.string().trim().default(''), role: z.enum(['owner', 'seller']), isActive: z.boolean() }).parse(req.body);
  if (req.params.id === req.userId && (data.role !== 'owner' || !data.isActive)) throw fail('You cannot change your own role or lock yourself out');
  const before = await db.user.findUnique({ where: { id: req.params.id }, select: { role: true } });
  if (!before) throw fail('That user no longer exists', 404);
  if (before.role === 'owner' && (data.role !== 'owner' || !data.isActive) && (await db.user.count({ where: { role: 'owner', isActive: true } })) < 2)
    throw fail('The shop needs at least one active owner');
  const user = await db.user.update({ where: { id: req.params.id }, data, select: staff });
  if (!data.isActive) await db.session.deleteMany({ where: { userId: user.id } });
  res.json(user);
});

app.post('/api/users/:id/password', owner, async (req, res) => {
  const password = newPassword();
  const user = await db.user.update({ where: { id: req.params.id }, data: { passwordHash: await bcrypt.hash(password, 12) }, select: staff });
  // A new password signs that person out everywhere, unless the owner did it to themselves
  if (user.id !== req.userId) await db.session.deleteMany({ where: { userId: user.id } });
  res.json({ user, password });
});

app.delete('/api/users/:id', owner, async (req, res) => {
  if (req.params.id === req.userId) throw fail('You cannot delete your own account');
  const user = await db.user.findUnique({ where: { id: req.params.id }, select: { role: true } });
  if (!user) throw fail('That user no longer exists', 404);
  if (user.role === 'owner' && (await db.user.count({ where: { role: 'owner' } })) < 2) throw fail('The shop needs at least one owner');
  // Sales keep the seller's name, so an account that sold anything is disabled, not deleted
  if (await db.sale.count({ where: { userId: req.params.id } })) throw fail('This user made sales, so turn the account off instead of deleting it', 409);
  await db.user.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
});

app.use((err, req, res, next) => {
  const bad = err instanceof z.ZodError;
  if (!bad && !err.status) console.error(err);
  res.status(bad ? 400 : err.status || 500).json({ error: bad ? 'Check the form fields' : err.status ? err.message : 'Server error' });
});
// HOST=127.0.0.1 (set by the start file) keeps other computers out
app.listen(4000, process.env.HOST, () => console.log('API on http://localhost:4000'));