const FEED = 'https://api.rss2json.com/v1/api.json?rss_url=' + encodeURIComponent('https://www.coindesk.com/arc/outboundfeeds/rss/');

const WORDS = [
  ['bitcoin', 'بيتكوين'],
  ['btc', 'BTC'],
  ['ethereum', 'إيثيريوم'],
  ['eth', 'ETH'],
  ['solana', 'SOL'],
  ['gold', 'ذهب'],
  ['sec', 'تنظيم'],
  ['etf', 'ETF'],
  ['fed', 'فيدرالي'],
];

export async function loadNews() {
  const res = await fetch(FEED, { cache: 'no-store' });
  if (!res.ok) throw new Error('news');
  const body = await res.json();
  if (body.status !== 'ok' || !Array.isArray(body.items)) throw new Error('news');
  return body.items.slice(0, 12).map((item) => {
    const title = String(item.title || '').trim();
    const link = String(item.link || '');
    if (!title || !/^https:\/\//.test(link)) return null;
    const low = title.toLowerCase();
    const tags = WORDS.filter(([w]) => low.includes(w)).map(([, label]) => label);
    return {
      title,
      link,
      at: item.pubDate || '',
      tags,
      source: 'CoinDesk',
    };
  }).filter(Boolean);
}
