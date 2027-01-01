import React from 'react';
import { ChevronDown, QrCode, Smartphone } from 'lucide-react';
import { moreApps, paymentChoices, popularApps } from './upi.js';

export default function UpiOptions({ preference, choose, preview, compact = false, busy = false }) {
  const name = paymentChoices.find(([code]) => code === preference)?.[1];
  const options = choices => choices.map(([code, label]) =>
    <button type="button" key={code} disabled={busy} aria-pressed={preference === code} onClick={() => choose(code)}>
      {code === 'qr' && <QrCode size={16} aria-hidden="true" />}{label}
    </button>);
  const content = <>
    <div role="group" aria-label="UPI preference">
      <div className="upi-buttons">{options(paymentChoices.slice(0, 2))}</div>
      <p>Popular apps</p>
      <div className="upi-buttons">{options(popularApps)}</div>
      <p>Other apps</p>
      <div className="upi-buttons">{options(moreApps)}</div>
    </div>
    <p className="upi-help" role="status">
      {preview && 'Preview only. '}
      {preference === 'qr' ? 'Scan the Razorpay QR code with a compatible UPI app on another device.' :
        <>On mobile, {preference === 'all' ? 'choose any app offered by Razorpay' : name + ' is your preference'}. Options vary by device. On desktop, scan the QR code.</>}
    </p>
  </>;
  const heading = <><Smartphone size={17} aria-hidden="true" /> Razorpay UPI <span>{name}</span></>;
  if (compact) return <details className="shop-upi upi-guide">
    <summary>{heading}<ChevronDown size={16} aria-hidden="true" /></summary>
    {content}
  </details>;
  return <div className="shop-upi"><div className="upi-title">{heading}</div>{content}</div>;
}
