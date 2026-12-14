import { useState, useEffect } from 'react';

const STATUS_COLORS = {
  'New':         { bg: '#fef3c7', color: '#92400e' },
  'In Progress': { bg: '#dbeafe', color: '#1e40af' },
  'Completed':   { bg: '#d1fae5', color: '#065f46' },
  'Cancelled':   { bg: '#fee2e2', color: '#991b1b' },
};

const GiftEnquiries = () => {
  const [enquiries, setEnquiries] = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState('');
  const [selected,  setSelected]  = useState(null); // detail modal
  const [noteText,  setNoteText]  = useState('');
  const [updating,  setUpdating]  = useState(false);
  const [search,    setSearch]    = useState('');
  const [filterStatus, setFilterStatus] = useState('All');

  const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

  useEffect(() => { fetchEnquiries(); }, []);

  const fetchEnquiries = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/gifting`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) setEnquiries(data.enquiries || []);
      else setError(data.message || 'Failed to load');
    } catch (err) {
      setError('Failed to load gift enquiries');
    } finally {
      setLoading(false);
    }
  };

  const updateStatus = async (id, status, adminNote) => {
    try {
      setUpdating(true);
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/gifting/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ status, adminNote }),
      });
      const data = await res.json();
      if (data.success) {
        setEnquiries(prev => prev.map(e => e._id === id ? data.enquiry : e));
        if (selected?._id === id) setSelected(data.enquiry);
      }
    } catch (err) {
      alert('Failed to update: ' + err.message);
    } finally {
      setUpdating(false);
    }
  };

  const deleteEnquiry = async (id) => {
    if (!confirm('Delete this enquiry permanently?')) return;
    try {
      const token = localStorage.getItem('token');
      await fetch(`${API_URL}/api/gifting/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` },
      });
      setEnquiries(prev => prev.filter(e => e._id !== id));
      if (selected?._id === id) setSelected(null);
    } catch (err) {
      alert('Failed to delete');
    }
  };

  const downloadInvoice = async (id) => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/gifting/${id}/invoice`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to generate invoice');
      const blob = await res.blob();
      const url  = window.URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href     = url;
      a.download = `Aloweda_Gift_Invoice_${id.slice(-8)}.pdf`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert('Invoice error: ' + err.message);
    }
  };  const fmt = (d) => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

  const filtered = enquiries.filter(e => {
    const matchSearch = !search || [e.senderName, e.senderEmail, e.recipientName, e.bundleSize]
      .some(v => (v || '').toLowerCase().includes(search.toLowerCase()));
    const matchStatus = filterStatus === 'All' || e.status === filterStatus;
    return matchSearch && matchStatus;
  });

  const counts = enquiries.reduce((acc, e) => { acc[e.status] = (acc[e.status] || 0) + 1; return acc; }, {});

  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 200 }}>
      <div className="spinner"></div>
    </div>
  );

  return (
    <div style={{ padding: '0 4px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>📦 Bulk Purchase Enquiries</h2>
          <p style={{ margin: 0, color: '#6b7280', fontSize: 14 }}>All bulk purchase requests from the website</p>
        </div>
        <button onClick={fetchEnquiries} style={{ padding: '8px 16px', background: '#1f4d3d', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
          🔄 Refresh
        </button>
      </div>

      {error && <div style={{ background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: 8, padding: 12, marginBottom: 16, color: '#dc2626' }}>⚠️ {error}</div>}

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 12, marginBottom: 20 }}>
        {[['All', enquiries.length, '#f3f4f6', '#374151'],
          ['New', counts['New'] || 0, '#fef3c7', '#92400e'],
          ['In Progress', counts['In Progress'] || 0, '#dbeafe', '#1e40af'],
          ['Completed', counts['Completed'] || 0, '#d1fae5', '#065f46'],
          ['Cancelled', counts['Cancelled'] || 0, '#fee2e2', '#991b1b'],
        ].map(([label, count, bg, col]) => (
          <div key={label} onClick={() => setFilterStatus(label)}
            style={{ background: filterStatus === label ? '#1f4d3d' : bg, color: filterStatus === label ? '#fff' : col, borderRadius: 8, padding: '12px 16px', cursor: 'pointer', textAlign: 'center', border: `2px solid ${filterStatus === label ? '#1f4d3d' : 'transparent'}` }}>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{count}</div>
            <div style={{ fontSize: 12, fontWeight: 600 }}>{label}</div>
          </div>
        ))}
      </div>

      {/* Search */}
      <input
        type="text"
        placeholder="Search by name, email, bundle…"
        value={search}
        onChange={e => setSearch(e.target.value)}
        style={{ width: '100%', padding: '10px 14px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14, marginBottom: 16, boxSizing: 'border-box' }}
      />

      {/* Table */}
      {filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 40, color: '#6b7280' }}>
          <div style={{ fontSize: 40 }}>🎁</div>
          <p style={{ marginTop: 12 }}>No enquiries found</p>
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#f9fafb' }}>
                {['Date', 'From', 'For', 'Bundle', 'Payment', 'Status', 'Actions'].map(h => (
                  <th key={h} style={{ padding: '10px 12px', textAlign: 'left', fontWeight: 600, color: '#374151', borderBottom: '2px solid #e5e7eb', whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map(e => (
                <tr key={e._id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                  <td style={{ padding: '10px 12px', color: '#6b7280', whiteSpace: 'nowrap' }}>{fmt(e.createdAt)}</td>
                  <td style={{ padding: '10px 12px' }}>
                    <div style={{ fontWeight: 600 }}>{e.senderName}</div>
                    <div style={{ color: '#6b7280', fontSize: 12 }}>{e.senderEmail}</div>
                    <div style={{ color: '#6b7280', fontSize: 12 }}>{e.senderPhone}</div>
                  </td>
                  <td style={{ padding: '10px 12px' }}>
                    <div style={{ fontWeight: 600 }}>{e.recipientName}</div>
                    {e.occasion && <div style={{ color: '#6b7280', fontSize: 12 }}>🎉 {e.occasion}</div>}
                    {e.deliveryDate && <div style={{ color: '#6b7280', fontSize: 12 }}>📅 {e.deliveryDate}</div>}
                  </td>
                  <td style={{ padding: '10px 12px' }}>
                    <span style={{ background: '#e0f2fe', color: '#0369a1', borderRadius: 12, padding: '3px 10px', fontSize: 12, fontWeight: 600 }}>{e.bundleSize}</span>
                  </td>
                  <td style={{ padding: '10px 12px', color: '#374151' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', borderRadius: 12, fontSize: 12, fontWeight: 600,
                      background: e.paymentStatus === 'Paid' ? '#d1fae5' : e.paymentStatus === 'Failed' ? '#fee2e2' : '#fef3c7',
                      color: e.paymentStatus === 'Paid' ? '#065f46' : e.paymentStatus === 'Failed' ? '#991b1b' : '#92400e',
                    }}>
                      {e.paymentStatus === 'Paid' ? '✅ Paid' : e.paymentStatus === 'Failed' ? '❌ Failed' : '⏳ Pending'}
                      {e.amountPaid > 0 && ` ₹${e.amountPaid.toLocaleString('en-IN')}`}
                    </span>
                  </td>
                  <td style={{ padding: '10px 12px' }}>
                    <select
                      value={e.status}
                      onChange={ev => updateStatus(e._id, ev.target.value, e.adminNote)}
                      disabled={updating}
                      style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #d1d5db', fontSize: 12, background: STATUS_COLORS[e.status]?.bg, color: STATUS_COLORS[e.status]?.color, fontWeight: 600, cursor: 'pointer' }}
                    >
                      {['New', 'In Progress', 'Completed', 'Cancelled'].map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </td>
                  <td style={{ padding: '10px 12px' }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button onClick={() => { setSelected(e); setNoteText(e.adminNote || ''); }}
                        style={{ padding: '5px 10px', background: '#1f4d3d', color: '#fff', border: 'none', borderRadius: 5, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>
                        👁️ View
                      </button>
                      <button onClick={() => downloadInvoice(e._id)}
                        style={{ padding: '5px 10px', background: '#7c3aed', color: '#fff', border: 'none', borderRadius: 5, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>
                        📄 Invoice
                      </button>
                      <button onClick={() => deleteEnquiry(e._id)}
                        style={{ padding: '5px 10px', background: '#ef4444', color: '#fff', border: 'none', borderRadius: 5, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>
                        🗑️
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Detail Modal */}
      {selected && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
          onClick={() => setSelected(null)}>
          <div style={{ background: '#fff', borderRadius: 12, padding: 24, maxWidth: 560, width: '100%', maxHeight: '90vh', overflowY: 'auto' }}
            onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0 }}>🎁 Gift Enquiry Details</h3>
              <button onClick={() => setSelected(null)} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: '#6b7280' }}>✕</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
              <div style={{ background: '#f9fafb', borderRadius: 8, padding: 12 }}>
                <p style={{ fontWeight: 700, fontSize: 12, color: '#6b7280', margin: '0 0 8px' }}>FROM</p>
                <p style={{ margin: '0 0 4px', fontWeight: 600 }}>{selected.senderName}</p>
                <p style={{ margin: '0 0 4px', fontSize: 13, color: '#374151' }}>{selected.senderEmail}</p>
                <p style={{ margin: '0 0 4px', fontSize: 13, color: '#374151' }}>{selected.senderPhone}</p>
                {selected.occasion && <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>🎉 {selected.occasion}</p>}
              </div>
              <div style={{ background: '#f9fafb', borderRadius: 8, padding: 12 }}>
                <p style={{ fontWeight: 700, fontSize: 12, color: '#6b7280', margin: '0 0 8px' }}>TO</p>
                <p style={{ margin: '0 0 4px', fontWeight: 600 }}>{selected.recipientName}</p>
                {selected.recipientPhone && <p style={{ margin: '0 0 4px', fontSize: 13, color: '#374151' }}>{selected.recipientPhone}</p>}
                {selected.deliveryDate && <p style={{ margin: 0, fontSize: 13, color: '#374151' }}>📅 {selected.deliveryDate}</p>}
              </div>
            </div>

            <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: 12, marginBottom: 16 }}>
              <p style={{ fontWeight: 700, fontSize: 12, color: '#065f46', margin: '0 0 4px' }}>BUNDLE</p>
              <p style={{ margin: 0, fontWeight: 600, color: '#1f4d3d' }}>{selected.bundleSize}</p>
              {selected.skinConcerns?.length > 0 && (
                <p style={{ margin: '6px 0 0', fontSize: 13, color: '#374151' }}>Concerns: {selected.skinConcerns.join(', ')}</p>
              )}
            </div>

            {selected.selectedProducts?.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <p style={{ fontWeight: 700, fontSize: 12, color: '#6b7280', margin: '0 0 8px' }}>SELECTED PRODUCTS</p>
                {selected.selectedProducts.map((p, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0', borderBottom: '1px solid #f3f4f6' }}>
                    {p.img && <img src={p.img} alt={p.name} style={{ width: 36, height: 36, objectFit: 'contain', borderRadius: 4 }} onError={e => { e.target.style.display = 'none'; }} />}
                    <div style={{ flex: 1 }}>
                      <p style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>{p.name}</p>
                      <p style={{ margin: 0, fontSize: 12, color: '#6b7280' }}>{p.price} × {p.qty}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {selected.message && (
              <div style={{ background: '#fefce8', border: '1px solid #fde68a', borderRadius: 8, padding: 12, marginBottom: 16 }}>
                <p style={{ fontWeight: 700, fontSize: 12, color: '#92400e', margin: '0 0 4px' }}>PERSONAL MESSAGE</p>
                <p style={{ margin: 0, fontSize: 13, fontStyle: 'italic' }}>"{selected.message}"</p>
              </div>
            )}

            {/* Admin Note */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontWeight: 600, fontSize: 13, display: 'block', marginBottom: 6 }}>Admin Note</label>
              <textarea
                value={noteText}
                onChange={e => setNoteText(e.target.value)}
                rows={3}
                placeholder="Add internal notes…"
                style={{ width: '100%', padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, resize: 'vertical', fontFamily: 'inherit', boxSizing: 'border-box' }}
              />
            </div>

            {/* Status + Save */}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {['New', 'In Progress', 'Completed', 'Cancelled'].map(s => (
                <button key={s} disabled={updating}
                  onClick={() => updateStatus(selected._id, s, noteText)}
                  style={{
                    padding: '8px 14px', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 13, fontWeight: 600,
                    background: selected.status === s ? '#1f4d3d' : STATUS_COLORS[s]?.bg,
                    color: selected.status === s ? '#fff' : STATUS_COLORS[s]?.color,
                  }}>
                  {s}
                </button>
              ))}
              <button disabled={updating}
                onClick={() => updateStatus(selected._id, selected.status, noteText)}
                style={{ padding: '8px 14px', background: '#3b82f6', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 13, fontWeight: 600, marginLeft: 'auto' }}>
                💾 Save Note
              </button>
              <button
                onClick={() => downloadInvoice(selected._id)}
                style={{ padding: '8px 14px', background: '#7c3aed', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
                📄 Download Invoice
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GiftEnquiries;
