import express from 'express';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { PrismaClient, Prisma } from '@prisma/client';
import { z } from 'zod';
import purchases from './purchases.js';

const db = new PrismaClient();
const app = express();
app.use(express.json(), cookieParser());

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
  const token = crypto.randomBytes(32).toString('hex');
  await db.session.create({ data: { tokenHash: hash(token), userId: user.id, expiresAt: new Date(Date.now() + 12 * 3600e3) } });
  res.cookie('sid', token, { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production' }).json({ ok: true });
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
app.put('/api/medicines/:id', async (req, res) => res.json(await db.medicine.update({ where: { id: req.params.id }, data: Medicine.parse(req.body) })));
app.post('/api/medicines', async (req, res) => res.json(await db.medicine.create({ data: Medicine.parse(req.body) })));

const Stock = z.object({ medicineId: text, batchNumber: text, expiryDate: z.string().date(), unitCost: z.coerce.number().min(0), quantity: z.coerce.number().int().positive() });
app.post('/api/stock', async (req, res) => {
  const { quantity, expiryDate, ...b } = Stock.parse(req.body);
  res.json(await db.batch.create({ data: { ...b, expiryDate: new Date(expiryDate), quantityRemaining: quantity } }));
});

const SaleInput = z.object({
  key: text, method: z.enum(['CASH', 'MOBILE_MONEY', 'CARD']),
  items: z.array(z.object({ medicineId: text, quantity: z.number().int().positive() })).min(1),
});
app.post('/api/sales', async (req, res) => {
  const { key, method, items } = SaleInput.parse(req.body);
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
    return tx.sale.create({ data: { userId: req.userId, method, total, idempotencyKey: key, items: { create: lines } } });
  });
  res.json(sale);
});

app.get('/api/sales/today', async (req, res) => {
  const from = new Date(`${today()}T00:00:00+03:00`);
  res.json(await db.sale.findMany({ where: { createdAt: { gte: from } }, orderBy: { createdAt: 'desc' } }));
});

purchases(app, db);
const optional = z.string().trim().default('');
const resources = {
  categories: ['category', z.object({ name: text }), { name: 'asc' }],
  suppliers: ['supplier', z.object({ name: text, phone: optional, address: optional }), { name: 'asc' }],
  expenses: ['expense', z.object({ description: text, amount: z.coerce.number().positive(), spentOn: z.string().date().transform((d) => new Date(d)) }), { spentOn: 'desc' }],
};
for (const [path, [model, schema, orderBy]] of Object.entries(resources)) {
  app.get(`/api/${path}`, async (req, res) => res.json(await db[model].findMany({ orderBy })));
  app.post(`/api/${path}`, async (req, res) => res.json(await db[model].create({ data: schema.parse(req.body) })));
  app.put(`/api/${path}/:id`, async (req, res) => res.json(await db[model].update({ where: { id: req.params.id }, data: schema.parse(req.body) })));
}
app.get('/api/batches', async (req, res) => res.json(await db.batch.findMany({ include: { medicine: true }, orderBy: { expiryDate: 'asc' } })));
app.get('/api/sales', async (req, res) => res.json(await db.sale.findMany({ take: 200, orderBy: { createdAt: 'desc' }, include: { items: { include: { batch: { include: { medicine: true } } } } } })));
app.put('/api/password', async (req, res) => {
  const { current, next } = z.object({ current: z.string(), next: z.string().min(8) }).parse(req.body);
  const user = await db.user.findUnique({ where: { id: req.userId } });
  if (!(await bcrypt.compare(current, user.passwordHash))) throw fail('Current password is wrong');
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(next, 12) } });
  res.json({ ok: true });
});

app.use((err, req, res, next) => {
  const bad = err instanceof z.ZodError;
  if (!bad && !err.status) console.error(err);
  res.status(bad ? 400 : err.status || 500).json({ error: bad ? 'Check the form fields' : err.status ? err.message : 'Server error' });
});
app.listen(4000, () => console.log('API on http://localhost:4000'));
