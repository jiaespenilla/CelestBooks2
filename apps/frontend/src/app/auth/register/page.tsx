/**
 * Register Page
 * Organization and admin user registration
 */

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

const registerSchema = z.object({
  // User fields
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  confirmPassword: z.string().min(1, 'Please confirm your password'),
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  phoneNumber: z.string().optional(),
  // Organization fields
  organizationName: z.string().min(2, 'Organization name must be at least 2 characters'),
  organizationSlug: z
    .string()
    .min(2, 'Slug must be at least 2 characters')
    .max(50, 'Slug must be at most 50 characters')
    .regex(/^[a-z0-9-]+$/, 'Slug can only contain lowercase letters, numbers, and hyphens'),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

type RegisterFormData = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: '',
      password: '',
      confirmPassword: '',
      firstName: '',
      lastName: '',
      phoneNumber: '',
      organizationName: '',
      organizationSlug: '',
    },
  });

  // Auto-generate slug from organization name
  const organizationName = watch('organizationName');
  const organizationSlug = watch('organizationSlug');

  const onSubmit = async (data: RegisterFormData) => {
    setIsLoading(true);
    try {
      const response = await api.register({
        email: data.email,
        password: data.password,
        firstName: data.firstName,
        lastName: data.lastName,
        organizationName: data.organizationName,
        organizationSlug: data.organizationSlug,
        phoneNumber: data.phoneNumber || undefined,
      });

      toast.success('Account created successfully!');
      router.push('/dashboard');
      router.refresh();
    } catch (error: any) {
      toast.error(error.message || 'Registration failed');
    } finally {
      setIsLoading(false);
    }
  };

  // Auto-generate slug when organization name changes
  const handleOrgNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    register('organizationName').onChange(e);
    if (!organizationSlug || organizationSlug === slugify(organizationName)) {
      register('organizationSlug').onChange({
        target: { value: slugify(value) },
      } as any);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/50 px-4 py-12">
      <div className="w-full max-w-2xl">
        {/* Logo */}
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center gap-2 text-2xl font-bold text-foreground">
            CelestPulse<span className="text-primary">.</span>
          </Link>
          <p className="text-muted-foreground mt-2">Create your organization account</p>
        </div>

        {/* Register Form */}
        <div className="bg-card border border-border rounded-xl p-6 sm:p-8">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            {/* Organization Section */}
            <fieldset className="space-y-4">
              <legend className="text-lg font-semibold text-foreground">Organization Details</legend>

              <div>
                <label htmlFor="organizationName" className="block text-sm font-medium text-foreground mb-1.5">
                  Organization Name
                </label>
                <input
                  id="organizationName"
                  type="text"
                  autoComplete="organization"
                  {...register('organizationName', { onChange: handleOrgNameChange })}
                  disabled={isLoading}
                  className={cn(
                    'w-full px-4 py-2.5 bg-background border rounded-lg text-foreground placeholder:text-muted-foreground',
                    'focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent',
                    'disabled:opacity-50 disabled:cursor-not-allowed',
                    errors.organizationName && 'border-destructive focus:ring-destructive'
                  )}
                  placeholder="Acme Corporation"
                />
                {errors.organizationName && (
                  <p className="mt-1.5 text-sm text-destructive">{errors.organizationName.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="organizationSlug" className="block text-sm font-medium text-foreground mb-1.5">
                  Organization Slug <span className="text-muted-foreground font-normal">(URL-friendly)</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">celestpulse.io/</span>
                  <input
                    id="organizationSlug"
                    type="text"
                    {...register('organizationSlug')}
                    disabled={isLoading}
                    className={cn(
                      'w-full pl-36 pr-4 py-2.5 bg-background border rounded-lg text-foreground placeholder:text-muted-foreground',
                      'focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent',
                      'disabled:opacity-50 disabled:cursor-not-allowed',
                      errors.organizationSlug && 'border-destructive focus:ring-destructive'
                    )}
                    placeholder="acme-corp"
                  />
                </div>
                {errors.organizationSlug && (
                  <p className="mt-1.5 text-sm text-destructive">{errors.organizationSlug.message}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  Used in your organization URL: celestpulse.io/{organizationSlug || 'your-org'}
                </p>
              </div>
            </fieldset>

            {/* Divider */}
            <div className="relative my-4">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-border" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-card px-2 text-muted-foreground">Admin Account</span>
              </div>
            </div>

            {/* User Section */}
            <fieldset className="space-y-4">
              <legend className="text-lg font-semibold text-foreground">Your Account</legend>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="firstName" className="block text-sm font-medium text-foreground mb-1.5">
                    First Name
                  </label>
                  <input
                    id="firstName"
                    type="text"
                    autoComplete="given-name"
                    {...register('firstName')}
                    disabled={isLoading}
                    className={cn(
                      'w-full px-4 py-2.5 bg-background border rounded-lg text-foreground placeholder:text-muted-foreground',
                      'focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent',
                      'disabled:opacity-50 disabled:cursor-not-allowed',
                      errors.firstName && 'border-destructive focus:ring-destructive'
                    )}
                    placeholder="Juan"
                  />
                  {errors.firstName && (
                    <p className="mt-1.5 text-sm text-destructive">{errors.firstName.message}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="lastName" className="block text-sm font-medium text-foreground mb-1.5">
                    Last Name
                  </label>
                  <input
                    id="lastName"
                    type="text"
                    autoComplete="family-name"
                    {...register('lastName')}
                    disabled={isLoading}
                    className={cn(
                      'w-full px-4 py-2.5 bg-background border rounded-lg text-foreground placeholder:text-muted-foreground',
                      'focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent',
                      'disabled:opacity-50 disabled:cursor-not-allowed',
                      errors.lastName && 'border-destructive focus:ring-destructive'
                    )}
                    placeholder="Dela Cruz"
                  />
                  {errors.lastName && (
                    <p className="mt-1.5 text-sm text-destructive">{errors.lastName.message}</p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="email" className="block text-sm font-medium text-foreground mb-1.5">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  {...register('email')}
                  disabled={isLoading}
                  className={cn(
                    'w-full px-4 py-2.5 bg-background border rounded-lg text-foreground placeholder:text-muted-foreground',
                    'focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent',
                    'disabled:opacity-50 disabled:cursor-not-allowed',
                    errors.email && 'border-destructive focus:ring-destructive'
                  )}
                  placeholder="juan@acme.com"
                />
                {errors.email && (
                  <p className="mt-1.5 text-sm text-destructive">{errors.email.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="phoneNumber" className="block text-sm font-medium text-foreground mb-1.5">
                  Phone Number (Optional)
                </label>
                <input
                  id="phoneNumber"
                  type="tel"
                  autoComplete="tel"
                  {...register('phoneNumber')}
                  disabled={isLoading}
                  className={cn(
                    'w-full px-4 py-2.5 bg-background border rounded-lg text-foreground placeholder:text-muted-foreground',
                    'focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent',
                    'disabled:opacity-50 disabled:cursor-not-allowed'
                  )}
                  placeholder="+63 9XX XXX XXXX"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="password" className="block text-sm font-medium text-foreground mb-1.5">
                    Password
                  </label>
                  <input
                    id="password"
                    type="password"
                    autoComplete="new-password"
                    {...register('password')}
                    disabled={isLoading}
                    className={cn(
                      'w-full px-4 py-2.5 bg-background border rounded-lg text-foreground placeholder:text-muted-foreground',
                      'focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent',
                      'disabled:opacity-50 disabled:cursor-not-allowed',
                      errors.password && 'border-destructive focus:ring-destructive'
                    )}
                    placeholder="••••••••"
                  />
                  {errors.password && (
                    <p className="mt-1.5 text-sm text-destructive">{errors.password.message}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="confirmPassword" className="block text-sm font-medium text-foreground mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    id="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    {...register('confirmPassword')}
                    disabled={isLoading}
                    className={cn(
                      'w-full px-4 py-2.5 bg-background border rounded-lg text-foreground placeholder:text-muted-foreground',
                      'focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent',
                      'disabled:opacity-50 disabled:cursor-not-allowed',
                      errors.confirmPassword && 'border-destructive focus:ring-destructive'
                    )}
                    placeholder="••••••••"
                  />
                  {errors.confirmPassword && (
                    <p className="mt-1.5 text-sm text-destructive">{errors.confirmPassword.message}</p>
                  )}
                </div>
              </div>
            </fieldset>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className={cn(
                'w-full py-2.5 px-4 rounded-lg font-medium transition-colors',
                'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
                'disabled:opacity-50 disabled:cursor-not-allowed',
                isLoading
                  ? 'bg-primary/50 text-primary-foreground cursor-wait'
                  : 'bg-primary text-primary-foreground hover:bg-primary/90'
              )}
            >
              {isLoading ? 'Creating account...' : 'Create Account'}
            </button>
          </form>

          {/* Login Link */}
          <p className="text-center text-sm text-muted-foreground mt-6">
            Already have an account?{' '}
            <Link href="/auth/login" className="text-primary font-medium hover:underline">
              Sign in
            </Link>
          </p>
        </div>

        {/* Footer */}
        <p className="text-center text-xs text-muted-foreground mt-6">
          Phase 0 Foundation — Multi-tenant Auth, RBAC, Audit, RLS
        </p>
      </div>
    </div>
  );
}

function slugify(str: string): string {
  return str
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 50);
}