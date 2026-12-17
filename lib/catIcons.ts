export type CategoryKey =
  | 'health'
  | 'beauty'
  | 'apparel'
  | 'tech'
  | 'auto'
  | 'home'
  | 'chem'
  | 'kids'
  | 'sport'
  | 'package';

export function catKey(c: string): CategoryKey {
  const x = c.toLowerCase();
  if (/compl|vitamin|protéin|nutri/.test(x)) return 'health';
  if (/cosm|beaut|soin|parfum/.test(x)) return 'beauty';
  if (/vêt|mode|textile|chauss/.test(x)) return 'apparel';
  if (/télé|phone|électro|tech|informat/.test(x)) return 'tech';
  if (/auto|moto|pièce/.test(x)) return 'auto';
  if (/maison|cuisine|déco/.test(x)) return 'home';
  if (/matière|chimi|poudre|ingréd/.test(x)) return 'chem';
  if (/jouet|enfant|bébé/.test(x)) return 'kids';
  if (/sport/.test(x)) return 'sport';
  return 'package';
}
