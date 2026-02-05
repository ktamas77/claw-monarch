# claw-monarch

**OpenClaw Utility for Monarch Money** — Read-only financial data access for AI assistants.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## Overview

A strictly **read-only** Node.js integration for [Monarch Money](https://www.monarchmoney.com/), designed for use with [OpenClaw](https://github.com/openclaw/openclaw) AI assistants.

This tool allows your AI assistant to:
- View account balances and net worth
- Analyze spending patterns and cashflow
- Track budgets
- Calculate financial runway

**⚠️ Security First:** All mutation methods (create, update, delete) are intentionally excluded. Your AI can see your finances but cannot modify anything.

## Installation

```bash
git clone https://github.com/ktamas77/claw-monarch.git
cd claw-monarch
npm install
```

## Quick Start

### 1. Login to Monarch Money

```bash
node src/cli.js login
```

You'll be prompted for:
- Email
- Password  
- MFA code (if enabled)

Session tokens are saved locally and last for months.

### 2. View Your Finances

```bash
# Dashboard overview
node src/cli.js

# Specific views
node src/cli.js accounts      # All linked accounts
node src/cli.js networth      # Net worth breakdown
node src/cli.js transactions  # Recent transactions
node src/cli.js budgets       # Budget status
node src/cli.js cashflow      # 30-day cashflow analysis
node src/cli.js runway        # Financial runway calculation

# JSON output (for scripting/AI consumption)
node src/cli.js --json
node src/cli.js networth --json
```

## Programmatic Usage

```javascript
import { MonarchReadOnly } from './src/index.js';

const monarch = new MonarchReadOnly();
await monarch.init();

// Get financial data
const accounts = await monarch.getAccounts();
const netWorth = await monarch.getNetWorth();
const cashflow = await monarch.getCashflow(30);  // last 30 days
const runway = await monarch.getRunway();        // months of runway
```

## Available Methods

### Direct API Methods
| Method | Description |
|--------|-------------|
| `getAccounts()` | All linked financial accounts |
| `getAccountHistory(id)` | Balance history for an account |
| `getAccountHoldings(id)` | Securities in investment accounts |
| `getBudgets(start?, end?)` | Budget data with actuals |
| `getTransactions(options)` | Transaction list with filters |
| `getTransactionCategories()` | Category list |
| `getInstitutions()` | Linked financial institutions |

### Computed Methods
| Method | Description |
|--------|-------------|
| `getNetWorth()` | Net worth with asset/liability breakdown |
| `getCashflow(days)` | Income/expense analysis with categories |
| `getMonthlyBurn()` | Average monthly spend (90-day window) |
| `getRunway(liquidOnly?)` | Financial runway in months/years |

## Configuration

### Environment Variables (optional)

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

```env
# Optional - can also use interactive login
MONARCH_EMAIL=your@email.com
MONARCH_PASSWORD=your-password

# Or use a pre-authenticated token
MONARCH_TOKEN=your-token-here
```

### Credential Storage

By default, credentials are stored in:
- `~/.clawdbot/credentials/monarch.json` - Email/password (if saved)
- `~/.clawdbot/credentials/monarch-session.json` - Session token

All credential files are created with `600` permissions (owner read/write only).

## Security Notes

- **Read-only by design** — No write operations are exposed
- **Local credentials** — Nothing is sent to third parties
- **Session persistence** — Tokens last months, reducing auth frequency
- **MFA supported** — Works with two-factor authentication

## Integration with OpenClaw

Add to your OpenClaw workspace scripts:

```bash
# Symlink to your scripts folder
ln -s /path/to/claw-monarch/src/cli.js ~/clawd/scripts/monarch-status.js
```

Your AI assistant can then run:
```bash
node ~/clawd/scripts/monarch-status.js --json
```

## Credits

Built on top of [monarch-money-api](https://github.com/pbassham/monarch-money-api) (JavaScript) which is based on [monarchmoney](https://github.com/hammem/monarchmoney) (Python).

## License

MIT License - See [LICENSE](LICENSE) for details.

---

**Disclaimer:** This is an unofficial tool. Not affiliated with or endorsed by Monarch Money, Inc.
