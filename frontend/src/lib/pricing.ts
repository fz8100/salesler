/**
 * Frontend pricing constants — mirrors the backend PRICING config.
 * Used by useFeatureAccess hook and UpgradeModal.
 */

export type Tier = 'free' | 'solo' | 'team';

export type FeatureKey =
  | 'ai_email_classification'
  | 'auto_built_pipeline'
  | 'ai_follow_up_drafts'
  | 'ai_proposal_generation'
  | 'ai_daily_brief'
  | 'smart_reminders'
  | 'voice_memos'
  | 'brand_voice_tuning'
  | 'multi_pipeline'
  | 'multi_workspace'
  | 'audit_log'
  | 'api_access'
  | 'custom_proposal_branding'
  | 'lead_routing'
  | 'shared_pipeline'
  | 'team_features';

export type LimitKey =
  | 'active_deals'
  | 'total_contacts'
  | 'companies'
  | 'gmail_accounts'
  | 'calendar_accounts'
  | 'pipelines'
  | 'workspaces'
  | 'storage_gb'
  | 'email_history_days'
  | 'slack_channels'
  | 'ai_proposals_per_month'
  | 'voice_memos_per_month'
  | 'ai_followup_drafts';

interface TierConfig {
  features: Record<FeatureKey, boolean>;
  limits: Record<LimitKey, number | null>; // null = unlimited
}

const PRICING: Record<Tier, TierConfig> = {
  free: {
    limits: {
      active_deals: 100,
      total_contacts: 1000,
      companies: 500,
      gmail_accounts: 1,
      calendar_accounts: 1,
      pipelines: 1,
      workspaces: 1,
      storage_gb: 1,
      email_history_days: 90,
      slack_channels: 1,
      ai_proposals_per_month: 0,
      voice_memos_per_month: 0,
      ai_followup_drafts: 0,
    },
    features: {
      ai_email_classification: false,
      auto_built_pipeline: false,
      ai_follow_up_drafts: false,
      ai_proposal_generation: false,
      ai_daily_brief: false,
      smart_reminders: false,
      voice_memos: false,
      brand_voice_tuning: false,
      multi_pipeline: false,
      multi_workspace: false,
      audit_log: false,
      api_access: false,
      custom_proposal_branding: false,
      lead_routing: false,
      shared_pipeline: false,
      team_features: false,
    },
  },
  solo: {
    limits: {
      active_deals: null,
      total_contacts: null,
      companies: null,
      gmail_accounts: 3,
      calendar_accounts: 2,
      pipelines: 3,
      workspaces: 1,
      storage_gb: 10,
      email_history_days: null,
      slack_channels: 5,
      ai_proposals_per_month: 25,
      voice_memos_per_month: 50,
      ai_followup_drafts: null,
    },
    features: {
      ai_email_classification: true,
      auto_built_pipeline: true,
      ai_follow_up_drafts: true,
      ai_proposal_generation: true,
      ai_daily_brief: true,
      smart_reminders: true,
      voice_memos: true,
      brand_voice_tuning: true,
      multi_pipeline: true,
      multi_workspace: false,
      audit_log: false,
      api_access: false,
      custom_proposal_branding: true,
      lead_routing: false,
      shared_pipeline: false,
      team_features: false,
    },
  },
  team: {
    limits: {
      active_deals: null,
      total_contacts: null,
      companies: null,
      gmail_accounts: 5,
      calendar_accounts: 3,
      pipelines: null,
      workspaces: 3,
      storage_gb: 50,
      email_history_days: null,
      slack_channels: null,
      ai_proposals_per_month: 100,
      voice_memos_per_month: 200,
      ai_followup_drafts: null,
    },
    features: {
      ai_email_classification: true,
      auto_built_pipeline: true,
      ai_follow_up_drafts: true,
      ai_proposal_generation: true,
      ai_daily_brief: true,
      smart_reminders: true,
      voice_memos: true,
      brand_voice_tuning: true,
      multi_pipeline: true,
      multi_workspace: true,
      audit_log: true,
      api_access: true,
      custom_proposal_branding: true,
      lead_routing: true,
      shared_pipeline: true,
      team_features: true,
    },
  },
};

export function canUseFeature(tier: Tier, feature: FeatureKey): boolean {
  return PRICING[tier]?.features[feature] === true;
}

export function getEffectiveLimit(tier: Tier, limit: LimitKey): number | null {
  return PRICING[tier]?.limits[limit] ?? null;
}

/** Feature metadata for upgrade modals */
export const FEATURE_INFO: Record<string, { title: string; description: string; requiredTier: Tier }> = {
  ai_email_classification: { title: 'AI Email Classification', description: 'Automatically classify incoming emails as sales opportunities.', requiredTier: 'solo' },
  auto_built_pipeline: { title: 'Auto-Built Pipeline', description: 'AI automatically creates deals from classified emails.', requiredTier: 'solo' },
  ai_follow_up_drafts: { title: 'AI Follow-Up Drafts', description: 'Generate personalized follow-up emails with AI.', requiredTier: 'solo' },
  ai_proposal_generation: { title: 'AI Proposals', description: 'Generate professional proposals in 90 seconds.', requiredTier: 'solo' },
  ai_daily_brief: { title: 'AI Daily Brief', description: 'Get a daily summary of your pipeline and priorities.', requiredTier: 'solo' },
  smart_reminders: { title: 'Smart Reminders', description: 'AI-powered urgency ranking and follow-up reminders.', requiredTier: 'solo' },
  voice_memos: { title: 'Voice Memos', description: 'Record voice notes and get AI-extracted action items.', requiredTier: 'solo' },
  brand_voice_tuning: { title: 'Brand Voice', description: 'Customize AI tone to match your brand.', requiredTier: 'solo' },
  audit_log: { title: 'Audit Log', description: 'Track all team activity for compliance.', requiredTier: 'team' },
  api_access: { title: 'API Access', description: 'Integrate with external tools via REST API.', requiredTier: 'team' },
  team_features: { title: 'Team Plan', description: 'Invite teammates and collaborate on deals together.', requiredTier: 'team' },
  multi_pipeline: { title: 'Multiple Pipelines', description: 'Manage up to 3 separate sales pipelines.', requiredTier: 'solo' },
  multi_workspace: { title: 'Multiple Workspaces', description: 'Run separate workspaces for different teams.', requiredTier: 'team' },
  custom_proposal_branding: { title: 'Custom Proposal Branding', description: 'Add your logo and colors to proposals.', requiredTier: 'solo' },
  lead_routing: { title: 'Lead Routing', description: 'Automatically route leads to the right team member.', requiredTier: 'team' },
  shared_pipeline: { title: 'Shared Pipeline', description: 'Share pipeline views across team members.', requiredTier: 'team' },
};
