/* CabaHub · module d'import de fiche produit.
 * Chargé par le favori « Importer dans CabaHub » sur la page d'un produit (1688, Alibaba, Made-in-China, autres).
 * Lit les données structurées de la page, traduit le chinois en français, puis ouvre CabaHub avec la fiche remplie.
 * window.__cabahubExtract() renvoie les données sans rien ouvrir (tests). */
(function () {
  'use strict';
  var VERSION = 3;
  var me = document.currentScript && document.currentScript.src;
  var ORIGIN = (window.__cabahubOrigin || (me ? new URL(me).origin : 'https://www.cabahub2b.com'));

  /* ---------- utilitaires ---------- */
  var d = document, L = location;
  function txt(e) { return e ? (e.innerText || e.textContent || '').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').replace(/\s+([,.;])/g, '$1').trim() : ''; }
  function q(s, root) { try { return (root || d).querySelector(s); } catch (e) { return null; } }
  function qa(s, root) { try { return Array.prototype.slice.call((root || d).querySelectorAll(s)); } catch (e) { return []; } }
  function meta(n) { var e = q('meta[property="' + n + '"],meta[name="' + n + '"]'); return e ? (e.content || '').trim() : ''; }
  function num(s) {
    if (s == null) return undefined;
    if (typeof s === 'number') return isFinite(s) && s > 0 ? s : undefined;
    s = String(s).replace(/[^\d.,]/g, '');
    // 1.234,56 / 1,234.56 / 2,60 / 1 000
    if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
    var v = parseFloat(s.replace(/[^\d.]/g, ''));
    return isFinite(v) && v > 0 ? v : undefined;
  }
  function uniq(a) { var o = [], s = {}; for (var i = 0; i < a.length; i++) { var k = a[i]; if (k && !s[k]) { s[k] = 1; o.push(k); } } return o; }
  function absUrl(u) { if (!u) return ''; u = String(u).trim(); if (u.indexOf('//') === 0) u = 'https:' + u; return /^https?:/.test(u) ? u : ''; }
  function cleanImg(u) {
    u = absUrl(u);
    if (!u) return '';
    return u
      .replace(/_\d+x\d+(q\d+)?\.(jpg|jpeg|png|webp)(_\.webp)?$/i, '')
      .replace(/(\.(jpg|jpeg|png))_\d+x\d+.*$/i, '$1')
      .replace(/\.(jpg|jpeg|png)_\.webp$/i, '.$1')
      .replace(/^(https:\/\/image\.made-in-china\.com\/.*)\.webp$/i, '$1.jpg');
  }
  function ldJson() {
    var out = [];
    qa('script[type="application/ld+json"]').forEach(function (s) {
      try { var j = JSON.parse(s.textContent); [].concat(j['@graph'] || j).forEach(function (x) { out.push(x); }); } catch (e) {}
    });
    return out;
  }
  function ld(type) { var a = ldJson(); for (var i = 0; i < a.length; i++) if (a[i] && a[i]['@type'] === type) return a[i]; return null; }
  function htmlDecode(s) { var t = d.createElement('textarea'); t.innerHTML = s; return t.value; }
  function dlPairs(root, dtSel, ddSel) {
    var out = [];
    qa(dtSel, root).forEach(function (dt) {
      var dd = dt.nextElementSibling;
      if (dd && (!ddSel || dd.matches(ddSel))) {
        var k = txt(dt).replace(/[:：]\s*$/, ''), v = txt(dd);
        if (k && v && k.length < 60) out.push([k, v]);
      }
    });
    return out;
  }
  function genericSpecs() {
    var specs = [];
    qa('tr').forEach(function (r) {
      if (specs.length >= 30) return;
      var c = r.querySelectorAll('th,td');
      if (c.length === 2) { var a = txt(c[0]).replace(/[:：]$/, ''), b = txt(c[1]); if (a && b && a.length < 50 && b.length < 150) specs.push([a, b]); }
    });
    if (specs.length < 3) specs = specs.concat(dlPairs(d, 'dt'));
    return specs.slice(0, 30);
  }
  function unitOf(s) { return (s || '').replace(/[\d\s.,+\-~≥<>()（）]/g, '').replace(/^\/|MOQ/gi, '').trim(); }

  /* ---------- 1688 ---------- */
  function from1688() {
    var ctx = window.context && window.context.result;
    if (!ctx || !ctx.data) return null;
    var D = ctx.data, G = (ctx.global && ctx.global.globalData && ctx.global.globalData.model) || {};
    var f = function (k) { return (D[k] && D[k].fields) || {}; };
    var T = f('productTitle'), tm = G.tradeModel || {}, ship = f('shippingServices').freightInfo || f('shippingServices') || {};
    var pack = f('productPackInfo'), gal = f('gallery'), attrs = (f('productAttributes').data || []);
    var cp = (tm.offerPriceModel && tm.offerPriceModel.currentPrices) || (f('mainPrice').priceModel || {}).currentPrices || [];
    var minP = num(tm.minPrice), maxP = num(tm.maxPrice);
    var tiers = [];
    var byQty = {};
    cp.forEach(function (x) { var m = num(x.beginAmount) || 1, p = num(x.price); if (p && !byQty[m]) { byQty[m] = 1; tiers.push({ min: m, price: p }); } });
    if (tiers.length < 2) tiers = [];
    var mp = (f('mainPrice').priceModel || {}).currentPrices || [];
    var prices = cp.concat(mp).map(function (x) { return num(x.price); }).filter(Boolean);
    var price = minP || (prices.length ? Math.min.apply(null, prices) : undefined);
    var hi = Math.max.apply(null, [maxP || 0].concat(prices));
    var priceMax = hi && hi !== price ? hi : undefined;
    // Variantes : chaque niveau de « specAttrs » (séparé par >) et son nom retrouvé dans les attributs.
    var levels = [];
    (tm.skuMap || []).forEach(function (s) {
      htmlDecode(s.specAttrs || '').split('>').forEach(function (v, i) { levels[i] = levels[i] || []; if (levels[i].indexOf(v) < 0) levels[i].push(v); });
    });
    var variants = levels.map(function (vals, i) {
      var name = '';
      attrs.forEach(function (a) { var av = (a.values || [a.value]).join('、'); if (!name && vals.some(function (v) { return av.indexOf(v) >= 0; })) name = a.name; });
      return { name: name || (i === 0 ? '选项' : '选项 ' + (i + 1)), values: vals.slice(0, 30) };
    });
    var stock = (tm.skuMap || []).reduce(function (s, x) { return s + (Number(x.canBookCount) || 0); }, 0) || num(tm.canBookedAmount);
    var info = (pack.pieceWeightScale && pack.pieceWeightScale.pieceWeightScaleInfo && pack.pieceWeightScale.pieceWeightScaleInfo[0]) || null;
    var shop = T.shopInfo || {}, rate = T.rateInfo || {}, seller = G.sellerModel || {};
    var sold = '';
    (T.scrollInfo || []).forEach(function (x) { if (/全网销量/.test(x.prefix || '') && x.text) sold = x.text + ' vendus (toutes plateformes)'; });
    if (!sold) (T.scrollInfo || []).forEach(function (x) { if (/已售/.test(x.prefix || '') && x.text && !sold) sold = x.text + ' vendus'; });
    var bodyT = d.body.innerText || '';
    var years = (bodyT.match(/入驻\s*(\d+)\s*年/) || [])[1];
    var loc = ship.location || '';
    var reviews = (rate.commonTagNodeList || []).filter(function (x) { return x.name === '全部'; })[0];
    return {
      title: T.title,
      unit: T.unit || tm.unit,
      price: price, priceMax: priceMax, currency: 'CNY', tiers: tiers,
      moq: num(tm.beginAmount) || 1,
      images: (gal.mainImage || gal.offerImgList || []).map(cleanImg),
      video: gal.video && gal.video.videoUrl,
      specs: attrs.map(function (a) { return [a.name, (a.values || [a.value]).join(', ')]; }),
      variants: variants.filter(function (v) { return v.values.length > 1 || variants.length === 1; }),
      unitWeightKg: num(pack.unitWeight) || num(ship.unitWeight) || (info && info.weight ? info.weight / 1000 : undefined),
      pack: info ? info.length + ' × ' + info.width + ' × ' + info.height + ' cm, ' + info.weight + ' g' : undefined,
      leadTimeDays: num(ship.deliveryLimit),
      leadTimeText: ship.logisticsText,
      shipFrom: loc,
      stock: stock,
      stats: { sold: sold.trim() || undefined, rating: num(rate.goodsGrade), reviews: reviews ? reviews.count : undefined, goodRate: rate.goodRates ? rate.goodRates + ' %' : undefined },
      labels: T.labels || [],
      supplier: {
        name: shop.companyName || seller.companyName,
        store: seller.winportUrl ? seller.winportUrl.replace(/\/?$/, '/') : '',
        city: loc,
        country: 'Chine',
        kind: shop.cardType === 'factory' || (seller.sellerSign && seller.sellerSign.signs && seller.sellerSign.signs.isFactoryDealer) ? 'usine' : 'negoce',
        years: years ? Number(years) : undefined,
        rating: num(String(shop.sellerSlrServiceScore || '').replace('分', '')),
        repeatRate: shop.byrRepeatRate3m,
        goodRate: rate.goodRates ? rate.goodRates + ' %' : undefined,
        fulfilRate: (bodyT.match(/综合履约率\s*\n?\s*([\d.]+%)/) || [])[1],
      },
    };
  }

  /* ---------- Alibaba ---------- */
  function fromAlibaba() {
    var g = window.detailData && window.detailData.globalData;
    if (!g || !g.product) return null;
    var p = g.product, s = g.seller || {}, tr = g.trade || {};
    var lad = (p.price && p.price.productLadderPrices) || [];
    var usd = lad.map(function (x) { return { min: num(x.min) || 1, price: num(x.dollarPrice) || (p.price.currencyRule ? undefined : num(x.price)) }; }).filter(function (x) { return x.price; });
    var range = p.price && p.price.productRangePrices;
    var price = usd.length ? Math.min.apply(null, usd.map(function (x) { return x.price; })) : num(range && (range.dollarPriceRangeLow || range.priceRangeLow));
    var priceMax = usd.length ? Math.max.apply(null, usd.map(function (x) { return x.price; })) : num(range && (range.dollarPriceRangeHigh || range.priceRangeHigh));
    var props = [].concat(p.productKeyIndustryProperties || [], p.productBasicProperties || [], p.productOtherProperties || []);
    var seen = {}, specs = [];
    props.forEach(function (a) { var k = a.attrName, v = a.attrValue; if (k && v && !seen[k]) { seen[k] = 1; specs.push([k, v]); } });
    var imgs = [], video = '';
    (p.mediaItems || []).forEach(function (m) {
      if (m.type === 'image' && m.imageUrl) imgs.push(cleanImg(m.imageUrl.big || m.imageUrl.normal));
      if (m.type === 'video' && !video) video = (m.videoUrl && (m.videoUrl.hd || m.videoUrl.sd || m.videoUrl)) || m.videoUrl || '';
    });
    var variants = ((p.sku && p.sku.skuAttrs) || []).map(function (a) { return { name: a.name, values: (a.values || []).map(function (v) { return v.name; }).slice(0, 30) }; });
    var lt = tr.leadTimeInfo && tr.leadTimeInfo.ladderPeriodList && tr.leadTimeInfo.ladderPeriodList[0];
    var li = tr.logisticInfo || {};
    var sr = s.supplierRatingReviews || {};
    var rv = (g.review && g.review.productReview) || {};
    var crumbs = qa('[class*=breadcrumb] a, nav[aria-label*=readcrumb] a').map(txt).filter(function (x) { return x && x.length < 50; });
    var bt = String(s.companyBusinessType || '');
    return {
      title: p.subject,
      unit: (p.price && p.price.unit) || tr.tradeInfo && tr.tradeInfo.quantityUnitStr,
      price: price, priceMax: priceMax !== price ? priceMax : undefined, currency: 'USD',
      tiers: usd.length > 1 ? usd : [],
      moq: num(p.moq) || 1,
      images: imgs,
      video: typeof video === 'string' ? absUrl(video) : '',
      specs: specs,
      variants: variants,
      unitWeightKg: num(li.unitWeight),
      pack: li.unitVolume ? li.unitVolume : undefined,
      leadTimeDays: lt ? num(lt.processPeriod) : undefined,
      shipFrom: p.deliverPlace === 'CN' ? 'Chine' : p.deliverPlace,
      category: crumbs.slice(-1)[0],
      incoterm: tr.tradeInfo && tr.tradeInfo.tradePriceType,
      stats: { sold: tr.salesVolume, rating: num(rv.averageStar), reviews: rv.totalReviewCount },
      certifications: (g.certification || []).map(function (c) { return c.certName + (c.certValidPeriod ? ' (' + c.certValidPeriod + ')' : ''); }),
      supplier: {
        name: s.companyName,
        store: s.subDomain ? 'https://' + s.subDomain + '/' : s.homeUrl ? s.homeUrl.split('?')[0].replace(/index\.html$/, '') : '',
        country: s.companyRegisterCountry === 'CN' ? 'Chine' : s.companyRegisterCountry === 'HK' ? 'Hong Kong' : s.companyRegisterCountry,
        kind: /manufactur|factory/i.test(bt) ? 'usine' : /trad/i.test(bt) ? 'negoce' : undefined,
        businessType: bt,
        years: num(s.companyJoinYears),
        rating: num(sr.averageStar),
        reviews: (function () { var m = (d.body.innerText || '').match(/\d[.,]\d\s*\/\s*5\s*\((\d+)\)/); return m ? Number(m[1]) : undefined; })(),
        responseTime: s.responseTimeText,
        onTimeRate: s.supplierOnTimeDeliveryRate,
        orders6m: s.tradeHalfYear && s.tradeHalfYear.ordCnt6m,
        revenue6m: s.tradeHalfYear && s.tradeHalfYear.ordAmt ? 'US$ ' + s.tradeHalfYear.ordAmt : undefined,
        verified: !!s.companyHasPassAssessment,
        goldPlus: !!s.accountIsGoldPlusSupplier,
        badges: [s.companyHasPassAssessment && 'Verified', s.accountIsGoldPlusSupplier && 'Gold Plus', s.accountIsPaidMember && 'Membre payant'].filter(Boolean).join(', '),
      },
    };
  }

  /* ---------- Made-in-China ---------- */
  // Profil : libellés « .sr-comProfile-label » suivis de leur valeur (dt/dd ou div/div), sur la fiche produit ou sur company_info.html.
  function micProfile(root) {
    var prof = {};
    qa('.sr-comProfile-label, .info-label-txt', root).forEach(function (l) {
      var v = l.nextElementSibling || (l.parentElement && l.parentElement.nextElementSibling);
      var k = txt(l).replace(/[:：]\s*$/, '');
      var val = v ? txt(v) : '';
      if (k && val && k.length < 70 && !prof[k]) prof[k] = val;
    });
    qa('tr', root).forEach(function (tr) {
      var c = tr.querySelectorAll('th,td');
      if (c.length >= 2) { var k = txt(c[0]).replace(/[:：]\s*$/, ''); if (/audit/i.test(k) && !prof[k]) prof[k] = txt(c[1]).split(/V[ée]rifi/)[0].trim(); }
    });
    return prof;
  }
  function micSupplier(prof) {
    var pick = function (re) { for (var k in prof) if (re.test(k)) return prof[k]; return undefined; };
    var addr = pick(/^Adresse|^Address/i);
    var parts = (addr || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    if (parts.length && /china|chine/i.test(parts[parts.length - 1])) parts.pop();
    var bt = pick(/Type d.Entreprise|Business Type/i) || '';
    var auditK = Object.keys(prof).filter(function (k) { return /audit/i.test(k); })[0];
    var auditV = auditK ? (prof[auditK].match(/[A-Z]{2,}-[A-Z0-9-]+/) || [])[0] : undefined;
    var auditor = auditK ? (auditK.match(/^([A-ZÜ]{2,}[\w Ü]*?)\s+(?:Rapport|Audit|Report)/) || [])[1] : undefined;
    return {
      address: addr,
      city: parts.length >= 2 ? parts.slice(-2).join(', ') : parts[0],
      businessType: bt || undefined,
      kind: /fabricant|manufactur|usine|factory/i.test(bt) ? 'usine' : bt ? 'negoce' : undefined,
      audit: auditV ? (auditor ? auditor + ' · ' : '') + auditV : undefined,
      payment: pick(/Conditions de Paiement|Payment Terms/i),
      incoterms: pick(/Incoterms/i),
      leadTime: pick(/Délai Moyen|Lead Time/i),
      port: pick(/Port le plus|Nearest Port/i),
      mainProducts: pick(/Produits Principaux|Main Products/i),
      markets: pick(/Principaux Marchés|Main Markets/i),
      founded: pick(/Année de Création|Year of Establishment/i),
      exportYear: pick(/Année d.Exportation|Export Year/i),
      employees: pick(/^Nombre d.Employés$|Number of Employees/i),
      area: pick(/Surface de l.Usine|Factory Size/i),
      capital: pick(/Capital Social|Registered Capital/i),
      oem: pick(/Service OEM|OEM/i),
      repeatRate: pick(/Répéter le choix|Repeat Buyers/i),
      qc: pick(/Type d.inspection|Inspecteurs AQ/i),
    };
  }
  function fromMic() {
    var h1 = q('h1');
    if (!h1 || !/made-in-china/.test(L.hostname)) return null;
    var prod = ld('Product') || {}, org = ld('Organization') || {}, vid = ld('VideoObject'), bc = ld('BreadcrumbList');
    // Prix : paliers (carrousel) ou prix unique « 2,60-3,80 $US / 1 Kg(MOQ) ».
    var tiers = [], unit = '', moq;
    qa('.sr-proMainInfo-baseInfo-propertyPrice li, .swiper-slide-div').forEach(function (li) {
      var pr = num(txt(q('.swiper-money-container', li)) || txt(li).split(/\n| (?=\d+\s*-)/)[0]);
      var qt = txt(q('.swiper-unit-container', li));
      var mn = num((qt.match(/^[\d\s.,  ]+/) || [''])[0]);
      if (pr && mn) { tiers.push({ min: mn, price: pr }); unit = unit || txt(q('.unit', li)); }
    });
    var ptxt = txt(q('.sr-proMainInfo-baseInfo-propertyPrice')) || txt(q('[class*=price]'));
    var cur = /US\s?\$|\$\s?US|USD|\$/.test(ptxt) ? 'USD' : /€|EUR/.test(ptxt) ? 'EUR' : /¥|CNY|RMB/.test(ptxt) ? 'CNY' : 'USD';
    var price, priceMax;
    if (tiers.length) {
      tiers.sort(function (a, b) { return a.min - b.min; });
      moq = tiers[0].min;
      var ps = tiers.map(function (t) { return t.price; });
      price = Math.min.apply(null, ps); priceMax = Math.max.apply(null, ps);
      if (tiers.length < 2) tiers = [];
    } else {
      var m = ptxt.match(/([\d\s., ]+)\s*(?:-|~)\s*([\d\s., ]+)/) || ptxt.match(/([\d.,]+)/);
      if (m) { price = num(m[1]); priceMax = num(m[2]); }
      var mq = ptxt.match(/([\d\s., ]+)\s*([A-Za-zÀ-ÿ²³.]+(?:\s[A-Za-zÀ-ÿ]+)?)\s*\(\s*MOQ/i);
      if (mq) { moq = num(mq[1]); unit = mq[2]; }
    }
    if (!price && prod.offers) { var o = [].concat(prod.offers)[0]; price = num(o.lowPrice || o.price); priceMax = num(o.highPrice); cur = o.priceCurrency || cur; }
    // Caractéristiques : « Attributs du produit » (dt/dd), « Détails du produit » (tableau « Libellé: valeur ») et « Info de Base » (div).
    var specs = [], seenK = {};
    var addSpec = function (k, v) { k = (k || '').replace(/[:：]\s*$/, '').trim(); v = (v || '').trim(); var key = k.toLowerCase(); if (k && v && k.length < 70 && v.length < 300 && !seenK[key]) { seenK[key] = 1; specs.push([k, v]); } };
    dlPairs(d, 'dt.product-attrs-label').forEach(function (kv) { addSpec(kv[0], kv[1]); });
    qa('tr').forEach(function (tr) { if (tr.closest('.detail-desc')) return; var c = tr.children; if (c.length === 2 && /[:：]\s*$/.test(txt(c[0]))) addSpec(txt(c[0]), txt(c[1])); });
    qa('.basic-info-list .bsc-item, .basic-info-list > div').forEach(function (it) { addSpec(txt(q('.bac-item-label', it)), txt(q('.bac-item-value', it))); });
    // Description complète du fournisseur (texte, tableaux en lignes « a | b | c »).
    var descEl = q('.detail-desc') || q('.J-rich-text') || q('#product-description');
    var fullDesc = '';
    if (descEl) {
      fullDesc = (descEl.innerText || '').replace(/^\s*Description de Produit\s*|^\s*Product Description\s*/i, '')
        .replace(/[ \t]*\n\t\n[ \t]*/g, ' | ').replace(/\t/g, ' | ').replace(/( \| ){2,}/g, ' | ').replace(/\n \| /g, '\n')
        .replace(/[\u200b-\u200f\u202a-\u202e]/g, '').replace(/\n{3,}/g, '\n\n').trim();
    }
    // Profil fournisseur : Type d'entreprise, adresse, paiement, incoterms, délai, port, produits, marchés…
    var prof = micProfile(d);
    var pick = function (re) { for (var k in prof) if (re.test(k)) return prof[k]; return undefined; };
    var addr = pick(/^Adresse|^Address/i);
    var parts = (addr || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    if (parts.length && /china|chine/i.test(parts[parts.length - 1])) parts.pop();
    var city = parts.length >= 2 ? parts.slice(-2).join(', ') : parts[0];
    var bt = pick(/Type d.Entreprise|Business Type/i) || '';
    var ci = q('.sr-com-info-container') || q('.sr-comInfo-sign') || d;
    var citxt = txt(ci);
    var rating = (citxt.match(/(\d[.,]\d)\s*\(\s*(\d+)/) || []);
    var bodyT = d.body.innerText || '';
    var head = txt(q('.sr-linkTo-comInfo')) || citxt;
    if (!rating[1]) { var ev = head.match(/(?:Évaluation|Rating)\s*(\d[.,]\d)/i); if (ev) rating = [ev[0], ev[1]]; }
    var since = (head.match(/(?:Depuis|Since)\s*(\d{4})/i) || [])[1];
    var tipCity = txt(q('.company-location .tip')) || '';
    var audit = (bodyT.match(/identifiant\s*"?([A-Z]{2,}-[A-Z0-9-]+)"?/i) || bodyT.match(/ID\s*"?(MIC-[A-Z0-9-]+)/i) || [])[1];
    var auditor = (bodyT.match(/audité par\s+([A-ZÜ][\wÜ ]+?)[.,]/i) || bodyT.match(/audited by\s+([A-ZÜ][\wÜ ]+?)[.,]/i) || [])[1];
    var badges = qa('.sr-com-info-container img[alt], .sr-com-info-container .tip-con').map(function (e) { return e.getAttribute('alt') || txt(e).split(/Depuis|Since/)[0]; })
      .concat(/Membre Diamant|Diamond Member/.test(bodyT) ? ['Membre Diamant'] : []).concat(/Membre d.Or|Gold Member/.test(citxt + bodyT.slice(0, 3000)) ? ["Membre d'Or"] : []);
    var hl = q('.highlight-view-pc');
    var highlights = hl ? (hl.innerText || '').split('\n').map(function (x) { return x.trim(); }).filter(function (x) { return x && !/^Points forts|^Product Highlights/i.test(x); }).join('\n') : '';
    var crumbs = bc && bc.itemListElement ? bc.itemListElement.map(function (x) { return x.name; }) : [];
    var years = num((txt(q('.member-years', ci)) || '').replace(/[^\d]/g, '')) || (since ? Math.max(1, new Date().getFullYear() - Number(since)) : undefined);
    var tags = (head.match(/(Fournisseur Audité|Importateurs et exportateurs|Choix des acheteurs très fidèles|Livraison Rapide|MOQ bas|Fabricant|Usine)/g) || []);
    badges = badges.concat(tags);
    var cityFromTip = false;
    if (!city && tipCity) { city = tipCity.replace(/,\s*Chine$|,\s*China$/i, ''); cityFromTip = true; }
    var tx = (citxt.match(/Transactions?\s*:\s*([^\s]+(?:\s?\+)?)/i) || [])[1];
    return {
      title: txt(h1) || htmlDecode(prod.name || ''),
      description: [highlights, fullDesc].filter(Boolean).join('\n\n').slice(0, 8000) || '',
      category: crumbs.length >= 2 ? crumbs[crumbs.length - 2] : undefined,
      price: price, priceMax: priceMax !== price ? priceMax : undefined, currency: cur,
      tiers: tiers, moq: moq, unit: unit,
      images: [].concat(prod.image || []).map(cleanImg),
      video: vid && vid.contentUrl,
      specs: specs,
      variants: [],
      leadTimeText: pick(/Délai Moyen|Lead Time/i),
      shipFrom: city,
      incoterm: pick(/Incoterms/i),
      supplier: {
        name: htmlDecode(org.name || '') || txt(q('.sr-comInfo-title')),
        store: (L.pathname.match(/^\/(co_[^/]+)\//) || [])[1] ? L.protocol + '//' + L.hostname + '/' + L.pathname.match(/^\/(co_[^/]+)\//)[1] + '/' : org.url,
        city: city,
        address: addr,
        country: 'Chine',
        kind: /fabricant|manufactur|usine|factory/i.test(bt) ? 'usine' : bt ? 'negoce' : undefined,
        businessType: bt,
        years: years,
        rating: num(rating[1]),
        reviews: num(rating[2]),
        transactions: tx,
        audit: audit ? (auditor ? auditor.trim() + ' · ' : '') + audit : undefined,
        payment: pick(/Conditions de Paiement|Payment Terms/i),
        incoterms: pick(/Incoterms/i),
        leadTime: pick(/Délai Moyen|Lead Time/i),
        port: pick(/Port le plus/i),
        mainProducts: pick(/Produits Principaux|Main Products/i),
        markets: pick(/Principaux Marchés|Main Markets/i),
        founded: pick(/Année de Création|Year of Establishment/i),
        exportYear: pick(/Année d.Exportation|Export Year/i),
        employees: pick(/^Nombre d.Employés$|Number of Employees/i),
        area: pick(/Surface de l.Usine|Factory Size/i),
        capital: pick(/Capital Social|Registered Capital/i),
        oem: pick(/OEM/i),
        repeatRate: pick(/Répéter le choix|Repeat Buyers/i),
        badges: uniq(badges.map(function (x) { return (x || '').trim(); }).filter(function (x) { return x && x.length < 40; })).join(', '),
      },
    };
  }

  /* ---------- autres sites ---------- */
  function fromGeneric() {
    var prod = ld('Product') || {};
    var o = prod.offers ? [].concat(prod.offers)[0] : {};
    var imgs = [meta('og:image')].concat([].concat(prod.image || []));
    qa('img').forEach(function (im) { var s = im.getAttribute('data-src') || im.currentSrc || im.src, w = im.naturalWidth || im.width; if (w >= 300 && !/logo|icon|avatar|sprite|qrcode|flag/i.test(s)) imgs.push(s); });
    var bodyT = d.body.innerText || '';
    var pm = bodyT.match(/(US\s?\$|\$\s?US|\$|€|¥)\s?([\d.,]+)(?:\s*[-~]\s*(?:US\s?\$|\$|€|¥)?\s?([\d.,]+))?/);
    return {
      title: prod.name || meta('og:title') || txt(q('h1')) || d.title,
      description: htmlDecode(prod.description || meta('og:description') || meta('description') || '').replace(/^.*(alibaba\.com|made-in-china\.com|1688\.com).*$/i, ''),
      price: num(o.lowPrice || o.price) || (pm ? num(pm[2]) : undefined),
      priceMax: num(o.highPrice) || (pm ? num(pm[3]) : undefined),
      currency: o.priceCurrency || (pm ? (/€/.test(pm[1]) ? 'EUR' : /¥/.test(pm[1]) ? 'CNY' : 'USD') : undefined),
      images: imgs.map(cleanImg).filter(Boolean),
      specs: genericSpecs(),
      supplier: { name: (prod.brand && prod.brand.name) || '' },
    };
  }

  /* ---------- traduction (chinois → français) ---------- */
  var CJK = /[㐀-鿿]/;
  function translateAll(strings) {
    var todo = uniq(strings.filter(function (s) { return typeof s === 'string' && CJK.test(s); }));
    if (!todo.length) return Promise.resolve({});
    var batches = [], cur = [], len = 0;
    todo.forEach(function (s) { var l = encodeURIComponent(s).length + 3; if (len + l > 1800 && cur.length) { batches.push(cur); cur = []; len = 0; } cur.push(s); len += l; });
    if (cur.length) batches.push(cur);
    var map = {};
    return Promise.all(batches.map(function (b) {
      var url = 'https://translate.googleapis.com/translate_a/t?client=gtx&sl=zh-CN&tl=fr&dt=t&' + b.map(function (s) { return 'q=' + encodeURIComponent(s); }).join('&');
      return fetch(url).then(function (r) { return r.json(); }).then(function (res) {
        res = [].concat(res);
        b.forEach(function (s, i) { var t = res[i]; if (Array.isArray(t)) t = t[0]; if (typeof t === 'string' && t) map[s] = t; });
      }).catch(function () {});
    })).then(function () { return map; });
  }
  function collect(o, out) {
    if (typeof o === 'string') out.push(o);
    else if (Array.isArray(o)) o.forEach(function (x) { collect(x, out); });
    else if (o && typeof o === 'object') for (var k in o) collect(o[k], out);
    return out;
  }
  function applyMap(o, map, key) {
    if (typeof o === 'string') return map[o] || o;
    if (Array.isArray(o)) return o.map(function (x) { return applyMap(x, map); });
    if (o && typeof o === 'object') { var r = {}; for (var k in o) r[k] = (k === 'images' || k === 'video' || k === 'store' || k === 'url' || k === 'unit' || k === 'unitRaw' || k === 'titleOriginal') ? o[k] : applyMap(o[k], map, k); return r; }
    return o;
  }

  function extract() {
    var host = L.hostname, data = null, platform = 'autre';
    try {
      if (/1688\.com$/.test(host)) { platform = '1688'; data = from1688(); }
      else if (/aliexpress/.test(host)) { platform = 'aliexpress'; }
      else if (/alibaba\.com$/.test(host)) { platform = 'alibaba'; data = fromAlibaba(); }
      else if (/made-in-china\.com$/.test(host)) { platform = 'made-in-china'; data = fromMic(); }
    } catch (e) { data = null; }
    var g = fromGeneric();
    data = data || {};
    for (var k in g) if (data[k] == null || data[k] === '' || (Array.isArray(data[k]) && !data[k].length)) data[k] = g[k];
    data.images = uniq((data.images || []).map(cleanImg).filter(Boolean)).slice(0, 8);
    data.specs = (data.specs || []).filter(function (x) { return x && x[0] && x[1]; }).slice(0, 40);
    data.v = VERSION;
    data.platform = platform;
    data.url = platform === '1688' ? L.href.split('?')[0] : L.origin + L.pathname;
    data.unitRaw = data.unit;
    data.titleOriginal = data.title;
    data.text = (d.body.innerText || '').slice(0, 15000);
    return data;
  }

  // Made-in-China : le profil complet du fournisseur est sur /co_xxx/company_info.html (même site) ; on complète ce qui manque.
  function completeMic(data) {
    var st = data.supplier && data.supplier.store;
    if (data.platform !== 'made-in-china' || !st) return Promise.resolve(data);
    var url = st.replace(/\/?$/, '/') + 'company_info.html';
    return fetch(url, { credentials: 'include' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (html) {
      if (!html) return data;
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var extra = micSupplier(micProfile(doc));
      if (extra.address && !data.supplier.address) { data.supplier.city = extra.city || data.supplier.city; data.shipFrom = data.supplier.city; }
      for (var k in extra) if (extra[k] && !data.supplier[k]) data.supplier[k] = extra[k];
      if (!data.shipFrom && data.supplier.city) data.shipFrom = data.supplier.city;
      if (!data.leadTimeText && data.supplier.leadTime) data.leadTimeText = data.supplier.leadTime;
      if (!data.incoterm && data.supplier.incoterms) data.incoterm = data.supplier.incoterms;
      return data;
    }).catch(function () { return data; });
  }

  function extractTranslated() {
    var first = extract();
    var text = first.text; delete first.text;
    return completeMic(first).then(function (data) { return translateAll(collect(data, [])).then(function (map) { return [data, map]; }); }).then(function (r) {
      var data = r[0], map = r[1];
      var out = applyMap(data, map);
      out.translated = Object.keys(map).length;
      out.text = text;
      return out;
    });
  }
  window.__cabahubExtract = extractTranslated;
  if (window.__cabahubNoSend) return;

  /* ---------- envoi vers CabaHub ---------- */
  var box = d.createElement('div');
  box.setAttribute('style', 'position:fixed;z-index:2147483647;top:16px;right:16px;background:#1d4ed8;color:#fff;font:600 14px/1.4 system-ui,sans-serif;padding:12px 16px;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.25);max-width:320px');
  box.textContent = 'CabaHub : lecture de la fiche…';
  d.body.appendChild(box);
  var w = window.__cabahubWin && !window.__cabahubWin.closed ? window.__cabahubWin : null;
  window.__cabahubWin = null;
  extractTranslated().then(function (data) {
    box.textContent = 'CabaHub : fiche lue' + (data.translated ? ' et traduite' : '') + ', ouverture…';
    var b64 = btoa(unescape(encodeURIComponent(JSON.stringify(data))));
    var target = ORIGIN + '/admin/produits/nouveau?source=' + encodeURIComponent(data.url || '') + '#import=' + encodeURIComponent(b64);
    if (w) w.location.href = target; else if (!window.open(target, '_blank')) alert('Autorisez les fenêtres pop-up pour ce site, puis recommencez.');
    setTimeout(function () { box.remove(); }, 2500);
  }).catch(function (e) {
    box.textContent = 'CabaHub : lecture impossible (' + (e && e.message) + ').';
    if (w) w.close();
    setTimeout(function () { box.remove(); }, 5000);
  });
})();
