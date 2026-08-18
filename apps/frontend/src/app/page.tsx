/**
 * Landing Page
 * Public marketing page for CelestPulse
 */

import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-background to-muted">
      {/* Hero Section */}
      <section className="relative overflow-hidden py-20 lg:py-32">
        <div className="container mx-auto px-4 text-center">
          <div className="max-w-3xl mx-auto">
            <h1 className="text-4xl lg:text-6xl font-bold tracking-tight text-foreground mb-6">
              CelestPulse
              <span className="text-primary">.</span>
            </h1>
            <p className="text-lg lg:text-xl text-muted-foreground mb-8 max-w-2xl mx-auto">
              Multi-tenant workforce management platform built for Philippine organizations.
              Handle attendance, leave, payroll, and compliance — all in one place.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/auth/login"
                className="inline-flex items-center justify-center px-6 py-3 text-base font-medium text-primary-foreground bg-primary rounded-lg hover:bg-primary/90 transition-colors"
              >
                Sign In
              </Link>
              <Link
                href="/auth/register"
                className="inline-flex items-center justify-center px-6 py-3 text-base font-medium text-primary bg-transparent border-2 border-primary rounded-lg hover:bg-primary/10 transition-colors"
              >
                Get Started
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 lg:py-28">
        <div className="container mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-3xl lg:text-4xl font-bold text-foreground mb-4">
              Built for Philippine HR
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Compliance-first design with Philippine labor laws, 13th month pay, statutory deductions,
              and local holiday calendars built in.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                title: 'Time & Attendance',
                description: 'Biometric-ready clock-in/out, shift scheduling, overtime computation, and real-time dashboards.',
                icon: 'clock',
              },
              {
                title: 'Leave Management',
                description: 'Custom leave types, approval workflows, balance tracking, and SIL/VL/SL compliance.',
                icon: 'calendar',
              },
              {
                title: 'Payroll Engine',
                description: 'Philippine-compliant payroll with 13th month, SSS/PhilHealth/Pag-IBIG, tax computation.',
                icon: 'calculator',
              },
            ].map((feature, index) => (
              <div key={index} className="p-6 bg-card border border-border rounded-xl hover:border-primary/50 transition-colors">
                <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center mb-4">
                  <span className="text-2xl">{feature.icon === 'clock' ? '🕐' : feature.icon === 'calendar' ? '📅' : '💰'}</span>
                </div>
                <h3 className="text-xl font-semibold text-foreground mb-2">{feature.title}</h3>
                <p className="text-muted-foreground">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Tech Stack */}
      <section className="py-20 bg-muted/50">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-foreground mb-4">Modern Technology Stack</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Built with industry-standard tools for reliability, scalability, and developer experience.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-4 text-sm text-muted-foreground">
            {['Next.js 14', 'NestJS', 'PostgreSQL', 'Prisma ORM', 'Tailwind CSS', 'TanStack Query', 'TypeScript', 'JWT + MFA', 'Row-Level Security'].map((tech, i) => (
              <span key={i} className="px-4 py-2 bg-background border border-border rounded-full">
                {tech}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 border-t border-border">
        <div className="container mx-auto px-4 text-center text-muted-foreground">
          <p className="font-medium">CelestPulse</p>
          <p className="text-sm mt-2">Workforce Management for Philippine Organizations</p>
          <p className="text-xs mt-4">Phase 0 Foundation — Multi-tenant Auth, RBAC, Audit, RLS</p>
        </div>
      </footer>
    </main>
  );
}