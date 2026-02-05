/**
 * Monarch Money Read-Only API Wrapper
 * 
 * STRICTLY READ-ONLY - No mutations allowed
 * All write/update/delete methods are intentionally excluded
 */

import fs from 'fs';
import path from 'path';

const SESSION_PATH = path.join(process.env.HOME, '.clawdbot/credentials/monarch-session.json');
const CREDS_PATH = path.join(process.env.HOME, '.clawdbot/credentials/monarch.json');

let monarchApi;

export class MonarchReadOnly {
  constructor() {
    this.token = null;
    this.initialized = false;
  }

  async init() {
    if (this.initialized) return;
    
    monarchApi = await import('monarch-money-api');
    
    // Load saved session/token
    if (fs.existsSync(SESSION_PATH)) {
      try {
        const session = JSON.parse(fs.readFileSync(SESSION_PATH, 'utf-8'));
        if (session.token) {
          process.env.MONARCH_TOKEN = session.token;
          this.token = session.token;
        }
      } catch (err) {
        // Invalid session file, will need to re-login
      }
    }
    
    this.initialized = true;
  }

  isLoggedIn() {
    return !!this.token || !!process.env.MONARCH_TOKEN;
  }

  getCredentialsPath() {
    return CREDS_PATH;
  }

  getSessionPath() {
    return SESSION_PATH;
  }

  async login(email, password, mfaCode = null) {
    await this.init();
    
    try {
      if (mfaCode) {
        const result = await monarchApi.multiFactorAuthenticate(email, password, mfaCode);
        this.token = result?.token || process.env.MONARCH_TOKEN;
      } else {
        const result = await monarchApi.login(email, password, false, false);
        this.token = result?.token || process.env.MONARCH_TOKEN;
      }
      
      // Save token for future use
      if (this.token) {
        fs.mkdirSync(path.dirname(SESSION_PATH), { recursive: true });
        fs.writeFileSync(SESSION_PATH, JSON.stringify({ 
          token: this.token,
          savedAt: new Date().toISOString() 
        }, null, 2));
        fs.chmodSync(SESSION_PATH, 0o600);
      }
      
      return true;
    } catch (err) {
      if (err.message?.includes('MFA') || err.message?.includes('2FA') || err.message?.includes('multi')) {
        const error = new Error('MFA_REQUIRED');
        error.code = 'MFA_REQUIRED';
        throw error;
      }
      throw err;
    }
  }

  saveCredentials(email, password) {
    fs.mkdirSync(path.dirname(CREDS_PATH), { recursive: true });
    fs.writeFileSync(CREDS_PATH, JSON.stringify({ email, password }, null, 2));
    fs.chmodSync(CREDS_PATH, 0o600);
  }

  loadCredentials() {
    if (fs.existsSync(CREDS_PATH)) {
      return JSON.parse(fs.readFileSync(CREDS_PATH, 'utf-8'));
    }
    return null;
  }

  // ========================================================================
  // READ-ONLY METHODS ONLY
  // ========================================================================

  async getAccounts() {
    await this.init();
    return monarchApi.getAccounts();
  }

  async getAccountHistory(accountId) {
    await this.init();
    return monarchApi.getAccountHistory(accountId);
  }

  async getAccountHoldings(accountId) {
    await this.init();
    return monarchApi.getAccountHoldings(accountId);
  }

  async getBudgets(startDate = null, endDate = null) {
    await this.init();
    return monarchApi.getBudgets(startDate, endDate);
  }

  async getTransactions(options = {}) {
    await this.init();
    const defaults = { limit: 100, offset: 0 };
    return monarchApi.getTransactions({ ...defaults, ...options });
  }

  async getTransactionsSummary() {
    await this.init();
    return monarchApi.getTransactionsSummary();
  }

  async getTransactionCategories() {
    await this.init();
    return monarchApi.getTransactionCategories();
  }

  async getTransactionDetails(transactionId) {
    await this.init();
    return monarchApi.getTransactionDetails(transactionId);
  }

  async getInstitutions() {
    await this.init();
    return monarchApi.getInstitutions();
  }

  async getSubscriptionDetails() {
    await this.init();
    return monarchApi.getSubscriptionDetails();
  }

  async getRecentAccountBalances(startDate = null) {
    await this.init();
    return monarchApi.getRecentAccountBalances(startDate);
  }

  async getAggregateSnapshots(startDate = null, endDate = null, accountType = null) {
    await this.init();
    return monarchApi.getAggregateSnapshots(startDate, endDate, accountType);
  }

  // ========================================================================
  // COMPUTED / HELPER METHODS
  // ========================================================================

  async getNetWorth() {
    const accounts = await this.getAccounts();
    
    let totalAssets = 0;
    let totalLiabilities = 0;
    const breakdown = {
      assets: { cash: 0, investments: 0, property: 0, other: 0 },
      liabilities: { credit: 0, loans: 0, other: 0 }
    };

    for (const acct of accounts?.accounts || []) {
      const balance = parseFloat(acct.currentBalance) || 0;
      const type = (acct.type?.name || '').toLowerCase();

      if (acct.isAsset) {
        totalAssets += balance;
        if (type.includes('checking') || type.includes('saving') || type.includes('cash')) {
          breakdown.assets.cash += balance;
        } else if (type.includes('investment') || type.includes('brokerage') || type.includes('retirement') || type.includes('crypto')) {
          breakdown.assets.investments += balance;
        } else if (type.includes('property') || type.includes('real')) {
          breakdown.assets.property += balance;
        } else {
          breakdown.assets.other += balance;
        }
      } else {
        totalLiabilities += balance;
        if (type.includes('credit')) {
          breakdown.liabilities.credit += balance;
        } else if (type.includes('loan') || type.includes('mortgage')) {
          breakdown.liabilities.loans += balance;
        } else {
          breakdown.liabilities.other += balance;
        }
      }
    }

    return {
      totalAssets,
      totalLiabilities,
      netWorth: totalAssets - totalLiabilities,
      breakdown,
      accountCount: accounts?.accounts?.length || 0
    };
  }

  async getCashflow(days = 30) {
    const endDate = new Date().toISOString().split('T')[0];
    const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    const txns = await this.getTransactions({ startDate, endDate, limit: 1000 });

    let income = 0;
    let expenses = 0;
    const byCategory = {};
    const byMerchant = {};

    for (const txn of txns?.allTransactions?.results || []) {
      const amount = parseFloat(txn.amount) || 0;
      const category = txn.category?.name || 'Uncategorized';
      const merchant = txn.merchant?.name || txn.plaidName || 'Unknown';

      if (amount > 0) {
        income += amount;
      } else {
        expenses += Math.abs(amount);
        byCategory[category] = (byCategory[category] || 0) + Math.abs(amount);
        byMerchant[merchant] = (byMerchant[merchant] || 0) + Math.abs(amount);
      }
    }

    return {
      period: { startDate, endDate, days },
      income,
      expenses,
      net: income - expenses,
      savingsRate: income > 0 ? ((income - expenses) / income * 100).toFixed(1) : 0,
      byCategory,
      byMerchant,
      transactionCount: txns?.allTransactions?.results?.length || 0
    };
  }

  async getMonthlyBurn() {
    // Get 3 months of data for more accurate average
    const cashflow = await this.getCashflow(90);
    return {
      monthlyExpenses: cashflow.expenses / 3,
      monthlyIncome: cashflow.income / 3,
      monthlyNet: cashflow.net / 3
    };
  }

  async getRunway(liquidOnly = true) {
    const [netWorth, burn] = await Promise.all([
      this.getNetWorth(),
      this.getMonthlyBurn()
    ]);

    const liquidAssets = liquidOnly 
      ? netWorth.breakdown.assets.cash + netWorth.breakdown.assets.investments
      : netWorth.totalAssets;

    const monthlyBurn = Math.abs(burn.monthlyExpenses);
    const runwayMonths = monthlyBurn > 0 ? liquidAssets / monthlyBurn : Infinity;

    return {
      liquidAssets,
      monthlyBurn,
      runwayMonths: Math.round(runwayMonths * 10) / 10,
      runwayYears: Math.round(runwayMonths / 12 * 10) / 10
    };
  }
}

export default MonarchReadOnly;
