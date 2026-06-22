'use client';

import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import ToggleSwitch from '@/components/ToggleSwitch';

interface ChannelPref {
  inApp: boolean;
  email: 'realtime' | 'digest' | 'off';
}

const CRITICAL_TYPES = new Set(['billing_failure', 'security_alert']);

export default function PreferenceGrid({
  types,
  preferences,
  onToggleInApp,
  onSetEmail,
}: {
  types: string[];
  preferences: Record<string, ChannelPref>;
  onToggleInApp: (type: string) => void;
  onSetEmail: (type: string, value: 'realtime' | 'digest' | 'off') => void;
}) {
  const tp = useTranslations('settings.notifications.preferences');

  return (
    <div className="space-y-2">
      {/* Header */}
      <div className="grid grid-cols-[1fr_60px_120px] items-center gap-2 text-center">
        <div />
        <Typography variant="bodyXs" className="font-medium text-neutral-500">
          {tp('inApp')}
        </Typography>
        <Typography variant="bodyXs" className="font-medium text-neutral-500">
          {tp('email')}
        </Typography>
      </div>
      {types.map((type) => {
        const pref = preferences[type] ?? { inApp: true, email: 'off' as const };
        const isCritical = CRITICAL_TYPES.has(type);
        return (
          <div key={type} className="grid grid-cols-[1fr_60px_120px] items-center gap-2">
            <div>
              <Typography variant="bodySm">
                {tp(`types.${type}`)}
              </Typography>
              {isCritical && (
                <Typography variant="bodyXs" className="text-neutral-400">
                  {tp('requiredByPolicy')}
                </Typography>
              )}
            </div>
            <div className="flex justify-center">
              <ToggleSwitch
                size="sm"
                checked={pref.inApp}
                onChange={() => onToggleInApp(type)}
                disabled={isCritical}
              />
            </div>
            <div className="text-center">
              <select
                value={pref.email}
                onChange={(e) => onSetEmail(type, e.target.value as 'realtime' | 'digest' | 'off')}
                disabled={isCritical}
                className="w-full rounded-lg border-2 border-neutral-200 px-2 py-1 text-xs transition-all duration-200 hover:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none disabled:opacity-50"
              >
                <option value="realtime">{tp('emailRealtime')}</option>
                <option value="digest">{tp('emailDigest')}</option>
                <option value="off">{tp('emailOff')}</option>
              </select>
            </div>
          </div>
        );
      })}
    </div>
  );
}
