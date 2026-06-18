import { PutCommand, GetCommand, UpdateCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE, stripDdbFields } from '@/lib/ddb';
import type { SubscriptionRecord, WebhookEventRecord, InvoiceRecord } from './billing.types';

const THIRTY_DAYS_SEC = 30 * 24 * 3600;

export const billingRepository = {
  // ─── Subscription ──────────────────────────────────

  async getSubscription(workspaceId: string): Promise<SubscriptionRecord | null> {
    /* eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- DDB response is inherently untyped */
    const { Item } = await ddb.send(
      new GetCommand({ TableName: TABLE, Key: { PK: `WS#${workspaceId}`, SK: 'SUBSCRIPTION' } }),
    );
    return Item ? (stripDdbFields(Item) as SubscriptionRecord) : null;
  },

  async putSubscription(sub: SubscriptionRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${sub.workspaceId}`,
          SK: 'SUBSCRIPTION',
          GSI3PK: `DODO_CUSTOMER#${sub.dodoCustomerId}`,
          GSI3SK: `WS#${sub.workspaceId}`,
          GSI4PK: `DODO_SUBSCRIPTION#${sub.dodoSubscriptionId}`,
          GSI4SK: `WS#${sub.workspaceId}`,
          ...sub,
        },
      }),
    );
  },

  async updateSubscription(
    workspaceId: string,
    fields: Partial<Omit<SubscriptionRecord, 'workspaceId'>>,
  ): Promise<void> {
    const names: Record<string, string> = {};
    const values: Record<string, unknown> = {};
    const setParts: string[] = [];

    for (const [key, val] of Object.entries(fields)) {
      if (val === undefined) continue;
      const alias = `#${key}`;
      const valAlias = `:${key}`;
      names[alias] = key;
      values[valAlias] = val;
      setParts.push(`${alias} = ${valAlias}`);
    }

    if (setParts.length === 0) return;

    names['#updatedAt'] = 'updatedAt';
    values[':updatedAt'] = new Date().toISOString();
    setParts.push('#updatedAt = :updatedAt');

    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: 'SUBSCRIPTION' },
        UpdateExpression: `SET ${setParts.join(', ')}`,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
      }),
    );
  },

  /** Look up workspace by Dodo customer ID (webhook flow) */
  async findByDodoCustomerId(dodoCustomerId: string): Promise<SubscriptionRecord | null> {
    /* eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- DDB response is inherently untyped */
    const { Items } = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        IndexName: 'GSI3',
        KeyConditionExpression: 'GSI3PK = :pk',
        ExpressionAttributeValues: { ':pk': `DODO_CUSTOMER#${dodoCustomerId}` },
        Limit: 1,
      }),
    );
    return Items?.[0] ? (stripDdbFields(Items[0]) as SubscriptionRecord) : null;
  },

  /** Look up workspace by Dodo subscription ID (webhook flow) */
  async findByDodoSubscriptionId(dodoSubId: string): Promise<SubscriptionRecord | null> {
    /* eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- DDB response is inherently untyped */
    const { Items } = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        IndexName: 'GSI4',
        KeyConditionExpression: 'GSI4PK = :pk',
        ExpressionAttributeValues: { ':pk': `DODO_SUBSCRIPTION#${dodoSubId}` },
        Limit: 1,
      }),
    );
    return Items?.[0] ? (stripDdbFields(Items[0]) as SubscriptionRecord) : null;
  },

  // ─── Webhook Idempotency ──────────────────────────

  async getWebhookEvent(eventId: string): Promise<WebhookEventRecord | null> {
    /* eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- DDB response is inherently untyped */
    const { Item } = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `WEBHOOK_EVENT#${eventId}`, SK: 'METADATA' },
      }),
    );
    return Item ? (stripDdbFields(Item) as WebhookEventRecord) : null;
  },

  async putWebhookEvent(event: WebhookEventRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WEBHOOK_EVENT#${event.eventId}`,
          SK: 'METADATA',
          ...event,
        },
      }),
    );
  },

  async markWebhookProcessed(eventId: string): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WEBHOOK_EVENT#${eventId}`, SK: 'METADATA' },
        UpdateExpression: 'SET processed = :t, processedAt = :now',
        ExpressionAttributeValues: {
          ':t': true,
          ':now': new Date().toISOString(),
        },
      }),
    );
  },

  /** Create a new idempotency-checked webhook event record. Returns false if already exists. */
  async claimWebhookEvent(eventId: string, eventType: string): Promise<boolean> {
    try {
      await ddb.send(
        new PutCommand({
          TableName: TABLE,
          Item: {
            PK: `WEBHOOK_EVENT#${eventId}`,
            SK: 'METADATA',
            eventId,
            eventType,
            processed: false,
            expiresAt: Math.floor(Date.now() / 1000) + THIRTY_DAYS_SEC,
          },
          ConditionExpression: 'attribute_not_exists(PK)',
        }),
      );
      return true;
    } catch (err) {
      if ((err as { name?: string }).name === 'ConditionalCheckFailedException') return false;
      throw err;
    }
  },

  // ─── Invoices ─────────────────────────────────────

  async putInvoice(invoice: InvoiceRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${invoice.workspaceId}`,
          SK: `INVOICE#${invoice.invoiceId}`,
          GSI10PK: `WS#${invoice.workspaceId}`,
          GSI10SK: `INVOICE_DATE#${invoice.date}`,
          ...invoice,
        },
      }),
    );
  },

  async listInvoices(
    workspaceId: string,
    limit: number,
    cursor?: string,
  ): Promise<{ invoices: InvoiceRecord[]; nextCursor: string | null }> {
    /* eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- DDB response is inherently untyped */
    const { Items, LastEvaluatedKey } = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        IndexName: 'GSI10',
        KeyConditionExpression: 'GSI10PK = :pk',
        ExpressionAttributeValues: { ':pk': `WS#${workspaceId}` },
        ScanIndexForward: false,
        Limit: limit,
        ...(cursor ? { ExclusiveStartKey: JSON.parse(Buffer.from(cursor, 'base64url').toString()) } : {}),
      }),
    );

    /* eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- Items comes from untyped DDB response */
    const invoices = (Items ?? []).map((item) => stripDdbFields(item) as InvoiceRecord);
    const nextCursor = LastEvaluatedKey
      ? Buffer.from(JSON.stringify(LastEvaluatedKey)).toString('base64url')
      : null;

    return { invoices, nextCursor };
  },
};
