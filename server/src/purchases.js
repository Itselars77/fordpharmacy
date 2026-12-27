import crypto from 'node:crypto';
import { z } from 'zod';

const text = z.string().trim().min(1);
const optional = z.string().trim().max(100).default('');
const Stock = z.object({
  medicineId: text, batchNumber: text, expiryDate: z.string().date(), purchaseDate: z.string().date(),
  quantity: z.coerce.number().int().positive(), unitCost: z.coerce.number().min(0),
  supplierName: optional, invoiceNumber: optional,
});
const fail = (message, status = 400) => Object.assign(new Error(message), { status });

export default function purchases(app, db) {
  app.get('/api/purchases', async (req, res) => {
    res.json(await db.purchase.findMany({ orderBy: { createdAt: 'desc' } }));
  });

  // Adding stock saves the batch and its purchase record together
  app.post('/api/stock', async (req, res) => {
    const { supplierName, invoiceNumber, purchaseDate, expiryDate, quantity, ...line } = Stock.parse(req.body);
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Dar_es_Salaam' }).format(new Date());
    if (expiryDate < today) throw fail('You cannot receive expired stock');
    if (purchaseDate > today) throw fail('Purchase date cannot be in the future');

    try {
      res.json(await db.$transaction(async (tx) => {
        const med = await tx.medicine.findUniqueOrThrow({ where: { id: line.medicineId } });
        const name = supplierName || 'Not specified';
        const supplier = (await tx.supplier.findFirst({ where: { name } }))
          || (await tx.supplier.create({ data: { name, phone: '', address: '' } }));
        const batch = await tx.batch.create({ data: { ...line, expiryDate: new Date(expiryDate), quantityRemaining: quantity } });
        const saved = { ...line, expiryDate, quantity, name: med.name, batchId: batch.id };
        const cost = quantity * line.unitCost;
        const reference = invoiceNumber || `STK-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

        // Several medicines on one invoice share one purchase record
        const old = await tx.purchase.findFirst({ where: { supplierId: supplier.id, invoiceNumber: reference } });
        if (old) return tx.purchase.update({ where: { id: old.id },
          data: { lines: [...old.lines, saved], total: (Number(old.total) + cost).toFixed(2) } });
        return tx.purchase.create({ data: { supplierId: supplier.id, supplierName: name, invoiceNumber: reference,
          total: cost.toFixed(2), lines: [saved], createdAt: new Date(`${purchaseDate}T12:00:00+03:00`) } });
      }));
    } catch (e) {
      if (e.code === 'P2002') throw fail('This batch or invoice is already recorded', 409);
      throw e;
    }
  });
}
