/**
 * CelestPulse Phase 0 Database Seed
 * Creates default permissions, system roles, and optionally a demo organization
 */

import { PrismaClient, RoleType, PermissionScope, OrganizationStatus, UserStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting Phase 0 database seed...');

  // ============================================================================
  // 1. Permissions are already seeded via migration
  // ============================================================================
  const permissionCount = await prisma.permission.count();
  console.log(`✅ Permissions: ${permissionCount} seeded (from migration)`);

  // ============================================================================
  // 2. Create demo organization (optional - for local development)
  // ============================================================================
  const demoOrgSlug = process.env.DEMO_ORG_SLUG || 'demo';
  const demoOrgEmail = process.env.DEMO_ORG_EMAIL || 'admin@demo.celestpulse.local';

  let organization = await prisma.organization.findUnique({
    where: { slug: demoOrgSlug },
  });

  if (!organization) {
    console.log(`🏢 Creating demo organization: ${demoOrgSlug}`);
    organization = await prisma.organization.create({
      data: {
        name: 'CelestPulse Demo',
        slug: demoOrgSlug,
        registrationNumber: 'DEMO-2024-001',
        taxIdNumber: '000-000-000-000',
        status: OrganizationStatus.ACTIVE,
        primaryEmail: demoOrgEmail,
        primaryPhone: '+63 2 8123 4567',
        address: '123 Demo Street, Demo Building',
        city: 'Makati',
        province: 'Metro Manila',
        postalCode: '1200',
        country: 'Philippines',
        timezone: 'Asia/Manila',
        currency: 'PHP',
        settings: {
          payroll: {
            payFrequency: 'SEMI_MONTHLY',
            payDay1: 15,
            payDay2: 30,
          },
          attendance: {
            gracePeriodMinutes: 10,
            undertimeThresholdMinutes: 30,
          },
        },
      },
    });
    console.log(`✅ Organization created: ${organization.id}`);
  } else {
    console.log(`ℹ️  Demo organization exists: ${organization.id}`);
  }

  // ============================================================================
  // 3. Create default roles for the organization
  // ============================================================================
  const defaultRoles = [
    {
      name: 'Organization Admin',
      description: 'Full access to organization settings, users, and all modules',
      type: RoleType.ORG_ADMIN,
      scope: PermissionScope.ORGANIZATION,
      isSystem: true,
      isDefault: true,
      priority: 100,
      permissions: [
        'org:read', 'org:update',
        'user:read', 'user:create', 'user:update', 'user:delete',
        'role:read', 'role:create', 'role:update', 'role:delete',
        'audit:read',
        'employee:read', 'employee:create', 'employee:update', 'employee:import',
        'client:read', 'client:create', 'client:update',
        'task:read', 'task:create', 'task:update', 'task:approve',
        'attendance:read', 'attendance:manage',
        'leave:read', 'leave:approve',
        'ot:read', 'ot:approve',
        'payroll:read', 'payroll:calculate', 'payroll:finalize', 'payroll:adjust',
      ],
    },
    {
      name: 'Payroll Admin',
      description: 'Full payroll access, cannot manage users or organization settings',
      type: RoleType.PAYROLL_ADMIN,
      scope: PermissionScope.ORGANIZATION,
      isSystem: true,
      isDefault: true,
      priority: 80,
      permissions: [
        'org:read',
        'user:read',
        'employee:read',
        'audit:read',
        'payroll:read', 'payroll:calculate', 'payroll:finalize', 'payroll:adjust',
        'attendance:read', 'attendance:manage',
        'leave:read', 'leave:approve',
        'ot:read', 'ot:approve',
      ],
    },
    {
      name: 'HR Manager',
      description: 'Manages employees, attendance, leave, and overtime',
      type: RoleType.HR_MANAGER,
      scope: PermissionScope.ORGANIZATION,
      isSystem: true,
      isDefault: true,
      priority: 70,
      permissions: [
        'org:read',
        'user:read', 'user:create', 'user:update',
        'employee:read', 'employee:create', 'employee:update', 'employee:import',
        'audit:read',
        'attendance:read', 'attendance:manage',
        'leave:read', 'leave:approve',
        'ot:read', 'ot:approve',
        'payroll:read',
      ],
    },
    {
      name: 'Manager',
      description: 'Manages team tasks, attendance, and approves leave/OT',
      type: RoleType.MANAGER,
      scope: PermissionScope.DEPARTMENT,
      isSystem: true,
      isDefault: true,
      priority: 60,
      permissions: [
        'org:read',
        'user:read',
        'employee:read',
        'task:read', 'task:create', 'task:update', 'task:approve',
        'attendance:read',
        'leave:read', 'leave:approve',
        'ot:read', 'ot:approve',
      ],
    },
    {
      name: 'Supervisor',
      description: 'Supervises work sessions and field work',
      type: RoleType.SUPERVISOR,
      scope: PermissionScope.DEPARTMENT,
      isSystem: true,
      isDefault: true,
      priority: 50,
      permissions: [
        'org:read',
        'user:read',
        'employee:read',
        'task:read', 'task:update',
        'attendance:read',
        'leave:read',
        'ot:read',
      ],
    },
    {
      name: 'Employee',
      description: 'Basic self-service access',
      type: RoleType.EMPLOYEE,
      scope: PermissionScope.SELF,
      isSystem: true,
      isDefault: true,
      priority: 10,
      permissions: [
        'org:read',
        'employee:read', // Self only via scope
        'task:read',     // Assigned tasks
        'attendance:read', // Self only
        'leave:read',    // Self only
        'ot:read',       // Self only
      ],
    },
  ];

  for (const roleData of defaultRoles) {
    const { permissions: permissionCodes, ...roleInput } = roleData;

    let role = await prisma.role.findFirst({
      where: {
        organizationId: organization.id,
        name: roleInput.name,
      },
    });

    if (!role) {
      role = await prisma.role.create({
        data: {
          ...roleInput,
          organizationId: organization.id,
        },
      });
      console.log(`✅ Role created: ${role.name}`);
    }

    // Attach permissions
    const permissions = await prisma.permission.findMany({
      where: { code: { in: permissionCodes } },
    });

    for (const perm of permissions) {
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId: perm.id,
          },
        },
        create: {
          roleId: role.id,
          permissionId: perm.id,
          grantedBy: null, // System-seeded
        },
        update: {},
      });
    }
  }

  // ============================================================================
  // 4. Create organization owner (admin user)
  // ============================================================================
  const adminEmail = process.env.DEMO_ADMIN_EMAIL || 'admin@demo.celestpulse.local';
  const adminPassword = process.env.DEMO_ADMIN_PASSWORD || 'DemoAdmin123!';

  let adminUser = await prisma.user.findUnique({
    where: { email: adminEmail },
  });

  if (!adminUser) {
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    adminUser = await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash,
        firstName: 'Demo',
        lastName: 'Admin',
        phoneNumber: '+63 917 123 4567',
        status: UserStatus.ACTIVE,
        emailVerifiedAt: new Date(),
        mfaEnabled: false,
        preferences: {
          theme: 'system',
          notifications: { email: true, inApp: true },
        },
      },
    });
    console.log(`✅ Admin user created: ${adminUser.id}`);

    // Link to organization with Org Admin role
    const orgAdminRole = await prisma.role.findFirst({
      where: { organizationId: organization.id, type: RoleType.ORG_ADMIN },
    });

    if (orgAdminRole) {
      await prisma.userOrganization.create({
        data: {
          userId: adminUser.id,
          organizationId: organization.id,
          roleId: orgAdminRole.id,
          isPrimary: true,
        },
      });
      console.log(`✅ Admin linked to organization with Org Admin role`);
    }
  } else {
    console.log(`ℹ️  Admin user exists: ${adminUser.id}`);
  }

  // ============================================================================
  // 5. Create system settings
  // ============================================================================
  const systemSettings = [
    {
      key: 'app.name',
      value: 'CelestPulse',
      description: 'Application name',
      category: 'general',
      isPublic: true,
    },
    {
      key: 'app.version',
      value: '0.1.0',
      description: 'Application version',
      category: 'general',
      isPublic: true,
    },
    {
      key: 'auth.password.minLength',
      value: 8,
      description: 'Minimum password length',
      category: 'auth',
      isPublic: true,
    },
    {
      key: 'auth.password.requireUppercase',
      value: true,
      description: 'Require uppercase in password',
      category: 'auth',
      isPublic: true,
    },
    {
      key: 'auth.password.requireLowercase',
      value: true,
      description: 'Require lowercase in password',
      category: 'auth',
      isPublic: true,
    },
    {
      key: 'auth.password.requireNumbers',
      value: true,
      description: 'Require numbers in password',
      category: 'auth',
      isPublic: true,
    },
    {
      key: 'auth.password.requireSpecialChars',
      value: true,
      description: 'Require special characters in password',
      category: 'auth',
      isPublic: true,
    },
    {
      key: 'auth.lockout.maxAttempts',
      value: 5,
      description: 'Max failed login attempts before lockout',
      category: 'auth',
      isPublic: false,
    },
    {
      key: 'auth.lockout.durationMinutes',
      value: 15,
      description: 'Lockout duration in minutes',
      category: 'auth',
      isPublic: false,
    },
    {
      key: 'auth.mfa.requiredForPrivileged',
      value: true,
      description: 'Require MFA for admin/payroll roles',
      category: 'auth',
      isPublic: false,
    },
    {
      key: 'auth.session.accessTokenMinutes',
      value: 15,
      description: 'JWT access token expiry in minutes',
      category: 'auth',
      isPublic: false,
    },
    {
      key: 'auth.session.refreshTokenDays',
      value: 7,
      description: 'Refresh token expiry in days',
      category: 'auth',
      isPublic: false,
    },
    {
      key: 'audit.retentionDays',
      value: 2555, // 7 years
      description: 'Audit log retention in days',
      category: 'audit',
      isPublic: false,
    },
    {
      key: 'payroll.default.currency',
      value: 'PHP',
      description: 'Default payroll currency',
      category: 'payroll',
      isPublic: true,
    },
    {
      key: 'payroll.default.timezone',
      value: 'Asia/Manila',
      description: 'Default payroll timezone',
      category: 'payroll',
      isPublic: true,
    },
  ];

  for (const setting of systemSettings) {
    await prisma.systemSetting.upsert({
      where: { key: setting.key },
      create: setting,
      update: { value: setting.value, description: setting.description },
    });
  }
  console.log(`✅ System settings seeded: ${systemSettings.length}`);

  // ============================================================================
  // 6. Create organization settings
  // ============================================================================
  const orgSettings = [
    {
      organizationId: organization.id,
      key: 'payroll.payFrequency',
      value: 'SEMI_MONTHLY',
      description: 'Payroll frequency',
      category: 'payroll',
    },
    {
      organizationId: organization.id,
      key: 'payroll.payDay1',
      value: 15,
      description: 'First pay day of month (semi-monthly)',
      category: 'payroll',
    },
    {
      organizationId: organization.id,
      key: 'payroll.payDay2',
      value: 30,
      description: 'Second pay day of month (semi-monthly)',
      category: 'payroll',
    },
    {
      organizationId: organization.id,
      key: 'attendance.gracePeriodMinutes',
      value: 10,
      description: 'Grace period for late arrival in minutes',
      category: 'attendance',
    },
    {
      organizationId: organization.id,
      key: 'attendance.undertimeThresholdMinutes',
      value: 30,
      description: 'Threshold for undertime in minutes',
      category: 'attendance',
    },
    {
      organizationId: organization.id,
      key: 'workweek.startDay',
      value: 1, // Monday = 1
      description: 'First day of work week (1=Monday, 7=Sunday)',
      category: 'schedule',
    },
    {
      organizationId: organization.id,
      key: 'workweek.workingDays',
      value: [1, 2, 3, 4, 5], // Mon-Fri
      description: 'Working days of week',
      category: 'schedule',
    },
    {
      organizationId: organization.id,
      key: 'timezone',
      value: 'Asia/Manila',
      description: 'Organization timezone',
      category: 'general',
    },
    {
      organizationId: organization.id,
      key: 'currency',
      value: 'PHP',
      description: 'Organization currency',
      category: 'general',
    },
  ];

  for (const setting of orgSettings) {
    await prisma.organizationSetting.upsert({
      where: {
        organizationId_key: {
          organizationId: setting.organizationId,
          key: setting.key,
        },
      },
      create: setting,
      update: { value: setting.value, description: setting.description },
    });
  }
  console.log(`✅ Organization settings seeded: ${orgSettings.length}`);

  console.log('🎉 Phase 0 seed completed successfully!');
  console.log('');
  console.log('📋 Demo credentials:');
  console.log(`   Email:    ${adminEmail}`);
  console.log(`   Password: ${adminPassword}`);
  console.log(`   Org:      ${demoOrgSlug}`);
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });