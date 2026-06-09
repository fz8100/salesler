import { PutCommand, GetCommand, UpdateCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { BriefRecord, AttentionDismissRecord, ReminderRecord } from './dashboard.types';

export const dashboardRepository = {
  // ─── Briefs ───

  async getBrief(workspaceId: string, userId: string, date: string): Promise<BriefRecord | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `BRIEF#${userId}#${date}` },
      }),
    );
    return (result.Item as BriefRecord) ?? null;
  },

  async putBrief(brief: BriefRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${brief.workspaceId}`,
          SK: `BRIEF#${brief.userId}#${brief.date}`,
          ...brief,
        },
      }),
    );
  },

  async incrementRegenerateCount(workspaceId: string, userId: string, date: string): Promise<number> {
    const result = await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `BRIEF#${userId}#${date}` },
        UpdateExpression: 'SET regenerateCount = regenerateCount + :one',
        ExpressionAttributeValues: { ':one': 1 },
        ReturnValues: 'ALL_NEW',
      }),
    );
    return Number(result.Attributes?.regenerateCount ?? 0);
  },

  // ─── Attention Dismiss/Snooze ───

  async getDismiss(workspaceId: string, userId: string, dealId: string): Promise<AttentionDismissRecord | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `ATTN_DISMISS#${userId}#${dealId}` },
      }),
    );
    return (result.Item as AttentionDismissRecord) ?? null;
  },

  async putDismiss(record: AttentionDismissRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${record.workspaceId}`,
          SK: `ATTN_DISMISS#${record.userId}#${record.dealId}`,
          ...record,
        },
      }),
    );
  },

  async listDismissals(workspaceId: string, userId: string): Promise<AttentionDismissRecord[]> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': `ATTN_DISMISS#${userId}#`,
        },
      }),
    );
    return (result.Items ?? []) as AttentionDismissRecord[];
  },

  // ─── Reminders ───

  async createReminder(reminder: ReminderRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${reminder.workspaceId}`,
          SK: `REMINDER#${reminder.reminderId}`,
          ...reminder,
        },
      }),
    );
  },

  async getReminder(workspaceId: string, reminderId: string): Promise<ReminderRecord | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `REMINDER#${reminderId}` },
      }),
    );
    return (result.Item as ReminderRecord) ?? null;
  },

  async listReminders(
    workspaceId: string,
    opts: { status?: string } = {},
  ): Promise<ReminderRecord[]> {
    const filterParts: string[] = [];
    const values: Record<string, unknown> = {
      ':pk': `WS#${workspaceId}`,
      ':prefix': 'REMINDER#',
    };
    const names: Record<string, string> = {};

    if (opts.status) {
      filterParts.push('#status = :status');
      names['#status'] = 'status';
      values[':status'] = opts.status;
    }

    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ...(filterParts.length > 0 ? { FilterExpression: filterParts.join(' AND ') } : {}),
        ExpressionAttributeValues: values,
        ...(Object.keys(names).length > 0 ? { ExpressionAttributeNames: names } : {}),
      }),
    );
    return (result.Items ?? []) as ReminderRecord[];
  },

  async listRemindersByUser(workspaceId: string, userId: string): Promise<ReminderRecord[]> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        FilterExpression: 'userId = :userId AND (#status = :active OR #status = :snoozed)',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': 'REMINDER#',
          ':userId': userId,
          ':active': 'active',
          ':snoozed': 'snoozed',
        },
        ExpressionAttributeNames: {
          '#status': 'status',
        },
      }),
    );
    return (result.Items ?? []) as ReminderRecord[];
  },

  async updateReminder(
    workspaceId: string,
    reminderId: string,
    fields: Partial<Pick<ReminderRecord, 'status' | 'snoozeUntil' | 'snoozeCount' | 'updatedAt' | 'expiresAt'>>,
  ): Promise<void> {
    const entries = Object.entries(fields).filter(([, v]) => v !== undefined);
    if (entries.length === 0) return;

    const names: Record<string, string> = {};
    const values: Record<string, unknown> = {};
    const setParts: string[] = [];
    const removeParts: string[] = [];

    for (const [key, value] of entries) {
      const alias = `#${key}`;
      names[alias] = key;
      if (value === null) {
        removeParts.push(alias);
      } else {
        const valAlias = `:${key}`;
        values[valAlias] = value;
        setParts.push(`${alias} = ${valAlias}`);
      }
    }

    let updateExpr = '';
    if (setParts.length > 0) updateExpr += `SET ${setParts.join(', ')}`;
    if (removeParts.length > 0) updateExpr += ` REMOVE ${removeParts.join(', ')}`;

    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `REMINDER#${reminderId}` },
        UpdateExpression: updateExpr.trim(),
        ExpressionAttributeNames: names,
        ...(Object.keys(values).length > 0 ? { ExpressionAttributeValues: values } : {}),
      }),
    );
  },

  async findActiveReminderByDealAndType(
    workspaceId: string,
    dealId: string,
    type: string,
  ): Promise<ReminderRecord | null> {
    // With deterministic keys, we can do a direct GetItem instead of a scan
    const deterministic = await this.getReminder(workspaceId, `${dealId}#${type}`);
    if (deterministic && (deterministic.status === 'active' || deterministic.status === 'snoozed')) {
      return deterministic;
    }

    // Fallback: scan for legacy random-ID reminders
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        FilterExpression: 'dealId = :dealId AND #type = :type AND (#status = :active OR #status = :snoozed)',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': 'REMINDER#',
          ':dealId': dealId,
          ':type': type,
          ':active': 'active',
          ':snoozed': 'snoozed',
        },
        ExpressionAttributeNames: {
          '#type': 'type',
          '#status': 'status',
        },
      }),
    );
    return (result.Items?.[0] as ReminderRecord) ?? null;
  },
};
