'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Check, Copy, Send } from 'lucide-react';
import { useSendProposalMutation } from '@/store/api/proposalsApi';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Card from '@/components/Card';
import type { ProposalDetail } from './proposalEditor.types';

interface SendModalProps {
  proposal: ProposalDetail;
  onClose: () => void;
  onSent: () => void;
  t: (key: string) => string;
}

export default function SendModal({ proposal, onClose, onSent, t }: SendModalProps) {
  const [recipientEmail, setRecipientEmail] = useState(proposal.contactEmail || '');
  const [recipientName, setRecipientName] = useState(proposal.contactName || '');
  const [message, setMessage] = useState('');
  const [expiryDays, setExpiryDays] = useState(30);
  const [shareUrl, setShareUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const [sendProposal, { isLoading: sending }] = useSendProposalMutation();

  const handleSend = async () => {
    try {
      const res = await sendProposal({
        proposalId: proposal.proposalId,
        recipientEmail,
        recipientName,
      }).unwrap();
      setShareUrl(res.shareUrl);
      toast.success(t('editor.sendModal.sent'));
      onSent();
    } catch {
      toast.error(t('editor.sendModal.title'));
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <Card
        className="animate-scale-in w-full max-w-md rounded-xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <Typography variant="h3" className="mb-5">
          {t('editor.sendModal.title')}
        </Typography>

        {shareUrl ? (
          <div>
            <Typography variant="bodySm" className="mb-4 text-green-600">
              {t('editor.sendModal.sent')}
            </Typography>
            <Input
              label={t('editor.sendModal.shareUrl')}
              value={shareUrl}
              readOnly
              className="text-xs"
            />
            <div className="mt-3 flex gap-2">
              <Button variant="secondary" size="md" onClick={handleCopy} className="active:scale-95 transition-all duration-200">
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span className="ml-1.5">{copied ? t('editor.sendModal.sent') : 'Copy'}</span>
              </Button>
            </div>
            <div className="mt-4 flex justify-end">
              <Button onClick={onClose} className="active:scale-95">{t('editor.sendModal.cancel')}</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <Input
              label={t('editor.sendModal.recipientEmail')}
              type="email"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder="recipient@company.com"
            />
            <Input
              label={t('editor.sendModal.recipientName')}
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="John Smith"
            />
            <div>
              <Typography variant="label" as="label" className="mb-1.5 block">
                {t('editor.sendModal.message')}
              </Typography>
              <textarea
                rows={3}
                className="w-full rounded-lg border-2 border-neutral-300 px-3 py-2 text-sm placeholder-neutral-400 transition-all duration-200 hover:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none"
                placeholder={t('editor.sendModal.messagePlaceholder')}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <Typography variant="label" as="label">
                {t('editor.sendModal.expiry')}
              </Typography>
              <Input
                type="number"
                min={1}
                max={365}
                className="w-20"
                value={expiryDays}
                onChange={(e) => setExpiryDays(parseInt(e.target.value) || 30)}
              />
              <Typography variant="bodySm" className="text-neutral-500">
                {t('editor.sendModal.days')}
              </Typography>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="secondary" onClick={onClose} className="active:scale-95">
                {t('editor.sendModal.cancel')}
              </Button>
              <Button
                onClick={handleSend}
                loading={sending}
                disabled={!recipientEmail.trim()}
                className="active:scale-95"
              >
                <Send className="mr-1.5 h-4 w-4" />
                {t('editor.sendModal.send')}
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
