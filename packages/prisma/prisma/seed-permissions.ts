/**
 * CelestPulse Phase 0 — Base Permissions Seed
 *
 * `prisma db push` only syncs the schema; it does NOT execute the
 * INSERT statements in migration.sql. This script populates the
 * `permissions` table with the Phase 0 base permission set.
 *
 * Idempotent: uses ON CONFLICT (code) DO NOTHING.
 */

import { PrismaClient, PermissionScope } from '@prisma/client';

const prisma = new PrismaClient();

const PERMISSIONS: Array<{
  code: string;
  name: string;
  category: string;
  scope: PermissionScope;
  description: string;
}> = [
  // Organization
  { code: 'org:read', name: 'View Organization', category: 'organization', scope: PermissionScope.ORGANIZATION, description: 'View organization profile and settings' },
  { code: 'org:update', name: 'Update Organization', category: 'organization', scope: PermissionScope.ORGANIZATION, description: 'Edit organization profile and settings' },
  // Users
  { code: 'user:read', name: 'View Users', category: 'user', scope: PermissionScope.ORGANIZATION, description: 'View user accounts in organization' },
  { code: 'user:create', name: 'Create User', category: 'user', scope: PermissionScope.ORGANIZATION, description: 'Invite/create user accounts' },
  { code: 'user:update', name: 'Update User', category: 'user', scope: PermissionScope.ORGANIZATION, description: 'Edit user accounts' },
  { code: 'user:delete', name: 'Deactivate User', category: 'user', scope: PermissionScope.ORGANIZATION, description: 'Deactivate user accounts' },
  // Roles
  { code: 'role:read', name: 'View Roles', category: 'role', scope: PermissionScope.ORGANIZATION, description: 'View roles and permissions' },
  { code: 'role:create', name: 'Create Role', category: 'role', scope: PermissionScope.ORGANIZATION, description: 'Create custom roles' },
  { code: 'role:update', name: 'Update Role', category: 'role', scope: PermissionScope.ORGANIZATION, description: 'Edit roles and permissions' },
  { code: 'role:delete', name: 'Delete Role', category: 'role', scope: PermissionScope.ORGANIZATION, description: 'Delete custom roles' },
  // Audit
  { code: 'audit:read', name: 'View Audit Logs', category: 'audit', scope: PermissionScope.ORGANIZATION, description: 'Access audit trail' },
  // Payroll (Phase 8+)
  { code: 'payroll:read', name: 'View Payroll', category: 'payroll', scope: PermissionScope.ORGANIZATION, description: 'View payroll data' },
  { code: 'payroll:calculate', name: 'Calculate Payroll', category: 'payroll', scope: PermissionScope.ORGANIZATION, description: 'Run payroll calculations' },
  { code: 'payroll:finalize', name: 'Finalize Payroll', category: 'payroll', scope: PermissionScope.ORGANIZATION, description: 'Finalize and lock payroll' },
  { code: 'payroll:adjust', name: 'Adjust Payroll', category: 'payroll', scope: PermissionScope.ORGANIZATION, description: 'Create controlled payroll adjustments' },
  // Employee (Phase 1+)
  { code: 'employee:read', name: 'View Employees', category: 'employee', scope: PermissionScope.ORGANIZATION, description: 'View employee records' },
  { code: 'employee:create', name: 'Create Employee', category: 'employee', scope: PermissionScope.ORGANIZATION, description: 'Create employee records' },
  { code: 'employee:update', name: 'Update Employee', category: 'employee', scope: PermissionScope.ORGANIZATION, description: 'Edit employee records' },
  { code: 'employee:import', name: 'Import Employees', category: 'employee', scope: PermissionScope.ORGANIZATION, description: 'Bulk import employees via Excel' },
  // Client (Phase 2+)
  { code: 'client:read', name: 'View Clients', category: 'client', scope: PermissionScope.ORGANIZATION, description: 'View client records' },
  { code: 'client:create', name: 'Create Client', category: 'client', scope: PermissionScope.ORGANIZATION, description: 'Create client records' },
  { code: 'client:update', name: 'Update Client', category: 'client', scope: PermissionScope.ORGANIZATION, description: 'Edit client records' },
  // Task (Phase 3+)
  { code: 'task:read', name: 'View Tasks', category: 'task', scope: PermissionScope.ORGANIZATION, description: 'View tasks' },
  { code: 'task:create', name: 'Create Task', category: 'task', scope: PermissionScope.ORGANIZATION, description: 'Create tasks' },
  { code: 'task:update', name: 'Update Task', category: 'task', scope: PermissionScope.ORGANIZATION, description: 'Edit tasks' },
  { code: 'task:approve', name: 'Approve Task', category: 'task', scope: PermissionScope.ORGANIZATION, description: 'Approve task completion' },
  // Time (Phase 6+)
  { code: 'attendance:read', name: 'View Attendance', category: 'attendance', scope: PermissionScope.ORGANIZATION, description: 'View attendance records' },
  { code: 'attendance:manage', name: 'Manage Attendance', category: 'attendance', scope: PermissionScope.ORGANIZATION, description: 'Manage attendance corrections' },
  // Leave/OT (Phase 7+)
  { code: 'leave:read', name: 'View Leave', category: 'leave', scope: PermissionScope.ORGANIZATION, description: 'View leave requests' },
  { code: 'leave:approve', name: 'Approve Leave', category: 'leave', scope: PermissionScope.ORGANIZATION, description: 'Approve leave requests' },
  { code: 'ot:read', name: 'View Overtime', category: 'overtime', scope: PermissionScope.ORGANIZATION, description: 'View overtime requests' },
  { code: 'ot:approve', name: 'Approve Overtime', category: 'overtime', scope: PermissionScope.ORGANIZATION, description: 'Approve overtime requests' },
];

async function main() {
  console.log('🌱 Seeding base permissions...');

  let created = 0;
  for (const perm of PERMISSIONS) {
    const result = await prisma.permission.upsert({
      where: { code: perm.code },
      create: perm,
      update: {},
    });
    if (result) created++;
  }

  const total = await prisma.permission.count();
  console.log(`✅ Permissions seeded. Total: ${total}`);
}

main()
  .catch((e) => {
    console.error('❌ Permission seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });