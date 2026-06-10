import { PutCommand, GetCommand, QueryCommand, DeleteCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { ProposalTemplateRecord } from './proposal.types';

export const proposalTemplateRepository = {
  async create(template: ProposalTemplateRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${template.workspaceId}`,
          SK: `PTPL#${template.templateId}`,
          ...template,
        },
      }),
    );
  },

  async getById(workspaceId: string, templateId: string): Promise<ProposalTemplateRecord | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `PTPL#${templateId}` },
      }),
    );
    return (result.Item as ProposalTemplateRecord) ?? null;
  },

  async list(workspaceId: string): Promise<ProposalTemplateRecord[]> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': 'PTPL#',
        },
      }),
    );
    return (result.Items ?? []) as ProposalTemplateRecord[];
  },

  async delete(workspaceId: string, templateId: string): Promise<void> {
    await ddb.send(
      new DeleteCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `PTPL#${templateId}` },
      }),
    );
  },

  async incrementUsageCount(workspaceId: string, templateId: string): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `PTPL#${templateId}` },
        UpdateExpression: 'ADD usageCount :one',
        ExpressionAttributeValues: { ':one': 1 },
      }),
    );
  },
};
