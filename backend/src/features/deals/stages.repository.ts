import { PutCommand, GetCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { PipelineStage, PipelineStagesRecord } from './deal.types';
import { DEFAULT_STAGES } from './deal.types';

export const stagesRepository = {
  async get(workspaceId: string): Promise<PipelineStagesRecord> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: 'SETTING#pipeline_stages' },
      }),
    );

    if (result.Item) {
      return result.Item as PipelineStagesRecord;
    }

    // Return defaults if not yet saved
    return {
      workspaceId,
      stages: DEFAULT_STAGES,
      updatedAt: new Date().toISOString(),
    };
  },

  async save(workspaceId: string, stages: PipelineStage[]): Promise<void> {
    const now = new Date().toISOString();
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${workspaceId}`,
          SK: 'SETTING#pipeline_stages',
          workspaceId,
          stages,
          updatedAt: now,
        },
      }),
    );
  },

  // L-14: Use conditional write to prevent duplicate stage creation from concurrent requests.
  async ensureDefaults(workspaceId: string): Promise<PipelineStagesRecord> {
    const existing = await this.get(workspaceId);
    if (existing.stages.length > 0) return existing;

    const now = new Date().toISOString();
    try {
      await ddb.send(
        new PutCommand({
          TableName: TABLE,
          Item: {
            PK: `WS#${workspaceId}`,
            SK: 'SETTING#pipeline_stages',
            workspaceId,
            stages: DEFAULT_STAGES,
            updatedAt: now,
          },
          ConditionExpression: 'attribute_not_exists(PK)',
        }),
      );
    } catch (err) {
      // If another concurrent request already created the record, just return it
      if ((err as { name?: string }).name === 'ConditionalCheckFailedException') {
        return this.get(workspaceId);
      }
      throw err;
    }

    return {
      workspaceId,
      stages: DEFAULT_STAGES,
      updatedAt: now,
    };
  },
};
