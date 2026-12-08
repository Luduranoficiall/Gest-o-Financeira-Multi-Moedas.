import { CurrencyCode, CurrencyInfo, ExchangeRates } from '../types/finance';

export const CURRENCIES: Record<CurrencyCode, CurrencyInfo> = {
  BRL: {
    code: 'BRL',
    symbol: 'R$',
    name: 'Real Brasileiro',
    flag: '🇧🇷',
    decimals: 2,
  },
  USD: {
    code: 'USD',
    symbol: '$',
    name: 'Dólar Americano',
    flag: '🇺🇸',
    decimals: 2,
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    name: 'Euro',
    flag: '🇪🇺',
    decimals: 2,
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    name: 'Libra Esterlina',
    flag: '🇬🇧',
    decimals: 2,
  },
  JPY: {
    code: 'JPY',
    symbol: '¥',
    name: 'Iene Japonês',
    flag: '🇯🇵',
    decimals: 0,
  },
  CAD: {
    code: 'CAD',
    symbol: 'C$',
    name: 'Dólar Canadense',
    flag: '🇨🇦',
    decimals: 2,
  },
  AUD: {
    code: 'AUD',
    symbol: 'A$',
    name: 'Dólar Australiano',
    flag: '🇦🇺',
    decimals: 2,
  },
  CHF: {
    code: 'CHF',
    symbol: 'CHF',
    name: 'Franco Suíço',
    flag: '🇨🇭',
    decimals: 2,
  },
};

// Tabela estática de reserva, com cotações relativas a 1 USD.
// Ela só é usada quando a busca de cotações reais falha e não existe
// nenhuma cotação salva de uma busca anterior bem-sucedida.
const STATIC_RATES: Record<CurrencyCode, number> = {
  USD: 1.0,
  BRL: 5.65,
  EUR: 0.92,
  GBP: 0.79,
  JPY: 154.2,
  CAD: 1.38,
  AUD: 1.52,
  CHF: 0.88,
};

// Cotações padrão iniciais. O campo lastUpdated fica vazio porque a tabela
// estática não tem uma data de atualização conhecida. Assim que a busca de
// cotações reais responde, o campo passa a trazer a data real informada
// pela API.
export const DEFAULT_RATES: ExchangeRates = {
  base: 'USD',
  rates: { ...STATIC_RATES },
  lastUpdated: '',
};

// ---------------------------------------------------------------------------
// Busca de cotações reais
//
// Fonte gratuita, sem chave de acesso e com CORS liberado:
// https://open.er-api.com/v6/latest/USD
// A resposta traz as cotações com base em USD e o campo
// time_last_update_utc com a data real da cotação.
// ---------------------------------------------------------------------------

const RATES_API_URL = 'https://open.er-api.com/v6/latest/USD';

// Validade do cache: 6 horas. A fonte atualiza as cotações uma vez por dia,
// então esse intervalo mantém os valores atuais sem chamadas repetidas.
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

// Tempo máximo de espera pela resposta da API, em milissegundos.
const FETCH_TIMEOUT_MS = 8000;

// Chave do cache próprio deste serviço no localStorage.
const CACHE_STORAGE_KEY = 'finglobal_exchange_rates_cache';

// Chave que o aplicativo já usa para guardar as cotações em uso. Ao gravar
// nela após uma busca bem-sucedida, a próxima abertura do aplicativo já
// começa com as cotações reais.
const APP_RATES_STORAGE_KEY = 'finglobal_rates';

const SUPPORTED_CODES: CurrencyCode[] = [
  'BRL',
  'USD',
  'EUR',
  'GBP',
  'JPY',
  'CAD',
  'AUD',
  'CHF',
];

interface RatesCacheEntry {
  rates: ExchangeRates;
  fetchedAt: number;
}

interface ExchangeRateApiResponse {
  result?: string;
  time_last_update_utc?: string;
  time_last_update_unix?: number;
  rates?: Record<string, unknown>;
}

// Cache em memória, válido enquanto a página estiver aberta.
let memoryCache: RatesCacheEntry | null = null;

// Busca em andamento, para evitar chamadas duplicadas à API.
let pendingFetch: Promise<ExchangeRates> | null = null;

/**
 * Confere se um valor desconhecido tem o formato válido de ExchangeRates.
 * A validação é local porque o módulo de utilidades importa CURRENCIES
 * daqui, e importar de volta criaria uma dependência circular.
 */
function isValidRatesObject(value: unknown): value is ExchangeRates {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<ExchangeRates>;
  if (candidate.base !== 'USD' || !candidate.rates || typeof candidate.rates !== 'object') {
    return false;
  }
  if (typeof candidate.lastUpdated !== 'string') return false;
  const ratesObj = candidate.rates as Record<string, unknown>;
  return SUPPORTED_CODES.every((code) => {
    const rate = ratesObj[code];
    return typeof rate === 'number' && Number.isFinite(rate) && rate > 0;
  });
}

/**
 * Lê o cache de cotações salvo no localStorage, se existir e for válido.
 */
function readPersistedCache(): RatesCacheEntry | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RatesCacheEntry>;
    if (!parsed || typeof parsed.fetchedAt !== 'number' || !Number.isFinite(parsed.fetchedAt)) {
      return null;
    }
    if (!isValidRatesObject(parsed.rates)) return null;
    return { rates: parsed.rates, fetchedAt: parsed.fetchedAt };
  } catch {
    return null;
  }
}

/**
 * Salva o cache de cotações no localStorage e também na chave que o
 * aplicativo lê na abertura, para a próxima sessão já nascer atualizada.
 */
function persistCache(entry: RatesCacheEntry): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(entry));
    localStorage.setItem(APP_RATES_STORAGE_KEY, JSON.stringify(entry.rates));
  } catch {
    // Ignora erros de acesso ao armazenamento local
  }
}

/**
 * Retorna as melhores cotações de reserva disponíveis: primeiro a última
 * busca bem-sucedida (memória ou localStorage) e, na falta dela, a tabela
 * estática.
 */
function getFallbackRates(): ExchangeRates {
  if (memoryCache) return memoryCache.rates;
  const persisted = readPersistedCache();
  if (persisted) {
    memoryCache = persisted;
    return persisted.rates;
  }
  return DEFAULT_RATES;
}

/**
 * Converte a data informada pela API para o formato ISO. Prioriza o campo
 * time_last_update_utc e usa time_last_update_unix como alternativa.
 */
function parseApiLastUpdated(data: ExchangeRateApiResponse): string {
  if (typeof data.time_last_update_utc === 'string') {
    const parsed = new Date(data.time_last_update_utc);
    if (!isNaN(parsed.getTime())) return parsed.toISOString();
  }
  if (typeof data.time_last_update_unix === 'number' && data.time_last_update_unix > 0) {
    return new Date(data.time_last_update_unix * 1000).toISOString();
  }
  // Sem data válida na resposta, registra o momento da busca.
  return new Date().toISOString();
}

/**
 * Faz a chamada à API de cotações e monta o objeto ExchangeRates.
 * Retorna null em qualquer falha (rede, resposta inválida ou tempo esgotado).
 */
async function requestRatesFromApi(): Promise<ExchangeRates | null> {
  if (typeof fetch !== 'function') return null;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer: ReturnType<typeof setTimeout> | null = controller
    ? setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
    : null;

  try {
    const response = await fetch(
      RATES_API_URL,
      controller ? { signal: controller.signal } : undefined
    );
    if (!response.ok) return null;

    const data = (await response.json()) as ExchangeRateApiResponse;
    if (!data || data.result !== 'success' || !data.rates) return null;

    const rates = {} as Record<CurrencyCode, number>;
    for (const code of SUPPORTED_CODES) {
      const value = data.rates[code];
      if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
        return null;
      }
      rates[code] = value;
    }

    return {
      base: 'USD',
      rates,
      lastUpdated: parseApiLastUpdated(data),
    };
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Busca as cotações reais na API gratuita, com cache em memória e no
 * localStorage válido por 6 horas. Se a API falhar, retorna a última
 * cotação salva ou a tabela estática, sem nunca lançar erro.
 *
 * @param forceRefresh Quando true, ignora o cache e busca de novo na API.
 */
export async function fetchExchangeRates(
  forceRefresh: boolean = false
): Promise<ExchangeRates> {
  const now = Date.now();

  if (!forceRefresh && memoryCache && now - memoryCache.fetchedAt < CACHE_TTL_MS) {
    return memoryCache.rates;
  }

  if (!forceRefresh) {
    const persisted = readPersistedCache();
    if (persisted && now - persisted.fetchedAt < CACHE_TTL_MS) {
      memoryCache = persisted;
      return persisted.rates;
    }
  }

  if (pendingFetch) return pendingFetch;

  pendingFetch = requestRatesFromApi()
    .then((fresh) => {
      if (fresh) {
        memoryCache = { rates: fresh, fetchedAt: Date.now() };
        persistCache(memoryCache);
        return fresh;
      }
      return getFallbackRates();
    })
    .catch(() => getFallbackRates())
    .finally(() => {
      pendingFetch = null;
    });

  return pendingFetch;
}

// Ao carregar o módulo, busca as cotações reais em segundo plano. Em caso
// de sucesso, o cache e a chave do aplicativo são atualizados, e as
// próximas aberturas já começam com os valores reais.
if (typeof window !== 'undefined' && typeof fetch === 'function') {
  void fetchExchangeRates();
}

/**
 * Converte um valor de uma moeda para outra usando as cotações informadas.
 */
export function convertCurrency(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  rates: ExchangeRates = DEFAULT_RATES
): number {
  if (from === to) return amount;
  if (!amount || isNaN(amount)) return 0;

  // Converte primeiro para USD (moeda pivô)
  const fromRate = rates.rates[from] || 1;
  const toRate = rates.rates[to] || 1;

  const inUSD = amount / fromRate;
  const inTarget = inUSD * toRate;

  return inTarget;
}

/**
 * Formata um valor monetário com o símbolo e as casas decimais da moeda.
 */
export function formatCurrency(
  amount: number,
  currency: CurrencyCode,
  showSign: boolean = false
): string {
  const info = CURRENCIES[currency] || CURRENCIES.BRL;
  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);

  let formatted = absAmount.toLocaleString('pt-BR', {
    minimumFractionDigits: info.decimals,
    maximumFractionDigits: info.decimals,
  });

  if (currency === 'JPY') {
    formatted = Math.round(absAmount).toLocaleString('pt-BR');
  }

  const sign = isNegative ? '- ' : showSign && amount > 0 ? '+ ' : '';
  return `${sign}${info.symbol} ${formatted}`;
}

/**
 * Retorna a taxa de câmbio direta entre duas moedas
 * (por exemplo, 1 USD vale 5,65 BRL e 1 EUR vale 6,14 BRL).
 */
export function getExchangeRate(
  from: CurrencyCode,
  to: CurrencyCode,
  rates: ExchangeRates = DEFAULT_RATES
): number {
  return convertCurrency(1, from, to, rates);
}
