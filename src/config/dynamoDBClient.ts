import { DynamoDBClient } from '@aws-sdk/client-dynamodb';

const REGION = process.env.AWS_REGION || 'us-east-1';

export const dynamoDBClient = new DynamoDBClient({ region: REGION });
