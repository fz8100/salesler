import { S3Client, PutBucketLifecycleConfigurationCommand } from '@aws-sdk/client-s3';
import { env } from '../src/lib/env';

const s3 = new S3Client({ region: env.AWS_REGION });

async function main() {
  const bucketName = env.S3_BUCKET;
  if (!bucketName) {
    throw new Error('S3_BUCKET is not set in environment variables');
  }

  const command = new PutBucketLifecycleConfigurationCommand({
    Bucket: bucketName,
    LifecycleConfiguration: {
      Rules: [
        {
          ID: 'DeleteVoiceMemosAfter30Days',
          Filter: {
            Prefix: 'voice-memos/',
          },
          Status: 'Enabled',
          Expiration: {
            Days: 30,
          },
        },
      ],
    },
  });

  try {
    await s3.send(command);
    console.log(`Successfully configured lifecycle policy for bucket: ${bucketName}`);
  } catch (error) {
    console.error(`Failed to configure lifecycle policy:`, error);
    process.exit(1);
  }
}

main();
