import { PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { EmailRecord } from './email.types';

export const emailRepository = {
  async create(email: EmailRecord): Promise<void> {
    // Reverse timestamp for newest-first ordering
    const reverseTs = (9999999999999 - new Date(email.receivedAt).getTime())
      .toString()
      .padStart(13, '0');

    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${email.workspaceId}`,
          SK: `EMAIL#${reverseTs}#${email.emailId}`,
          // GSI for thread queries
          GSI8PK: `THREAD#${email.workspaceId}#${email.threadId}`,
          GSI8SK: email.receivedAt,
          // GSI for message-id dedup
          GSI9PK: `MSGID#${email.workspaceId}`,
          GSI9SK: email.messageId,
          ...email,
        },
        ConditionExpression: 'attribute_not_exists(PK)',
      }),
    );
  },

  async markRead(
    workspaceId: string,
    sk: string,
    isRead: boolean,
  ): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: sk },
        UpdateExpression: 'SET isRead = :r',
        ExpressionAttributeValues: { ':r': isRead },
      }),
    );
  },

  async linkToDeal(
    workspaceId: string,
    sk: string,
    dealId: string | null,
    dealName?: string,
  ): Promise<void> {
    if (dealId) {
      const expr = dealName
        ? 'SET dealId = :d, dealName = :dn'
        : 'SET dealId = :d';
      const values: Record<string, unknown> = { ':d': dealId };
      if (dealName) values[':dn'] = dealName;
      await ddb.send(
        new UpdateCommand({
          TableName: TABLE,
          Key: { PK: `WS#${workspaceId}`, SK: sk },
          UpdateExpression: expr,
          ExpressionAttributeValues: values,
        }),
      );
    } else {
      await ddb.send(
        new UpdateCommand({
          TableName: TABLE,
          Key: { PK: `WS#${workspaceId}`, SK: sk },
          UpdateExpression: 'REMOVE dealId, dealName',
        }),
      );
    }
  },

  async archive(workspaceId: string, sk: string): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: sk },
        UpdateExpression: 'SET archivedAt = :now',
        ExpressionAttributeValues: { ':now': new Date().toISOString() },
      }),
    );
  },

  async snooze(workspaceId: string, sk: string, until: string): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: sk },
        UpdateExpression: 'SET snoozedUntil = :until',
        ExpressionAttributeValues: { ':until': until },
      }),
    );
  },

  async updateClassification(
    workspaceId: string,
    sk: string,
    classification: {
      isSalesEmail: boolean;
      classificationConfidence: number;
      classificationCategory: string;
    },
  ): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: sk },
        UpdateExpression:
          'SET isSalesEmail = :isSalesEmail, classificationConfidence = :conf, classificationCategory = :cat',
        ExpressionAttributeValues: {
          ':isSalesEmail': classification.isSalesEmail,
          ':conf': classification.classificationConfidence,
          ':cat': classification.classificationCategory,
        },
      }),
    );
  },
};
