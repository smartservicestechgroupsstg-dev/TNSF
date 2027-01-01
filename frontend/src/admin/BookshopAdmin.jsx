import React, { useEffect, useState } from 'react';
import { products, money } from '../shop/catalogue.js';
import { storeRequest } from '../shop/api.js';
import { suggestedPlan } from '../shop/pricing.js';
import Orders from '../shop/Orders.jsx';

export default function BookshopAdmin({ token }) {
  const [config, setConfig] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    storeRequest('admin/catalogue', token).then(setConfig).catch(err => setError(err.message));
  }, [token]);

  async function save(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const prices = {};
    for (const { id, subscription } of products) {
      if (!form.has('approved-' + id)) continue;
      prices[id] = { price: Number(form.get('price-' + id)), months: subscription ? Number(form.get('term-' + id)) : null };
    }
    if (!window.confirm('Apply these approved rates to the bookshop? In live mode this can enable purchases.')) return;
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const shipping = form.get('shipping');
      const updated = await storeRequest('admin/catalogue', token, {
        revision: config.revision, shipping: shipping === '' ? null : Number(shipping), prices,
      }, 'PUT');
      setConfig(updated);
      setNotice('Catalogue saved. Checkout mode is ' + updated.mode + '.');
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }

  return <>
    {!config && !error && <p>Loading bookshop…</p>}
    {config && <section className="card">
      <h2>Print catalogue · {config.mode}</h2>
      <p>Only checked listings will be available for purchase when payments are enabled. Enter approved whole rupee prices. Magazine prices cover the entire term, paid once, starting on payment.</p>
      {config.readOnly && <p role="status">Read-only preview. Connect the STORE_DB database in Cloudflare Pages to save rates and manage orders.</p>}
      <form key={config.revision} onSubmit={save}>
        <fieldset disabled={config.readOnly || saving} style={{ minWidth: 0, border: 0, padding: 0 }}>
        <label>Flat delivery per order in India (₹), including all issues. Leave blank to pause sales.
          <input type="number" name="shipping" min="0" max="10000" defaultValue={config.shipping ?? ''} />
        </label>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead><tr><th>Approved for sale</th><th>State reference</th><th>Suggested (₹)</th><th>Local price (₹)</th><th>Months</th></tr></thead>
            <tbody>{products.map(product => {
              const { id, title, reference, subscription } = product;
              const plan = suggestedPlan(product);
              return <tr key={id}>
                <td><label><input style={{ width: 'auto' }} type="checkbox" name={'approved-' + id} defaultChecked={!!config.prices[id]} /> {title}</label></td>
                <td>{reference ? money(reference) : '—'}</td>
                <td>{plan ? money(plan.price) + (plan.months ? ' / year' : '') : '—'}</td>
                <td><input style={{ minWidth: 90 }} aria-label={'Price for ' + title} type="number" min="1" max="100000" name={'price-' + id} defaultValue={config.prices[id]?.price ?? ''} /></td>
                <td>{subscription ? <input style={{ minWidth: 80 }} aria-label={'Months for ' + title} type="number" min="1" max="120" name={'term-' + id} defaultValue={config.prices[id]?.months ?? ''} /> : '—'}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        <button className="btn primary">Save approved listings</button>
        </fieldset>
      </form>
    </section>}
    {error && <p role="alert" className="alert">{error}</p>}
    {notice && <p role="status" className="ok">{notice}</p>}
    {config && !config.readOnly && <section className="card"><h2>Paid orders &amp; subscriptions</h2>
      <p>Mark dispatch after sending the books or first issues. Use the expiry dates for later issues.</p>
      <Orders token={token} manage />
    </section>}
  </>;
}
