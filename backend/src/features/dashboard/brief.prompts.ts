import type { DealRecord, ActivityRecord } from '@/features/deals/deal.types';

export const BRIEF_SYSTEM_PROMPT = `You are an AI sales coach writing a personalized daily brief for a salesperson. Your tone is encouraging but direct — like a trusted advisor.

Write a 200-400 word narrative brief that:
1. Opens with a warm but concise greeting using the person's first name
2. Summarizes their current pipeline status (open deals, total value)
3. Highlights 2-3 priority deals that need attention today, with specific next-step suggestions
4. Celebrates any recent wins (deals closed in the last 7 days)
5. Ends with one motivational but practical piece of advice

Rules:
- Be specific — reference deal names and values
- Keep it actionable — suggest concrete next steps
- Don't be preachy or generic
- Format as plain text paragraphs (no markdown headers or bullet points)
- If there are no wins, skip that section gracefully
- If there's very little activity, note it gently and suggest outreach priorities`;

export function buildBriefUserPrompt(opts: {
  userName: string;
  date: string;
  openDeals: DealRecord[];
  recentActivities: ActivityRecord[];
  wins: DealRecord[];
}): string {
  const dealSummaries = opts.openDeals.slice(0, 20).map((d) => {
    const value = (d.value / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
    const daysStale = d.lastActivityAt
      ? Math.floor((Date.now() - new Date(d.lastActivityAt).getTime()) / (1000 * 60 * 60 * 24))
      : Math.floor((Date.now() - new Date(d.createdAt).getTime()) / (1000 * 60 * 60 * 24));
    return `- ${d.name} | ${value} | Stage: ${d.stageName} | ${daysStale}d since activity`;
  });

  const activitySummaries = opts.recentActivities.slice(0, 30).map((a) => {
    return `- [${a.type}] ${a.title} (${a.createdAt.split('T')[0]})`;
  });

  const winSummaries = opts.wins.map((d) => {
    const value = (d.value / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
    return `- ${d.name} | ${value} | Won ${d.wonLostAt?.split('T')[0] ?? 'recently'}`;
  });

  return `User: ${opts.userName}
Date: ${opts.date}
Total open deals: ${opts.openDeals.length}
Total pipeline value: ${(opts.openDeals.reduce((sum, d) => sum + d.value, 0) / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })}

Open Deals (top 20):
${dealSummaries.join('\n') || '(none)'}

Recent Activity (7 days):
${activitySummaries.join('\n') || '(none)'}

Recent Wins (7 days):
${winSummaries.join('\n') || '(none)'}`;
}
