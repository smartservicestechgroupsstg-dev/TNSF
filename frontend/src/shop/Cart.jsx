import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, LockKeyhole, Minus, Plus, Trash2, X } from 'lucide-react';
import { maxQty, money, term } from './catalogue.js';
import { loadCheckout, pay, storeRequest } from './api.js';
import UpiOptions from './UpiOptions.jsx';
import Orders from './Orders.jsx';

const fields = [
  ['name', 'Recipient name', 'name', 90],
  ['phone', 'Mobile number', 'tel-national', 10, '[6-9][0-9]{9}'],
  ['address', 'House, street and locality', 'street-address', 250],
  ['city', 'Town or city', 'address-level2', 80],
  ['state', 'State or union territory', 'address-level1', 80],
  ['pin', 'PIN code', 'postal-code', 6, '[1-9][0-9]{5}'],
];

export default function Cart({ initial, close, lines, change, clear, token, user, signIn, config, enabled, preference, choose }) {
  const [step, setStep] = useState(initial);
  const dialog = useRef();
  const attempt = useRef(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [receipt, setReceipt] = useState('');
  const subtotal = lines.reduce((sum, line) => sum + (line.price ?? 0) * line.qty, 0);
  const estimated = lines.some(item => item.suggested);
  const ready = enabled && lines.length > 0 && lines.every(item => item.approved) && config.shipping != null;
  const total = ready ? subtotal + config.shipping : null;
  const subscription = lines.some(item => item.subscription);
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);

  async function checkout(event) {
    event.preventDefault();
    if (busy || !ready || !user) return;
    setBusy(true);
    setMessage('');
    const delivery = Object.fromEntries(new FormData(event.currentTarget));
    const details = JSON.stringify(delivery);
    if (attempt.current?.details !== details) attempt.current = { id: crypto.randomUUID(), details };
    const id = attempt.current.id;
    try {
      await loadCheckout();
      const order = await storeRequest('orders', token, {
        id, delivery, revision: config.revision, mode: config.mode, paise: total * 100,
        cart: lines.map(({ id, qty }) => ({ id, qty })),
      });
      // Release the browser's modal focus trap for Razorpay's hosted checkout.
      dialog.current.close();
      const response = await pay(order, delivery, preference);
      dialog.current?.showModal();
      if (!response) {
        setMessage('Checkout closed. If you were debited, check My orders before trying again.');
        return;
      }
      const result = await storeRequest('verify', token, { ...response, id });
      if (!result.paid) throw new Error('Payment pending. Please check My orders.');
      clear();
      setReceipt(id);
      setStep('paid');
    } catch (err) {
      if (dialog.current && !dialog.current.open) dialog.current.showModal();
      setMessage(err.message + ' If you paid, check My orders before retrying.');
    } finally { setBusy(false); }
  }

  return <dialog className="shop-cart" ref={dialog} aria-labelledby="cart-title"
    onCancel={e => { e.preventDefault(); if (!busy) close(); }}>
    <div className="shop-cart-head">
      <h2 id="cart-title">{{ cart: 'Your cart', orders: 'My orders', paid: 'Payment confirmed', delivery: 'Delivery in India' }[step]}</h2>
      <button className="shop-icon" type="button" aria-label="Close" disabled={busy} onClick={close}><X /></button>
    </div>
    {step === 'orders' && <Orders token={token} />}
    {step === 'paid' && <div role="status">
      <CheckCircle2 size={36} color="#147563" />
      <p>{config.mode === 'test' ? 'Test payment verified.' : 'Thank you for your order.'}</p>
      <p>Order {receipt}</p>
      <button className="shop-primary" onClick={() => setStep('orders')}>My orders</button>
    </div>}
    {step === 'cart' && <>
      {!lines.length && <p>Your cart is empty.</p>}
      {lines.map(item => <div className="shop-line" key={item.id}>
        <div><strong>{item.title}</strong>
          <small>{item.subscription ? 'Print subscription · ' + term(item.months) : 'Printed book'}
            {item.suggested && ' · Suggested price'}</small>
          <div className="shop-controls">
            {!item.subscription && <>
              <button className="shop-icon" aria-label={'Decrease quantity of ' + item.title} disabled={item.qty <= 1} onClick={() => change(item, -1)}><Minus size={16} /></button>
              {item.qty}
              <button className="shop-icon" aria-label={'Increase quantity of ' + item.title} disabled={item.qty >= maxQty(item)} onClick={() => change(item, 1)}><Plus size={16} /></button>
            </>}
            <button className="shop-icon" aria-label={'Remove ' + item.title} onClick={() => change(item, -item.qty)}><Trash2 size={16} /></button>
          </div>
        </div>
        <b>{item.price ? money(item.price * item.qty) : 'Unavailable'}</b>
      </div>)}
      {lines.length > 0 && <>
        <p className="shop-sum">{lines.some(i => !i.price) ? 'Priced items only' : estimated ? 'Estimated subtotal' : 'Subtotal'} <b>{money(subtotal)}</b></p>
        <p className="shop-sum">Delivery <b>{money(config.shipping)}</b></p>
        {ready && <p className="shop-sum">Total <b>{money(total)}</b></p>}
        {estimated && <small>These prices need TNSF approval. Delivery is separate.</small>}
        {subscription && <p>Print subscriptions use a single payment with no automatic renewal.</p>}
        <UpiOptions preference={preference} choose={choose} preview={!ready} />
        {!ready ? <div className="shop-note"><LockKeyhole size={18} />
          {enabled ? 'Remove unapproved titles to check out.' : 'Checkout is closed. You can keep browsing and editing your cart. No payment has been taken.'}
        </div> : <button className="shop-primary" onClick={() => {
          if (!user) { close(); signIn(); } else setStep('delivery');
        }}>{user ? 'Continue to delivery' : 'Sign in to order'}</button>}
      </>}
      <button className="shop-plain" onClick={close}>Continue browsing</button>
    </>}
    {step === 'delivery' && <form onSubmit={checkout}>
      <p>{config.mode === 'test' && <strong>Test mode · Use sample data only. </strong>}TNSF uses these details to deliver print publications. Razorpay receives your name and phone for checkout.</p>
      {fields.map(([name, label, autoComplete, maxLength, pattern]) => <label key={name}>{label}
        <input name={name} autoComplete={autoComplete} required maxLength={maxLength} pattern={pattern}
          inputMode={pattern ? 'numeric' : 'text'} defaultValue={name === 'name' && config.mode === 'live' ? user.name : ''} />
      </label>)}
      {subscription && <p>Your prepaid term begins when payment is confirmed. It does not renew automatically.</p>}
      <p>Delivery included · {money(config.shipping)}</p>
      <UpiOptions preference={preference} choose={choose} preview={false} busy={busy} />
      {message && <p role="alert">{message}</p>}
      <button className="shop-primary" disabled={busy || !ready}>{busy ? 'Checking payment…' : 'Pay ' + money(total) + ' via Razorpay UPI'}</button>
      <button className="shop-plain" type="button" disabled={busy} onClick={() => { attempt.current = null; setStep('cart'); }}>Back to cart</button>
      {message && <button type="button" className="shop-plain" onClick={() => setStep('orders')}>My orders</button>}
    </form>}
  </dialog>;
}
