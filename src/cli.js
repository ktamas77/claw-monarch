#!/usr/bin/env node
/**
 * Monarch Money CLI
 * READ-ONLY access to financial data
 * 
 * Usage:
 *   monarch-status              # Dashboard view
 *   monarch-status --json       # Full JSON output
 *   monarch-status accounts     # List accounts
 *   monarch-status transactions # Recent transactions
 *   monarch-status budgets      # Budget status
 *   monarch-status cashflow     # Cashflow summary
 *   monarch-status networth     # Net worth breakdown
 *   monarch-status runway       # Financial runway
 *   monarch-status login        # Interactive login
 */

import readline from 'readline';
import { MonarchReadOnly } from './monarch.js';

// ============================================================================
// FORMATTING HELPERS
// ============================================================================

function formatCurrency(amount) {
  return new Intl.NumberFormat('en-US', { 
    style: 'currency', 
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(amount);
}

function formatCurrencyFull(amount) {
  return new Intl.NumberFormat('en-US', { 
    style: 'currency', 
    currency: 'USD'
  }).format(amount);
}

function formatDate(dateStr) {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric'
  });
}

function formatPercent(value) {
  return `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`;
}

// ============================================================================
// INTERACTIVE LOGIN
// ============================================================================

async function interactiveLogin(monarch) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const question = (q) => new Promise(resolve => rl.question(q, resolve));

  console.log('\n🔐 Monarch Money Login\n');
  
  let email, password;
  
  // Check for saved credentials
  const saved = monarch.loadCredentials();
  if (saved) {
    email = saved.email;
    password = saved.password;
    console.log(`Using saved credentials for: ${email}`);
  } else {
    email = await question('Email: ');
    password = await question('Password: ');
    
    const save = await question('Save credentials? (y/n): ');
    if (save.toLowerCase() === 'y') {
      monarch.saveCredentials(email, password);
      console.log('✓ Credentials saved');
    }
  }

  try {
    await monarch.login(email, password);
    console.log('✓ Login successful!');
  } catch (err) {
    if (err.code === 'MFA_REQUIRED') {
      const mfaCode = await question('MFA Code: ');
      await monarch.login(email, password, mfaCode);
      console.log('✓ Login successful!');
    } else {
      throw err;
    }
  }

  rl.close();
}

// ============================================================================
// DISPLAY COMMANDS
// ============================================================================

async function showDashboard(monarch, jsonMode = false) {
  const [accounts, netWorth, cashflow] = await Promise.all([
    monarch.getAccounts(),
    monarch.getNetWorth(),
    monarch.getCashflow(30)
  ]);

  if (jsonMode) {
    console.log(JSON.stringify({ accounts, netWorth, cashflow }, null, 2));
    return;
  }

  console.log('');
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('                    💰 MONARCH MONEY DASHBOARD');
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('');

  // Net Worth Summary
  console.log(`  NET WORTH: ${formatCurrency(netWorth.netWorth)}`);
  console.log(`    Assets:      ${formatCurrency(netWorth.totalAssets)}`);
  console.log(`    Liabilities: ${formatCurrency(netWorth.totalLiabilities)}`);
  console.log('');

  // Cashflow Summary
  console.log(`  LAST 30 DAYS:`);
  console.log(`    Income:   ${formatCurrency(cashflow.income)}`);
  console.log(`    Expenses: ${formatCurrency(cashflow.expenses)}`);
  console.log(`    Net:      ${formatCurrency(cashflow.net)} (${cashflow.savingsRate}% savings rate)`);
  console.log('');

  // Accounts by type
  const grouped = {};
  for (const acct of accounts?.accounts || []) {
    const type = acct.type?.display || 'Other';
    if (!grouped[type]) grouped[type] = [];
    grouped[type].push(acct);
  }

  console.log('───────────────────────────────────────────────────────────────');
  console.log('  ACCOUNTS');
  console.log('───────────────────────────────────────────────────────────────');

  for (const [type, accts] of Object.entries(grouped)) {
    const typeTotal = accts.reduce((sum, a) => sum + (parseFloat(a.currentBalance) || 0), 0);
    console.log(`\n  📁 ${type} (${formatCurrency(typeTotal)})`);
    for (const acct of accts) {
      const balance = formatCurrency(acct.currentBalance || 0);
      const name = (acct.displayName || acct.name).substring(0, 32);
      console.log(`     ${name.padEnd(34)} ${balance.padStart(12)}`);
    }
  }

  console.log('\n═══════════════════════════════════════════════════════════════\n');
}

async function showAccounts(monarch, jsonMode = false) {
  const accounts = await monarch.getAccounts();
  
  if (jsonMode) {
    console.log(JSON.stringify(accounts, null, 2));
    return;
  }

  console.log('\n📊 Accounts\n');
  for (const acct of accounts?.accounts || []) {
    const balance = formatCurrencyFull(acct.currentBalance || 0);
    const name = acct.displayName || acct.name;
    const type = acct.type?.display || 'Unknown';
    const institution = acct.institution?.name || '';
    console.log(`  ${name.padEnd(35)} ${balance.padStart(14)}  ${type} (${institution})`);
  }
  console.log('');
}

async function showTransactions(monarch, jsonMode = false) {
  const txns = await monarch.getTransactions({ limit: 50 });
  
  if (jsonMode) {
    console.log(JSON.stringify(txns, null, 2));
    return;
  }

  console.log('\n💳 Recent Transactions\n');
  for (const txn of txns?.allTransactions?.results || []) {
    const amount = formatCurrencyFull(txn.amount || 0);
    const date = formatDate(txn.date);
    const merchant = (txn.merchant?.name || txn.plaidName || 'Unknown').substring(0, 28);
    const category = (txn.category?.name || '').substring(0, 15);
    console.log(`  ${date.padEnd(8)} ${merchant.padEnd(30)} ${amount.padStart(12)}  ${category}`);
  }
  console.log('');
}

async function showBudgets(monarch, jsonMode = false) {
  const budgets = await monarch.getBudgets();
  
  if (jsonMode) {
    console.log(JSON.stringify(budgets, null, 2));
    return;
  }

  console.log('\n📋 Budgets\n');
  
  const items = budgets?.budgetData?.budget?.items || [];
  for (const item of items) {
    if (!item.budgetAmount) continue; // Skip unbudgeted categories
    
    const name = item.category?.name || 'Unknown';
    const budgeted = item.budgetAmount || 0;
    const spent = Math.abs(item.actualAmount || 0);
    const pct = budgeted > 0 ? Math.round((spent / budgeted) * 100) : 0;
    
    const barLen = 20;
    const filled = Math.min(barLen, Math.round(pct / 5));
    const bar = '█'.repeat(filled) + '░'.repeat(barLen - filled);
    const status = pct > 100 ? '⚠️' : '  ';
    
    console.log(`  ${status}${name.padEnd(22)} ${formatCurrency(spent).padStart(8)} / ${formatCurrency(budgeted).padStart(8)}  [${bar}] ${pct}%`);
  }
  console.log('');
}

async function showNetworth(monarch, jsonMode = false) {
  const netWorth = await monarch.getNetWorth();
  
  if (jsonMode) {
    console.log(JSON.stringify(netWorth, null, 2));
    return;
  }

  const { breakdown } = netWorth;

  console.log('\n💎 Net Worth Breakdown\n');
  console.log('  ASSETS');
  console.log(`    Cash & Banking:     ${formatCurrency(breakdown.assets.cash).padStart(15)}`);
  console.log(`    Investments:        ${formatCurrency(breakdown.assets.investments).padStart(15)}`);
  console.log(`    Property:           ${formatCurrency(breakdown.assets.property).padStart(15)}`);
  console.log(`    Other:              ${formatCurrency(breakdown.assets.other).padStart(15)}`);
  console.log(`    ─────────────────────────────────────`);
  console.log(`    Total Assets:       ${formatCurrency(netWorth.totalAssets).padStart(15)}`);
  console.log('');
  console.log('  LIABILITIES');
  console.log(`    Credit Cards:       ${formatCurrency(breakdown.liabilities.credit).padStart(15)}`);
  console.log(`    Loans/Mortgage:     ${formatCurrency(breakdown.liabilities.loans).padStart(15)}`);
  console.log(`    Other:              ${formatCurrency(breakdown.liabilities.other).padStart(15)}`);
  console.log(`    ─────────────────────────────────────`);
  console.log(`    Total Liabilities:  ${formatCurrency(netWorth.totalLiabilities).padStart(15)}`);
  console.log('');
  console.log(`  ═══════════════════════════════════════`);
  console.log(`  NET WORTH:            ${formatCurrency(netWorth.netWorth).padStart(15)}`);
  console.log(`  ═══════════════════════════════════════\n`);
}

async function showCashflow(monarch, jsonMode = false) {
  const cashflow = await monarch.getCashflow(30);
  
  if (jsonMode) {
    console.log(JSON.stringify(cashflow, null, 2));
    return;
  }

  console.log('\n📈 Cashflow (Last 30 Days)\n');
  console.log(`  Income:      ${formatCurrency(cashflow.income).padStart(12)}`);
  console.log(`  Expenses:    ${formatCurrency(cashflow.expenses).padStart(12)}`);
  console.log(`  ─────────────────────────`);
  console.log(`  Net:         ${formatCurrency(cashflow.net).padStart(12)}`);
  console.log(`  Savings Rate: ${cashflow.savingsRate}%`);
  console.log('');
  
  console.log('  Top Spending Categories:');
  const sortedCats = Object.entries(cashflow.byCategory)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);
  for (const [cat, amt] of sortedCats) {
    console.log(`    ${cat.padEnd(25)} ${formatCurrency(amt).padStart(12)}`);
  }
  console.log('');
}

async function showRunway(monarch, jsonMode = false) {
  const [runway, netWorth] = await Promise.all([
    monarch.getRunway(),
    monarch.getNetWorth()
  ]);
  
  if (jsonMode) {
    console.log(JSON.stringify({ runway, netWorth }, null, 2));
    return;
  }

  console.log('\n🛫 Financial Runway\n');
  console.log(`  Liquid Assets:     ${formatCurrency(runway.liquidAssets).padStart(15)}`);
  console.log(`  Monthly Burn:      ${formatCurrency(runway.monthlyBurn).padStart(15)}`);
  console.log('');
  console.log(`  ═══════════════════════════════════════`);
  console.log(`  RUNWAY:            ${String(runway.runwayMonths + ' months').padStart(15)}`);
  console.log(`                     ${String(runway.runwayYears + ' years').padStart(15)}`);
  console.log(`  ═══════════════════════════════════════\n`);
  
  if (runway.runwayMonths < 6) {
    console.log('  ⚠️  Warning: Less than 6 months runway!\n');
  } else if (runway.runwayMonths < 12) {
    console.log('  🟡 Caution: Less than 12 months runway\n');
  } else {
    console.log('  ✅ Healthy runway\n');
  }
}

// ============================================================================
// MAIN
// ============================================================================

async function main() {
  const args = process.argv.slice(2);
  const command = args.find(a => !a.startsWith('-')) || 'dashboard';
  const jsonMode = args.includes('--json');
  const debugMode = args.includes('--debug');

  const monarch = new MonarchReadOnly();

  try {
    if (command === 'login') {
      await monarch.init();
      await interactiveLogin(monarch);
      return;
    }

    await monarch.init();

    // Check if logged in
    if (!monarch.isLoggedIn()) {
      console.log('❌ Not logged in. Run: monarch-status login');
      console.log(`   (or: node ${process.argv[1]} login)`);
      process.exit(1);
    }

    switch (command) {
      case 'dashboard':
        await showDashboard(monarch, jsonMode);
        break;
      case 'accounts':
        await showAccounts(monarch, jsonMode);
        break;
      case 'transactions':
        await showTransactions(monarch, jsonMode);
        break;
      case 'budgets':
        await showBudgets(monarch, jsonMode);
        break;
      case 'cashflow':
        await showCashflow(monarch, jsonMode);
        break;
      case 'networth':
        await showNetworth(monarch, jsonMode);
        break;
      case 'runway':
        await showRunway(monarch, jsonMode);
        break;
      default:
        console.log(`Unknown command: ${command}`);
        console.log('Commands: dashboard, accounts, transactions, budgets, cashflow, networth, runway, login');
        process.exit(1);
    }
  } catch (err) {
    if (err.message?.includes('401') || err.message?.includes('auth') || err.message?.includes('token')) {
      console.log('❌ Session expired. Run: monarch-status login');
    } else {
      console.error('Error:', err.message);
      if (debugMode) {
        console.error(err);
      }
    }
    process.exit(1);
  }
}

main();
