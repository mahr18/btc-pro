export const MARKETS = [
  {
    id: 'XAU',
    kind: 'gold',
    label: 'ذهب',
    short: 'XAU',
    pair: 'PAXG/USDT',
    binance: 'PAXGUSDT',
    okx: null,
  },
  {
    id: 'BTC',
    kind: 'crypto',
    label: 'بيتكوين',
    short: 'BTC',
    pair: 'BTC/USDT',
    binance: 'BTCUSDT',
    okx: 'BTC-USDT-SWAP',
  },
  {
    id: 'ETH',
    kind: 'crypto',
    label: 'إيثيريوم',
    short: 'ETH',
    pair: 'ETH/USDT',
    binance: 'ETHUSDT',
    okx: 'ETH-USDT-SWAP',
  },
  {
    id: 'SOL',
    kind: 'crypto',
    label: 'سولانا',
    short: 'SOL',
    pair: 'SOL/USDT',
    binance: 'SOLUSDT',
    okx: 'SOL-USDT-SWAP',
  },
];

export const TF_LIST = ['15m', '1h', '4h', '1d'];

export const TF_META = {
  '15m': { label: '15 د', ms: 15 * 60 * 1000 },
  '1h': { label: '1 س', ms: 60 * 60 * 1000 },
  '4h': { label: '4 س', ms: 4 * 60 * 60 * 1000 },
  '1d': { label: '1 ي', ms: 24 * 60 * 60 * 1000 },
};

const STABLES = new Set([
  'USDC', 'FDUSD', 'TUSD', 'BUSD', 'USDP', 'DAI', 'EUR', 'EURI', 'AEUR', 'USD1',
  'USDE', 'USDD', 'RLUSD', 'PYUSD', 'USDS', 'GUSD', 'USTC', 'FRAX', 'LUSD', 'USDQ',
  'XUSD', 'USDY', 'CRVUSD', 'GHO', 'USDG',
]);

export function baseOf(symbol) {
  return symbol.endsWith('USDT') ? symbol.slice(0, -4) : symbol;
}

export function isLeveraged(symbol) {
  return /(UP|DOWN|BULL|BEAR)USDT$/.test(symbol);
}

export function isScannerSymbol(symbol) {
  if (!symbol.endsWith('USDT')) return false;
  if (isLeveraged(symbol)) return false;
  if (STABLES.has(baseOf(symbol))) return false;
  return true;
}

export function marketById(id) {
  return MARKETS.find((m) => m.id === id) || null;
}

export function marketFromSymbol(symbol) {
  return MARKETS.find((m) => m.binance === symbol) || {
    id: symbol,
    kind: 'crypto',
    label: baseOf(symbol),
    short: baseOf(symbol),
    pair: `${baseOf(symbol)}/USDT`,
    binance: symbol,
    okx: `${baseOf(symbol)}-USDT-SWAP`,
    extra: true,
  };
}
