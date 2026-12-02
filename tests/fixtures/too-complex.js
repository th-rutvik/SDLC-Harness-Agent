// Deliberately breaks the §16 quality gates. tests/quality-gates.test.ts lints
// this file to prove eslint-plugin-sonarjs and the complexity limits are active.
export function classify(order) {
  let label = 'unknown';
  if (order) {
    if (order.items) {
      for (const item of order.items) {
        if (item.qty > 10) {
          if (item.price > 100) {
            label = item.vip ? 'vip-bulk-premium' : 'bulk-premium';
          } else if (item.price > 50) {
            label = item.vip ? 'vip-bulk-mid' : 'bulk-mid';
          } else {
            label = item.sale && item.vip ? 'vip-bulk-sale' : 'bulk';
          }
        } else if (item.qty > 5 || item.gift) {
          label = item.price > 100 && !item.sale ? 'medium-premium' : 'medium';
        } else {
          label = item.digital ? (item.price > 20 ? 'digital-plus' : 'digital') : 'single';
        }
      }
    }
  }
  return label;
}
