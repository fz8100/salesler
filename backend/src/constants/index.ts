export const DEAL_STAGES = ['Lead', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'] as const;
export type DealStage = (typeof DEAL_STAGES)[number];

export const TIERS = ['free', 'solo', 'pro', 'team'] as const;
export type Tier = (typeof TIERS)[number];

export const ROLES = ['owner', 'member'] as const;
export type Role = (typeof ROLES)[number];

export const TIER_LIMITS: Record<
  Tier,
  { users: number; proposals: number; followups: number; voice: boolean; voiceMinutes: number; brief: boolean; reminders: boolean; aiReasons: boolean }
> = {
  free:  { users: 1,  proposals: 3,        followups: 0,        voice: false, voiceMinutes: 0,        brief: false, reminders: false, aiReasons: false },
  solo:  { users: 1,  proposals: 25,       followups: 50,       voice: false, voiceMinutes: 0,        brief: false, reminders: true,  aiReasons: false },
  pro:   { users: 2,  proposals: 100,      followups: 200,      voice: true,  voiceMinutes: 60,       brief: true,  reminders: true,  aiReasons: true  },
  team:  { users: 5,  proposals: Infinity, followups: Infinity, voice: true,  voiceMinutes: Infinity, brief: true,  reminders: true,  aiReasons: true  },
};

export const PAGINATION_DEFAULT_LIMIT = 50;
export const PAGINATION_MAX_LIMIT = 200;
