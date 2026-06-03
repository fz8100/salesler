'use client';

import { notFound } from 'next/navigation';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Card, { CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/Card';
import Badge from '@/components/Badge';
import StatCard from '@/components/StatCard';
import Sparkline from '@/components/Sparkline';
import Tabs from '@/components/Tabs';
import EmptyState from '@/components/EmptyState';
import FormField from '@/components/FormField';
import ToggleSwitch from '@/components/ToggleSwitch';
import Tooltip from '@/components/Tooltip';
import { COLORS, RADIUS, SHADOWS } from '@/lib/designTokens';
import {
  Mail, Lock, Search, DollarSign, TrendingUp, FileText, Target,
  Inbox, Users, Calendar, AlertTriangle,
} from 'lucide-react';

// Gate: this page is only available in non-production environments
export default function DesignSystemPage() {
  if (process.env.NEXT_PUBLIC_STAGE === 'prod') {
    notFound();
  }

  return (
    <main className="mx-auto max-w-7xl space-y-12 px-6 py-10">
      <header>
        <Typography variant="displayMd" as="h1">
          Design System Reference
        </Typography>
        <Typography variant="bodySm" className="mt-2 text-slate-500">
          Visual contract for Salesler. Every component and token locked here.
        </Typography>
      </header>

      {/* ── Color Palette ──────────────────────────────────── */}
      <section className="space-y-4">
        <Typography variant="h2">Color Palette</Typography>

        <div className="space-y-3">
          <Typography variant="h4">Accent (Emerald)</Typography>
          <div className="flex flex-wrap gap-2">
            {Object.entries(COLORS.accent).map(([shade, hex]) => (
              <ColorSwatch key={shade} label={`accent-${shade}`} hex={hex} />
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <Typography variant="h4">Slate (Neutrals)</Typography>
          <div className="flex flex-wrap gap-2">
            {Object.entries(COLORS.slate).map(([shade, hex]) => (
              <ColorSwatch key={shade} label={`slate-${shade}`} hex={hex} />
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <Typography variant="h4">Status Colors</Typography>
          <div className="flex flex-wrap gap-2">
            <ColorSwatch label="error" hex={COLORS.red[500]} />
            <ColorSwatch label="warning" hex={COLORS.amber[500]} />
            <ColorSwatch label="info" hex={COLORS.sky[500]} />
            <ColorSwatch label="success" hex={COLORS.accent[500]} />
          </div>
        </div>
      </section>

      {/* ── Typography ─────────────────────────────────────── */}
      <section className="space-y-4">
        <Typography variant="h2">Typography</Typography>
        <Card variant="flat" className="space-y-3 p-6">
          {(
            [
              'displayXl', 'displayLg', 'displayMd',
              'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
              'bodyLg', 'bodyMd', 'bodySm', 'bodyXs',
              'caption', 'overline', 'label', 'code',
            ] as const
          ).map((v) => (
            <div key={v} className="flex items-baseline gap-4">
              <Typography variant="caption" className="w-24 shrink-0 tabular-nums">
                {v}
              </Typography>
              <Typography variant={v}>
                The quick brown fox jumps over the lazy dog
              </Typography>
            </div>
          ))}
        </Card>
      </section>

      {/* ── Buttons ────────────────────────────────────────── */}
      <section className="space-y-4">
        <Typography variant="h2">Button</Typography>

        <div className="space-y-6">
          <div className="space-y-2">
            <Typography variant="h4">Variants</Typography>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary">Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger">Danger</Button>
              <Button variant="success">Success</Button>
              <Button variant="warning">Warning</Button>
            </div>
          </div>

          <div className="space-y-2">
            <Typography variant="h4">Sizes</Typography>
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm">Small</Button>
              <Button size="md">Medium</Button>
              <Button size="lg">Large</Button>
            </div>
          </div>

          <div className="space-y-2">
            <Typography variant="h4">With Icons</Typography>
            <div className="flex flex-wrap items-center gap-3">
              <Button iconLeft={<Mail className="h-4 w-4" />}>Email</Button>
              <Button variant="secondary" iconLeft={<Search className="h-4 w-4" />}>Search</Button>
              <Button variant="danger" iconLeft={<AlertTriangle className="h-4 w-4" />}>Delete</Button>
            </div>
          </div>

          <div className="space-y-2">
            <Typography variant="h4">States</Typography>
            <div className="flex flex-wrap items-center gap-3">
              <Button loading>Loading</Button>
              <Button disabled>Disabled</Button>
              <Button variant="secondary" loading>Loading Secondary</Button>
              <Button variant="danger" disabled>Disabled Danger</Button>
            </div>
          </div>
        </div>
      </section>

      {/* ── Input ──────────────────────────────────────────── */}
      <section className="space-y-4">
        <Typography variant="h2">Input</Typography>
        <div className="max-w-sm space-y-4">
          <Input label="Default" placeholder="Enter your email" />
          <Input label="With value" defaultValue="hello@salesler.com" />
          <Input
            label="With icons"
            leftIcon={<Mail className="h-4 w-4" />}
            placeholder="you@example.com"
          />
          <Input
            label="Password with icon"
            type="password"
            leftIcon={<Lock className="h-4 w-4" />}
            placeholder="Enter password"
          />
          <Input
            label="Error state"
            error="Please enter a valid email address"
            placeholder="Invalid email"
          />
          <Input
            label="With helper text"
            helperText="We'll never share your email."
            placeholder="Enter email"
          />
          <Input label="Disabled" disabled placeholder="Cannot edit" />
        </div>
      </section>

      {/* ── Badge ─────────────────────────────────────────── */}
      <section className="space-y-4">
        <Typography variant="h2">Badge</Typography>
        <div className="space-y-4">
          <div className="space-y-2">
            <Typography variant="h4">Variants</Typography>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default">Default</Badge>
              <Badge variant="success">Success</Badge>
              <Badge variant="warning">Warning</Badge>
              <Badge variant="danger">Danger</Badge>
              <Badge variant="info">Info</Badge>
              <Badge variant="primary">Primary</Badge>
            </div>
          </div>
          <div className="space-y-2">
            <Typography variant="h4">Sizes</Typography>
            <div className="flex flex-wrap items-center gap-2">
              <Badge size="sm">Small</Badge>
              <Badge size="md">Medium</Badge>
              <Badge size="lg">Large</Badge>
            </div>
          </div>
          <div className="space-y-2">
            <Typography variant="h4">With dot &amp; pulse</Typography>
            <div className="flex flex-wrap items-center gap-2">
              <Badge dot>With dot</Badge>
              <Badge dot pulse variant="success">Live</Badge>
              <Badge dot pulse variant="danger">Alert</Badge>
            </div>
          </div>
        </div>
      </section>

      {/* ── StatCard ──────────────────────────────────────── */}
      <section className="space-y-4">
        <Typography variant="h2">StatCard</Typography>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <StatCard
            title="Total Revenue"
            value="$48,200"
            icon={<DollarSign className="h-5 w-5" />}
            trend={{ value: 12, label: 'vs last month' }}
            colorScheme="emerald"
          />
          <StatCard
            title="Active Deals"
            value="24"
            icon={<TrendingUp className="h-5 w-5" />}
            trend={{ value: -3, label: 'this week' }}
            colorScheme="blue"
          />
          <StatCard
            title="Proposals Sent"
            value="7"
            icon={<FileText className="h-5 w-5" />}
            colorScheme="purple"
          />
          <StatCard
            title="Win Rate"
            value="68%"
            icon={<Target className="h-5 w-5" />}
            trend={{ value: 5, label: 'improvement' }}
            colorScheme="amber"
          />
        </div>
        <div className="max-w-xs">
          <StatCard title="Loading State" value="" loading colorScheme="emerald" />
        </div>
      </section>

      {/* ── Sparkline ─────────────────────────────────────── */}
      <section className="space-y-4">
        <Typography variant="h2">Sparkline</Typography>
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
          <div className="space-y-2">
            <Typography variant="h4">Default</Typography>
            <Sparkline data={[10, 25, 18, 40, 30, 55, 45, 60]} />
          </div>
          <div className="space-y-2">
            <Typography variant="h4">With Area</Typography>
            <Sparkline data={[10, 25, 18, 40, 30, 55, 45, 60]} showArea />
          </div>
          <div className="space-y-2">
            <Typography variant="h4">Downtrend</Typography>
            <Sparkline data={[60, 52, 48, 43, 35, 28, 20, 15]} color={COLORS.red[500]} />
          </div>
          <div className="space-y-2">
            <Typography variant="h4">Neutral</Typography>
            <Sparkline data={[30, 35, 28, 40, 32, 38, 30, 36]} color={COLORS.slate[500]} showArea />
          </div>
        </div>
      </section>

      {/* ── Card ───────────────────────────────────────────── */}
      <section className="space-y-4">
        <Typography variant="h2">Card</Typography>

        <div className="space-y-2">
          <Typography variant="h4">Variants</Typography>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <Card variant="ambient" className="p-6">
              <Typography variant="h4">Ambient</Typography>
              <Typography variant="bodySm" className="mt-1 text-slate-500">
                Default card with subtle shadow.
              </Typography>
            </Card>
            <Card variant="raised" className="p-6">
              <Typography variant="h4">Raised</Typography>
              <Typography variant="bodySm" className="mt-1 text-slate-500">
                Elevated for dropdowns and modals.
              </Typography>
            </Card>
            <Card variant="flat" className="p-6">
              <Typography variant="h4">Flat</Typography>
              <Typography variant="bodySm" className="mt-1 text-slate-500">
                No shadow, border only.
              </Typography>
            </Card>
            <Card variant="glass" className="p-6">
              <Typography variant="h4">Glass</Typography>
              <Typography variant="bodySm" className="mt-1 text-slate-500">
                Frosted glass effect.
              </Typography>
            </Card>
          </div>
        </div>

        <div className="space-y-2">
          <Typography variant="h4">With Subcomponents</Typography>
          <div className="max-w-sm">
            <Card>
              <CardHeader>
                <CardTitle>Card Title</CardTitle>
                <CardDescription>A brief description of the card content.</CardDescription>
              </CardHeader>
              <CardContent>
                <Typography variant="bodySm" className="text-slate-600">
                  This demonstrates the CardHeader, CardTitle, CardDescription, CardContent, and CardFooter subcomponents.
                </Typography>
              </CardContent>
              <CardFooter>
                <Button variant="ghost" size="sm">Cancel</Button>
                <Button size="sm">Save</Button>
              </CardFooter>
            </Card>
          </div>
        </div>

        <div className="space-y-2">
          <Typography variant="h4">Hover Card</Typography>
          <div className="max-w-sm">
            <Card hover className="cursor-pointer p-6">
              <Typography variant="h4">Hover me</Typography>
              <Typography variant="bodySm" className="mt-1 text-slate-500">
                This card lifts on hover with shadow transition.
              </Typography>
            </Card>
          </div>
        </div>
      </section>

      {/* ── Tabs ──────────────────────────────────────────── */}
      <section className="space-y-4">
        <Typography variant="h2">Tabs</Typography>
        <div className="space-y-6">
          <div className="space-y-2">
            <Typography variant="h4">Underline</Typography>
            <Tabs
              tabs={[
                { label: 'Overview', value: 'overview' },
                { label: 'Activity', value: 'activity', badge: '3' },
                { label: 'Settings', value: 'settings' },
              ]}
              value="overview"
              onChange={() => {}}
              variant="underline"
            />
          </div>
          <div className="space-y-2">
            <Typography variant="h4">Pills</Typography>
            <Tabs
              tabs={[
                { label: 'All', value: 'all' },
                { label: 'Unread', value: 'unread', badge: '5' },
                { label: 'Archived', value: 'archived' },
              ]}
              value="all"
              onChange={() => {}}
              variant="pills"
            />
          </div>
          <div className="space-y-2">
            <Typography variant="h4">Boxed</Typography>
            <Tabs
              tabs={[
                { label: 'People', value: 'people', icon: <Users className="h-4 w-4" /> },
                { label: 'Companies', value: 'companies' },
              ]}
              value="people"
              onChange={() => {}}
              variant="boxed"
            />
          </div>
        </div>
      </section>

      {/* ── EmptyState ────────────────────────────────────── */}
      <section className="space-y-4">
        <Typography variant="h2">EmptyState</Typography>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <EmptyState
            icon={<Inbox className="h-8 w-8" />}
            title="No emails yet"
            description="Connect your Gmail account to start syncing emails."
            action={{ label: 'Connect Gmail', onClick: () => {} }}
          />
          <EmptyState
            icon={<Calendar className="h-8 w-8" />}
            title="No events today"
            description="Your calendar is clear for today."
          />
        </div>
      </section>

      {/* ── FormField ─────────────────────────────────────── */}
      <section className="space-y-4">
        <Typography variant="h2">FormField</Typography>
        <div className="max-w-sm space-y-4">
          <FormField label="Role" required>
            <select className="w-full h-12 min-h-[48px] rounded-lg border-2 border-slate-300 px-3 text-sm transition-all duration-200 focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 focus-visible:border-accent-500 focus-visible:outline-none">
              <option>Member</option>
              <option>Admin</option>
              <option>Owner</option>
            </select>
          </FormField>
          <FormField label="Notes" helperText="Max 500 characters">
            <textarea className="w-full rounded-lg border-2 border-slate-300 px-3 py-2 text-sm transition-all duration-200 hover:border-accent-400 focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 focus-visible:border-accent-500 focus-visible:outline-none" rows={3} />
          </FormField>
          <FormField label="Invalid field" error="This field is required">
            <input className="w-full h-12 rounded-lg border-2 border-red-500 px-3 text-sm" />
          </FormField>
        </div>
      </section>

      {/* ── ToggleSwitch ──────────────────────────────────── */}
      <section className="space-y-4">
        <Typography variant="h2">ToggleSwitch</Typography>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-6">
            <ToggleSwitch checked={true} onChange={() => {}} label="Enabled" />
            <ToggleSwitch checked={false} onChange={() => {}} label="Disabled state" />
            <ToggleSwitch checked={true} onChange={() => {}} label="Small" size="sm" />
            <ToggleSwitch checked={false} onChange={() => {}} disabled label="Disabled" />
          </div>
        </div>
      </section>

      {/* ── Tooltip ───────────────────────────────────────── */}
      <section className="space-y-4">
        <Typography variant="h2">Tooltip</Typography>
        <div className="flex flex-wrap items-center gap-6">
          <Tooltip content="This is a top tooltip">
            <Button variant="outline" size="sm">Hover (top)</Button>
          </Tooltip>
          <Tooltip content="Bottom tooltip" position="bottom">
            <Button variant="outline" size="sm">Hover (bottom)</Button>
          </Tooltip>
          <Tooltip content="Left tooltip" position="left">
            <Button variant="outline" size="sm">Hover (left)</Button>
          </Tooltip>
          <Tooltip content="Right tooltip" position="right">
            <Button variant="outline" size="sm">Hover (right)</Button>
          </Tooltip>
        </div>
      </section>

      {/* ── Animations ────────────────────────────────────── */}
      <section className="space-y-4">
        <Typography variant="h2">Animations</Typography>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Card className="p-4 text-center animate-fade-in-up">
            <Typography variant="bodySm">fadeInUp</Typography>
          </Card>
          <Card className="p-4 text-center animate-scale-in">
            <Typography variant="bodySm">scaleIn</Typography>
          </Card>
          <Card className="p-4 text-center animate-slide-up">
            <Typography variant="bodySm">slideUp</Typography>
          </Card>
          <div className="rounded-xl border-2 border-slate-200 p-4 text-center animate-shimmer bg-slate-100">
            <Typography variant="bodySm">shimmer</Typography>
          </div>
        </div>
      </section>

      {/* ── Utility Classes ───────────────────────────────── */}
      <section className="space-y-4">
        <Typography variant="h2">Utility Classes</Typography>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="glass rounded-xl p-4 text-center">
            <Typography variant="bodySm">.glass</Typography>
          </div>
          <div className="icon-bg-emerald flex h-12 w-12 items-center justify-center rounded-full">
            <DollarSign className="h-5 w-5" />
          </div>
          <div className="icon-bg-blue flex h-12 w-12 items-center justify-center rounded-full">
            <Mail className="h-5 w-5" />
          </div>
          <div className="icon-bg-amber flex h-12 w-12 items-center justify-center rounded-full">
            <AlertTriangle className="h-5 w-5" />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-gradient-primary text-lg font-bold">Gradient Text</span>
          <span className="live-indicator" />
          <Typography variant="bodySm">Live indicator</Typography>
        </div>
      </section>

      {/* ── Border Radius ──────────────────────────────────── */}
      <section className="space-y-4">
        <Typography variant="h2">Border Radius</Typography>
        <div className="flex flex-wrap items-end gap-4">
          {Object.entries(RADIUS).map(([name, value]) => (
            <div key={name} className="space-y-2 text-center">
              <div
                className="h-20 w-20 border-2 border-accent-300 bg-accent-100"
                style={{ borderRadius: value }}
              />
              <Typography variant="caption" as="p">
                {name}
              </Typography>
              <Typography variant="bodyXs" as="p" className="text-slate-400">
                {value}
              </Typography>
            </div>
          ))}
        </div>
      </section>

      {/* ── Shadows ────────────────────────────────────────── */}
      <section className="space-y-4">
        <Typography variant="h2">Shadows</Typography>
        <div className="flex flex-wrap items-end gap-6">
          {Object.entries(SHADOWS).map(([name, value]) => (
            <div key={name} className="space-y-2 text-center">
              <div
                className="h-24 w-24 rounded-xl border border-slate-100 bg-white"
                style={{ boxShadow: value }}
              />
              <Typography variant="caption" as="p">
                {name}
              </Typography>
            </div>
          ))}
        </div>
      </section>

      {/* ── Spacing Reference ──────────────────────────────── */}
      <section className="space-y-4">
        <Typography variant="h2">Spacing Scale (4px base)</Typography>
        <div className="flex flex-wrap items-end gap-3">
          {[1, 2, 3, 4, 5, 6, 8, 10, 12, 16].map((n) => (
            <div key={n} className="space-y-1 text-center">
              <div
                className="rounded-lg bg-accent-200"
                style={{ width: `${n * 4}px`, height: `${n * 4}px` }}
              />
              <Typography variant="caption" as="p">
                {n}
              </Typography>
              <Typography variant="bodyXs" as="p" className="text-slate-400">
                {n * 4}px
              </Typography>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

function ColorSwatch({ label, hex }: { label: string; hex: string }) {
  return (
    <div className="space-y-1 text-center">
      <div
        className="h-16 w-16 rounded-xl border-2 border-slate-200"
        style={{ backgroundColor: hex }}
      />
      <Typography variant="caption" as="p">
        {label}
      </Typography>
      <Typography variant="bodyXs" as="p" className="tabular-nums text-slate-400">
        {hex}
      </Typography>
    </div>
  );
}
