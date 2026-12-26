import { z } from 'zod';

const text = z.string().trim().min(1);
const Input = z.object({
  supplierId: text,
  invoiceNumber: text,
  lines: z.array(z.object({
    medicineId: text,
    batchNumber: text,
    expiryDate: z.string().date(),
    quantity: z.coerce.number().int().positive(),
    unitCost: z.coerce.number().min(0),
  })).min(1),
});
const fail = (message, status = 400) => Object.assign(new Error(message), { status });

export default function purchases(app, db) {
  app.get('/api/purchases', async (req, res) => {
    res.json(await db.purchase.findMany({ orderBy: { createdAt: 'desc' } }));
  });

  app.post('/api/purchases', async (req, res) => {
    const { supplierId, invoiceNumber, lines } = Input.parse(req.body);
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Dar_es_Salaam' }).format(new Date());
    if (lines.some((l) => l.expiryDate < today)) throw fail('You cannot receive expired stock');

    try {
      const purchase = await db.$transaction(async (tx) => {
        const supplier = await tx.supplier.findUniqueOrThrow({ where: { id: supplierId } });
        const saved = [];
        let total = 0;
        for (const { quantity, expiryDate, ...line } of lines) {
          const med = await tx.medicine.findUniqueOrThrow({ where: { id: line.medicineId } });
          const batch = await tx.batch.create({
            data: { ...line, expiryDate: new Date(expiryDate), quantityRemaining: quantity },
          });
          total += quantity * line.unitCost;
          saved.push({ ...line, expiryDate, quantity, name: med.name, batchId: batch.id });
        }
        return tx.purchase.create({
          data: { supplierId, supplierName: supplier.name, invoiceNumber, total: total.toFixed(2), lines: saved },
        });
      });
      res.json(purchase);
    } catch (e) {
      if (e.code === 'P2002') throw fail('This invoice is already recorded for this supplier', 409);
      throw e;
    }
  });
}