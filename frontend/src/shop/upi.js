// Standard Checkout mobile web shortcodes. Razorpay determines device support.
// https://razorpay.com/docs/payments/payment-methods/upi/supported-apps/
export const popularApps = [
  ['google_pay', 'Google Pay'], ['phonepe', 'PhonePe'], ['paytm', 'Paytm'], ['bhim', 'BHIM'],
];
export const moreApps = [
  ['cred', 'CRED'], ['mobikwik', 'MobiKwik'], ['navi', 'Navi'], ['whatsapp', 'WhatsApp'],
];
export const paymentChoices = [
  ['all', 'All UPI apps'], ['qr', 'Scan QR code'], ...popularApps, ...moreApps,
];

export function upiInstrument(preference) {
  if (preference === 'qr') return { method: 'upi', flows: ['qr'] };
  // Avoid a fixed app list by default so other compatible apps stay available.
  const instrument = { method: 'upi', flows: ['intent', 'qr'] };
  if ([...popularApps, ...moreApps].some(([code]) => code === preference)) {
    instrument.apps = [preference];
  }
  return instrument;
}
