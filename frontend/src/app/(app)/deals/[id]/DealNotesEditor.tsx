'use client';

import { FileText, User, Building2, CalendarDays } from 'lucide-react';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card, { CardHeader, CardTitle, CardContent } from '@/components/Card';
import Input from '@/components/Input';
import EmptyState from '@/components/EmptyState';
import VoiceMemoList from './VoiceMemoList';

interface Stage {
  id: string;
  name: string;
  order: number;
  color?: string;
  isTerminal?: boolean;
}

interface Deal {
  notes?: string;
}

interface DealNotesEditorProps {
  deal: Deal;
  stages: Stage[];
  id: string;
  workspaceId: string;
  t: (key: string) => string;
  activeTab: string;
  editing: boolean;
  saving: boolean;
  editName: string;
  editValue: number;
  editStage: string;
  editContactName: string;
  editCompanyName: string;
  editCloseDate: string;
  editNotes: string;
  setEditName: (val: string) => void;
  setEditValue: (val: number) => void;
  setEditStage: (val: string) => void;
  setEditContactName: (val: string) => void;
  setEditCompanyName: (val: string) => void;
  setEditCloseDate: (val: string) => void;
  setEditNotes: (val: string) => void;
  onSave: () => Promise<void>;
  onCancel: () => void;
}

export default function DealNotesEditor({
  deal,
  stages,
  id,
  workspaceId,
  t,
  activeTab,
  editing,
  saving,
  editName,
  editValue,
  editStage,
  editContactName,
  editCompanyName,
  editCloseDate,
  editNotes,
  setEditName,
  setEditValue,
  setEditStage,
  setEditContactName,
  setEditCompanyName,
  setEditCloseDate,
  setEditNotes,
  onSave,
  onCancel,
}: DealNotesEditorProps) {
  return (
    <>
      {/* Edit form */}
      {editing && (
        <Card padding="none" className="mt-4 rounded-[24px]">
          <CardContent>
            <div className="space-y-3">
              <Input
                label={t('form.dealName')}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label={t('form.value')}
                  type="number"
                  min={0}
                  value={editValue}
                  onChange={(e) => setEditValue(Number(e.target.value))}
                />
                <div>
                  <Typography variant="label" as="label" className="mb-1.5 block">{t('form.stage')}</Typography>
                  <select
                    value={editStage}
                    onChange={(e) => setEditStage(e.target.value)}
                    className="h-12 min-h-[48px] w-full rounded-xl border-2 border-neutral-300 bg-white px-3 text-sm transition-all duration-200 hover:border-primary-400 focus-visible:border-primary-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
                  >
                    {stages.filter((s) => !s.isTerminal).map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label={t('form.contactName')}
                  leftIcon={<User className="h-4 w-4" />}
                  value={editContactName}
                  onChange={(e) => setEditContactName(e.target.value)}
                />
                <Input
                  label={t('form.companyName')}
                  leftIcon={<Building2 className="h-4 w-4" />}
                  value={editCompanyName}
                  onChange={(e) => setEditCompanyName(e.target.value)}
                />
              </div>
              <Input
                label={t('form.closeDate')}
                leftIcon={<CalendarDays className="h-4 w-4" />}
                type="date"
                value={editCloseDate}
                onChange={(e) => setEditCloseDate(e.target.value)}
              />
              <div>
                <Typography variant="label" as="label" className="mb-1.5 block">{t('form.notes')}</Typography>
                <textarea
                  rows={3}
                  className="w-full rounded-xl border-2 border-neutral-300 px-3 py-2 text-sm placeholder-neutral-400 transition-all duration-200 hover:border-primary-400 focus-visible:border-primary-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" onClick={onCancel} className="transition-all duration-200">{t('form.cancel')}</Button>
                <Button loading={saving} onClick={onSave} className="transition-all duration-200">{t('form.save')}</Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Notes display in details tab */}
      {activeTab === 'details' && (
        <>
          {/* Notes */}
          <Card padding="none" className="mt-4 rounded-[24px]">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileText className="h-4 w-4 text-neutral-400" />
                {t('notes.title')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {deal.notes ? (
                <Typography variant="bodySm" className="whitespace-pre-wrap text-neutral-600">
                  {deal.notes}
                </Typography>
              ) : (
                <EmptyState
                  icon={<FileText className="h-6 w-6" />}
                  title={t('notes.empty')}
                  className="py-8"
                />
              )}
            </CardContent>
          </Card>

          {/* Voice Memos */}
          <VoiceMemoList dealId={id} workspaceId={workspaceId} />
        </>
      )}
    </>
  );
}
