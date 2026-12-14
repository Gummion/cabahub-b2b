/** Import de fiches produit (Made-in-China, Alibaba, 1688, autres) : format commun et analyse de texte. */

export type ImportData = {
  url?: string;
  platform?: string;
  title?: string;
  images?: string[];
  price?: number;
  priceMax?: number;
  currency?: string;
  moq?: number;
  unit?: string;
  specs?: string[];
  supplier?: { name?: string; store?: string; city?: string; badges?: string };
};

export function platformOf(url: string) {
  const h = (() => {
    try {
      return new URL(url).hostname;
    } catch {
      return '';
    }
  })();
  return h.includes('1688') ? '1688' : h.includes('aliexpress') ? 'aliexpress' : h.includes('alibaba') ? 'alibaba' : h.includes('made-in-china') ? 'made-in-china' : 'autre';
}

const toNum = (s?: string | null) => {
  if (!s) return undefined;
  const v = Number(String(s).replace(/\s/g, '').replace(/,(?=\d{3}\b)/g, '').replace(',', '.'));
  return Number.isFinite(v) && v > 0 ? v : undefined;
};

export function normUnit(u?: string) {
  const x = (u ?? '').toLowerCase();
  if (/^(kg|kgs|kilo|kilogram|kilogramme|千克|公斤)/.test(x)) return 'kg';
  if (/^(pair|paire|双)/.test(x)) return 'paire';
  if (/^(set|lot|套)/.test(x)) return 'lot';
  if (/^(carton|box|boîte|箱)/.test(x)) return 'carton';
  return x ? 'pièce' : undefined;
}

/** Prix, minimum, société, lieu et caractéristiques depuis le texte visible d’une page. */
export function parseText(T: string): ImportData {
  const out: ImportData = {};
  let r: RegExpMatchArray | null;
  if ((r = T.match(/US\s?\$\s?([\d.,]+)(?:\s*[-~]\s*(?:US\s?\$\s?)?([\d.,]+))?/))) Object.assign(out, { currency: 'USD', price: toNum(r[1]), priceMax: toNum(r[2]) });
  else if ((r = T.match(/[¥￥]\s?([\d.,]+)(?:\s*[-~]\s*[¥￥]?\s?([\d.,]+))?/))) Object.assign(out, { currency: 'CNY', price: toNum(r[1]), priceMax: toNum(r[2]) });
  else if ((r = T.match(/€\s?([\d.,]+)|([\d.,]+)\s?€/))) Object.assign(out, { currency: 'EUR', price: toNum(r[1] ?? r[2]) });
  else if ((r = T.match(/\$\s?([\d.,]+)(?:\s*[-~]\s*\$?\s?([\d.,]+))?/))) Object.assign(out, { currency: 'USD', price: toNum(r[1]), priceMax: toNum(r[2]) });
  const m =
    T.match(/([\d.,]+)\s*([A-Za-zÀ-ÿ一-龥]+)\s*\(\s*(?:MOQ|Commande min|Min)/i) ??
    T.match(/(?:Min\.?\s*(?:order|commande)|Commande minimale|Quantité minimale|Minimum order)[^\d]{0,25}([\d.,]+)\s*([A-Za-zÀ-ÿ]+)/i) ??
    T.match(/([\d.,]+)\s*(件|个|千克|公斤|kg|套|箱|双)?\s*起批/);
  if (m) {
    out.moq = toNum(m[1]);
    out.unit = normUnit(m[2]);
  }
  const c =
    T.match(/[A-Z][A-Za-z0-9 .,'&()\-]{2,80}?(?:Co\.,?\s*Ltd\.?|Co\.?,?\s*Limited|Limited|Corporation|Inc\.)/) ?? T.match(/[一-龥（）()]{2,30}有限公司/);
  const loc = T.match(/(?:Location|Localisation|Adresse|Province|所在地)\s*[:：]?\s*([^\n]{3,60})/i) ?? T.match(/\b([A-Z][a-z]+),\s*(?:China|Chine|Mainland China)\b/);
  const badges = ['Audited Supplier', 'Diamond Member', 'Gold Member', 'Verified', 'Fournisseur audité', 'Membre Diamant', 'Trade Assurance', '实力商家', '诚信通'].filter((b) => T.includes(b));
  const y = T.match(/(\d{1,2})\s*(?:YRS|yrs|years|ans|年)\b/);
  if (y) badges.push(`${y[1]} ans`);
  if (c || loc || badges.length) out.supplier = { name: c?.[0]?.trim(), city: loc?.[1]?.trim(), badges: badges.join(', ') || undefined };
  const specs = T.split('\n')
    .map((l) => l.trim())
    .filter((l) => /^[^:：]{2,35}[:：]\s*\S.{0,70}$/.test(l) && !/https?:/.test(l))
    .slice(0, 14)
    .map((l) => l.replace('：', ':').replace(/\s*:\s*/, ' : '));
  if (specs.length) out.specs = specs;
  return out;
}

/** Fusionne et nettoie ce que renvoient le bouton, le lien ou le texte collé. */
export function cleanImport(d: ImportData): ImportData {
  const title = (d.title ?? '').replace(/\s*[-|]\s*(Made-in-China\.com|Alibaba\.com|1688\.com|1688|AliExpress).*$/i, '').trim();
  return {
    ...d,
    title: title.slice(0, 200) || undefined,
    platform: d.platform ?? (d.url ? platformOf(d.url) : undefined),
    price: toNum(String(d.price ?? '')),
    priceMax: toNum(String(d.priceMax ?? '')),
    moq: toNum(String(d.moq ?? '')),
    unit: normUnit(d.unit) ?? d.unit,
    images: Array.from(new Set((d.images ?? []).filter((u) => /^https?:\/\//.test(u)))).slice(0, 6),
  };
}

/** Code du bouton « Importer dans CabaHub » (favori à glisser dans la barre du navigateur). */
export function bookmarkletHref(origin: string) {
  const src = `(function(){var d=document,L=location,T=d.body.innerText||'';
function m(n){var e=d.querySelector('meta[property="'+n+'"],meta[name="'+n+'"]');return e?e.content:''}
function q(s){try{var e=d.querySelector(s);return e?(e.innerText||e.textContent||'').trim():''}catch(x){return ''}}
function f(a){for(var i=0;i<a.length;i++){var v=q(a[i]);if(v&&v.length<120)return v}return ''}
var h=L.hostname,P=h.indexOf('1688')>=0?'1688':h.indexOf('aliexpress')>=0?'aliexpress':h.indexOf('alibaba')>=0?'alibaba':h.indexOf('made-in-china')>=0?'made-in-china':'autre';
var title=m('og:title')||f(['h1','[class*=product-title]','[class*=title-text]','[class*=d-title]'])||d.title;
var imgs=[],seen={};function add(u){if(!u)return;u=String(u).trim();if(u.indexOf('//')===0)u='https:'+u;if(!/^https?:/.test(u))return;u=u.replace(/_\\d+x\\d+(q\\d+)?\\.(jpg|jpeg|png|webp)(_\\.webp)?$/i,'').replace(/(\\.(jpg|jpeg|png))_\\d+x\\d+.*$/i,'$1');if(seen[u])return;seen[u]=1;imgs.push(u)}
add(m('og:image'));var all=d.querySelectorAll('img');for(var i=0;i<all.length&&imgs.length<10;i++){var im=all[i],s=im.getAttribute('data-src')||im.getAttribute('data-original')||im.currentSrc||im.src,w=im.naturalWidth||im.width;if(w>=250&&!/logo|icon|avatar|sprite|qrcode|flag/i.test(s))add(s)}
var comp=f(['.company-name','[class*=company-name]','[class*=companyName]','[class*=company_name]','.shop-company-name','[class*=shop-name]','a[href*="company_profile"]']);
var store='';if(P==='made-in-china'){var mm=L.pathname.match(/^\\/(co_[^/]+)\\//);if(mm)store=L.protocol+'//'+h+'/'+mm[1]+'/'}
var ls=d.querySelectorAll('a[href]');for(var j=0;j<ls.length&&!store;j++){var hr=ls[j].href;if(/\\.en\\.alibaba\\.com|shop[a-z0-9]*\\.1688\\.com|\\/\\/[a-z0-9-]+\\.1688\\.com\\/?$|\\/company_profile/.test(hr))store=hr.split('?')[0]}
var specs=[],rows=d.querySelectorAll('tr');for(var k=0;k<rows.length&&specs.length<14;k++){var c=rows[k].querySelectorAll('th,td');if(c.length===2){var a=c[0].innerText.trim().replace(/[:：]$/,''),b=c[1].innerText.trim();if(a&&b&&a.length<40&&b.length<80)specs.push(a+' : '+b)}}
if(specs.length<3){var dts=d.querySelectorAll('dt');for(var x=0;x<dts.length&&specs.length<14;x++){var dd=dts[x].nextElementSibling;if(dd&&dd.tagName==='DD'){var a2=dts[x].innerText.trim().replace(/[:：]$/,''),b2=dd.innerText.trim();if(a2&&b2&&a2.length<40&&b2.length<80)specs.push(a2+' : '+b2)}}}
var url=P==='1688'?L.href.split('?')[0]:L.origin+L.pathname;
var data={v:1,url:url,platform:P,title:title,images:imgs.slice(0,6),text:T.slice(0,20000),supplier:{name:comp,store:store},specs:specs};
var b64=btoa(unescape(encodeURIComponent(JSON.stringify(data))));
var w=window.open('${origin}/admin/produits/nouveau#import='+encodeURIComponent(b64),'_blank');if(!w)alert('Autorisez les fenêtres pop-up pour CabaHub puis recommencez.');})();`;
  return 'javascript:' + encodeURIComponent(src.replace(/\n/g, ''));
}

/** Données reçues du bouton : le texte de la page est analysé ici, côté CabaHub. */
export function fromBookmarklet(raw: string): ImportData | null {
  try {
    const json = decodeURIComponent(escape(atob(decodeURIComponent(raw))));
    const d = JSON.parse(json) as ImportData & { text?: string; specs?: string[] };
    const t = parseText(d.text ?? '');
    return cleanImport({
      ...t,
      url: d.url,
      platform: d.platform,
      title: d.title,
      images: d.images,
      specs: d.specs?.length ? d.specs : t.specs,
      supplier: { ...t.supplier, ...Object.fromEntries(Object.entries(d.supplier ?? {}).filter(([, v]) => v)) },
    });
  } catch {
    return null;
  }
}
