'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import {
  useGetPreferencesQuery,
  useUpdatePreferencesMutation,
  useSubscribePushMutation,
} from '@/store/api/notificationsApi';
import Typography from '@/components/Typography';
import Card from '@/components/Card';
import Button from '@/components/Button';
import ToggleSwitch from '@/components/ToggleSwitch';
import { isPushSupported, getBrowserPushSubscription, getPushPermissionState } from '@/lib/pushNotifications';
import PreferenceGrid from './PreferenceGrid';

interface ChannelPref {
  inApp: boolean;
  email: 'realtime' | 'digest' | 'off';
}

interface Preferences {
  preferences: Record<string, ChannelPref>;
  quietHours: {
    enabled: boolean;
    startHour: number;
    endHour: number;
    timezone: string;
  };
  sound: boolean;
}

const CATEGORIES: Record<string, string[]> = {
  sales: ['email_received', 'proposal_viewed', 'proposal_signed', 'deal_slipping', 'smart_reminder', 'deal_auto_created'],
  ai: ['daily_brief', 'voice_transcribed'],
  team: ['member_joined', 'member_removed'],
  system: ['integration_disconnected', 'billing_failure', 'security_alert'],
};

const CRITICAL_TYPES = new Set(['billing_failure', 'security_alert']);

export default function NotificationPreferencesPage() {
  const t = useTranslations('settings.notifications');
  const tp = useTranslations('settings.notifications.preferences');

  const { data: rawPrefs, isLoading: loading } = useGetPreferencesQuery();
  const [updatePreferences, { isLoading: saving }] = useUpdatePreferencesMutation();

  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [saved, setSaved] = useState(false);
  const [pushState, setPushState] = useState<string>('default');

  // Sync fetched prefs into local state
  useEffect(() => {
    if (rawPrefs && !prefs) {
      // Map RTK prefs shape to local shape
      const mapped: Preferences = {
        preferences: rawPrefs.preferences as unknown as Record<string, ChannelPref>,
        quietHours: rawPrefs.quietHours
          ? {
              enabled: rawPrefs.quietHours.enabled,
              startHour: rawPrefs.quietHours.startHour ?? 0,
              endHour: rawPrefs.quietHours.endHour ?? 8,
              timezone: rawPrefs.quietHours.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
            }
          : { enabled: false, startHour: 22, endHour: 8, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
        sound: rawPrefs.sound,
      };
      setPrefs(mapped);
    }
  }, [rawPrefs, prefs]);

  useEffect(() => {
    getPushPermissionState().then(setPushState);
  }, []);

  const save = async (updated: Preferences) => {
    setSaved(false);
    try {
      await updatePreferences(updated as never).unwrap();
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch {
      // Silently fail
    }
  };

  const toggleInApp = (type: string) => {
    if (!prefs || CRITICAL_TYPES.has(type)) return;
    const updated = { ...prefs };
    const current = updated.preferences[type] ?? { inApp: true, email: 'off' as const };
    updated.preferences = { ...updated.preferences, [type]: { ...current, inApp: !current.inApp } };
    setPrefs(updated);
    save(updated);
  };

  const setEmailPref = (type: string, value: 'realtime' | 'digest' | 'off') => {
    if (!prefs || CRITICAL_TYPES.has(type)) return;
    const updated = { ...prefs };
    const current = updated.preferences[type] ?? { inApp: true, email: 'off' as const };
    updated.preferences = { ...updated.preferences, [type]: { ...current, email: value } };
    setPrefs(updated);
    save(updated);
  };

  const toggleQuietHours = () => {
    if (!prefs) return;
    const updated = { ...prefs, quietHours: { ...prefs.quietHours, enabled: !prefs.quietHours.enabled } };
    setPrefs(updated);
    save(updated);
  };

  const setQuietHoursField = (field: 'startHour' | 'endHour', value: number) => {
    if (!prefs) return;
    const updated = { ...prefs, quietHours: { ...prefs.quietHours, [field]: value } };
    setPrefs(updated);
    save(updated);
  };

  const setTimezone = (tz: string) => {
    if (!prefs) return;
    const updated = { ...prefs, quietHours: { ...prefs.quietHours, timezone: tz } };
    setPrefs(updated);
    save(updated);
  };

  const toggleSound = () => {
    if (!prefs) return;
    const updated = { ...prefs, sound: !prefs.sound };
    setPrefs(updated);
    save(updated);
  };

  const [subscribePush] = useSubscribePushMutation();

  const handleEnablePush = async () => {
    const payload = await getBrowserPushSubscription();
    if (payload) {
      await subscribePush(payload).unwrap();
      setPushState('granted');
    } else {
      setPushState(await getPushPermissionState());
    }
  };

  if (loading) {
    return (
      <section>
        <Typography variant="h2" className="mb-6">{t('title')}</Typography>
        <div className="space-y-4">
          <div className="h-32 animate-shimmer rounded-xl bg-neutral-100" />
          <div className="h-32 animate-shimmer rounded-xl bg-neutral-100" />
        </div>
      </section>
    );
  }

  if (!prefs) return null;

  return (
    <section>
      <header className="mb-6">
        <Typography variant="h2">{tp('title')}</Typography>
        <Typography variant="bodySm" className="mt-1 text-neutral-500">
          {tp('description')}
        </Typography>
        {saved && (
          <Typography variant="bodySm" className="mt-1 text-success">
            {tp('saved')}
          </Typography>
        )}
      </header>

      {/* Preference grid by category */}
      {Object.entries(CATEGORIES).map(([category, types]) => (
        <Card key={category} className="mb-4">
          <div className="p-4">
            <Typography variant="h5" className="mb-3">
              {tp(`categories.${category}`)}
            </Typography>
            <PreferenceGrid
              types={types}
              preferences={prefs.preferences}
              onToggleInApp={toggleInApp}
              onSetEmail={setEmailPref}
            />
          </div>
        </Card>
      ))}

      {/* Quiet Hours */}
      <Card className="mb-4">
        <div className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <Typography variant="h5">{tp('quietHours.title')}</Typography>
              <Typography variant="bodyXs" className="mt-0.5 text-neutral-500">
                {tp('quietHours.description')}
              </Typography>
            </div>
            <ToggleSwitch
              checked={prefs.quietHours.enabled}
              onChange={toggleQuietHours}
              size="sm"
            />
          </div>
          {prefs.quietHours.enabled && (
            <div className="mt-3 grid grid-cols-3 gap-3">
              <div>
                <Typography variant="bodyXs" className="mb-1 text-neutral-500">{tp('quietHours.from')}</Typography>
                <select
                  value={prefs.quietHours.startHour}
                  onChange={(e) => setQuietHoursField('startHour', Number(e.target.value))}
                  className="h-12 min-h-[48px] w-full rounded-lg border-2 border-neutral-300 px-2 py-1.5 text-sm transition-all duration-200 hover:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none"
                >
                  {Array.from({ length: 24 }, (_, h) => (
                    <option key={h} value={h}>{`${h.toString().padStart(2, '0')}:00`}</option>
                  ))}
                </select>
              </div>
              <div>
                <Typography variant="bodyXs" className="mb-1 text-neutral-500">{tp('quietHours.to')}</Typography>
                <select
                  value={prefs.quietHours.endHour}
                  onChange={(e) => setQuietHoursField('endHour', Number(e.target.value))}
                  className="h-12 min-h-[48px] w-full rounded-lg border-2 border-neutral-300 px-2 py-1.5 text-sm transition-all duration-200 hover:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none"
                >
                  {Array.from({ length: 24 }, (_, h) => (
                    <option key={h} value={h}>{`${h.toString().padStart(2, '0')}:00`}</option>
                  ))}
                </select>
              </div>
              <div>
                <Typography variant="bodyXs" className="mb-1 text-neutral-500">{tp('quietHours.timezone')}</Typography>
                <select
                  value={prefs.quietHours.timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="h-12 min-h-[48px] w-full rounded-lg border-2 border-neutral-300 px-2 py-1.5 text-sm transition-all duration-200 hover:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none"
                >
                  <option value={Intl.DateTimeFormat().resolvedOptions().timeZone}>
                    {Intl.DateTimeFormat().resolvedOptions().timeZone}
                  </option>
                </select>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Sound */}
      <Card className="mb-4">
        <div className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <Typography variant="h5">{tp('sound.title')}</Typography>
              <Typography variant="bodyXs" className="mt-0.5 text-neutral-500">
                {tp('sound.description')}
              </Typography>
            </div>
            <ToggleSwitch
              checked={prefs.sound}
              onChange={toggleSound}
              size="sm"
            />
          </div>
        </div>
      </Card>

      {/* Push Notifications */}
      <Card className="mb-4">
        <div className="p-4">
          <Typography variant="h5">{tp('push.title')}</Typography>
          <Typography variant="bodyXs" className="mt-0.5 text-neutral-500">
            {tp('push.description')}
          </Typography>
          <div className="mt-3">
            {pushState === 'unsupported' && (
              <Typography variant="bodySm" className="text-neutral-400">
                {tp('push.unsupported')}
              </Typography>
            )}
            {pushState === 'denied' && (
              <Typography variant="bodySm" className="text-amber-600">
                {tp('push.denied')}
              </Typography>
            )}
            {pushState === 'granted' && (
              <Typography variant="bodySm" className="text-success">
                {tp('push.enabled')}
              </Typography>
            )}
            {pushState === 'default' && isPushSupported() && (
              <Button size="sm" className="active:scale-95" onClick={handleEnablePush} loading={saving}>
                {tp('push.enable')}
              </Button>
            )}
          </div>
        </div>
      </Card>
    </section>
  );
}
