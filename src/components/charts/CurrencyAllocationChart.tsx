import React from 'react';
import { Account, CurrencyCode, ExchangeRates } from '../../types/finance';
import { CURRENCIES, convertCurrency, formatCurrency } from '../../services/currencyService';

interface CurrencyAllocationChartProps {
  accounts: Account[];
  baseCurrency: CurrencyCode;
  rates: ExchangeRates;
}

const CURRENCY_COLORS: Record<CurrencyCode, string> = {
  BRL: '#059669', // emerald
  USD: '#2563eb', // blue
  EUR: '#4f46e5', // indigo
  GBP: '#db2777', // pink
  JPY: '#e11d48', // rose
  CAD: '#ea580c', // orange
  AUD: '#ca8a04', // amber
  CHF: '#0891b2', // cyan
};

export const CurrencyAllocationChart: React.FC<CurrencyAllocationChartProps> = ({
  accounts,
  baseCurrency,
  rates,
}) => {
  // Aggregate balance by currency
  const currencyTotals: Record<CurrencyCode, number> = {
    BRL: 0,
    USD: 0,
    EUR: 0,
    GBP: 0,
    JPY: 0,
    CAD: 0,
    AUD: 0,
    CHF: 0,
  };

  accounts.forEach((acc) => {
    currencyTotals[acc.currency] = (currencyTotals[acc.currency] || 0) + acc.balance;
  });

  // Calculate total converted into base currency
  let totalNetWorthInBase = 0;
  const items = (Object.keys(currencyTotals) as CurrencyCode[])
    .map((code) => {
      const rawBalance = currencyTotals[code] || 0;
      const converted = convertCurrency(rawBalance, code, baseCurrency, rates);
      totalNetWorthInBase += converted;
      return {
        code,
        info: CURRENCIES[code],
        rawBalance,
        convertedInBase: converted,
        color: CURRENCY_COLORS[code] || '#64748b',
      };
    })
    .filter((item) => item.rawBalance > 0)
    .map((item) => ({
      ...item,
      percentage: totalNetWorthInBase > 0 ? (item.convertedInBase / totalNetWorthInBase) * 100 : 0,
    }))
    .sort((a, b) => b.convertedInBase - a.convertedInBase);

  return (
    <div className="w-full bg-white dark:bg-slate-900/80 backdrop-blur-md rounded-2xl p-5 border border-slate-300 dark:border-slate-800 shadow-sm dark:shadow-xl transition-colors">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-base font-bold text-slate-950 dark:text-slate-100 flex items-center gap-2">
            Distribuição de Moedas & Patrimônio
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-900 border border-blue-300 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20">
              Multi-Moeda
            </span>
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Patrimônio Líquido Total:{' '}
            <strong className="text-slate-950 dark:text-slate-100 font-mono tabular-nums">
              {formatCurrency(totalNetWorthInBase, baseCurrency)}
            </strong>
          </p>
        </div>
      </div>

      {/* Segmented Bar */}
      <div className="w-full h-4 rounded-xl overflow-hidden flex bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-transparent mb-5 p-0.5 shadow-inner">
        {items.map((item) => (
          <div
            key={item.code}
            className="h-full first:rounded-l-lg last:rounded-r-lg transition-all duration-500 hover:opacity-90 relative group"
            style={{
              width: `${Math.max(item.percentage, 1)}%`,
              backgroundColor: item.color,
            }}
            title={`${item.info.flag} ${item.code}: ${item.percentage.toFixed(1)}%`}
          />
        ))}
      </div>

      {/* Grid of currency cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {items.map((item) => (
          <div
            key={item.code}
            className="p-3 bg-slate-50 dark:bg-slate-800/40 border border-slate-300 dark:border-slate-800 rounded-xl flex items-center justify-between hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-all"
          >
            <div className="flex items-center gap-2.5">
              <span className="text-xl shrink-0">{item.info.flag}</span>
              <div>
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-xs font-bold text-slate-950 dark:text-slate-200">{item.code}</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-200 text-slate-900 dark:bg-slate-700/60 dark:text-slate-300 font-mono">
                    {item.percentage.toFixed(1)}%
                  </span>
                </div>
                <p className="text-[11px] text-slate-700 dark:text-slate-400 font-mono tabular-nums truncate max-w-[120px]">
                  {formatCurrency(item.rawBalance, item.code)}
                </p>
              </div>
            </div>

            <div className="text-right font-mono tabular-nums">
              <span className="text-xs font-bold text-slate-950 dark:text-slate-100">
                {formatCurrency(item.convertedInBase, baseCurrency)}
              </span>
              <p className="text-[10px] text-slate-600 dark:text-slate-400 font-sans">em {baseCurrency}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
