import React, { useEffect, useState } from 'react';
import { dateLabel, money, term } from './catalogue.js';
import { storeRequest } from './api.js';
import './orders.css';

export default function Orders({ token, manage = false }) {
  const [offset, setOffset] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [page, setPage] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    setPage(null);
    setError('');
    storeRequest((manage ? 'admin/' : '') + 'orders?offset=' + offset, token)
      .then(data => { if (current) setPage(data); })
      .catch(err => { if (current) setError(err.message); });
    return () => { current = false; };
  }, [token, manage, offset, refresh]);

  async function dispatch(id) {
    if (!window.confirm('Confirm that the books or first subscription issues have been dispatched?')) return;
    try {
      await storeRequest('admin/dispatch', token, { id });
      setRefresh(n => n + 1);
    } catch (err) { setError(err.message); }
  }
  return <div className="shop-orders">
    <button type="button" className="btn ghost" onClick={() => setRefresh(n => n + 1)}>Refresh orders</button>
    {error && <p role="alert">{error}</p>}
    {!page && !error && <p role="status">Loading orders…</p>}
    {page?.orders.length === 0 && <p>No {manage && 'paid '}orders yet.</p>}
    {page?.orders.map(o => <article key={o.id}>
      <strong>{dateLabel(o.createdAt)} · {money(o.amount)} · {o.dispatchedAt ? 'Dispatched ' + dateLabel(o.dispatchedAt) : o.paidAt ? 'Paid' : 'Payment unconfirmed'}</strong>
      <small>Order {o.id}</small>
      <ul>{o.lines.map(line => <li key={line.id}>{line.title} × {line.qty} · {money(line.price * line.qty)}
        {line.months && <div>{term(line.months)} in print {line.until && <>· {dateLabel(o.paidAt)} to {dateLabel(line.until)} (expiry)</>}</div>}
      </li>)}</ul>
      <small>Delivery included in total · {money(o.shipping)}</small>
      {manage && o.delivery && <>
        <p>{o.delivery.name} · {o.delivery.phone}<br />{o.delivery.address}, {o.delivery.city}, {o.delivery.state} – {o.delivery.pin}</p>
        <small>Razorpay {o.payment}</small>
        {!o.dispatchedAt && <button type="button" className="btn secondary" onClick={() => dispatch(o.id)}>Mark dispatched</button>}
      </>}
    </article>)}
    {offset > 0 && <button type="button" className="btn secondary" onClick={() => setOffset(offset - 25)}>Previous</button>}
    {page?.more && <button type="button" className="btn secondary" onClick={() => setOffset(offset + 25)}>Next</button>}
  </div>;
}
