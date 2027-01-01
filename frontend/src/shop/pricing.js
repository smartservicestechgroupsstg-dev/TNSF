// Editorial suggestions for Coimbatore. Neither the server nor the admin form
// uses this file to approve plans or charge an order.
const annual = {
  thulir: 180,
  'jantar-mantar': 180,
  'vignana-siragu': 50,
  'arivu-thenral': 75,
  vizhuthu: 100,
};

export function suggestedPlan(product) {
  if (product.subscription) {
    return annual[product.id] ? { price: annual[product.id], months: 12 } : null;
  }
  // Target 80% of the state book price, rounded to the nearest five rupees.
  const price = Math.round(product.reference * 0.8 / 5) * 5;
  return price > 0 ? { price, months: null } : null;
}

export function displayPlan(product, config) {
  const approved = config.prices[product.id];
  if (approved) return { ...approved, approved: true };
  const suggestion = config.mode === 'preview' ? suggestedPlan(product) : null;
  return { ...suggestion, suggested: !!suggestion, approved: false };
}
