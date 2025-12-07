export interface GetBalanceInput {
  userId: string;
}

export interface GetBalanceOutput {
  userId: string;
  balance: number;
}

export type TransactionType = 'credit' | 'debit';

export interface TransactInput {
  operationKey: string;
  userId: string;
  amount: number;
  type: TransactionType;
}

export interface TransactOutput {
  userId: string;
  balance: number;
  operationKey: string;
}
