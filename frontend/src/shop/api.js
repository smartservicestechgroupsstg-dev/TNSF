import { upiInstrument } from './upi.js';

export async function storeRequest(path, token, body, method = body ? 'POST' : 'GET') {
  const response = await fetch('/api/store/' + path, {
    method, redirect: 'error', cache: 'no-store',
    headers: {
      ...(token && { Authorization: 'Bearer ' + token }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'Bookshop service unavailable. Try again later.');
  return data;
}

export function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = resolve;
    script.onerror = () => reject(new Error('Could not load Razorpay. Check your connection.'));
    document.head.append(script);
  });
}

export function pay(order, delivery, preference = 'all') {
  return new Promise(resolve => {
    const gateway = new window.Razorpay({
      key: order.key, order_id: order.orderId, amount: order.paise, currency: 'INR',
      name: 'TNSF Coimbatore', description: 'Print publications',
      prefill: { name: delivery.name, contact: '+91' + delivery.phone },
      config: { display: {
        blocks: { upi: { name: 'Pay via UPI', instruments: [upiInstrument(preference)] } },
        sequence: ['block.upi'], preferences: { show_default_blocks: false },
      } },
      theme: { color: '#0b3c5d' },
      handler: resolve,
      modal: { ondismiss: () => resolve(null) },
    });
    gateway.open();
  });
}
