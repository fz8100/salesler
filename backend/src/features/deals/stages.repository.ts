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

  async ensureDefaults(workspaceId: string): Promise<PipelineStagesRecord> {
    const existing = await this.get(workspaceId);
    if (existing.stages.length > 0) return existing;

    await this.save(workspaceId, DEFAULT_STAGES);
    return {
      workspaceId,
      stages: DEFAULT_STAGES,
      updatedAt: new Date().toISOString(),
    };
  },
};
