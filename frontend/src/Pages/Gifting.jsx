import { useState, useMemo } from 'react';
import Navbar from '../Navbar/navbar';
import Footer from '../Footer/Footer';
import useSEO from '../utils/useSEO';
import './Gifting.css';

const USE_GOOGLE_FORM = false;
const GOOGLE_FORM_URL = 'https://docs.google.com/forms/d/e/YOUR_FORM_ID/viewform?embedded=true';

const API_URL    = import.meta.env.VITE_API_URL    || 'http://localhost:5000';
const RAZORPAY_KEY = import.meta.env.VITE_RAZORPAY_KEY_ID;

const BUNDLE_OPTIONS = [
  { value: 'starter',   label: 'Starter Pack — 1 Product',          desc: 'Perfect for a single product bulk order' },
  { value: 'duo',       label: 'Duo Pack — 2 Products',          desc: 'A curated pair for your team or clients' },
  { value: 'trio',      label: 'Trio Pack — 3 Products',           desc: 'A complete skincare pack' },
  { value: 'signature', label: 'Signature Pack — 4–5 Products',    desc: 'The complete Aloweda range' },
  { value: 'custom',    label: 'Custom Bundle — You Choose',         desc: 'Handpick any combination of products' },
];

const SKIN_CONCERNS = ['Acne & Oiliness', 'Pigmentation', 'Anti-Aging', 'Hydration', 'Sensitive Skin', 'Hair Care'];

const EMPTY_FORM = {
  senderName: '',
  senderEmail: '',
  senderPhone: '',
  recipientName: '',
  recipientPhone: '',
  bundleSize: '',
  skinConcerns: [],
  deliveryDate: '',
  message: '',
  occasion: '',
  selectedProducts: [], // { id, name, price, img, qty }
};

export default function Gifting({ onNavigate, onLoginClick, cartCount, products: productsProp }) {
  useSEO({
    title: 'Bulk Purchase | Corporate & Business Orders | Aloweda',
    description: 'Order Aloweda skincare in bulk. Minimum order Rs.10,000 for 40% discount. Science-based skincare for corporate and business orders.',
    canonical: '/gifting',
  })
  const [form, setForm]         = useState(EMPTY_FORM);
  const [errors, setErrors]     = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [productSearch, setProductSearch] = useState('');

  // Filter available products for gift selection
  const availableProducts = useMemo(() => {
    const all = productsProp || [];
    if (!productSearch.trim()) return all;
    const q = productSearch.toLowerCase();
    return all.filter(p =>
      (p.name || '').toLowerCase().includes(q) ||
      (p.category || '').toLowerCase().includes(q)
    );
  }, [productsProp, productSearch]);

  // Add product to selection
  const addProduct = (product) => {
    setForm(f => {
      const existing = f.selectedProducts.find(p => p.id === product.id);
      if (existing) {
        return { ...f, selectedProducts: f.selectedProducts.map(p =>
          p.id === product.id ? { ...p, qty: p.qty + 1 } : p
        )};
      }
      return { ...f, selectedProducts: [...f.selectedProducts, {
        id: product.id,
        name: product.name,
        price: product.price,
        img: product.images?.[0] || product.img || '',
        qty: 1,
      }]};
    });
  };

  // Update quantity
  const updateQty = (id, delta) => {
    setForm(f => ({
      ...f,
      selectedProducts: f.selectedProducts
        .map(p => p.id === id ? { ...p, qty: Math.max(1, p.qty + delta) } : p)
        .filter(p => p.qty > 0),
    }));
  };

  // Remove product
  const removeProduct = (id) => {
    setForm(f => ({ ...f, selectedProducts: f.selectedProducts.filter(p => p.id !== id) }));
  };

  // Gift total
  const giftTotal = form.selectedProducts.reduce((sum, p) => {
    const priceStr = (p.price || '0').toString();
    // Handle "Rs. 875.00", "₹875", "875.00" etc.
    const price = parseFloat(priceStr.replace(/[^0-9.]/g, '').replace(/\.(?=.*\.)/g, '')) || 0;
    return sum + price * (p.qty || 1);
  }, 0);

  const set = (field, value) => {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: '' }));
  };

  const toggleConcern = (concern) => {
    setForm((f) => ({
      ...f,
      skinConcerns: f.skinConcerns.includes(concern)
        ? f.skinConcerns.filter((c) => c !== concern)
        : [...f.skinConcerns, concern],
    }));
  };

  const validate = () => {
    const e = {};
    if (!form.senderName.trim())   e.senderName   = 'Your name is required.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.senderEmail.trim()))
                                   e.senderEmail  = 'Enter a valid email address.';
    if (!/^\d{10}$/.test(form.senderPhone.replace(/\s/g, '')))
                                   e.senderPhone  = 'Enter a valid 10-digit phone number.';
    if (!form.recipientName.trim()) e.recipientName = "Recipient's name is required.";
    if (!form.bundleSize)          e.bundleSize   = 'Please select a bundle size.';
    return e;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) return setErrors(errs);

    setSubmitting(true);

    try {
      // Step 1: Save enquiry to DB
      const saveRes = await fetch(`${API_URL}/api/gifting`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderName:       form.senderName,
          senderEmail:      form.senderEmail,
          senderPhone:      form.senderPhone,
          occasion:         form.occasion,
          recipientName:    form.recipientName,
          recipientPhone:   form.recipientPhone,
          deliveryDate:     form.deliveryDate,
          bundleSize:       form.bundleSize,
          selectedProducts: form.selectedProducts,
          skinConcerns:     form.skinConcerns,
          message:          form.message,
        }),
      });
      const saveData = await saveRes.json();
      if (!saveData.success) throw new Error(saveData.message || 'Failed to save enquiry');

      const enquiryId = saveData.enquiryId || saveData.id;

      // Step 2: Calculate invoice amount (same formula as invoice)
      // MRP ÷ 1.18 → -40% → +18% GST (only if giftTotal >= 10000)
      const mrpTotal     = giftTotal;
      const baseExGst    = mrpTotal / 1.18;
      const discounted   = mrpTotal >= 10000 ? baseExGst * 0.60 : baseExGst;
      const grandTotal   = discounted * 1.18;
      const payAmount    = Math.round(grandTotal * 100) / 100; // round to 2 decimals

      // Step 3: Create Razorpay order
      const rzpOrderRes = await fetch(`${API_URL}/api/gifting/create-payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enquiryId, amount: payAmount }),
      });
      const rzpOrderData = await rzpOrderRes.json();
      if (!rzpOrderData.success) throw new Error(rzpOrderData.message || 'Failed to create payment');

      // Step 4: Open Razorpay
      const options = {
        key:         RAZORPAY_KEY,
        amount:      rzpOrderData.amount,
        currency:    rzpOrderData.currency,
        name:        'Aloweda',
        description: `Bulk Purchase — ${form.bundleSize}`,
        order_id:    rzpOrderData.orderId,
        prefill: {
          name:    form.senderName,
          email:   form.senderEmail,
          contact: form.senderPhone,
        },
        theme: { color: '#1f4d3d' },
        handler: async (response) => {
          // Step 5: Verify payment
          try {
            const verifyRes = await fetch(`${API_URL}/api/gifting/verify-payment`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                enquiryId,
                razorpay_order_id:   response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature:  response.razorpay_signature,
                amount:              payAmount,
              }),
            });
            const verifyData = await verifyRes.json();
            if (verifyData.success) {
              // Step 6: W3Forms notification
              try {
                const productsText = form.selectedProducts.length > 0
                  ? form.selectedProducts.map(p => `${p.name} x${p.qty} @ ${p.price}`).join(', ')
                  : 'No specific products';
                await fetch('https://api.web3forms.com/submit', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                  body: JSON.stringify({
                    access_key: import.meta.env.VITE_WEB3FORMS_KEY || '77373879-b176-40a3-9a48-044db1356c39',
                    subject: `✅ Bulk Purchase PAID — ₹${payAmount} from ${form.senderName}`,
                    name:    form.senderName,
                    email:   form.senderEmail,
                    message:
                      `BULK PURCHASE PAID\n\n` +
                      `From: ${form.senderName} | ${form.senderEmail} | ${form.senderPhone}\n` +
                      `Amount Paid: ₹${payAmount}\n` +
                      `Payment ID: ${response.razorpay_payment_id}\n\n` +
                      `Bundle: ${form.bundleSize}\n` +
                      `Products: ${productsText}\n` +
                      `Total MRP: ₹${giftTotal.toLocaleString('en-IN')}`,
                    botcheck: '',
                  }),
                });
              } catch (_) {}
              setSubmitting(false);
              setSubmitted(true);
            } else {
              setSubmitting(false);
              alert('⚠️ Payment verification failed. Please contact support.');
            }
          } catch (verifyErr) {
            setSubmitting(false);
            alert('⚠️ Payment verification error: ' + verifyErr.message);
          }
        },
        modal: {
          ondismiss: () => {
            setSubmitting(false);
            alert('Payment cancelled. Your enquiry has been saved — you can complete payment later by contacting us.');
          },
        },
      };

      setSubmitting(false);
      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (resp) => {
        alert('❌ Payment failed: ' + resp.error.description);
      });
      rzp.open();

    } catch (err) {
      console.error('Bulk purchase submit error:', err);
      setSubmitting(false);
      alert('⚠️ Error: ' + err.message);
    }
  };

  if (USE_GOOGLE_FORM) {
    return (
      <div className="gf-page">
        <Navbar onNavigate={onNavigate} onLoginClick={onLoginClick} cartCount={cartCount} />
        <section className="gf-hero">
          <span className="gf-eyebrow">Bulk Purchase</span>
          <h1>Bulk Purchase</h1>
          <p>Give the gift of radiant, healthy skin to someone you love.</p>
        </section>
        <section className="gf-embed-wrap">
          <iframe
            src={GOOGLE_FORM_URL}
            title="Aloweda Bulk Purchase Form"
            className="gf-iframe"
            frameBorder="0"
            marginHeight="0"
            marginWidth="0"
          >
            Loading form…
          </iframe>
        </section>
        <Footer onLoginClick={onLoginClick} />
      </div>
    );
  }

  return (
    <div className="gf-page">
      <Navbar onNavigate={onNavigate} onLoginClick={onLoginClick} cartCount={cartCount} />

      {/* ── Hero ── */}
      <section className="gf-hero">
        <span className="gf-eyebrow">🎁 Bulk Purchase</span>
        <h1>Bulk Purchase</h1>
        <div className="gf-hero-offer-badge">🏷️ 40% Off on Orders Above ₹10,000</div>
        <p>Order Aloweda skincare products in bulk for your business, corporate events, or team. Minimum order Rs.10,000.</p>
      </section>

      {/* ── Why Gift Section ── */}
      <section className="gf-why">
        <div className="gf-why-grid">
          {[
            { icon: '🌿', title: 'Natural Ingredients',    desc: 'Ayurveda meets modern science — safe for all skin types.' },
            { icon: '🎀', title: 'Quality Packaging',   desc: 'Carefully packed and delivered to your doorstep.' },
            { icon: '🚚', title: 'Pan-India Delivery',     desc: 'Delivered straight to their door, hassle-free.' },
            { icon: '✉️', title: 'Custom Requirements',       desc: 'Share any specific requirements for your bulk order.' },
          ].map(({ icon, title, desc }) => (
            <div key={title} className="gf-why-card">
              <span className="gf-why-icon">{icon}</span>
              <h3>{title}</h3>
              <p>{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Form or Success ── */}
      <section className="gf-form-section">
        {submitted ? (
          <div className="gf-success">
            <div className="gf-success-icon">✅</div>
            <h2>Payment Received!</h2>
            <p>
              Thanks, <strong>{form.senderName}</strong>! Your bulk purchase payment has been received successfully.
              We will process your order and reach out to <strong>{form.senderEmail}</strong> within 24 hours.
            </p>
            <button className="gf-btn" onClick={() => { setForm(EMPTY_FORM); setSubmitted(false); }}>
              Submit Another Request
            </button>
          </div>
        ) : (
          <form className="gf-form" onSubmit={handleSubmit} noValidate>
            <h2 className="gf-form-title">Bulk Purchase Form</h2>
            <p className="gf-form-sub">Fill in the details below and our team will get in touch to finalise your bulk order.</p>

            {/* ─ Sender Info ─ */}
            <fieldset className="gf-fieldset">
              <legend className="gf-legend">Your Details</legend>
              <div className="gf-row">
                <div className="gf-field">
                  <label className="gf-label">Your Name *</label>
                  <input className={`gf-input ${errors.senderName ? 'gf-input--err' : ''}`}
                    type="text" placeholder="Full name"
                    value={form.senderName} onChange={(e) => set('senderName', e.target.value)} />
                  {errors.senderName && <span className="gf-err">{errors.senderName}</span>}
                </div>
                <div className="gf-field">
                  <label className="gf-label">Your Email *</label>
                  <input className={`gf-input ${errors.senderEmail ? 'gf-input--err' : ''}`}
                    type="email" placeholder="you@example.com"
                    value={form.senderEmail} onChange={(e) => set('senderEmail', e.target.value)} />
                  {errors.senderEmail && <span className="gf-err">{errors.senderEmail}</span>}
                </div>
              </div>
              <div className="gf-row">
                <div className="gf-field">
                  <label className="gf-label">Your Phone *</label>
                  <input className={`gf-input ${errors.senderPhone ? 'gf-input--err' : ''}`}
                    type="tel" placeholder="10-digit mobile number"
                    value={form.senderPhone} onChange={(e) => set('senderPhone', e.target.value)} />
                  {errors.senderPhone && <span className="gf-err">{errors.senderPhone}</span>}
                </div>
                <div className="gf-field">
                  <label className="gf-label">Occasion</label>
                  <input className="gf-input" type="text" placeholder="e.g. Birthday, Anniversary…"
                    value={form.occasion} onChange={(e) => set('occasion', e.target.value)} />
                </div>
              </div>
            </fieldset>

            {/* ─ Recipient Info ─ */}
            <fieldset className="gf-fieldset">
              <legend className="gf-legend">Recipient Details</legend>
              <div className="gf-row">
                <div className="gf-field">
                  <label className="gf-label">Recipient Name *</label>
                  <input className={`gf-input ${errors.recipientName ? 'gf-input--err' : ''}`}
                    type="text" placeholder="Who is this for?"
                    value={form.recipientName} onChange={(e) => set('recipientName', e.target.value)} />
                  {errors.recipientName && <span className="gf-err">{errors.recipientName}</span>}
                </div>
                <div className="gf-field">
                  <label className="gf-label">Recipient Phone (optional)</label>
                  <input className="gf-input" type="tel" placeholder="For delivery coordination"
                    value={form.recipientPhone} onChange={(e) => set('recipientPhone', e.target.value)} />
                </div>
              </div>
              <div className="gf-field">
                <label className="gf-label">Preferred Delivery Date</label>
                <input className="gf-input" type="date"
                  min={new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0]}
                  value={form.deliveryDate} onChange={(e) => set('deliveryDate', e.target.value)} />
              </div>
            </fieldset>

            {/* ─ Bundle Size ─ */}
            <fieldset className="gf-fieldset">
              <legend className="gf-legend">Bundle Size *</legend>
              {errors.bundleSize && <span className="gf-err gf-err--top">{errors.bundleSize}</span>}
              <div className="gf-bundle-grid">
                {BUNDLE_OPTIONS.map((opt) => (
                  <label key={opt.value}
                    className={`gf-bundle-card ${form.bundleSize === opt.value ? 'gf-bundle-card--active' : ''}`}>
                    <input type="radio" name="bundleSize" value={opt.value}
                      checked={form.bundleSize === opt.value}
                      onChange={() => set('bundleSize', opt.value)}
                      className="gf-radio-hidden" />
                    <span className="gf-bundle-label">{opt.label}</span>
                    <span className="gf-bundle-desc">{opt.desc}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            {/* ─ Product Selection ─ */}
            <fieldset className="gf-fieldset">
              <legend className="gf-legend">Select Products (optional)</legend>
              <p className="gf-field-hint">Search and add products. <strong style={{ color: '#1f4d3d' }}>Minimum order ₹10,000 MRP</strong> to unlock 40% bulk discount on invoice.</p>

              {/* Search bar */}
              <input
                className="gf-input"
                type="text"
                placeholder="Search products by name or category…"
                value={productSearch}
                onChange={e => setProductSearch(e.target.value)}
                style={{ marginBottom: 12 }}
              />

              {/* Product grid */}
              {availableProducts.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10, marginBottom: 16, maxHeight: 320, overflowY: 'auto', padding: 4 }}>
                  {availableProducts.slice(0, 20).map(p => {
                    const isSelected = form.selectedProducts.some(s => s.id === p.id);
                    return (
                      <div
                        key={p.id}
                        onClick={() => addProduct(p)}
                        style={{
                          border: isSelected ? '2px solid #1f4d3d' : '1px solid #e5e7eb',
                          borderRadius: 8,
                          padding: 8,
                          cursor: 'pointer',
                          background: isSelected ? '#f0fdf4' : '#fff',
                          transition: 'all 0.2s',
                          position: 'relative',
                        }}
                      >
                        {isSelected && (
                          <span style={{ position: 'absolute', top: 4, right: 6, fontSize: 14, color: '#1f4d3d', fontWeight: 700 }}>✓</span>
                        )}
                        {(p.images?.[0] || p.img) && (
                          <img
                            src={p.images?.[0] || p.img}
                            alt={p.name}
                            style={{ width: '100%', height: 90, objectFit: 'contain', borderRadius: 4, marginBottom: 6 }}
                            onError={e => { e.target.style.display = 'none'; }}
                          />
                        )}
                        <p style={{ fontSize: 11, fontWeight: 600, color: '#1f2937', margin: 0, lineHeight: 1.3 }}>
                          {p.name?.length > 50 ? p.name.slice(0, 50) + '…' : p.name}
                        </p>
                        <p style={{ fontSize: 12, color: '#1f4d3d', fontWeight: 700, marginTop: 4 }}>{p.price}</p>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Selected products list */}
              {form.selectedProducts.length > 0 && (
                <div style={{ background: '#f8fffe', border: '1px solid #6ee7b7', borderRadius: 8, padding: 12 }}>
                  <p style={{ fontWeight: 700, fontSize: 13, color: '#065f46', marginBottom: 10 }}>
                    🛍️ Selected Products ({form.selectedProducts.length})
                  </p>
                  {form.selectedProducts.map(p => (
                    <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, padding: '6px 0', borderBottom: '1px solid #d1fae5' }}>
                      {p.img && (
                        <img src={p.img} alt={p.name} style={{ width: 40, height: 40, objectFit: 'contain', borderRadius: 4, flexShrink: 0 }} onError={e => { e.target.style.display = 'none'; }} />
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ fontSize: 12, fontWeight: 600, margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</p>
                        <p style={{ fontSize: 11, color: '#1f4d3d', margin: 0 }}>{p.price}</p>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                        <button type="button" onClick={() => updateQty(p.id, -1)} style={{ width: 24, height: 24, border: '1px solid #d1d5db', borderRadius: 4, background: '#fff', cursor: 'pointer', fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>−</button>
                        <span style={{ fontSize: 13, fontWeight: 700, minWidth: 20, textAlign: 'center' }}>{p.qty}</span>
                        <button type="button" onClick={() => updateQty(p.id, 1)} style={{ width: 24, height: 24, border: '1px solid #d1d5db', borderRadius: 4, background: '#fff', cursor: 'pointer', fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>+</button>
                        <button type="button" onClick={() => removeProduct(p.id)} style={{ width: 24, height: 24, border: 'none', borderRadius: 4, background: '#fef2f2', color: '#ef4444', cursor: 'pointer', fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
                      </div>
                    </div>
                  ))}
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, fontWeight: 700, fontSize: 14, color: '#1f4d3d' }}>
                    <span>Estimated Total (MRP)</span>
                    <span>₹{giftTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  {/* discount messaging hidden from user - internal only */}
                </div>
              )}
            </fieldset>

            {/* ─ Skin Concerns ─ */}
            <fieldset className="gf-fieldset">
              <legend className="gf-legend">Skin Concerns (optional)</legend>              <p className="gf-field-hint">Helps us recommend the right products.</p>
              <div className="gf-tags">
                {SKIN_CONCERNS.map((concern) => (
                  <button key={concern} type="button"
                    className={`gf-tag ${form.skinConcerns.includes(concern) ? 'gf-tag--active' : ''}`}
                    onClick={() => toggleConcern(concern)}>
                    {concern}
                  </button>
                ))}
              </div>
            </fieldset>

            {/* ─ Custom Requirements ─ */}
            <fieldset className="gf-fieldset">
              <legend className="gf-legend">Custom Requirements (optional)</legend>
              <textarea className="gf-textarea" rows={3}
                placeholder="Write something heartfelt for the gift card…"
                value={form.message} onChange={(e) => set('message', e.target.value)} />
            </fieldset>

            <button className="gf-btn gf-btn--submit" type="submit" disabled={submitting}>
              {submitting ? 'Processing...' : giftTotal > 0 ? `Pay & Submit — ₹${Math.round(giftTotal >= 10000 ? (giftTotal / 1.18 * 0.60 * 1.18) : (giftTotal / 1.18 * 1.18)).toLocaleString('en-IN')}` : 'Submit Bulk Purchase Enquiry'}
            </button>

            <p className="gf-privacy-note">
              🔒 Your details are safe with us and will only be used to fulfil your BULK PURCHASE ENQUIRY.
            </p>
          </form>
        )}
      </section>

      <Footer onLoginClick={onLoginClick} />
    </div>
  );
}




