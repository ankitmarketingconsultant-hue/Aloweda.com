import { useState, useMemo } from 'react';
import Navbar from '../Navbar/navbar';
import Footer from '../Footer/Footer';
import useSEO from '../utils/useSEO';
import './Gifting.css';

// ─── Replace with your Google Form embed URL if you have one ──────────────
// To use a Google Form instead of the built-in form:
// 1. Create a Google Form at forms.google.com
// 2. Click "Send" → Embed → copy the src URL
// 3. Set USE_GOOGLE_FORM = true and paste the URL below
const USE_GOOGLE_FORM = false;
const GOOGLE_FORM_URL = 'https://docs.google.com/forms/d/e/YOUR_FORM_ID/viewform?embedded=true';

const BUNDLE_OPTIONS = [
  { value: 'starter',   label: 'Starter Gift — 1 Product',          desc: 'Perfect for a thoughtful single product gift' },
  { value: 'duo',       label: 'Duo Gift Set — 2 Products',          desc: 'A curated pair for morning & night care' },
  { value: 'trio',      label: 'Trio Ritual — 3 Products',           desc: 'A complete mini skincare ritual' },
  { value: 'signature', label: 'Signature Bundle — 4–5 Products',    desc: 'The full Aloweda experience' },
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
    title: 'Skincare Gift Sets | Corporate & Personal Gifting | Aloweda',
    description: 'Send Aloweda skincare as a gift. Personalised gift sets for birthdays, anniversaries, and corporate events. Natural, science-based skincare products.',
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
    if (form.selectedProducts.length > 0 && giftTotal < 10000)
                                   e.giftTotal    = `Minimum order value for 40% bulk discount is ₹10,000. Current total: ₹${giftTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
    return e;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) return setErrors(errs);

    setSubmitting(true);

    try {
      // Save to backend DB
      const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
      await fetch(`${API_URL}/api/gifting`, {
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
    } catch (err) {
      console.warn('Backend save failed (non-critical):', err.message);
    }

    // Also notify W3Forms directly from frontend — aloweda1@gmail.com
    try {
      const productsText = form.selectedProducts.length > 0
        ? form.selectedProducts.map(p => `${p.name} x${p.qty} @ ${p.price}`).join(', ')
        : 'No specific products';
      const w3payload = {
        access_key: 'w3f_71a559958310c0c54c6e8de352afd5730a9ba12899d75839',
        subject: `🎁 Gift Enquiry from ${form.senderName} — ${form.bundleSize}`,
        name:    form.senderName,
        email:   form.senderEmail,
        message:
          `GIFT ENQUIRY\n\n` +
          `From: ${form.senderName} | ${form.senderEmail} | ${form.senderPhone}\n` +
          `Occasion: ${form.occasion || 'Not specified'}\n\n` +
          `For: ${form.recipientName} | ${form.recipientPhone || 'N/A'}\n` +
          `Delivery: ${form.deliveryDate || 'Not specified'}\n\n` +
          `Bundle: ${form.bundleSize}\n` +
          `Skin Concerns: ${form.skinConcerns.join(', ') || 'None'}\n\n` +
          `Products: ${productsText}\n` +
          `Total MRP: ₹${giftTotal.toLocaleString('en-IN')}\n\n` +
          `Message: ${form.message || 'None'}`,
        botcheck: '',
      };
      await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(w3payload),
      });
    } catch (w3Err) {
      console.warn('W3Forms notify failed (non-critical):', w3Err.message);
    }

    setSubmitting(false);
    setSubmitted(true);
  };

  if (USE_GOOGLE_FORM) {
    return (
      <div className="gf-page">
        <Navbar onNavigate={onNavigate} onLoginClick={onLoginClick} cartCount={cartCount} />
        <section className="gf-hero">
          <span className="gf-eyebrow">Send a Gift</span>
          <h1>Gift Aloweda</h1>
          <p>Give the gift of radiant, healthy skin to someone you love.</p>
        </section>
        <section className="gf-embed-wrap">
          <iframe
            src={GOOGLE_FORM_URL}
            title="Aloweda Gift Enquiry Form"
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
        <span className="gf-eyebrow">🎁 Send a Gift</span>
        <h1>Gift Aloweda</h1>
        <p>Give the gift of radiant, healthy skin to someone you love. We'll hand-pack and deliver it beautifully.</p>
      </section>

      {/* ── Why Gift Section ── */}
      <section className="gf-why">
        <div className="gf-why-grid">
          {[
            { icon: '🌿', title: 'Natural Ingredients',    desc: 'Ayurveda meets modern science — safe for all skin types.' },
            { icon: '🎀', title: 'Gift-Ready Packaging',   desc: 'Beautifully presented with a handwritten card.' },
            { icon: '🚚', title: 'Pan-India Delivery',     desc: 'Delivered straight to their door, hassle-free.' },
            { icon: '✉️', title: 'Personal Message',       desc: 'Add your own words to make it extra special.' },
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
            <div className="gf-success-icon">🎁</div>
            <h2>Gift Request Received!</h2>
            <p>
              Thanks, <strong>{form.senderName}</strong>! We've received your gifting enquiry and will reach out to{' '}
              <strong>{form.senderEmail}</strong> within 24 hours to confirm the bundle and arrange payment.
            </p>
            <button className="gf-btn" onClick={() => { setForm(EMPTY_FORM); setSubmitted(false); }}>
              Submit Another Request
            </button>
          </div>
        ) : (
          <form className="gf-form" onSubmit={handleSubmit} noValidate>
            <h2 className="gf-form-title">Gift Enquiry Form</h2>
            <p className="gf-form-sub">Fill in the details below and our team will get in touch to finalise your gift.</p>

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
                  {giftTotal > 0 && giftTotal < 10000 && (
                    <div style={{ marginTop: 8, background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: 6, padding: '8px 12px', fontSize: 12, color: '#92400e' }}>
                      ⚠️ Add more products to reach ₹10,000 minimum for <strong>40% bulk discount</strong>. 
                      Need ₹{(10000 - giftTotal).toLocaleString('en-IN', { minimumFractionDigits: 2 })} more.
                    </div>
                  )}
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

            {/* ─ Personal Message ─ */}
            <fieldset className="gf-fieldset">
              <legend className="gf-legend">Personal Message (optional)</legend>
              <textarea className="gf-textarea" rows={3}
                placeholder="Write something heartfelt for the gift card…"
                value={form.message} onChange={(e) => set('message', e.target.value)} />
            </fieldset>

            {errors.giftTotal && (
              <div style={{ background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: 8, padding: '12px 16px', marginBottom: 16, color: '#dc2626', fontSize: 14, fontWeight: 600 }}>
                ⚠️ {errors.giftTotal}
              </div>
            )}

            <button className="gf-btn gf-btn--submit" type="submit" disabled={submitting}>
              {submitting ? 'Submitting…' : 'Submit Gift Enquiry'}
            </button>

            <p className="gf-privacy-note">
              🔒 Your details are safe with us and will only be used to fulfil your gift enquiry.
            </p>
          </form>
        )}
      </section>

      <Footer onLoginClick={onLoginClick} />
    </div>
  );
}
