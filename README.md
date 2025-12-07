# TS-DynamoDB Wallet Service

A production-grade TypeScript service for managing user wallet balances using AWS DynamoDB. This service provides atomic, idempotent transaction processing with proper error handling and race condition prevention.

## Features

- **Balance Retrieval**: Get current user balance from DynamoDB
- **Transaction Processing**: Handle credits and debits with full idempotency
- **Atomic Operations**: All transactions are processed atomically across two tables
- **Balance Safety**: Prevents negative balances and ensures data consistency
- **Race Condition Prevention**: Uses DynamoDB TransactWriteItems for serializable isolation
- **Comprehensive Testing**: Full test coverage with Jest
- **TypeScript**: Fully typed for better developer experience

## Architecture

The service uses a two-table design for optimal performance and maintainability:

- **Users Table**: Stores user profiles and current balances
- **Transactions Table**: Immutable audit trail of all transactions

## Prerequisites

- Node.js (v16 or higher)
- AWS Account with DynamoDB access
- TypeScript (v4.5 or higher)

## Installation

1. Clone the repository:
```bash
git clone https://github.com/your-username/TS-DYNAMO-EXAMPLE.git
cd TS-DYNAMO-EXAMPLE
```

2. Install dependencies:
```bash
npm install
```

3. Configure AWS credentials:
```bash
aws configure
```

## Configuration

Set the following environment variables:

```bash
export AWS_REGION=us-east-1
export DYNAMODB_USERS_TABLE=Users
export DYNAMODB_TRANSACTIONS_TABLE=Transactions
```

## Usage

### Basic Usage

```typescript
import { WalletService } from './src';

const walletService = new WalletService();

// Get user balance
const balance = await walletService.getCurrentBalance({ userId: 'user123' });
console.log(`Balance: ${balance.balance}`);

// Process a credit transaction
const result = await walletService.transact({
  operationKey: 'tx-123-456',
  userId: 'user123',
  amount: 50.00,
  type: 'credit'
});
console.log(`New balance: ${result.balance}`);
```

### API Reference

#### `getCurrentBalance(input: GetBalanceInput): Promise<GetBalanceOutput>`

Retrieves the current balance for a user.

**Parameters:**
- `input.userId` (string): The user ID

**Returns:**
- `userId` (string): The user ID
- `balance` (number): Current balance

**Throws:**
- `Error('userId is required')` if userId is missing
- `Error('User not found')` if user doesn't exist

#### `transact(input: TransactInput): Promise<TransactOutput>`

Processes a credit or debit transaction atomically.

**Parameters:**
- `input.operationKey` (string): Unique idempotency key
- `input.userId` (string): The user ID
- `input.amount` (number): Transaction amount (> 0)
- `input.type` ('credit' | 'debit'): Transaction type

**Returns:**
- `userId` (string): The user ID
- `balance` (number): Updated balance
- `operationKey` (string): The operation key

**Throws:**
- `Error('Missing required fields')` if required fields are missing
- `Error('Amount must be greater than zero')` if amount ≤ 0
- `Error('Type must be either credit or debit')` if type is invalid
- `Error('Transaction already processed')` if operationKey already exists
- `Error('Insufficient funds')` if debit exceeds balance

## Testing

Run the test suite:

```bash
npm test
```

Run tests with coverage:

```bash
npm run test:coverage
```

## DynamoDB Table Schema

### Users Table
- **Primary Key**: `userId` (String)
- **Attributes**:
  - `balance` (Number): Current balance with 5 decimal precision

### Transactions Table
- **Primary Key**: `transactionId` (String, uses operationKey)
- **Attributes**:
  - `userId` (String): Associated user
  - `amount` (Number): Transaction amount with 5 decimal precision
  - `type` (String): 'credit' or 'debit'
  - `createdAt` (String): ISO timestamp

## Error Handling

The service provides specific error messages for different failure scenarios:
- **Validation Errors**: Clear messages for invalid inputs
- **Business Logic Errors**: Insufficient funds, duplicate transactions
- **Infrastructure Errors**: Wrapped DynamoDB errors with context

## Security Considerations

- All operations are idempotent to prevent double-charging
- Balance updates are atomic and prevent negative balances
- No sensitive data is stored in memory
- AWS IAM policies should restrict DynamoDB access appropriately





