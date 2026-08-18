import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const roles = await prisma.role.findMany({
    where: { organizationId: '59f6f0bf-1d2b-4101-a227-83c47d9ec9f5' },
    include: { permissions: { include: { permission: true } } },
    orderBy: { priority: 'desc' }
  });

  console.log('=== Roles & Permissions ===');
  for (const role of roles) {
    console.log('Role:', role.name, '| Type:', role.type, '| Scope:', role.scope, '| System:', role.isSystem);
    for (const rp of role.permissions) {
      console.log('  -', rp.permission.code);
    }
  }

  console.log('\n=== Permissions count ===');
  const allPerms = await prisma.permission.findMany();
  console.log('Total permissions in DB:', allPerms.length);
}

main().finally(() => prisma.$disconnect());