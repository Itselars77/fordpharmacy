// Creates the owner. Run again to reset a forgotten password.
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
const db = new PrismaClient();
const pw = process.env.OWNER_PASSWORD;
if (!pw || pw.length < 8) throw new Error('Set OWNER_PASSWORD (8+ characters) in .env');
const passwordHash = await bcrypt.hash(pw, 12);
await db.user.upsert({
  where: { username: 'owner' },
  update: { passwordHash, role: 'owner', isActive: true },
  create: { username: 'owner', passwordHash, fullName: 'Owner', role: 'owner' },
});
await db.session.deleteMany();
console.log('Owner ready. Username: owner');
await db.$disconnect();
