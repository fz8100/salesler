'use client';

import { Clock } from 'lucide-react';
import Typography from '@/components/Typography';
import Card from '@/components/Card';
import Badge from '@/components/Badge';
import type { ContactActivity } from '@/store/api/contactsApi';

interface ContactActivityHistoryProps {
  activityData: { activities: ContactActivity[] } | undefined;
  activityLoading: boolean;
  t: (key: string) => string;
}

export default function ContactActivityHistory({ activityData, activityLoading, t }: ContactActivityHistoryProps) {
  if (activityLoading) {
    return (
      <Card padding="lg" className="mt-4 rounded-xl">
        <div className="space-y-3">
          <div className="h-10 animate-shimmer rounded-lg" />
          <div className="h-10 animate-shimmer rounded-lg" />
          <div className="h-10 animate-shimmer rounded-lg" />
        </div>
      </Card>
    );
  }

  return (
    <Card padding="lg" className="mt-4 rounded-xl">
      {activityData?.activities && activityData.activities.length > 0 ? (
        <div className="space-y-3">
          {activityData.activities.map((activity) => (
            <div
              key={activity.activityId}
              className="flex items-start gap-3 rounded-lg border border-neutral-100 p-3"
            >
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-neutral-100">
                <Clock className="h-3.5 w-3.5 text-neutral-500" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Badge variant="default" size="sm">{activity.type.replace(/_/g, ' ')}</Badge>
                  {activity.userName && (
                    <Typography variant="caption" className="text-neutral-400">{activity.userName}</Typography>
                  )}
                </div>
                {activity.body && (
                  <Typography variant="bodySm" className="mt-1 text-neutral-600">{activity.body}</Typography>
                )}
                <Typography variant="caption" className="mt-1 text-neutral-400">
                  {new Date(activity.createdAt).toLocaleString()}
                </Typography>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Typography variant="bodySm" className="text-neutral-400">
          {t('noActivity')}
        </Typography>
      )}
    </Card>
  );
}
