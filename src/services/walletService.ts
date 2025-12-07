import { DynamoDBClient, GetItemCommand, TransactWriteItemsCommand } from '@aws-sdk/client-dynamodb';
import { GetBalanceInput, GetBalanceOutput, TransactInput, TransactOutput } from '../types';
import { dynamoDBClient } from '../config/dynamoDBClient';

export class WalletService {
  private client: DynamoDBClient;
  private usersTableName: string;
  private transactionsTableName: string;

  constructor(
    client: DynamoDBClient = dynamoDBClient,
    usersTableName: string = process.env.DYNAMODB_USERS_TABLE || 'Users',
    transactionsTableName: string = process.env.DYNAMODB_TRANSACTIONS_TABLE || 'Transactions'
  ) {
    this.client = client;
    this.usersTableName = usersTableName;
    this.transactionsTableName = transactionsTableName;
  }

  async getCurrentBalance(input: GetBalanceInput): Promise<GetBalanceOutput> {
    if (!input.userId) {
      throw new Error('userId is required');
    }

    const command = new GetItemCommand({
      TableName: this.usersTableName,
      Key: {
        userId: { S: input.userId },
      },
      ProjectionExpression: 'userId, balance',
    });

    try {
      const result = await this.client.send(command);
      
      if (!result.Item) {
        throw new Error('User not found');
      }

      const balance = result.Item.balance?.N ? Number(result.Item.balance.N) : 0;
      
      return {
        userId: input.userId,
        balance,
      };
    } catch (err: any) {
      // Re-throw specific errors or wrap them
      if (err.message === 'User not found') {
        throw err;
      }
      throw new Error(`Failed to retrieve balance: ${err.message}`);
    }
  }

  async transact(input: TransactInput): Promise<TransactOutput> {
    const { userId, amount, type, operationKey } = input;

    if (!userId || !operationKey || amount === undefined || !type) {
      throw new Error('Missing required fields');
    }
    if (amount <= 0) {
      throw new Error('Amount must be greater than zero');
    }
    if (type !== 'credit' && type !== 'debit') {
      throw new Error('Type must be either credit or debit');
    }
    const formattedAmount = amount.toFixed(5);
    
    const transactItems: any[] = [
      {
        Put: {
          TableName: this.transactionsTableName,
          Item: {
            transactionId: { S: operationKey },
            userId: { S: userId },
            amount: { N: formattedAmount },
            type: { S: type },
            createdAt: { S: new Date().toISOString() }
          },
          ConditionExpression: 'attribute_not_exists(transactionId)'
        }
      }
    ];

    const updateExpression = type === 'credit' 
      ? 'SET balance = if_not_exists(balance, :zero) + :amount'
      : 'SET balance = if_not_exists(balance, :zero) - :amount';
    
    const expressionAttributeValues: any = {
      ':amount': { N: formattedAmount },
      ':zero': { N: '0' }
    };

    const updateItem: any = {
      Update: {
        TableName: this.usersTableName,
        Key: { userId: { S: userId } },
        UpdateExpression: updateExpression,
        ExpressionAttributeValues: expressionAttributeValues
      }
    };

    if (type === 'debit') {
      updateItem.Update.ConditionExpression = 'balance >= :amount';
    }

    transactItems.push(updateItem);

    try {
      await this.client.send(new TransactWriteItemsCommand({
        TransactItems: transactItems
      }));

      const balanceOutput = await this.getCurrentBalance({ userId });
      return {
        userId,
        balance: balanceOutput.balance,
        operationKey
      };

    } catch (err: any) {
      if (err.name === 'TransactionCanceledException') {
        const reasons = err.CancellationReasons;
        if (reasons && reasons[0].Code === 'ConditionalCheckFailed') {
          throw new Error('Transaction already processed');
        }
        if (reasons && reasons[1] && reasons[1].Code === 'ConditionalCheckFailed') {
          throw new Error('Insufficient funds');
        }
      }
      throw new Error(`Transaction failed: ${err.message}`);
    }
  }
}
