import { notFound } from 'next/navigation';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Card from '@/components/Card';
import { COLORS, RADIUS, SHADOWS } from '@/lib/designTokens';

// Gate: this page is only available in non-production environments
export default function DesignSystemPage() {
  if (process.env.NEXT_PUBLIC_STAGE === 'prod') {
    notFound();
  }

  return (
    <main className="max-w-7xl mx-auto px-6 py-10 space-y-12">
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
          <div className="flex gap-2 flex-wrap">
            {Object.entries(COLORS.accent).map(([shade, hex]) => (
              <ColorSwatch key={shade} label={`accent-${shade}`} hex={hex} />
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <Typography variant="h4">Slate (Neutrals)</Typography>
          <div className="flex gap-2 flex-wrap">
            {Object.entries(COLORS.slate).map(([shade, hex]) => (
              <ColorSwatch key={shade} label={`slate-${shade}`} hex={hex} />
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <Typography variant="h4">Status Colors</Typography>
          <div className="flex gap-2 flex-wrap">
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
        <Card variant="flat" className="p-6 space-y-3">
          {(
            [
              'displayXl',
              'displayLg',
              'displayMd',
              'h1',
              'h2',
              'h3',
              'h4',
              'h5',
              'h6',
              'bodyLg',
              'bodyMd',
              'bodySm',
              'bodyXs',
              'caption',
              'overline',
              'label',
              'code',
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
            <div className="flex items-center gap-3 flex-wrap">
              <Button variant="primary">Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger">Danger</Button>
            </div>
          </div>

          <div className="space-y-2">
            <Typography variant="h4">Sizes</Typography>
            <div className="flex items-center gap-3 flex-wrap">
              <Button size="sm">Small</Button>
              <Button size="md">Medium</Button>
              <Button size="lg">Large</Button>
            </div>
          </div>

          <div className="space-y-2">
            <Typography variant="h4">States</Typography>
            <div className="flex items-center gap-3 flex-wrap">
              <Button loading>Loading</Button>
              <Button disabled>Disabled</Button>
              <Button variant="secondary" loading>
                Loading Secondary
              </Button>
              <Button variant="danger" disabled>
                Disabled Danger
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* ── Input ──────────────────────────────────────────── */}
      <section className="space-y-4">
        <Typography variant="h2">Input</Typography>
        <div className="max-w-sm space-y-4">
          <div className="space-y-1">
            <Typography variant="label" as="label">
              Default
            </Typography>
            <Input placeholder="Enter your email" />
          </div>
          <div className="space-y-1">
            <Typography variant="label" as="label">
              With value
            </Typography>
            <Input defaultValue="hello@salesler.com" />
          </div>
          <div className="space-y-1">
            <Typography variant="label" as="label">
              Error state
            </Typography>
            <Input error placeholder="Invalid email" />
            <Typography variant="bodyXs" className="text-red-500">
              Please enter a valid email address
            </Typography>
          </div>
          <div className="space-y-1">
            <Typography variant="label" as="label">
              Disabled
            </Typography>
            <Input disabled placeholder="Cannot edit" />
          </div>
        </div>
      </section>

      {/* ── Card ───────────────────────────────────────────── */}
      <section className="space-y-4">
        <Typography variant="h2">Card</Typography>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card variant="ambient" className="p-6">
            <Typography variant="h4">Ambient</Typography>
            <Typography variant="bodySm" className="mt-1 text-slate-500">
              Default card with subtle shadow. Used for most surfaces.
            </Typography>
          </Card>
          <Card variant="raised" className="p-6">
            <Typography variant="h4">Raised</Typography>
            <Typography variant="bodySm" className="mt-1 text-slate-500">
              Elevated card for hover states and dropdowns.
            </Typography>
          </Card>
          <Card variant="flat" className="p-6">
            <Typography variant="h4">Flat</Typography>
            <Typography variant="bodySm" className="mt-1 text-slate-500">
              No shadow. Border only. Used inside other cards.
            </Typography>
          </Card>
        </div>
      </section>

      {/* ── Border Radius ──────────────────────────────────── */}
      <section className="space-y-4">
        <Typography variant="h2">Border Radius</Typography>
        <div className="flex items-end gap-4 flex-wrap">
          {Object.entries(RADIUS).map(([name, value]) => (
            <div key={name} className="text-center space-y-2">
              <div
                className="w-20 h-20 bg-accent-100 border border-accent-300"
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
        <div className="flex items-end gap-6 flex-wrap">
          {Object.entries(SHADOWS).map(([name, value]) => (
            <div key={name} className="text-center space-y-2">
              <div
                className="w-24 h-24 bg-white rounded-card border border-slate-100"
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
        <div className="flex items-end gap-3 flex-wrap">
          {[1, 2, 3, 4, 5, 6, 8, 10, 12, 16].map((n) => (
            <div key={n} className="text-center space-y-1">
              <div
                className="bg-accent-200 rounded"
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
    <div className="text-center space-y-1">
      <div
        className="w-16 h-16 rounded border border-slate-200"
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
