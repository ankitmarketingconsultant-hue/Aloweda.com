import { useState, useEffect } from 'react';
import './OrdersManagement.css';

const OrdersManagement = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [actionModal, setActionModal] = useState({ show: false, type: '', orderId: '' });
  const [actionReason, setActionReason] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [processing, setProcessing] = useState(false);
  const [trackingInputs, setTrackingInputs] = useState({});

  // Bulk select
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

  useEffect(() => {
    fetchOrders();
  }, []);

  const fetchOrders = async () => {
    try {
      setLoading(true);
      setSelectedIds(new Set());
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/api/admin/orders`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      const data = await response.json();
      if (data.success) {
        setOrders(data.orders || []);
      } else {
        setError(data.message || 'Failed to fetch orders');
      }
    } catch (err) {
      console.error('Error fetching orders:', err);
      setError('Failed to load orders');
    } finally {
      setLoading(false);
    }
  };

  // ── Status change via dropdown ──
  const handleStatusChange = async (orderId, newStatus) => {
    try {
      setProcessing(true);
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/api/admin/orders/${orderId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await response.json();
      if (data.success) {
        setOrders(prev => prev.map(o => o._id === orderId ? data.order : o));
        alert('Order status updated successfully!');
      } else {
        alert(data.message || 'Failed to update status');
      }
    } catch (err) {
      alert('Failed to update status');
    } finally {
      setProcessing(false);
    }
  };

  // ── Single delete ──
  const handleDeleteOrder = async (orderId, orderIdDisplay) => {
    if (!confirm(`Delete order ${orderIdDisplay || orderId} permanently? This cannot be undone.`)) return;
    try {
      setProcessing(true);
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/admin/orders/${orderId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setOrders(prev => prev.filter(o => o._id !== orderId));
        setSelectedIds(prev => { const s = new Set(prev); s.delete(orderId); return s; });
        alert('Order deleted successfully');
      } else {
        alert(data.message || 'Failed to delete order');
      }
    } catch (err) {
      alert('Failed to delete order: ' + err.message);
    } finally {
      setProcessing(false);
    }
  };

  // ── Bulk delete ──
  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`Delete ${selectedIds.size} selected order(s) permanently? This cannot be undone.`)) return;
    try {
      setBulkDeleting(true);
      const token = localStorage.getItem('token');
      const ids = Array.from(selectedIds);
      // Delete all in parallel
      await Promise.all(ids.map(id =>
        fetch(`${API_URL}/api/admin/orders/${id}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${token}` },
        })
      ));
      setOrders(prev => prev.filter(o => !selectedIds.has(o._id)));
      setSelectedIds(new Set());
      alert(`${ids.length} order(s) deleted successfully`);
    } catch (err) {
      alert('Bulk delete failed: ' + err.message);
    } finally {
      setBulkDeleting(false);
    }
  };

  // ── Checkbox helpers ──
  const toggleSelect = (id) => {
    setSelectedIds(prev => {
      const s = new Set(prev);
      s.has(id) ? s.delete(id) : s.add(id);
      return s;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredOrders.length && filteredOrders.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredOrders.map(o => o._id)));
    }
  };

  // ── Action modal (cancel / refund / replace) ──
  const openActionModal = (type, orderId) => {
    setActionModal({ show: true, type, orderId });
    setActionReason('');
    setRefundAmount('');
  };

  const closeActionModal = () => {
    setActionModal({ show: false, type: '', orderId: '' });
    setActionReason('');
    setRefundAmount('');
  };

  const handleAction = async () => {
    const { type, orderId } = actionModal;

    // Reason required only for cancel and refund
    if (!actionReason.trim() && type !== 'replace') {
      alert('Please provide a reason');
      return;
    }

    try {
      setProcessing(true);
      const token = localStorage.getItem('token');

      const endpointMap = {
        cancel:  `${API_URL}/api/admin/orders/${orderId}/cancel`,
        refund:  `${API_URL}/api/admin/orders/${orderId}/refund`,
        replace: `${API_URL}/api/admin/orders/${orderId}/replace`,
      };

      const bodyMap = {
        cancel:  { reason: actionReason },
        refund:  { reason: actionReason, refundAmount: refundAmount ? parseFloat(refundAmount) : undefined },
        replace: { reason: actionReason || 'Product replacement' },
      };

      const response = await fetch(endpointMap[type], {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify(bodyMap[type]),
      });

      const data = await response.json();

      if (data.success) {
        // Update the specific order in state from API response
        if (data.order) {
          setOrders(prev => prev.map(o => o._id === orderId ? data.order : o));
        } else {
          await fetchOrders();
        }
        closeActionModal();
        const labels = { cancel: 'cancelled', refund: 'refunded', replace: 'replaced' };
        alert(`Order ${labels[type] || type} successfully!`);
      } else {
        alert(data.message || `Failed to ${type} order`);
      }
    } catch (err) {
      alert(`Failed to ${type} order`);
    } finally {
      setProcessing(false);
    }
  };

  // ── Invoice download ──
  const handleDownloadInvoice = async (orderId) => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/api/admin/orders/${orderId}/invoice`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (!response.ok) throw new Error('Failed to generate invoice');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Aloweda_Invoice_${orderId}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert('Failed to download invoice. Please try again.');
    }
  };

  // ── Tracking update ──
  const handleTrackingUpdate = async (orderId) => {
    const { trackingNumber = '', courier = '' } = trackingInputs[orderId] || {};
    if (!trackingNumber.trim()) {
      alert('Please enter a tracking number.');
      return;
    }
    try {
      setProcessing(true);
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/api/admin/orders/${orderId}/tracking`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ trackingNumber: trackingNumber.trim(), courier: courier.trim() }),
      });
      const data = await response.json();
      if (data.success) {
        setOrders(prev => prev.map(o =>
          o._id === orderId
            ? { ...o, trackingInfo: { ...o.trackingInfo, trackingNumber: trackingNumber.trim(), courier: courier.trim() } }
            : o
        ));
        alert('Tracking info saved!');
      } else {
        alert(data.message || 'Failed to save tracking info');
      }
    } catch (err) {
      alert('Failed to save tracking info');
    } finally {
      setProcessing(false);
    }
  };

  const getStatusColor = (status) => {
    const colors = {
      pending:    '#f59e0b',
      confirmed:  '#3b82f6',
      processing: '#6366f1',
      shipped:    '#8b5cf6',
      'in transit': '#0ea5e9',
      delivered:  '#10b981',
      cancelled:  '#ef4444',
      refunded:   '#f97316',
      replaced:   '#06b6d4',
    };
    return colors[(status || '').toLowerCase()] || '#6b7280';
  };

  const filteredOrders = orders.filter(order => {
    const matchesSearch =
      order.customerInfo?.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      order.customerInfo?.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      order._id?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = filterStatus === 'all' ||
      (order.orderStatus || order.status || '').toLowerCase() === filterStatus.toLowerCase();
    return matchesSearch && matchesStatus;
  });

  const orderStats = {
    total:     orders.length,
    pending:   orders.filter(o => (o.orderStatus || o.status || '').toLowerCase() === 'pending').length,
    delivered: orders.filter(o => (o.orderStatus || o.status || '').toLowerCase() === 'delivered').length,
    cancelled: orders.filter(o => (o.orderStatus || o.status || '').toLowerCase() === 'cancelled').length,
  };

  const allFilteredSelected =
    filteredOrders.length > 0 && filteredOrders.every(o => selectedIds.has(o._id));

  if (loading) {
    return (
      <div className="orders-management">
        <div className="loading-state">
          <div className="spinner"></div>
          <p>Loading orders...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="orders-management">
      <div className="page-header">
        <div>
          <h2>Orders Management</h2>
          <p>View and manage all customer orders</p>
        </div>
        <button className="refresh-btn" onClick={fetchOrders}>
          🔄 Refresh
        </button>
      </div>

      {error && (
        <div className="error-message">
          <span>⚠️ {error}</span>
        </div>
      )}

      {/* Stats */}
      <div className="orders-stats">
        <div className="stat-card">
          <div className="stat-value">{orderStats.total}</div>
          <div className="stat-label">Total Orders</div>
        </div>
        <div className="stat-card">
          <div className="stat-value" style={{ color: '#f59e0b' }}>{orderStats.pending}</div>
          <div className="stat-label">Pending</div>
        </div>
        <div className="stat-card">
          <div className="stat-value" style={{ color: '#10b981' }}>{orderStats.delivered}</div>
          <div className="stat-label">Delivered</div>
        </div>
        <div className="stat-card">
          <div className="stat-value" style={{ color: '#ef4444' }}>{orderStats.cancelled}</div>
          <div className="stat-label">Cancelled</div>
        </div>
      </div>

      {/* Filters */}
      <div className="filters-bar">
        <input
          type="text"
          className="search-input"
          placeholder="Search by customer name, email, or order ID..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
        <select
          className="status-filter"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
        >
          <option value="all">All Status</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="processing">Processing</option>
          <option value="shipped">Shipped</option>
          <option value="in transit">In Transit</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
          <option value="refunded">Refunded</option>
          <option value="replaced">Replaced</option>
        </select>
      </div>

      {/* Bulk delete toolbar — only shown when at least one order is selected */}
      {selectedIds.size > 0 && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 12,
          background: '#fef2f2', border: '1px solid #fca5a5',
          borderRadius: 8, padding: '10px 16px', marginBottom: 12,
        }}>
          <span style={{ fontWeight: 600, color: '#991b1b', fontSize: 14 }}>
            {selectedIds.size} order{selectedIds.size > 1 ? 's' : ''} selected
          </span>
          <button
            onClick={handleBulkDelete}
            disabled={bulkDeleting}
            style={{
              background: '#dc2626', color: '#fff', border: 'none', borderRadius: 6,
              padding: '6px 16px', fontWeight: 700, fontSize: 13, cursor: 'pointer',
            }}
          >
            {bulkDeleting ? 'Deleting...' : '🗑️ Delete Selected'}
          </button>
          <button
            onClick={() => setSelectedIds(new Set())}
            style={{
              background: 'transparent', color: '#6b7280', border: '1px solid #d1d5db',
              borderRadius: 6, padding: '6px 12px', fontSize: 13, cursor: 'pointer',
            }}
          >
            Clear Selection
          </button>
        </div>
      )}

      {/* Select All checkbox */}
      {filteredOrders.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, padding: '0 4px' }}>
          <input
            type="checkbox"
            id="select-all"
            checked={allFilteredSelected}
            onChange={toggleSelectAll}
            style={{ width: 16, height: 16, cursor: 'pointer' }}
          />
          <label htmlFor="select-all" style={{ fontSize: 13, color: '#374151', cursor: 'pointer', fontWeight: 500 }}>
            Select all ({filteredOrders.length})
          </label>
        </div>
      )}

      {/* Orders list */}
      <div className="orders-list">
        {filteredOrders.length === 0 ? (
          <div className="no-orders">
            <p>No orders found</p>
          </div>
        ) : (
          filteredOrders.map((order) => {
            const statusRaw = (order.orderStatus || order.status || '').toLowerCase();
            const isSelected = selectedIds.has(order._id);

            return (
              <div
                key={order._id}
                className="order-card"
                style={isSelected ? { border: '2px solid #3b82f6', background: '#eff6ff' } : {}}
              >
                <div className="order-header">
                  <div className="order-id-section" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {/* Per-row checkbox */}
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(order._id)}
                      style={{ width: 16, height: 16, cursor: 'pointer', flexShrink: 0 }}
                      onClick={e => e.stopPropagation()}
                    />
                    <span className="order-label">Order ID:</span>
                    <span className="order-id">{order._id?.substring(0, 12)}...</span>
                  </div>
                  <span
                    className="status-badge"
                    style={{
                      background: `${getStatusColor(statusRaw)}20`,
                      color: getStatusColor(statusRaw),
                    }}
                  >
                    {(order.orderStatus || order.status || '').toUpperCase()}
                  </span>
                </div>

                <div className="order-body">
                  <div className="order-info-grid">
                    <div className="info-item">
                      <span className="info-label">Customer:</span>
                      <span className="info-value">{order.customerInfo?.name || 'N/A'}</span>
                    </div>
                    <div className="info-item">
                      <span className="info-label">Email:</span>
                      <span className="info-value">{order.customerInfo?.email || 'N/A'}</span>
                    </div>
                    <div className="info-item">
                      <span className="info-label">Phone:</span>
                      <span className="info-value">{order.customerInfo?.phone || 'N/A'}</span>
                    </div>
                    <div className="info-item">
                      <span className="info-label">Total Amount:</span>
                      <span className="info-value amount">₹{order.pricing?.total || order.totalAmount || 0}</span>
                    </div>
                    <div className="info-item">
                      <span className="info-label">Payment Method:</span>
                      <span className="info-value">{order.paymentMethod || 'N/A'}</span>
                    </div>
                    <div className="info-item">
                      <span className="info-label">Order Date:</span>
                      <span className="info-value">
                        {order.createdAt ? new Date(order.createdAt).toLocaleDateString() : 'N/A'}
                      </span>
                    </div>
                  </div>

                  {order.items && order.items.length > 0 && (
                    <div className="order-items">
                      <strong>Items:</strong>
                      <ul>
                        {order.items.map((item, index) => (
                          <li key={index}>
                            {item.name} × {item.quantity} — ₹{item.price}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {order.customerInfo?.address && (
                    <div className="shipping-address">
                      <strong>Shipping Address:</strong>
                      <p>{order.customerInfo.address}</p>
                    </div>
                  )}
                </div>

                {/* Tracking row */}
                <div className="order-tracking-row">
                  <input
                    className="tracking-input"
                    type="text"
                    placeholder="Tracking Number"
                    value={trackingInputs[order._id]?.trackingNumber ?? (order.trackingInfo?.trackingNumber || '')}
                    onChange={e => setTrackingInputs(prev => ({
                      ...prev,
                      [order._id]: { ...prev[order._id], trackingNumber: e.target.value },
                    }))}
                  />
                  <input
                    className="tracking-input"
                    type="text"
                    placeholder="Courier (e.g. Delhivery)"
                    value={trackingInputs[order._id]?.courier ?? (order.trackingInfo?.courier || '')}
                    onChange={e => setTrackingInputs(prev => ({
                      ...prev,
                      [order._id]: { ...prev[order._id], courier: e.target.value },
                    }))}
                  />
                  <button
                    className="action-btn tracking-btn"
                    onClick={() => handleTrackingUpdate(order._id)}
                    disabled={processing}
                  >
                    📦 Save Tracking
                  </button>
                </div>

                {/* Action buttons */}
                <div className="order-actions">
                  <select
                    className="status-select"
                    value={statusRaw || 'pending'}
                    onChange={(e) => handleStatusChange(order._id, e.target.value)}
                    disabled={processing}
                  >
                    <option value="pending">Pending</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="processing">Processing</option>
                    <option value="shipped">Shipped</option>
                    <option value="in transit">In Transit</option>
                    <option value="delivered">Delivered</option>
                    <option value="cancelled">Cancelled</option>
                    <option value="refunded">Refunded</option>
                    <option value="replaced">Replaced</option>
                  </select>

                  <button
                    className="action-btn invoice-btn"
                    onClick={() => handleDownloadInvoice(order._id)}
                    title="Download Invoice PDF"
                  >
                    📄 Invoice
                  </button>

                  <button
                    className="action-btn cancel-btn"
                    onClick={() => openActionModal('cancel', order._id)}
                    disabled={processing || ['delivered', 'cancelled'].includes(statusRaw)}
                  >
                    ❌ Cancel
                  </button>

                  <button
                    className="action-btn refund-btn"
                    onClick={() => openActionModal('refund', order._id)}
                    disabled={processing || statusRaw === 'refunded'}
                  >
                    💰 Refund
                  </button>

                  <button
                    className="action-btn replace-btn"
                    onClick={() => openActionModal('replace', order._id)}
                    disabled={processing || statusRaw === 'replaced'}
                  >
                    🔄 Replace
                  </button>

                  <button
                    className="action-btn"
                    onClick={() => handleDeleteOrder(order._id, order.orderId || order._id)}
                    disabled={processing}
                    style={{
                      background: '#7f1d1d', color: '#fff', border: 'none',
                      borderRadius: 6, padding: '6px 12px', cursor: 'pointer',
                      fontSize: 13, fontWeight: 600,
                    }}
                  >
                    🗑️ Delete
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Action Modal (cancel / refund / replace) */}
      {actionModal.show && (
        <div className="modal-overlay" onClick={closeActionModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>
                {actionModal.type.charAt(0).toUpperCase() + actionModal.type.slice(1)} Order
              </h3>
              <button className="modal-close" onClick={closeActionModal}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>
                  Reason{actionModal.type === 'replace' ? ' (optional)' : ' *'}:
                </label>
                <textarea
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder={`Enter reason for ${actionModal.type}...`}
                  rows="4"
                />
              </div>
              {actionModal.type === 'refund' && (
                <div className="form-group">
                  <label>Refund Amount (optional — leave empty for full refund):</label>
                  <input
                    type="number"
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(e.target.value)}
                    placeholder="e.g. 499"
                    min="0"
                    step="0.01"
                  />
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="modal-btn cancel" onClick={closeActionModal}>
                Close
              </button>
              <button
                className="modal-btn confirm"
                onClick={handleAction}
                disabled={processing}
              >
                {processing ? 'Processing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrdersManagement;
