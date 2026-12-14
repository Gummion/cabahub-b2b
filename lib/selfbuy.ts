/** Achat par le client lui-même : message prêt à envoyer au fournisseur et libellés des demandes d’aide. */

export const HELP_KINDS: Record<string, { label: string; desc: string }> = {
  negocier: { label: 'Négocier le prix pour moi', desc: 'CabaHub discute le prix, le minimum et l’emballage avec le fournisseur.' },
  proforma: { label: 'Vérifier la facture pro forma', desc: 'Avant de payer : société, montant, compte bancaire, conditions.' },
  traduire: { label: 'Écrire ou parler au fournisseur', desc: 'Traduction anglais / chinois, ou CabaHub écrit à votre place.' },
  paiement: { label: 'Je n’arrive pas à payer le fournisseur', desc: 'Aide au paiement, ou passage à « CabaHub achète pour moi ».' },
  basculer: { label: 'Passer à « CabaHub achète pour moi »', desc: 'CabaHub reprend l’achat : vous payez en dinars, acompte puis solde.' },
  autre: { label: 'Autre question', desc: 'Délai, qualité, documents, douane…' },
};

export const HELP_STATUS: Record<string, string> = { new: 'Envoyée', in_progress: 'En cours chez CabaHub', done: 'Traitée' };

export function supplierMessage(o: {
  orderNumber: string;
  title: string;
  qty: number;
  unit: string;
  options?: string;
  url?: string | null;
  address?: string | null;
}) {
  const addr = o.address?.trim() || '[delivery address in China: we will send it to you]';
  const en = [
    'Hello,',
    '',
    `I would like to order: ${o.title}`,
    o.url ? `Product link: ${o.url}` : '',
    `Quantity: ${o.qty} ${o.unit}${o.options ? ` (${o.options})` : ''}`,
    '',
    'Could you please confirm:',
    '1. Your best unit price and total price for this quantity',
    '2. The production / preparation time',
    '3. Your payment methods (Alipay, bank transfer T/T, card)',
    '4. A proforma invoice with your company name and bank details',
    '',
    'Please deliver the goods to our agent in China:',
    addr,
    `Mark on every carton: "CABAHUB ${o.orderNumber}"`,
    '',
    'Thank you.',
  ].filter((l, i, a) => !(l === '' && a[i - 1] === ''));
  const zh = [
    '您好，',
    '',
    `我想订购：${o.title}`,
    o.url ? `产品链接：${o.url}` : '',
    `数量：${o.qty} ${o.unit}${o.options ? `（${o.options}）` : ''}`,
    '',
    '请帮忙确认：',
    '1. 该数量的最优单价和总价',
    '2. 生产 / 备货时间',
    '3. 付款方式（支付宝、银行转账、信用卡）',
    '4. 请提供形式发票（含公司名称和银行信息）',
    '',
    '请将货物送到我们在中国的代理：',
    o.address?.trim() || '【中国收货地址：稍后发给您】',
    `每个箱子上请标注："CABAHUB ${o.orderNumber}"`,
    '',
    '谢谢！',
  ].filter((l, i, a) => !(l === '' && a[i - 1] === ''));
  return { en: en.join('\n'), zh: zh.join('\n') };
}
