export function catIcon(c: string) {
  const x = c.toLowerCase();
  if (/compl|vitamin|protéin|nutri/.test(x)) return '💊';
  if (/cosm|beaut|soin|parfum/.test(x)) return '💄';
  if (/vêt|mode|textile|chauss/.test(x)) return '👕';
  if (/télé|phone|électro|tech|informat/.test(x)) return '📱';
  if (/auto|moto|pièce/.test(x)) return '🚗';
  if (/maison|cuisine|déco/.test(x)) return '🏠';
  if (/matière|chimi|poudre|ingréd/.test(x)) return '🧪';
  if (/jouet|enfant|bébé/.test(x)) return '🧸';
  if (/sport/.test(x)) return '🏋️';
  return '📦';
}
