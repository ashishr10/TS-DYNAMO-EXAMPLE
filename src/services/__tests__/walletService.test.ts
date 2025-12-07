import { WalletService } from '../walletService';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';

describe('WalletService', () => {
  let mockSend: jest.Mock;
  let mockClient: DynamoDBClient;
  let walletService: WalletService;

  beforeEach(() => {
    mockSend = jest.fn();
    mockClient = { send: mockSend } as unknown as DynamoDBClient;
    walletService = new WalletService(mockClient);
  });
describe('Balance check', () => {
  it('should throw error if userId is missing', async () => {
    await expect(walletService.getCurrentBalance({ userId: '' })).rejects.toThrow('userId is required');
  });

  it('should throw error if user not found', async () => {
    mockSend.mockResolvedValueOnce({ Item: undefined });
    await expect(walletService.getCurrentBalance({ userId: '1' })).rejects.toThrow('User not found');
  });

  it('should return balance if user found', async () => {
    mockSend.mockResolvedValueOnce({ Item: { userId: { S: '1' }, balance: { N: '100' } } });
    const result = await walletService.getCurrentBalance({ userId: '1' });
    expect(result).toEqual({ userId: '1', balance: 100 });
  });

  it('should handle DynamoDB errors', async () => {
    mockSend.mockRejectedValueOnce(new Error('DynamoDB error'));
    await expect(walletService.getCurrentBalance({ userId: '1' })).rejects.toThrow('Failed to retrieve balance: DynamoDB error');
  });
});

  describe('transact', () => {
    it('should throw error if required fields are missing', async () => {
      await expect(walletService.transact({
        operationKey: '',
        userId: '1',
        amount: 10,
        type: 'credit'
      })).rejects.toThrow('Missing required fields');
    });

    it('should throw error if amount is zero or negative', async () => {
      await expect(walletService.transact({
        operationKey: '1',
        userId: '1',
        amount: 0,
        type: 'credit'
      })).rejects.toThrow('Amount must be greater than zero');
    });

    it('should throw error if type is invalid', async () => {
      await expect(walletService.transact({
        operationKey: '1',
        userId: '1',
        amount: 10,
        type: 'invalid' as any
      })).rejects.toThrow('Type must be either credit or debit');
    });

    it('should successfully process a credit transaction', async () => {
      // Mock TransactWriteItems success
      mockSend.mockResolvedValueOnce({});
      // Mock getCurrentBalance success (new user, balance starts at 0 + 10)
      mockSend.mockResolvedValueOnce({ Item: { userId: { S: '1' }, balance: { N: '10.00000' } } });

      const result = await walletService.transact({
        operationKey: '1',
        userId: '1',
        amount: 10,
        type: 'credit'
      });

      expect(result).toEqual({
        userId: '1',
        balance: 10,
        operationKey: '1'
      });
      
      // Verify TransactWriteItems call structure
      const transactCall = mockSend.mock.calls[0][0];
      expect(transactCall.input.TransactItems).toHaveLength(2);
      expect(transactCall.input.TransactItems[0].Put.TableName).toBe('Transactions');
      expect(transactCall.input.TransactItems[1].Update.TableName).toBe('Users');
    });

    it('should successfully process a debit transaction with sufficient funds', async () => {
      // Mock TransactWriteItems success
      mockSend.mockResolvedValueOnce({});
      // Mock getCurrentBalance success (existing user with 100, debit 10 = 90)
      mockSend.mockResolvedValueOnce({ Item: { userId: { S: '1' }, balance: { N: '90.00000' } } });

      const result = await walletService.transact({
        operationKey: '2',
        userId: '1',
        amount: 10,
        type: 'debit'
      });

      expect(result).toEqual({
        userId: '1',
        balance: 90,
        operationKey: '2'
      });
    });

    it('should handle idempotent transaction failure', async () => {
      const error: any = new Error('TransactionCanceledException');
      error.name = 'TransactionCanceledException';
      error.CancellationReasons = [{ Code: 'ConditionalCheckFailed' }, { Code: 'None' }];
      
      mockSend.mockRejectedValueOnce(error);

      await expect(walletService.transact({
        operationKey: '1',
        userId: '1',
        amount: 10,
        type: 'credit'
      })).rejects.toThrow('Transaction already processed');
    });

    it('should handle insufficient funds failure', async () => {
      const error: any = new Error('TransactionCanceledException');
      error.name = 'TransactionCanceledException';
      error.CancellationReasons = [{ Code: 'None' }, { Code: 'ConditionalCheckFailed' }];
      
      mockSend.mockRejectedValueOnce(error);

      await expect(walletService.transact({
        operationKey: '1',
        userId: '1',
        amount: 10,
        type: 'debit'
      })).rejects.toThrow('Insufficient funds');
    });

    it('should handle generic transaction errors', async () => {
      mockSend.mockRejectedValueOnce(new Error('DynamoDB throttling'));

      await expect(walletService.transact({
        operationKey: '1',
        userId: '1',
        amount: 10,
        type: 'credit'
      })).rejects.toThrow('Transaction failed: DynamoDB throttling');
    });
  });
});
