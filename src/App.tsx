import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Account,
  Budget,
  BudgetAlert,
  Category,
  CurrencyCode,
  ExchangeRates,
  FinancialGoal,
  GeoLocation,
  ToastNotification,
  Transaction,
} from './types/finance';
import {
  CURRENCIES,
  DEFAULT_RATES,
  convertCurrency,
  fetchExchangeRates,
  formatCurrency,
} from './services/currencyService';
import {
  INITIAL_ACCOUNTS,
  INITIAL_BUDGETS,
  INITIAL_CATEGORIES,
  INITIAL_GOALS,
  INITIAL_TRANSACTIONS,
} from './data/mockData';
import { CashFlowChart } from './components/charts/CashFlowChart';
import { CategoryDonutChart } from './components/charts/CategoryDonutChart';
import { CurrencyAllocationChart } from './components/charts/CurrencyAllocationChart';
import { SpendingTrendChart } from './components/charts/SpendingTrendChart';
import { ExpenseMap } from './components/maps/ExpenseMap';
import { TransactionModal } from './components/modals/TransactionModal';
import { AccountModal } from './components/modals/AccountModal';
import { CurrencyConverterModal } from './components/modals/CurrencyConverterModal';
import { GoalModal } from './components/modals/GoalModal';
import { BudgetModal } from './components/modals/BudgetModal';
import { CloudBackupModal } from './components/modals/CloudBackupModal';
import { BudgetAlertsSection } from './components/budgets/BudgetAlertsSection';
import { AlertToastStack } from './components/budgets/AlertToastStack';
import { FinGlobalBackupPayload } from './services/backupService';
import {
  escapeCsvCell,
  isAccountArray,
  isBudgetArray,
  isGoalArray,
  isTransactionArray,
  isValidCurrency,
  isValidRates,
  safeReadStorage,
  safeWriteStorage,
} from './utils/security';
import {
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
  Plus,
  Compass,
  BarChart3,
  ListFilter,
  TrendingUp,
  Target,
  Download,
  Trash2,
  MapPin,
  Calendar,
  Search,
  ArrowRightLeft,
  ChevronRight,
  Bell,
  BellRing,
  AlertTriangle,
  ShieldAlert,
  Eye,
  EyeOff,
  Cloud,
  Sun,
  Moon,
  X,
} from 'lucide-react';

const normalizeSearchText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const ACCOUNT_TYPE_LABELS: Record<Account['type'], string> = {
  checking: 'Conta Corrente',
  investment: 'Investimentos',
  credit: 'Cartão de Crédito',
  digital: 'Conta Digital',
  cash: 'Dinheiro Espécie',
  crypto: 'Criptoativos',
};

export default function App() {
  // Quota defense state as mandated by Google Maps Platform skill
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  // Theme state: 'dark' (default) | 'light' (High-Contrast Light)
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('finglobal_theme');
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('finglobal_theme', theme);
    } catch {
      // Ignore storage access errors
    }
  }, [theme]);

  // Privacy mode to mask financial amounts on screen
  const [privacyMode, setPrivacyMode] = useState(false);

  // Primary base currency for consolidated balances & reporting
  const [baseCurrency, setBaseCurrency] = useState<CurrencyCode>(() => {
    try {
      const saved = localStorage.getItem('finglobal_base_currency');
      return isValidCurrency(saved) ? saved : 'BRL';
    } catch {
      return 'BRL';
    }
  });

  // Rates state
  const [rates, setRates] = useState<ExchangeRates>(() =>
    safeReadStorage('finglobal_rates', DEFAULT_RATES, isValidRates)
  );

  // Real exchange rates: refresh from the free API when the app opens.
  // fetchExchangeRates never throws; it falls back to cache or static rates.
  useEffect(() => {
    let cancelled = false;
    fetchExchangeRates()
      .then((fresh) => {
        if (!cancelled) setRates(fresh);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // Navigation tab
  const [activeTab, setActiveTab] = useState<
    'dashboard' | 'transactions' | 'map' | 'analytics' | 'accounts' | 'budgets' | 'goals'
  >('dashboard');

  // Core financial state with validated localStorage persistence
  const [transactions, setTransactions] = useState<Transaction[]>(() =>
    safeReadStorage('finglobal_transactions', INITIAL_TRANSACTIONS, isTransactionArray)
  );

  const [accounts, setAccounts] = useState<Account[]>(() =>
    safeReadStorage('finglobal_accounts', INITIAL_ACCOUNTS, isAccountArray)
  );

  const [categories] = useState<Category[]>(INITIAL_CATEGORIES);

  const [budgets, setBudgets] = useState<Budget[]>(() =>
    safeReadStorage('finglobal_budgets', INITIAL_BUDGETS, isBudgetArray)
  );

  const [goals, setGoals] = useState<FinancialGoal[]>(() =>
    safeReadStorage('finglobal_goals', INITIAL_GOALS, isGoalArray)
  );

  // Modals & notifications state
  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [isConverterOpen, setIsConverterOpen] = useState(false);
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  const [isAlertsDropdownOpen, setIsAlertsDropdownOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  const [selectedLocationForTx, setSelectedLocationForTx] = useState<GeoLocation | null>(null);

  // Global header search state
  const [globalSearch, setGlobalSearch] = useState('');
  const [isSearchDropdownOpen, setIsSearchDropdownOpen] = useState(false);
  const desktopSearchRef = useRef<HTMLDivElement | null>(null);
  const mobileSearchRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Filters for Transactions tab
  const [txSearch, setTxSearch] = useState('');
  const [txTypeFilter, setTxTypeFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [txCurrencyFilter, setTxCurrencyFilter] = useState<string>('all');
  const [txCategoryFilter, setTxCategoryFilter] = useState<string>('all');

  // Keyboard shortcuts (Ctrl/Cmd+K to focus global search, Escape to close) & outside click
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsAlertsDropdownOpen(false);
        searchInputRef.current?.focus();
        setIsSearchDropdownOpen(true);
      } else if (e.key === 'Escape') {
        setIsSearchDropdownOpen(false);
        setIsAlertsDropdownOpen(false);
      }
    };

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inDesktop = desktopSearchRef.current?.contains(target);
      const inMobile = mobileSearchRef.current?.contains(target);
      if (!inDesktop && !inMobile) {
        setIsSearchDropdownOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Persist state updates safely
  useEffect(() => {
    try {
      localStorage.setItem('finglobal_base_currency', baseCurrency);
    } catch {
      // Ignore storage access errors
    }
  }, [baseCurrency]);

  useEffect(() => {
    safeWriteStorage('finglobal_transactions', transactions);
  }, [transactions]);

  useEffect(() => {
    safeWriteStorage('finglobal_accounts', accounts);
  }, [accounts]);

  useEffect(() => {
    safeWriteStorage('finglobal_budgets', budgets);
  }, [budgets]);

  useEffect(() => {
    safeWriteStorage('finglobal_goals', goals);
  }, [goals]);

  useEffect(() => {
    safeWriteStorage('finglobal_rates', rates);
  }, [rates]);

  // Maps API Key strictly from Vite environment variables
  const mapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || '';

  const maskIfPrivate = (formatted: string) => (privacyMode ? '••••••' : formatted);

  // Consolidated Net Worth Calculation
  const totalNetWorth = useMemo(() => {
    return accounts.reduce((acc, account) => {
      const inBase = convertCurrency(account.balance, account.currency, baseCurrency, rates);
      return acc + inBase;
    }, 0);
  }, [accounts, baseCurrency, rates]);

  // Current Month Income & Expenses (November 2026)
  const currentMonth = '2026-11';
  const monthTransactions = useMemo(() => {
    return transactions.filter((t) => t.date.startsWith(currentMonth));
  }, [transactions, currentMonth]);

  const monthIncome = useMemo(() => {
    return monthTransactions
      .filter((t) => t.type === 'income')
      .reduce((acc, t) => acc + convertCurrency(t.amount, t.currency, baseCurrency, rates), 0);
  }, [monthTransactions, baseCurrency, rates]);

  const monthExpenses = useMemo(() => {
    return monthTransactions
      .filter((t) => t.type === 'expense')
      .reduce((acc, t) => acc + convertCurrency(t.amount, t.currency, baseCurrency, rates), 0);
  }, [monthTransactions, baseCurrency, rates]);

  const savingsRate = monthIncome > 0 ? ((monthIncome - monthExpenses) / monthIncome) * 100 : 0;

  // Simultaneous global search filtering across Transactions, Accounts, Goals, and Budgets
  const normalizedGlobalQuery = useMemo(() => normalizeSearchText(globalSearch), [globalSearch]);
  const hasGlobalSearch = normalizedGlobalQuery.length > 0;

  const globalFilteredTransactions = useMemo(() => {
    if (!hasGlobalSearch) return transactions;
    return transactions.filter((tx) => {
      const cat = categories.find((c) => c.id === tx.category);
      const acc = accounts.find((a) => a.id === tx.accountId);
      const currencyInfo = CURRENCIES[tx.currency];
      const typeLabel = tx.type === 'income' ? 'receita entrada ganho' : 'despesa gasto saida';
      const searchable = [
        tx.title,
        tx.notes || '',
        tx.currency,
        currencyInfo?.name || '',
        tx.date,
        cat?.name || '',
        acc?.name || '',
        acc?.institution || '',
        tx.location?.name || '',
        tx.location?.city || '',
        tx.location?.country || '',
        tx.location?.address || '',
        typeLabel,
      ].join(' ');
      return normalizeSearchText(searchable).includes(normalizedGlobalQuery);
    });
  }, [transactions, categories, accounts, hasGlobalSearch, normalizedGlobalQuery]);

  const globalFilteredAccounts = useMemo(() => {
    if (!hasGlobalSearch) return accounts;
    return accounts.filter((acc) => {
      const currencyInfo = CURRENCIES[acc.currency];
      const searchable = [
        acc.name,
        acc.institution,
        acc.currency,
        currencyInfo?.name || '',
        acc.type,
        ACCOUNT_TYPE_LABELS[acc.type] || '',
      ].join(' ');
      return normalizeSearchText(searchable).includes(normalizedGlobalQuery);
    });
  }, [accounts, hasGlobalSearch, normalizedGlobalQuery]);

  const globalFilteredGoals = useMemo(() => {
    if (!hasGlobalSearch) return goals;
    return goals.filter((goal) => {
      const currencyInfo = CURRENCIES[goal.currency];
      const searchable = [
        goal.title,
        goal.currency,
        currencyInfo?.name || '',
        goal.deadline,
      ].join(' ');
      return normalizeSearchText(searchable).includes(normalizedGlobalQuery);
    });
  }, [goals, hasGlobalSearch, normalizedGlobalQuery]);

  const globalFilteredBudgets = useMemo(() => {
    if (!hasGlobalSearch) return budgets;
    return budgets.filter((b) => {
      const cat = categories.find((c) => c.id === b.categoryId);
      const currencyInfo = CURRENCIES[b.currency];
      const searchable = [
        cat?.name || b.categoryId,
        b.currency,
        currencyInfo?.name || '',
        b.month,
      ].join(' ');
      return normalizeSearchText(searchable).includes(normalizedGlobalQuery);
    });
  }, [budgets, categories, hasGlobalSearch, normalizedGlobalQuery]);

  const globalFilteredCurrencies = useMemo(() => {
    const allCodes = Object.keys(CURRENCIES) as CurrencyCode[];
    if (!hasGlobalSearch) return allCodes;
    return allCodes.filter((code) => {
      const searchable = `${code} ${CURRENCIES[code].name}`;
      return normalizeSearchText(searchable).includes(normalizedGlobalQuery);
    });
  }, [hasGlobalSearch, normalizedGlobalQuery]);

  const totalGlobalMatches =
    globalFilteredTransactions.length +
    globalFilteredAccounts.length +
    globalFilteredGoals.length;

  // Monthly Cash Flow Chart series (Last 5 months data, responsive to global search)
  const cashFlowHistory = useMemo(() => {
    const months = [
      { key: '2026-07', label: 'Jul' },
      { key: '2026-08', label: 'Ago' },
      { key: '2026-09', label: 'Set' },
      { key: '2026-10', label: 'Out' },
      { key: '2026-11', label: 'Nov' },
    ];

    return months.map((m) => {
      const txs = globalFilteredTransactions.filter((t) => t.date.startsWith(m.key));
      const inc = txs
        .filter((t) => t.type === 'income')
        .reduce((sum, t) => sum + convertCurrency(t.amount, t.currency, 'BRL', rates), 0);
      const exp = txs
        .filter((t) => t.type === 'expense')
        .reduce((sum, t) => sum + convertCurrency(t.amount, t.currency, 'BRL', rates), 0);

      // Baseline fallback for demo months only when no global search filter is active
      const defaultInc = hasGlobalSearch || m.key === '2026-11' ? inc : inc || 17800;
      const defaultExp = hasGlobalSearch || m.key === '2026-11' ? exp : exp || 12400;

      return {
        month: m.key,
        monthLabel: m.label,
        income: defaultInc,
        expense: defaultExp,
      };
    });
  }, [globalFilteredTransactions, hasGlobalSearch, rates]);

  // Active Budget Alerts computation for current month
  const budgetAlerts: BudgetAlert[] = useMemo(() => {
    const monthBudgets = budgets.filter((b) => b.month === currentMonth);
    const list: BudgetAlert[] = [];

    monthBudgets.forEach((b) => {
      const cat = categories.find((c) => c.id === b.categoryId);
      const limitInBase = convertCurrency(b.amount, b.currency, baseCurrency, rates);
      if (limitInBase <= 0) return;

      const spentInBase = transactions
        .filter((t) => t.type === 'expense' && t.category === b.categoryId && t.date.startsWith(b.month))
        .reduce((sum, t) => sum + convertCurrency(t.amount, t.currency, baseCurrency, rates), 0);

      const percentage = (spentInBase / limitInBase) * 100;

      if (percentage > 100) {
        list.push({
          id: `alert-${b.id}`,
          budgetId: b.id,
          categoryId: b.categoryId,
          categoryName: cat?.name || b.categoryId,
          categoryColor: cat?.color || '#ef4444',
          spentInBase,
          limitInBase,
          percentage,
          excessInBase: spentInBase - limitInBase,
          severity: 'exceeded',
          month: b.month,
        });
      } else if (percentage >= b.alertThreshold) {
        list.push({
          id: `alert-${b.id}`,
          budgetId: b.id,
          categoryId: b.categoryId,
          categoryName: cat?.name || b.categoryId,
          categoryColor: cat?.color || '#f59e0b',
          spentInBase,
          limitInBase,
          percentage,
          excessInBase: 0,
          severity: 'warning',
          month: b.month,
        });
      }
    });

    return list.sort((a, b) => b.percentage - a.percentage);
  }, [budgets, transactions, categories, baseCurrency, rates, currentMonth]);

  const globalFilteredAlerts = useMemo(() => {
    if (!hasGlobalSearch) return budgetAlerts;
    return budgetAlerts.filter((a) =>
      normalizeSearchText(`${a.categoryName} ${a.month}`).includes(normalizedGlobalQuery)
    );
  }, [budgetAlerts, hasGlobalSearch, normalizedGlobalQuery]);

  const pushToast = (toast: Omit<ToastNotification, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 7000);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Handler to add a new transaction and update corresponding account balance
  const handleSaveTransaction = (newTxData: Omit<Transaction, 'id'>) => {
    const newTx: Transaction = {
      ...newTxData,
      id: `tx-${Date.now()}`,
    };

    const updatedTransactions = [newTx, ...transactions];
    setTransactions(updatedTransactions);

    // Update account balance
    setAccounts((prev) =>
      prev.map((acc) => {
        if (acc.id === newTx.accountId) {
          let change = newTx.amount;
          if (newTx.currency !== acc.currency) {
            change = convertCurrency(newTx.amount, newTx.currency, acc.currency, rates);
          }
          const updatedBalance =
            newTx.type === 'income' ? acc.balance + change : acc.balance - change;
          return { ...acc, balance: updatedBalance };
        }
        return acc;
      })
    );

    // Trigger Budget Alert Notification if expense pushes category over threshold or limit
    if (newTx.type === 'expense') {
      const txMonth = newTx.date.slice(0, 7);
      const matchingBudget = budgets.find(
        (b) => b.categoryId === newTx.category && b.month === txMonth
      );
      if (matchingBudget) {
        const cat = categories.find((c) => c.id === newTx.category);
        const catName = cat?.name || 'Categoria';
        const limitInBase = convertCurrency(matchingBudget.amount, matchingBudget.currency, baseCurrency, rates);
        const newSpentInBase = updatedTransactions
          .filter((t) => t.type === 'expense' && t.category === newTx.category && t.date.startsWith(txMonth))
          .reduce((sum, t) => sum + convertCurrency(t.amount, t.currency, baseCurrency, rates), 0);

        const pct = limitInBase > 0 ? (newSpentInBase / limitInBase) * 100 : 0;

        if (pct > 100) {
          pushToast({
            title: `Orçamento Ultrapassado: ${catName}`,
            message: `Você atingiu ${pct.toFixed(0)}% do limite mensal (${formatCurrency(newSpentInBase, baseCurrency)} de ${formatCurrency(limitInBase, baseCurrency)}).`,
            severity: 'exceeded',
            categoryId: newTx.category,
          });
        } else if (pct >= matchingBudget.alertThreshold) {
          pushToast({
            title: `Alerta de Orçamento: ${catName}`,
            message: `Categoria atingiu ${pct.toFixed(0)}% do teto mensal definido (${formatCurrency(limitInBase, baseCurrency)}).`,
            severity: 'warning',
            categoryId: newTx.category,
          });
        }
      }
    }
  };

  const handleDeleteTransaction = (id: string) => {
    setTransactions((prev) => prev.filter((t) => t.id !== id));
  };

  const handleSaveAccount = (newAccountData: Omit<Account, 'id'>) => {
    const newAccount: Account = {
      ...newAccountData,
      id: `acc-${Date.now()}`,
    };
    setAccounts((prev) => [...prev, newAccount]);
  };

  const handleSaveBudget = (budgetData: Omit<Budget, 'id'>, existingId?: string) => {
    if (existingId) {
      setBudgets((prev) =>
        prev.map((b) => (b.id === existingId ? { ...budgetData, id: existingId } : b))
      );
    } else {
      const existingForCatMonth = budgets.find(
        (b) => b.categoryId === budgetData.categoryId && b.month === budgetData.month
      );
      if (existingForCatMonth) {
        setBudgets((prev) =>
          prev.map((b) =>
            b.id === existingForCatMonth.id ? { ...budgetData, id: existingForCatMonth.id } : b
          )
        );
      } else {
        setBudgets((prev) => [...prev, { ...budgetData, id: `b-${Date.now()}` }]);
      }
    }

    // Immediate evaluation toast if newly saved budget is already exceeded
    const cat = categories.find((c) => c.id === budgetData.categoryId);
    const limitInBase = convertCurrency(budgetData.amount, budgetData.currency, baseCurrency, rates);
    const spentInBase = transactions
      .filter((t) => t.type === 'expense' && t.category === budgetData.categoryId && t.date.startsWith(budgetData.month))
      .reduce((sum, t) => sum + convertCurrency(t.amount, t.currency, baseCurrency, rates), 0);

    const pct = limitInBase > 0 ? (spentInBase / limitInBase) * 100 : 0;
    if (pct > 100) {
      pushToast({
        title: `Limite já excedido: ${cat?.name || 'Categoria'}`,
        message: `O gasto atual (${formatCurrency(spentInBase, baseCurrency)}) já supera o teto definido (${formatCurrency(limitInBase, baseCurrency)}).`,
        severity: 'exceeded',
        categoryId: budgetData.categoryId,
      });
    }
  };

  const handleDeleteBudget = (id: string) => {
    setBudgets((prev) => prev.filter((b) => b.id !== id));
  };

  const handleSaveGoal = (newGoalData: Omit<FinancialGoal, 'id'>) => {
    const newGoal: FinancialGoal = {
      ...newGoalData,
      id: `g-${Date.now()}`,
    };
    setGoals((prev) => [...prev, newGoal]);
  };

  const handleOpenMapAddTransaction = (location: GeoLocation) => {
    setSelectedLocationForTx(location);
    setIsTxModalOpen(true);
  };

  const handleRestoreBackup = (payload: FinGlobalBackupPayload) => {
    setBaseCurrency(payload.baseCurrency);
    setRates(payload.rates);
    setAccounts(payload.accounts);
    setTransactions(payload.transactions);
    setBudgets(payload.budgets);
    setGoals(payload.goals);
    pushToast({
      title: 'Backup Restaurado com Sucesso',
      message: `${payload.accounts.length} contas, ${payload.transactions.length} transações, ${payload.budgets.length} orçamentos e ${payload.goals.length} metas foram restaurados.`,
      severity: 'info',
    });
  };

  // Filtered transactions for the Extrato tab (combines global header search + local filters)
  const filteredTransactions = useMemo(() => {
    return globalFilteredTransactions.filter((tx) => {
      if (txTypeFilter !== 'all' && tx.type !== txTypeFilter) return false;
      if (txCurrencyFilter !== 'all' && tx.currency !== txCurrencyFilter) return false;
      if (txCategoryFilter !== 'all' && tx.category !== txCategoryFilter) return false;
      if (txSearch.trim()) {
        const query = normalizeSearchText(txSearch);
        const searchable = [
          tx.title,
          tx.notes || '',
          tx.location?.name || '',
          tx.location?.city || '',
          tx.currency,
        ].join(' ');
        if (!normalizeSearchText(searchable).includes(query)) return false;
      }
      return true;
    });
  }, [globalFilteredTransactions, txTypeFilter, txCurrencyFilter, txCategoryFilter, txSearch]);

  const handleClearGlobalSearch = () => {
    setGlobalSearch('');
    setIsSearchDropdownOpen(false);
  };

  const handleSelectSearchTarget = (
    targetTab: 'transactions' | 'accounts' | 'goals'
  ) => {
    setActiveTab(targetTab);
    setIsSearchDropdownOpen(false);
  };

  const renderGlobalSearchDropdown = () => {
    if (!isSearchDropdownOpen || !hasGlobalSearch) return null;

    return (
      <div
        role="listbox"
        aria-label="Resultados da busca global"
        className="absolute left-0 right-0 mt-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl shadow-2xl z-50 overflow-hidden animate-fadeIn"
      >
        <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 flex items-center justify-between gap-2 text-[11px]">
          <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
            {totalGlobalMatches} resultado{totalGlobalMatches === 1 ? '' : 's'} para &ldquo;{globalSearch.trim()}&rdquo;
          </span>
          <button
            type="button"
            onClick={handleClearGlobalSearch}
            className="text-indigo-700 dark:text-indigo-400 hover:underline font-bold shrink-0"
          >
            Limpar
          </button>
        </div>

        {totalGlobalMatches === 0 ? (
          <div className="p-6 text-center space-y-1.5">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Nenhum item encontrado em transações, contas ou metas.
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Tente buscar por título, moeda (BRL, USD, EUR), instituição, categoria ou cidade.
            </p>
          </div>
        ) : (
          <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800/80">
            {/* Transações Section */}
            {globalFilteredTransactions.length > 0 && (
              <div className="p-2">
                <div className="px-2 py-1 flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                    <ListFilter className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                    Transações ({globalFilteredTransactions.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSelectSearchTarget('transactions')}
                    className="text-[10px] font-bold text-indigo-700 dark:text-indigo-400 hover:underline"
                  >
                    Ver no Extrato →
                  </button>
                </div>
                <div className="space-y-0.5 mt-1">
                  {globalFilteredTransactions.slice(0, 4).map((tx) => {
                    const cat = categories.find((c) => c.id === tx.category);
                    const isIncome = tx.type === 'income';
                    return (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => handleSelectSearchTarget('transactions')}
                        className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-xs shrink-0 text-white"
                            style={{ backgroundColor: isIncome ? '#059669' : cat?.color || '#2563eb' }}
                          >
                            {CURRENCIES[tx.currency]?.flag || '💵'}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-950 dark:text-slate-100 truncate">
                              {tx.title}
                            </div>
                            <div className="text-[10px] text-slate-600 dark:text-slate-400 truncate">
                              {cat?.name || 'Geral'} • {tx.date}
                              {tx.location?.city ? ` • ${tx.location.city}` : ''}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`text-xs font-bold font-mono tabular-nums shrink-0 ${
                            isIncome
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-950 dark:text-slate-100'
                          }`}
                        >
                          {isIncome ? '+' : '-'}
                          {maskIfPrivate(formatCurrency(tx.amount, tx.currency))}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Contas Section */}
            {globalFilteredAccounts.length > 0 && (
              <div className="p-2">
                <div className="px-2 py-1 flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                    <Wallet className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                    Contas ({globalFilteredAccounts.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSelectSearchTarget('accounts')}
                    className="text-[10px] font-bold text-indigo-700 dark:text-indigo-400 hover:underline"
                  >
                    Ver Contas →
                  </button>
                </div>
                <div className="space-y-0.5 mt-1">
                  {globalFilteredAccounts.slice(0, 4).map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => handleSelectSearchTarget('accounts')}
                      className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: acc.color }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-950 dark:text-slate-100 truncate">
                            {acc.name}
                          </div>
                          <div className="text-[10px] text-slate-600 dark:text-slate-400 truncate">
                            {acc.institution} • {CURRENCIES[acc.currency]?.flag} {acc.currency}
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-bold font-mono tabular-nums text-slate-950 dark:text-slate-100 shrink-0">
                        {maskIfPrivate(formatCurrency(acc.balance, acc.currency))}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Metas Section */}
            {globalFilteredGoals.length > 0 && (
              <div className="p-2">
                <div className="px-2 py-1 flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                    <Target className="w-3 h-3 text-pink-700 dark:text-pink-400" />
                    Metas ({globalFilteredGoals.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSelectSearchTarget('goals')}
                    className="text-[10px] font-bold text-indigo-700 dark:text-indigo-400 hover:underline"
                  >
                    Ver Metas →
                  </button>
                </div>
                <div className="space-y-0.5 mt-1">
                  {globalFilteredGoals.slice(0, 4).map((goal) => {
                    const pct = Math.min((goal.currentAmount / goal.targetAmount) * 100, 100);
                    return (
                      <button
                        key={goal.id}
                        type="button"
                        onClick={() => handleSelectSearchTarget('goals')}
                        className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-xs shrink-0 text-white"
                            style={{ backgroundColor: goal.color }}
                          >
                            {CURRENCIES[goal.currency]?.flag || '🎯'}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-950 dark:text-slate-100 truncate">
                              {goal.title}
                            </div>
                            <div className="text-[10px] text-slate-600 dark:text-slate-400 truncate">
                              {pct.toFixed(0)}% concluído • Prazo {goal.deadline}
                            </div>
                          </div>
                        </div>
                        <span className="text-xs font-bold font-mono tabular-nums text-slate-950 dark:text-slate-100 shrink-0">
                          {maskIfPrivate(formatCurrency(goal.currentAmount, goal.currency))}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="px-3.5 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 text-[10px] text-slate-600 dark:text-slate-400 flex items-center justify-between">
          <span>A aba ativa está sendo filtrada em tempo real.</span>
          <span className="font-mono">ESC para fechar</span>
        </div>
      </div>
    );
  };

  const handleExportCSV = () => {
    const headers = ['Data', 'Título', 'Tipo', 'Valor', 'Moeda', 'Equivalente Base', 'Categoria', 'Local'];
    const rows = filteredTransactions.map((tx) => [
      escapeCsvCell(tx.date),
      escapeCsvCell(tx.title),
      escapeCsvCell(tx.type),
      escapeCsvCell(tx.amount.toFixed(2)),
      escapeCsvCell(tx.currency),
      escapeCsvCell(convertCurrency(tx.amount, tx.currency, baseCurrency, rates).toFixed(2)),
      escapeCsvCell(categories.find((c) => c.id === tx.category)?.name || tx.category),
      escapeCsvCell(tx.location ? tx.location.name : ''),
    ]);

    const csvBody = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', objectUrl);
    link.setAttribute('download', `finglobal_extrato_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-950 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200">
      {/* Quota Defense Banner (Mandatory GMP SKILL Case A) */}
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-300 text-amber-950 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Main Top Header */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-950/85 backdrop-blur-xl border-b border-slate-300 dark:border-slate-800/80 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Logo & App title */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-600 via-indigo-600 to-blue-600 flex items-center justify-center shadow-md shadow-indigo-600/20 shrink-0">
              <Compass className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-950 dark:text-white whitespace-nowrap">
                  FinGlobal
                </h1>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20 whitespace-nowrap hidden 2xl:inline">
                  Multi-Moedas & Maps
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 hidden 2xl:block truncate">
                Gestão Financeira & Mapeamento Geográfico
              </p>
            </div>
          </div>

          {/* Global Search Bar (Desktop) */}
          <div
            ref={desktopSearchRef}
            className="hidden md:block relative flex-1 min-w-[200px] max-w-md"
          >
            <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={globalSearch}
              onFocus={() => {
                setIsAlertsDropdownOpen(false);
                if (globalSearch.trim()) setIsSearchDropdownOpen(true);
              }}
              onChange={(e) => {
                setGlobalSearch(e.target.value);
                setIsSearchDropdownOpen(true);
              }}
              placeholder="Buscar transações, contas ou metas..."
              aria-label="Busca global de transações, contas e metas"
              className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl pl-9 pr-16 py-2 text-xs text-slate-950 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white dark:focus:bg-slate-950 transition-all shadow-sm"
            />
            {globalSearch ? (
              <button
                type="button"
                onClick={handleClearGlobalSearch}
                title="Limpar busca global"
                aria-label="Limpar busca global"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd className="hidden lg:inline-flex items-center gap-0.5 absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[10px] font-mono font-semibold text-slate-600 dark:text-slate-400 pointer-events-none">
                Ctrl K
              </kbd>
            )}
            {renderGlobalSearchDropdown()}
          </div>

          {/* Right Header Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Base Currency Selector */}
            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-2 sm:px-2.5 py-1.5 shadow-sm">
              <span className="text-xs text-slate-700 dark:text-slate-400 font-medium hidden xl:inline">Moeda Base:</span>
              <span className="text-sm">{CURRENCIES[baseCurrency]?.flag}</span>
              <select
                value={baseCurrency}
                onChange={(e) => setBaseCurrency(e.target.value as CurrencyCode)}
                className="bg-transparent text-xs font-bold text-slate-950 dark:text-slate-200 focus:outline-none cursor-pointer"
                title="Alterar moeda principal de consolidação"
              >
                {Object.keys(CURRENCIES).map((code) => (
                  <option key={code} value={code} className="bg-white text-slate-950 dark:bg-slate-900 dark:text-slate-100">
                    {code} ({CURRENCIES[code as CurrencyCode].symbol})
                  </option>
                ))}
              </select>
            </div>

            {/* Theme Selector (Dark / High-Contrast Light) */}
            <div
              role="group"
              aria-label="Seletor de tema"
              className="flex items-center p-0.5 rounded-xl bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 shadow-sm"
            >
              <button
                type="button"
                onClick={() => setTheme('light')}
                aria-pressed={theme === 'light'}
                title="Tema Claro de Alto Contraste"
                className={`px-2 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-all whitespace-nowrap ${
                  theme === 'light'
                    ? 'bg-white text-slate-950 shadow-sm ring-1 ring-slate-300'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <Sun className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span className="hidden xl:inline">Claro</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                aria-pressed={theme === 'dark'}
                title="Tema Escuro"
                className={`px-2 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-all whitespace-nowrap ${
                  theme === 'dark'
                    ? 'bg-slate-800 text-white shadow-sm ring-1 ring-slate-700'
                    : 'text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <Moon className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" />
                <span className="hidden xl:inline">Escuro</span>
              </button>
            </div>

            {/* Privacy Mode Toggle (Mask Sensitive Balances) */}
            <button
              onClick={() => setPrivacyMode((prev) => !prev)}
              className={`p-2 rounded-xl border transition-all shadow-sm ${
                privacyMode
                  ? 'bg-emerald-100 border-emerald-400 text-emerald-900 dark:bg-emerald-500/15 dark:border-emerald-500/40 dark:text-emerald-300'
                  : 'bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-800 text-slate-800 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white'
              }`}
              title={privacyMode ? 'Mostrar valores financeiros' : 'Ocultar valores financeiros (Modo Privacidade)'}
              aria-label={privacyMode ? 'Mostrar valores financeiros' : 'Ocultar valores financeiros'}
            >
              {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>

            {/* Budget Alerts Notification Bell */}
            <div className="relative">
              <button
                onClick={() => setIsAlertsDropdownOpen((prev) => !prev)}
                className={`relative p-2 rounded-xl border transition-all shadow-sm ${
                  budgetAlerts.some((a) => a.severity === 'exceeded')
                    ? 'bg-rose-100 border-rose-400 text-rose-900 hover:bg-rose-200 dark:bg-rose-500/10 dark:border-rose-500/40 dark:text-rose-300 dark:hover:bg-rose-500/20'
                    : budgetAlerts.length > 0
                    ? 'bg-amber-100 border-amber-400 text-amber-900 hover:bg-amber-200 dark:bg-amber-500/10 dark:border-amber-500/40 dark:text-amber-300 dark:hover:bg-amber-500/20'
                    : 'bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-800 text-slate-800 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white'
                }`}
                title="Alertas Orçamentários"
                aria-label="Alertas Orçamentários"
              >
                <Bell className="w-4 h-4" />
                {budgetAlerts.length > 0 && (
                  <span
                    className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold text-white flex items-center justify-center shadow ${
                      budgetAlerts.some((a) => a.severity === 'exceeded')
                        ? 'bg-rose-600 dark:bg-rose-500'
                        : 'bg-amber-600 dark:bg-amber-500'
                    }`}
                  >
                    {budgetAlerts.length}
                  </span>
                )}
              </button>

              {isAlertsDropdownOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl shadow-2xl z-50 overflow-hidden animate-fadeIn">
                  <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/60">
                    <span className="text-xs font-bold text-slate-950 dark:text-slate-100 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                      Central de Alertas ({budgetAlerts.length})
                    </span>
                    <button
                      onClick={() => {
                        setActiveTab('budgets');
                        setIsAlertsDropdownOpen(false);
                      }}
                      className="text-[11px] font-bold text-indigo-700 dark:text-indigo-400 hover:text-indigo-900 dark:hover:text-indigo-300"
                    >
                      Gerenciar Limites →
                    </button>
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800/80">
                    {budgetAlerts.length === 0 ? (
                      <div className="p-5 text-center text-xs text-slate-600 dark:text-slate-400">
                        Nenhuma categoria ultrapassou ou se aproximou do limite neste mês.
                      </div>
                    ) : (
                      budgetAlerts.map((alert) => {
                        const isExceeded = alert.severity === 'exceeded';
                        return (
                          <div
                            key={alert.id}
                            onClick={() => {
                              setActiveTab('budgets');
                              setIsAlertsDropdownOpen(false);
                            }}
                            className="p-3.5 hover:bg-slate-100 dark:hover:bg-slate-800/60 cursor-pointer transition-colors flex items-start gap-3"
                          >
                            <span
                              className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${
                                isExceeded
                                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-400'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-400'
                              }`}
                            >
                              {isExceeded ? (
                                <AlertTriangle className="w-3.5 h-3.5" />
                              ) : (
                                <BellRing className="w-3.5 h-3.5" />
                              )}
                            </span>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-slate-950 dark:text-slate-100 truncate">
                                  {alert.categoryName}
                                </span>
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded font-mono ${
                                    isExceeded
                                      ? 'bg-rose-100 text-rose-900 dark:bg-rose-500/20 dark:text-rose-300'
                                      : 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300'
                                  }`}
                                >
                                  {alert.percentage.toFixed(0)}%
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-700 dark:text-slate-400 mt-0.5">
                                {isExceeded
                                  ? `Excedeu ${formatCurrency(alert.excessInBase, baseCurrency)} acima do teto.`
                                  : `Aproximando-se do teto de ${formatCurrency(alert.limitInBase, baseCurrency)}.`}
                              </p>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Quick Currency Converter Button */}
            <button
              onClick={() => setIsConverterOpen(true)}
              className="p-2 xl:px-3 xl:py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm whitespace-nowrap"
              title="Abrir Calculadora de Câmbio"
            >
              <ArrowRightLeft className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
              <span className="hidden xl:inline">Câmbio</span>
            </button>

            {/* Encrypted Cloud Backup Button */}
            <button
              onClick={() => setIsBackupModalOpen(true)}
              className="p-2 xl:px-3 xl:py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm whitespace-nowrap"
              title="Backup em Nuvem Criptografado (AES-256-GCM)"
            >
              <Cloud className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              <span className="hidden xl:inline">Backup</span>
            </button>

            {/* Primary Add Transaction Button */}
            <button
              onClick={() => {
                setSelectedLocationForTx(null);
                setIsTxModalOpen(true);
              }}
              className="px-3 sm:px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:hover:bg-indigo-500 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 shadow-md shadow-indigo-600/25 transition-all active:scale-95 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Nova Transação</span>
            </button>
          </div>
        </div>

        {/* Global Search Bar (Mobile) */}
        <div ref={mobileSearchRef} className="md:hidden px-4 pb-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={globalSearch}
              onFocus={() => {
                setIsAlertsDropdownOpen(false);
                if (globalSearch.trim()) setIsSearchDropdownOpen(true);
              }}
              onChange={(e) => {
                setGlobalSearch(e.target.value);
                setIsSearchDropdownOpen(true);
              }}
              placeholder="Buscar transações, contas ou metas..."
              aria-label="Busca global de transações, contas e metas"
              className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl pl-9 pr-9 py-2 text-xs text-slate-950 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white dark:focus:bg-slate-950 transition-all"
            />
            {globalSearch && (
              <button
                type="button"
                onClick={handleClearGlobalSearch}
                title="Limpar busca global"
                aria-label="Limpar busca global"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {renderGlobalSearchDropdown()}
          </div>
        </div>

        {/* Navigation Tabs Bar */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-2 overflow-x-auto no-scrollbar border-t border-b border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/70 py-2.5">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 whitespace-nowrap transition-all ${
              activeTab === 'dashboard'
                ? 'bg-slate-900 text-white dark:bg-slate-800 dark:text-white border border-slate-900 dark:border-slate-600 shadow-md ring-1 ring-slate-900/20 dark:ring-white/25'
                : 'text-slate-800 dark:text-slate-200 bg-white/70 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-600 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <BarChart3 className={`w-5 h-5 ${activeTab === 'dashboard' ? 'text-indigo-300 dark:text-indigo-400' : 'text-indigo-700 dark:text-indigo-400'}`} /> Visão Geral
          </button>

          <button
            onClick={() => setActiveTab('transactions')}
            className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 whitespace-nowrap transition-all ${
              activeTab === 'transactions'
                ? 'bg-slate-900 text-white dark:bg-slate-800 dark:text-white border border-slate-900 dark:border-slate-600 shadow-md ring-1 ring-slate-900/20 dark:ring-white/25'
                : 'text-slate-800 dark:text-slate-200 bg-white/70 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-600 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <ListFilter className={`w-5 h-5 ${activeTab === 'transactions' ? 'text-emerald-300 dark:text-emerald-400' : 'text-emerald-700 dark:text-emerald-400'}`} /> Transações & Extrato
          </button>

          <button
            onClick={() => setActiveTab('map')}
            className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 whitespace-nowrap transition-all ${
              activeTab === 'map'
                ? 'bg-slate-900 text-white dark:bg-slate-800 dark:text-white border border-slate-900 dark:border-slate-600 shadow-md ring-1 ring-slate-900/20 dark:ring-white/25'
                : 'text-slate-800 dark:text-slate-200 bg-white/70 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-600 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Compass className={`w-5 h-5 ${activeTab === 'map' ? 'text-rose-300 dark:text-rose-400' : 'text-rose-700 dark:text-rose-400'}`} /> Mapa de Gastos (Google Maps)
          </button>

          <button
            onClick={() => setActiveTab('analytics')}
            className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 whitespace-nowrap transition-all ${
              activeTab === 'analytics'
                ? 'bg-slate-900 text-white dark:bg-slate-800 dark:text-white border border-slate-900 dark:border-slate-600 shadow-md ring-1 ring-slate-900/20 dark:ring-white/25'
                : 'text-slate-800 dark:text-slate-200 bg-white/70 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-600 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <TrendingUp className={`w-5 h-5 ${activeTab === 'analytics' ? 'text-blue-300 dark:text-blue-400' : 'text-blue-700 dark:text-blue-400'}`} /> Gráficos & Relatórios
          </button>

          <button
            onClick={() => setActiveTab('accounts')}
            className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 whitespace-nowrap transition-all ${
              activeTab === 'accounts'
                ? 'bg-slate-900 text-white dark:bg-slate-800 dark:text-white border border-slate-900 dark:border-slate-600 shadow-md ring-1 ring-slate-900/20 dark:ring-white/25'
                : 'text-slate-800 dark:text-slate-200 bg-white/70 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-600 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Wallet className={`w-5 h-5 ${activeTab === 'accounts' ? 'text-amber-300 dark:text-amber-400' : 'text-amber-700 dark:text-amber-400'}`} /> Contas & Câmbio
          </button>

          <button
            onClick={() => setActiveTab('budgets')}
            className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 whitespace-nowrap transition-all ${
              activeTab === 'budgets'
                ? 'bg-slate-900 text-white dark:bg-slate-800 dark:text-white border border-slate-900 dark:border-slate-600 shadow-md ring-1 ring-slate-900/20 dark:ring-white/25'
                : 'text-slate-800 dark:text-slate-200 bg-white/70 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-600 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <BellRing className={`w-5 h-5 ${activeTab === 'budgets' ? 'text-amber-300 dark:text-amber-400' : 'text-amber-700 dark:text-amber-400'}`} />
            <span>Orçamentos & Alertas</span>
            {budgetAlerts.length > 0 && (
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold text-white ${
                  budgetAlerts.some((a) => a.severity === 'exceeded')
                    ? 'bg-rose-600 dark:bg-rose-500'
                    : 'bg-amber-600 dark:bg-amber-500'
                }`}
              >
                {budgetAlerts.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('goals')}
            className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 whitespace-nowrap transition-all ${
              activeTab === 'goals'
                ? 'bg-slate-900 text-white dark:bg-slate-800 dark:text-white border border-slate-900 dark:border-slate-600 shadow-md ring-1 ring-slate-900/20 dark:ring-white/25'
                : 'text-slate-800 dark:text-slate-200 bg-white/70 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-600 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Target className={`w-5 h-5 ${activeTab === 'goals' ? 'text-pink-300 dark:text-pink-400' : 'text-pink-700 dark:text-pink-400'}`} /> Metas de Poupança
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* KPI Summary Cards (Always visible on top) */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Patrimônio Consolidado */}
          <div className="bg-white dark:bg-gradient-to-br dark:from-slate-900 dark:to-slate-900/90 border border-slate-300 dark:border-slate-800 p-5 rounded-2xl shadow-sm dark:shadow-xl relative overflow-hidden group transition-colors">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 mb-2">
              <span className="font-bold uppercase tracking-wider">Patrimônio Consolidado</span>
              <div className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-800 border border-indigo-300 dark:bg-indigo-500/10 dark:text-indigo-400 dark:border-indigo-500/20 flex items-center justify-center">
                <Wallet className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-950 dark:text-slate-100 font-mono tabular-nums tracking-tight">
              {maskIfPrivate(formatCurrency(totalNetWorth, baseCurrency))}
            </div>
            <div className="mt-2 text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
              <span className="text-emerald-800 dark:text-emerald-400 font-bold">{accounts.length} contas ativas</span>
              <span>•</span>
              <span className="truncate">Distribuídas em {Object.keys(CURRENCIES).length} moedas</span>
            </div>
          </div>

          {/* Card 2: Receitas do Mês */}
          <div className="bg-white dark:bg-gradient-to-br dark:from-slate-900 dark:to-slate-900/90 border border-slate-300 dark:border-slate-800 p-5 rounded-2xl shadow-sm dark:shadow-xl relative overflow-hidden transition-colors">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 mb-2">
              <span className="font-bold uppercase tracking-wider">Receitas de Novembro</span>
              <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20 flex items-center justify-center">
                <ArrowUpRight className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums tracking-tight">
              {maskIfPrivate(formatCurrency(monthIncome, baseCurrency))}
            </div>
            <div className="mt-2 text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1">
              <span className="text-emerald-800 dark:text-emerald-400 font-bold">+12.4%</span>
              <span>vs. mês anterior</span>
            </div>
          </div>

          {/* Card 3: Despesas do Mês */}
          <div className="bg-white dark:bg-gradient-to-br dark:from-slate-900 dark:to-slate-900/90 border border-slate-300 dark:border-slate-800 p-5 rounded-2xl shadow-sm dark:shadow-xl relative overflow-hidden transition-colors">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 mb-2">
              <span className="font-bold uppercase tracking-wider">Despesas de Novembro</span>
              <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20 flex items-center justify-center">
                <ArrowDownRight className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-rose-700 dark:text-rose-400 font-mono tabular-nums tracking-tight">
              {maskIfPrivate(formatCurrency(monthExpenses, baseCurrency))}
            </div>
            <div className="mt-2 text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1">
              <span>{monthTransactions.filter((t) => t.type === 'expense').length} compras registradas</span>
            </div>
          </div>

          {/* Card 4: Saldo Líquido & Poupança */}
          <div className="bg-white dark:bg-gradient-to-br dark:from-slate-900 dark:to-slate-900/90 border border-slate-300 dark:border-slate-800 p-5 rounded-2xl shadow-sm dark:shadow-xl relative overflow-hidden transition-colors">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 mb-2">
              <span className="font-bold uppercase tracking-wider">Taxa de Poupança</span>
              <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-800 border border-blue-300 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20 flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-blue-700 dark:text-blue-400 font-mono tabular-nums tracking-tight">
              {privacyMode ? '•••%' : `${savingsRate.toFixed(1)}%`}
            </div>
            <div className="mt-2 text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1">
              <span className="text-slate-950 dark:text-slate-300 font-bold font-mono tabular-nums">
                {maskIfPrivate(formatCurrency(monthIncome - monthExpenses, baseCurrency, true))}
              </span>
              <span>guardados este mês</span>
            </div>
          </div>
        </section>

        {/* Active Global Search Filter Strip */}
        {hasGlobalSearch && (
          <div className="bg-indigo-50 dark:bg-indigo-950/35 border border-indigo-300 dark:border-indigo-500/35 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm animate-fadeIn">
            <div className="flex items-center gap-2.5 flex-wrap text-xs">
              <span className="p-1.5 rounded-lg bg-indigo-200 text-indigo-900 dark:bg-indigo-500/20 dark:text-indigo-300">
                <Search className="w-3.5 h-3.5" />
              </span>
              <span className="text-slate-900 dark:text-slate-100 font-semibold">
                Filtrando aba ativa por{' '}
                <strong className="font-extrabold text-indigo-800 dark:text-indigo-300">
                  &ldquo;{globalSearch.trim()}&rdquo;
                </strong>
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setActiveTab('transactions')}
                  className={`px-2 py-0.5 rounded-lg font-bold transition-colors border ${
                    activeTab === 'transactions'
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-indigo-600 dark:border-indigo-500'
                      : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-indigo-400'
                  }`}
                >
                  {globalFilteredTransactions.length} transações
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('accounts')}
                  className={`px-2 py-0.5 rounded-lg font-bold transition-colors border ${
                    activeTab === 'accounts'
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-indigo-600 dark:border-indigo-500'
                      : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-indigo-400'
                  }`}
                >
                  {globalFilteredAccounts.length} contas
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('goals')}
                  className={`px-2 py-0.5 rounded-lg font-bold transition-colors border ${
                    activeTab === 'goals'
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-indigo-600 dark:border-indigo-500'
                      : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-indigo-400'
                  }`}
                >
                  {globalFilteredGoals.length} metas
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClearGlobalSearch}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-slate-200 flex items-center gap-1.5 self-start sm:self-auto shrink-0 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              Limpar busca
            </button>
          </div>
        )}

        {/* TAB 1: VISÃO GERAL (DASHBOARD) */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6 animate-fadeIn">
            {/* Budget Alert Banner on Dashboard when limits are exceeded or warned */}
            {budgetAlerts.length > 0 && (
              <div
                className={`rounded-2xl p-4 border shadow-sm dark:shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  budgetAlerts.some((a) => a.severity === 'exceeded')
                    ? 'bg-rose-50 border-rose-300 dark:bg-rose-950/35 dark:border-rose-500/40'
                    : 'bg-amber-50 border-amber-300 dark:bg-amber-950/30 dark:border-amber-500/40'
                }`}
              >
                <div className="flex items-start sm:items-center gap-3">
                  <span
                    className={`p-2.5 rounded-xl shrink-0 ${
                      budgetAlerts.some((a) => a.severity === 'exceeded')
                        ? 'bg-rose-200 text-rose-900 dark:bg-rose-500/20 dark:text-rose-400'
                        : 'bg-amber-200 text-amber-900 dark:bg-amber-500/20 dark:text-amber-400'
                    }`}
                  >
                    <AlertTriangle className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-slate-950 dark:text-slate-100">
                      {budgetAlerts.filter((a) => a.severity === 'exceeded').length > 0
                        ? `Atenção: ${budgetAlerts.filter((a) => a.severity === 'exceeded').length} categoria(s) ultrapassaram o orçamento mensal!`
                        : `${budgetAlerts.length} categoria(s) próximas do limite mensal de gastos`}
                    </h3>
                    <p className="text-xs text-slate-800 dark:text-slate-300 mt-0.5">
                      {budgetAlerts
                        .slice(0, 2)
                        .map(
                          (a) =>
                            `${a.categoryName} (${a.percentage.toFixed(0)}%)`
                        )
                        .join(' • ')}
                      {budgetAlerts.length > 2 ? ` e +${budgetAlerts.length - 2}` : ''}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setActiveTab('budgets')}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-900 dark:border-slate-700 text-xs font-semibold text-white flex items-center gap-1.5 self-start sm:self-auto shrink-0 transition-all"
                >
                  <span>Revisar Orçamentos</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Charts Row */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7">
                <CashFlowChart
                  data={cashFlowHistory}
                  baseCurrency={baseCurrency}
                  rates={rates}
                />
              </div>
              <div className="lg:col-span-5">
                <CategoryDonutChart
                  transactions={globalFilteredTransactions}
                  categories={categories}
                  baseCurrency={baseCurrency}
                  rates={rates}
                  selectedMonth={currentMonth}
                />
              </div>
            </div>

            {/* Currency Allocation Bar & Accounts */}
            <CurrencyAllocationChart
              accounts={globalFilteredAccounts}
              baseCurrency={baseCurrency}
              rates={rates}
            />

            {/* Matching Goals Preview on Dashboard when Global Search is active */}
            {hasGlobalSearch && globalFilteredGoals.length > 0 && (
              <div className="bg-white dark:bg-slate-900/80 border border-slate-300 dark:border-slate-800 rounded-2xl p-5 shadow-sm dark:shadow-xl transition-colors">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-base font-bold text-slate-950 dark:text-slate-100 flex items-center gap-2">
                    <Target className="w-4 h-4 text-pink-700 dark:text-pink-400" />
                    Metas Encontradas ({globalFilteredGoals.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('goals')}
                    className="text-xs text-indigo-700 dark:text-indigo-400 hover:text-indigo-900 dark:hover:text-indigo-300 font-bold flex items-center gap-1"
                  >
                    Ver Todas as Metas <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {globalFilteredGoals.map((goal) => {
                    const pct = Math.min((goal.currentAmount / goal.targetAmount) * 100, 100);
                    return (
                      <div
                        key={goal.id}
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                          <span className="font-bold text-slate-950 dark:text-slate-100 truncate">
                            {CURRENCIES[goal.currency]?.flag} {goal.title}
                          </span>
                          <span className="font-mono font-bold text-slate-700 dark:text-slate-300 shrink-0">
                            {pct.toFixed(0)}%
                          </span>
                        </div>
                        <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${pct}%`, backgroundColor: goal.color }}
                          />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono text-slate-600 dark:text-slate-400">
                          <span>{maskIfPrivate(formatCurrency(goal.currentAmount, goal.currency))}</span>
                          <span>de {maskIfPrivate(formatCurrency(goal.targetAmount, goal.currency))}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Map Preview Banner */}
            <div className="bg-gradient-to-r from-white via-indigo-50 to-white dark:from-slate-900 dark:via-indigo-950/40 dark:to-slate-900 border border-indigo-300 dark:border-indigo-500/30 rounded-2xl p-6 shadow-sm dark:shadow-xl flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="p-2 rounded-xl bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20">
                    <MapPin className="w-5 h-5" />
                  </span>
                  <h3 className="text-lg font-bold text-slate-950 dark:text-slate-100">
                    Mapeamento Global de Despesas
                  </h3>
                </div>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 max-w-2xl leading-relaxed">
                  Suas transações registradas em São Paulo, Nova York, Paris, Londres e Tóquio estão prontas para visualização interativa com Google Maps Platform. Acompanhe despesas de viagens, compras internacionais e locais por estabelecimento.
                </p>
                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-indigo-800 dark:text-indigo-300 pt-1">
                  <span>{globalFilteredTransactions.filter((t) => t.location).length} despesas geolocalizadas</span>
                  <span>•</span>
                  <span>Câmbio automático</span>
                  <span>•</span>
                  <span>Pins inteligentes</span>
                </div>
              </div>

              <button
                onClick={() => setActiveTab('map')}
                className="px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:hover:bg-indigo-500 text-white font-bold text-sm flex items-center gap-2 shadow-md shadow-indigo-600/25 whitespace-nowrap transition-all"
              >
                <Compass className="w-4 h-4" />
                <span>Explorar no Mapa</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Recent Transactions Table Preview */}
            <div className="bg-white dark:bg-slate-900/80 border border-slate-300 dark:border-slate-800 rounded-2xl p-5 shadow-sm dark:shadow-xl transition-colors">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-slate-950 dark:text-slate-100 flex items-center gap-2">
                  Últimas Transações
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    ({globalFilteredTransactions.length}
                    {hasGlobalSearch ? ` de ${transactions.length}` : ' total'})
                  </span>
                </h3>
                <button
                  onClick={() => setActiveTab('transactions')}
                  className="text-xs text-indigo-700 dark:text-indigo-400 hover:text-indigo-900 dark:hover:text-indigo-300 font-bold flex items-center gap-1"
                >
                  Ver Extrato Completo <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {globalFilteredTransactions.length === 0 ? (
                <div className="py-10 text-center text-slate-600 dark:text-slate-400 space-y-2">
                  <p className="text-sm font-medium">
                    Nenhuma transação corresponde à busca &ldquo;{globalSearch.trim()}&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={handleClearGlobalSearch}
                    className="text-xs text-indigo-700 dark:text-indigo-400 hover:underline font-bold"
                  >
                    Limpar busca global
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
                  {globalFilteredTransactions.slice(0, 6).map((tx) => {
                    const cat = categories.find((c) => c.id === tx.category);
                    const isIncome = tx.type === 'income';
                    const inBase = convertCurrency(tx.amount, tx.currency, baseCurrency, rates);

                    return (
                      <div
                        key={tx.id}
                        className="py-3 flex items-center justify-between hover:bg-slate-100 dark:hover:bg-slate-800/40 px-2 rounded-xl transition-all"
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-sm"
                            style={{ backgroundColor: isIncome ? '#059669' : cat?.color || '#2563eb' }}
                          >
                            {CURRENCIES[tx.currency]?.flag || '💵'}
                          </span>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs sm:text-sm font-bold text-slate-950 dark:text-slate-100">
                                {tx.title}
                              </span>
                              {tx.location && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300 font-medium flex items-center gap-0.5">
                                  <MapPin className="w-2.5 h-2.5 text-rose-700 dark:text-rose-400" />
                                  {tx.location.city || tx.location.name}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-400">
                              {cat?.name || 'Geral'} • {tx.date}
                            </p>
                          </div>
                        </div>

                        <div className="text-right font-mono tabular-nums">
                          <div
                            className={`text-xs sm:text-sm font-bold ${
                              isIncome ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-950 dark:text-slate-100'
                            }`}
                          >
                            {isIncome ? '+ ' : '- '}
                            {maskIfPrivate(formatCurrency(tx.amount, tx.currency))}
                          </div>
                          {tx.currency !== baseCurrency && (
                            <div className="text-[11px] text-slate-600 dark:text-slate-500">
                              ≈ {maskIfPrivate(formatCurrency(inBase, baseCurrency))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: TRANSAÇÕES & EXTRATO */}
        {activeTab === 'transactions' && (
          <div className="space-y-4 animate-fadeIn">
            {/* Filter Toolbar */}
            <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-4 shadow-sm dark:shadow-xl flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
              {/* Search Bar */}
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-600 dark:text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Buscar por descrição, observação ou cidade..."
                  value={txSearch}
                  onChange={(e) => setTxSearch(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl pl-9 pr-3 py-2 text-slate-950 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Filter Selects */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Type Filter */}
                <select
                  value={txTypeFilter}
                  onChange={(e) => setTxTypeFilter(e.target.value as 'all' | 'expense' | 'income')}
                  className="bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-2.5 py-2 text-slate-950 dark:text-slate-200 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="all">Todos os Tipos</option>
                  <option value="expense">Apenas Despesas</option>
                  <option value="income">Apenas Receitas</option>
                </select>

                {/* Currency Filter */}
                <select
                  value={txCurrencyFilter}
                  onChange={(e) => setTxCurrencyFilter(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-2.5 py-2 text-slate-950 dark:text-slate-200 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="all">Todas as Moedas</option>
                  {Object.keys(CURRENCIES).map((c) => (
                    <option key={c} value={c}>
                      {CURRENCIES[c as CurrencyCode].flag} {c}
                    </option>
                  ))}
                </select>

                {/* Category Filter */}
                <select
                  value={txCategoryFilter}
                  onChange={(e) => setTxCategoryFilter(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-2.5 py-2 text-slate-950 dark:text-slate-200 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="all">Todas as Categorias</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                {/* Export CSV Button */}
                <button
                  onClick={handleExportCSV}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-transparent text-slate-950 dark:text-slate-200 font-semibold flex items-center gap-1.5 transition-all shadow-sm"
                  title="Exportar dados filtrados para CSV"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            {/* Transactions List */}
            <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl shadow-sm dark:shadow-xl overflow-hidden">
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-700 dark:text-slate-400">
                <span>
                  Exibindo <strong className="text-slate-950 dark:text-slate-100">{filteredTransactions.length}</strong> transações
                </span>
                <span>Convertidas na moeda base ({baseCurrency})</span>
              </div>

              {filteredTransactions.length === 0 ? (
                <div className="py-12 text-center text-slate-600 dark:text-slate-500 space-y-2">
                  <p className="text-sm">Nenhuma transação encontrada com os filtros selecionados.</p>
                  <button
                    onClick={() => {
                      setGlobalSearch('');
                      setTxSearch('');
                      setTxTypeFilter('all');
                      setTxCurrencyFilter('all');
                      setTxCategoryFilter('all');
                    }}
                    className="text-xs text-indigo-700 dark:text-indigo-400 hover:underline font-bold"
                  >
                    Redefinir Filtros
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
                  {filteredTransactions.map((tx) => {
                    const cat = categories.find((c) => c.id === tx.category);
                    const isIncome = tx.type === 'income';
                    const inBase = convertCurrency(tx.amount, tx.currency, baseCurrency, rates);

                    return (
                      <div
                        key={tx.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-all"
                      >
                        <div className="flex items-start gap-3">
                          <span
                            className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-sm mt-0.5"
                            style={{ backgroundColor: isIncome ? '#059669' : cat?.color || '#2563eb' }}
                          >
                            {CURRENCIES[tx.currency]?.flag || '💵'}
                          </span>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-bold text-slate-950 dark:text-slate-100">
                                {tx.title}
                              </span>
                              <span
                                className="text-[10px] font-semibold px-2 py-0.5 rounded-full text-white"
                                style={{ backgroundColor: cat?.color || '#475569' }}
                              >
                                {cat?.name || 'Geral'}
                              </span>
                              {tx.location && (
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300 font-medium flex items-center gap-1">
                                  <MapPin className="w-3 h-3 text-rose-700 dark:text-rose-400" />
                                  {tx.location.name}
                                </span>
                              )}
                            </div>

                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 flex items-center gap-3 flex-wrap">
                              <span className="flex items-center gap-1 font-mono">
                                <Calendar className="w-3 h-3" /> {tx.date}
                              </span>
                              {tx.notes && <span className="italic text-slate-600 dark:text-slate-500">&quot;{tx.notes}&quot;</span>}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-4 self-end sm:self-center">
                          <div className="text-right font-mono tabular-nums">
                            <div
                              className={`text-base font-bold ${
                                isIncome ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-950 dark:text-slate-100'
                              }`}
                            >
                              {isIncome ? '+ ' : '- '}
                              {maskIfPrivate(formatCurrency(tx.amount, tx.currency))}
                            </div>
                            {tx.currency !== baseCurrency && (
                              <div className="text-xs text-slate-600 dark:text-slate-400">
                                ≈ {maskIfPrivate(formatCurrency(inBase, baseCurrency))}
                              </div>
                            )}
                          </div>

                          <button
                            onClick={() => handleDeleteTransaction(tx.id)}
                            className="p-1.5 text-slate-600 dark:text-slate-500 hover:text-rose-700 dark:hover:text-rose-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
                            title="Excluir Transação"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: MAPA DE GASTOS (GOOGLE MAPS PLATFORM) */}
        {activeTab === 'map' && (
          <div className="space-y-4 animate-fadeIn">
            <ExpenseMap
              transactions={globalFilteredTransactions}
              categories={categories}
              baseCurrency={baseCurrency}
              rates={rates}
              apiKey={mapsApiKey}
              theme={theme}
              onOpenNewTransactionWithLocation={handleOpenMapAddTransaction}
            />
          </div>
        )}

        {/* TAB 4: GRÁFICOS & RELATÓRIOS */}
        {activeTab === 'analytics' && (
          <div className="space-y-6 animate-fadeIn">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7">
                <CashFlowChart
                  data={cashFlowHistory}
                  baseCurrency={baseCurrency}
                  rates={rates}
                />
              </div>
              <div className="lg:col-span-5">
                <CategoryDonutChart
                  transactions={globalFilteredTransactions}
                  categories={categories}
                  baseCurrency={baseCurrency}
                  rates={rates}
                  selectedMonth={currentMonth}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7">
                <SpendingTrendChart
                  transactions={globalFilteredTransactions}
                  baseCurrency={baseCurrency}
                  rates={rates}
                />
              </div>
              <div className="lg:col-span-5">
                <CurrencyAllocationChart
                  accounts={globalFilteredAccounts}
                  baseCurrency={baseCurrency}
                  rates={rates}
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: CONTAS & CÂMBIO */}
        {activeTab === 'accounts' && (
          <div className="space-y-6 animate-fadeIn">
            {/* Header with New Account button */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-950 dark:text-slate-100">
                  Carteiras & Contas Multi-Moeda
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Gerencie saldos em BRL, USD, EUR, GBP, JPY e outras moedas globais
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsConverterOpen(true)}
                  className="px-3 py-2 rounded-xl bg-white hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-transparent text-slate-950 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" />
                  Simulador de Câmbio
                </button>
                <button
                  onClick={() => setIsAccountModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-emerald-600/25 transition-all"
                >
                  <Plus className="w-4 h-4" />
                  Nova Conta
                </button>
              </div>
            </div>

            {/* Accounts Cards Grid */}
            {globalFilteredAccounts.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2 shadow-sm">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Nenhuma conta corresponde à busca &ldquo;{globalSearch.trim()}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={handleClearGlobalSearch}
                  className="text-xs font-bold text-indigo-700 dark:text-indigo-400 hover:underline"
                >
                  Limpar busca global
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {globalFilteredAccounts.map((acc) => {
                  const inBase = convertCurrency(acc.balance, acc.currency, baseCurrency, rates);

                  return (
                    <div
                      key={acc.id}
                      className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 shadow-sm dark:shadow-xl flex flex-col justify-between hover:border-slate-400 dark:hover:border-slate-700 transition-all"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-3 h-3 rounded-full"
                              style={{ backgroundColor: acc.color }}
                            />
                            <span className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                              {acc.institution}
                            </span>
                          </div>
                          <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-300">
                            {CURRENCIES[acc.currency]?.flag} {acc.currency}
                          </span>
                        </div>

                        <h3 className="text-base font-bold text-slate-950 dark:text-slate-100">{acc.name}</h3>

                        <div className="mt-4">
                          <span className="text-xs text-slate-600 dark:text-slate-400 font-medium">Saldo Disponível:</span>
                          <div className="text-2xl font-extrabold text-slate-950 dark:text-slate-100 font-mono tabular-nums tracking-tight mt-0.5">
                            {maskIfPrivate(formatCurrency(acc.balance, acc.currency))}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between text-xs">
                        <span className="text-slate-600 dark:text-slate-500">Valor em {baseCurrency}:</span>
                        <strong className="text-slate-900 dark:text-slate-300 font-mono tabular-nums font-bold">
                          {maskIfPrivate(formatCurrency(inBase, baseCurrency))}
                        </strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Exchange Rates Panel */}
            <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-5 shadow-sm dark:shadow-xl">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-950 dark:text-slate-100 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-emerald-700 dark:text-emerald-400" /> Cotações & Câmbio de Referência
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Taxas de conversão relativas a 1 Dólar Americano (USD)
                  </p>
                </div>
                <button
                  onClick={() => setIsConverterOpen(true)}
                  className="text-xs text-indigo-700 dark:text-indigo-400 hover:text-indigo-900 dark:hover:text-indigo-300 font-bold"
                >
                  Abrir Calculadora Completa →
                </button>
              </div>

              {globalFilteredCurrencies.length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-slate-400 py-4 text-center">
                  Nenhuma moeda de referência corresponde a &ldquo;{globalSearch.trim()}&rdquo;.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  {globalFilteredCurrencies.map((code) => {
                    const inBaseOne = convertCurrency(1, code, baseCurrency, rates);

                    return (
                      <div
                        key={code}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 flex items-center justify-between"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-xl">{CURRENCIES[code].flag}</span>
                          <div>
                            <span className="font-bold text-slate-950 dark:text-slate-200 block">{code}</span>
                            <span className="text-[10px] text-slate-600 dark:text-slate-500">{CURRENCIES[code].name}</span>
                          </div>
                        </div>
                        <div className="text-right font-mono tabular-nums">
                          <span className="font-bold text-slate-950 dark:text-slate-100 text-xs block">
                            {formatCurrency(inBaseOne, baseCurrency)}
                          </span>
                          <span className="text-[10px] text-slate-600 dark:text-slate-400">1 {code}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 6: ORÇAMENTOS & ALERTAS */}
        {activeTab === 'budgets' && (
          <BudgetAlertsSection
            budgets={globalFilteredBudgets}
            alerts={globalFilteredAlerts}
            transactions={globalFilteredTransactions}
            categories={categories}
            baseCurrency={baseCurrency}
            rates={rates}
            selectedMonth={currentMonth}
            onAddBudget={() => {
              setEditingBudget(null);
              setIsBudgetModalOpen(true);
            }}
            onEditBudget={(b) => {
              setEditingBudget(b);
              setIsBudgetModalOpen(true);
            }}
            onDeleteBudget={handleDeleteBudget}
          />
        )}

        {/* TAB 7: METAS DE POUPANÇA */}
        {activeTab === 'goals' && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-950 dark:text-slate-100">
                  Metas Financeiras & Sonhos
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Acompanhe seus objetivos de economia em qualquer moeda
                </p>
              </div>

              <button
                onClick={() => setIsGoalModalOpen(true)}
                className="px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-700 dark:hover:bg-pink-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-pink-600/25 transition-all"
              >
                <Plus className="w-4 h-4" />
                Nova Meta
              </button>
            </div>

            {globalFilteredGoals.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2 shadow-sm">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Nenhuma meta corresponde à busca &ldquo;{globalSearch.trim()}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={handleClearGlobalSearch}
                  className="text-xs font-bold text-indigo-700 dark:text-indigo-400 hover:underline"
                >
                  Limpar busca global
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {globalFilteredGoals.map((goal) => {
                  const pct = Math.min((goal.currentAmount / goal.targetAmount) * 100, 100);
                  const remaining = Math.max(goal.targetAmount - goal.currentAmount, 0);

                  return (
                    <div
                      key={goal.id}
                      className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 shadow-sm dark:shadow-xl flex flex-col justify-between hover:border-slate-400 dark:hover:border-slate-700 transition-all"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-3">
                          <span
                            className="text-xs font-bold px-2 py-0.5 rounded-full text-white"
                            style={{ backgroundColor: goal.color }}
                          >
                            {CURRENCIES[goal.currency]?.flag} {goal.currency}
                          </span>
                          <span className="text-xs text-slate-600 dark:text-slate-400 font-mono">
                            Prazo: {goal.deadline}
                          </span>
                        </div>

                        <h3 className="text-base font-bold text-slate-950 dark:text-slate-100 leading-snug">
                          {goal.title}
                        </h3>

                        <div className="mt-4 flex items-baseline justify-between">
                          <div>
                            <span className="text-[10px] uppercase tracking-wider text-slate-600 dark:text-slate-400 font-semibold block">
                              Guardado
                            </span>
                            <strong className="text-lg font-extrabold text-slate-950 dark:text-slate-100 font-mono tabular-nums">
                              {maskIfPrivate(formatCurrency(goal.currentAmount, goal.currency))}
                            </strong>
                          </div>

                          <div className="text-right">
                            <span className="text-[10px] uppercase tracking-wider text-slate-600 dark:text-slate-400 font-semibold block">
                              Objetivo
                            </span>
                            <span className="text-sm font-bold text-slate-800 dark:text-slate-300 font-mono tabular-nums">
                              {maskIfPrivate(formatCurrency(goal.targetAmount, goal.currency))}
                            </span>
                          </div>
                        </div>

                        {/* Progress bar */}
                        <div className="mt-3 w-full bg-slate-200 dark:bg-slate-950 h-2.5 rounded-full overflow-hidden p-0.5 border border-slate-300 dark:border-slate-800">
                          <div
                            className="h-full rounded-full transition-all duration-700"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: goal.color,
                            }}
                          />
                        </div>

                        <div className="mt-2 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                          <span className="font-bold text-slate-950 dark:text-slate-200 font-mono">{pct.toFixed(0)}% concluído</span>
                          <span>Faltam {maskIfPrivate(formatCurrency(remaining, goal.currency))}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Modals */}
      <TransactionModal
        isOpen={isTxModalOpen}
        onClose={() => {
          setIsTxModalOpen(false);
          setSelectedLocationForTx(null);
        }}
        onSave={handleSaveTransaction}
        accounts={accounts}
        categories={categories}
        baseCurrency={baseCurrency}
        rates={rates}
        initialLocation={selectedLocationForTx}
      />

      <AccountModal
        isOpen={isAccountModalOpen}
        onClose={() => setIsAccountModalOpen(false)}
        onSave={handleSaveAccount}
      />

      <CurrencyConverterModal
        isOpen={isConverterOpen}
        onClose={() => setIsConverterOpen(false)}
        rates={rates}
        baseCurrency={baseCurrency}
      />

      <GoalModal
        isOpen={isGoalModalOpen}
        onClose={() => setIsGoalModalOpen(false)}
        onSave={handleSaveGoal}
        baseCurrency={baseCurrency}
      />

      <BudgetModal
        isOpen={isBudgetModalOpen}
        onClose={() => {
          setIsBudgetModalOpen(false);
          setEditingBudget(null);
        }}
        onSave={handleSaveBudget}
        categories={categories}
        baseCurrency={baseCurrency}
        defaultMonth={currentMonth}
        editingBudget={editingBudget}
      />

      <CloudBackupModal
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
        currentState={{
          baseCurrency,
          rates,
          accounts,
          transactions,
          budgets,
          goals,
          exportedAt: new Date().toISOString(),
        }}
        onRestore={handleRestoreBackup}
      />

      {/* Real-time Budget Alert Toasts */}
      <AlertToastStack
        toasts={toasts}
        onDismiss={dismissToast}
        onInspectBudgets={() => setActiveTab('budgets')}
      />

      {/* Botão de contato WhatsApp - Luduranoficiall */}
      <a
        href="https://wa.me/5512996262600?text=Ol%C3%A1!%20Testei%20o%20FinGlobal%20e%20quero%20saber%20mais."
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Falar com a Luduran no WhatsApp"
        className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-[#1eb85a]"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 fill-current">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
        </svg>
        <span className="hidden sm:inline">Falar com a Luduran</span>
      </a>
    </div>
  );
}
