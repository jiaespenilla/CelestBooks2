/**
 * Dashboard Page
 * Main dashboard with overview metrics and quick actions
 */

'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { formatCurrency, formatDate, cn } from '@/lib/utils';
import {
  Users,
  Building2,
  Clock,
  Calendar,
  DollarSign,
  TrendingUp,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';

interface DashboardStats {
  employees: { total: number; active: number; onLeave: number };
  attendance: { presentToday: number; lateToday: number; absentToday: number };
  leave: { pendingRequests: number; approvedThisMonth: number };
  payroll: { currentPeriod: string; totalCost: number };
  recentActivity: Array<{
    id: string;
    type: string;
    description: string;
    user: string;
    timestamp: string;
  }>;
}

const statCards = [
  {
    name: 'Total Employees',
    key: 'employees.total' as keyof DashboardStats,
    icon: Users,
    color: 'text-blue-600 bg-blue-100 dark:bg-blue-900/30 dark:text-blue-400',
    trend: { value: '+5%', label: 'vs last month', positive: true },
  },
  {
    name: 'Present Today',
    key: 'attendance.presentToday' as keyof DashboardStats,
    icon: Clock,
    color: 'text-green-600 bg-green-100 dark:bg-green-900/30 dark:text-green-400',
    trend: { value: '+2%', label: 'vs yesterday', positive: true },
  },
  {
    name: 'Pending Leave',
    key: 'leave.pendingRequests' as keyof DashboardStats,
    icon: Calendar,
    color: 'text-amber-600 bg-amber-100 dark:bg-amber-900/30 dark:text-amber-400',
    trend: { value: '3', label: 'awaiting approval', positive: false },
  },
  {
    name: 'Payroll Cost',
    key: 'payroll.totalCost' as keyof DashboardStats,
    icon: DollarSign,
    color: 'text-purple-600 bg-purple-100 dark:bg-purple-900/30 dark:text-purple-400',
    trend: { value: '+8%', label: 'vs last period', positive: false },
  },
];

const quickActions = [
  { name: 'Add Employee', href: '/dashboard/employees/new', icon: Users, description: 'Onboard new team member' },
  { name: 'Create Shift', href: '/dashboard/attendance/shifts/new', icon: Clock, description: 'Set up work schedules' },
  { name: 'Approve Leave', href: '/dashboard/leave/requests', icon: Calendar, description: 'Review pending requests' },
  { name: 'Run Payroll', href: '/dashboard/payroll/run', icon: DollarSign, description: 'Process current period' },
];

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        // In a real app, this would be a dedicated dashboard endpoint
        // For now, we'll compose from multiple endpoints or use mock data
        const mockStats: DashboardStats = {
          employees: { total: 47, active: 42, onLeave: 3 },
          attendance: { presentToday: 38, lateToday: 2, absentToday: 7 },
          leave: { pendingRequests: 5, approvedThisMonth: 12 },
          payroll: { currentPeriod: 'August 2026', totalCost: 2_850_000 },
          recentActivity: [
            { id: '1', type: 'employee_created', description: 'New employee onboarded', user: 'Maria Santos', timestamp: new Date().toISOString() },
            { id: '2', type: 'leave_approved', description: 'Leave request approved', user: 'Juan Dela Cruz', timestamp: new Date(Date.now() - 3600000).toISOString() },
            { id: '3', type: 'shift_created', description: 'New shift schedule published', user: 'HR Manager', timestamp: new Date(Date.now() - 7200000).toISOString() },
            { id: '4', type: 'payroll_processed', description: 'July payroll completed', user: 'Payroll Officer', timestamp: new Date(Date.now() - 86400000).toISOString() },
          ],
        };
        setStats(mockStats);
      } catch (error) {
        console.error('Failed to fetch dashboard stats:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, []);

  const getNestedValue = (obj: any, path: string) => {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  };

  const formatStatValue = (key: string, value: any) => {
    if (key.includes('totalCost')) return formatCurrency(value);
    if (typeof value === 'number') return value.toLocaleString();
    return value;
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
            <p className="text-muted-foreground">Welcome back! Here's what's happening today.</p>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="bg-card border border-border rounded-xl p-6 animate-pulse">
              <div className="h-4 w-24 bg-muted rounded mb-4" />
              <div className="h-8 w-16 bg-muted rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
          <p className="text-muted-foreground">Welcome back! Here's what's happening today.</p>
        </div>
        <div className="flex gap-2">
          <button className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors">
            Export Report
          </button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {statCards.map((stat) => {
          const value = getNestedValue(stats, stat.key);
          const trend = stat.trend;
          return (
            <div key={stat.name} className="bg-card border border-border rounded-xl p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">{stat.name}</p>
                  <p className="text-3xl font-bold text-foreground mt-1">{formatStatValue(stat.key, value)}</p>
                </div>
                <div className={cn('p-3 rounded-lg', stat.color)}>
                  <stat.icon className="h-6 w-6" aria-hidden="true" />
                </div>
              </div>
              <div className="mt-4 flex items-center gap-2">
                <span className={cn('text-sm font-medium', trend.positive ? 'text-green-600' : 'text-red-600')}>
                  {trend.positive ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
                  {trend.value}
                </span>
                <span className="text-sm text-muted-foreground">{trend.label}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Actions & Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Quick Actions */}
        <div className="bg-card border border-border rounded-xl p-6">
          <h2 className="text-lg font-semibold text-foreground mb-4">Quick Actions</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {quickActions.map((action) => (
              <Link
                key={action.name}
                href={action.href}
                className="p-4 border border-border rounded-lg hover:border-primary/50 hover:bg-accent transition-colors group"
              >
                <div className="flex items-start gap-3">
                  <div className={cn('p-2 rounded-lg bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors')}>
                    <action.icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-medium text-foreground">{action.name}</p>
                    <p className="text-sm text-muted-foreground">{action.description}</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="bg-card border border-border rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-foreground">Recent Activity</h2>
            <Link href="/dashboard/activity" className="text-sm text-primary hover:underline">
              View all
            </Link>
          </div>
          <div className="space-y-4">
            {stats?.recentActivity.map((activity) => (
              <div key={activity.id} className="flex items-start gap-3 p-3 rounded-lg hover:bg-accent/50 transition-colors">
                <Activity className="h-5 w-5 text-muted-foreground mt-0.5 flex-shrink-0" aria-hidden="true" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground">{activity.description}</p>
                  <p className="text-xs text-muted-foreground">{activity.user} • {formatDateTime(activity.timestamp)}</p>
                </div>
                <span className="px-2 py-0.5 text-xs bg-muted rounded-full text-muted-foreground">
                  {activity.type.replace('_', ' ')}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Attendance Overview */}
      <div className="bg-card border border-border rounded-xl p-6">
        <h2 className="text-lg font-semibold text-foreground mb-4">Today's Attendance Overview</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <StatItem
            label="Present"
            value={stats?.attendance.presentToday || 0}
            icon="✅"
            color="text-green-600 bg-green-100 dark:bg-green-900/30 dark:text-green-400"
          />
          <StatItem
            label="Late"
            value={stats?.attendance.lateToday || 0}
            icon="⏰"
            color="text-amber-600 bg-amber-100 dark:bg-amber-900/30 dark:text-amber-400"
          />
          <StatItem
            label="Absent"
            value={stats?.attendance.absentToday || 0}
            icon="❌"
            color="text-red-600 bg-red-100 dark:bg-red-900/30 dark:text-red-400"
          />
        </div>
      </div>
    </div>
  );
}

function StatItem({ label, value, icon, color }: { label: string; value: number; icon: string; color: string }) {
  return (
    <div className="p-4 bg-muted/50 rounded-lg">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <p className="text-3xl font-bold text-foreground">{value}</p>
        </div>
        <span className={cn('text-3xl', color.replace('text-', '').replace('bg-', 'bg-'))}>{icon}</span>
      </div>
    </div>
  );
}

function formatDateTime(dateString: string): string {
  return new Date(dateString).toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}