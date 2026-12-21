import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw } from 'lucide-react';
import PaymentRecordModal from '../components/PaymentRecordModal';
import ErrorBoundary from '../components/ErrorBoundary';
import ListPager from '../components/ListPager';

import { API_BASE_URL as API_BASE } from '../api';

const BillingOrdersQueuePage = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('payment_submitted');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [feedback, setFeedback] = useState(null);

  const [recordId, setRecordId] = useState(null);
  const closeRecord = useCallback(() => setRecordId(null), []);

  const token = localStorage.getItem('adminToken');

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (filterStatus) params.set('status', filterStatus);
      const url = `${API_BASE}/api/admin/billing/orders?${params}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        const totalPages = data.pagination?.totalPages || 1;
        // Verifying or rejecting the last order on the last page empties it: go back one page.
        if (page > totalPages) { setPage(totalPages); return; }
        setOrders(data.orders || []);
        setPagination(data.pagination || null);
      }
    } catch (err) {
      console.error("Failed to fetch billing orders:", err);
    } finally {
      setLoading(false);
    }
  }, [filterStatus, page, token]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const postVerify = (orderId, body) => fetch(`${API_BASE}/api/admin/billing/orders/${orderId}/verify-payment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  }).then((res) => res.json());

  const handleVerify = async (orderId) => {
    if (!window.confirm("Confirm payment verification and fulfill subscription/credits for this lab?")) return;
    try {
      let data = await postVerify(orderId, { notes: "Verified by Admin" });
      if (!data.success && data.code === 'NO_PAYMENT_SUBMITTED') {
        // No receipt/reference from the lab: activating would be free. Require an explicit reason.
        const note = window.prompt(`${data.message}\n\nReason for activating without a payment (e.g. "Complimentary – partner lab"):`);
        if (!note || !note.trim()) return;
        data = await postVerify(orderId, { notes: note.trim(), allowWithoutProof: true });
      }
      if (data.success) {
        setFeedback({ type: 'success', message: `Order ${data.order.orderNumber} verified and fulfilled!` });
        fetchOrders();
      } else {
        setFeedback({ type: 'error', message: data.message || 'Failed to verify payment.' });
      }
    } catch (err) {
      setFeedback({ type: 'error', message: 'Error verifying payment.' });
    }
  };

  const handleReject = async (orderId) => {
    if (!rejectReason.trim()) return;
    try {
      const res = await fetch(`${API_BASE}/api/admin/billing/orders/${orderId}/reject-payment`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ reason: rejectReason.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({ type: 'success', message: `Payment reference rejected.` });
        setRejectingId(null);
        setRejectReason('');
        fetchOrders();
      } else {
        setFeedback({ type: 'error', message: data.message || 'Failed to reject payment.' });
      }
    } catch (err) {
      setFeedback({ type: 'error', message: 'Error rejecting payment.' });
    }
  };

  const reviewSubmission = async (order, approved, reason = '') => {
    let amountReceivedPaisa;
    if (approved) {
      // Record what actually arrived in the bank; the server refuses underpayments.
      const expected = (order.totalAmountPaisa / 100).toString();
      const entered = window.prompt(`Amount received in the bank (NPR). Order total: NPR ${Number(expected).toLocaleString()}`, expected);
      if (entered === null) return;
      const npr = Number(String(entered).replace(/,/g, ''));
      if (!Number.isFinite(npr) || npr < 0) { setFeedback({ type: 'error', message: 'Enter the amount received as a number.' }); return; }
      amountReceivedPaisa = Math.round(npr * 100);
    }
    const response = await fetch(`${API_BASE}/api/admin/billing/orders/${order._id}/${approved ? 'verify-payment' : 'reject-payment'}`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ submissionId: order.currentPaymentSubmissionId, reason, notes: 'Verified by admin against bank transfer', ...(approved ? { amountReceivedPaisa } : {}) }),
    });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || 'Review failed.');
    setRecordId(null); fetchOrders();
    setFeedback({ type: 'success', message: approved ? 'Payment approved and purchase activated.' : 'Payment rejected. The lab can correct and resubmit.' });
  };

  // Reverses a paid order: ends the subscription it created, or removes its unused top-up credits.
  // Return the money itself through the bank / Khalti dashboard and note that transaction here.
  const handleRefund = async (order) => {
    const reason = window.prompt(`Refund order ${order.orderNumber} (NPR ${(order.totalAmountPaisa / 100).toLocaleString()})?\n\nThis ends the plan or removes the unused credits it granted. If it was an upgrade, the lab's previous plan comes back for its remaining time. Reason:`);
    if (!reason || !reason.trim()) return;
    const refundReference = window.prompt('Bank / Khalti refund transaction reference (optional):') || '';
    try {
      const res = await fetch(`${API_BASE}/api/admin/billing/orders/${order._id}/refund`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reason: reason.trim(), refundReference: refundReference.trim() }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message || 'Refund failed.');
      const used = data.order?.metadata?.refund?.creditsAlreadyUsed;
      const restored = data.order?.metadata?.refund?.restoredTermEndDate;
      const restoredText = restored ? ` The lab's previous plan was restored until ${new Date(restored).toLocaleDateString()}.` : '';
      setFeedback({ type: 'success', message: `Order ${order.orderNumber} refunded.${restoredText}${used ? ` ${used} credit(s) were already used and could not be taken back.` : ''}` });
      fetchOrders();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Refund failed.' });
    }
  };

  return (
    <div style={{ padding: '24px', maxWidth: '1200px', margin: '0 auto' }}>
      {recordId && <PaymentRecordModal orderId={recordId} apiBase={API_BASE} token={token} admin onClose={closeRecord} onApprove={order => reviewSubmission(order, true)} onReject={(order, reason) => reviewSubmission(order, false, reason)} />}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: 700, margin: '0 0 4px 0', color: '#0f172a' }}>Billing & Payment Queue</h1>
          <p style={{ color: '#64748b', margin: 0, fontSize: '14px' }}>Verify payment references and activate subscriptions. Khalti payments are auto-verified.</p>
        </div>
        <button
          onClick={fetchOrders}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 16px', background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 }}
        >
          <RefreshCw size={16} /> Refresh Queue
        </button>
      </div>

      {feedback && (
        <div style={{ padding: '12px 16px', borderRadius: '8px', marginBottom: '20px', background: feedback.type === 'success' ? '#dcfce7' : '#fee2e2', color: feedback.type === 'success' ? '#166534' : '#991b1b', display: 'flex', justifyContent: 'space-between' }}>
          <span>{feedback.message}</span>
          <button onClick={() => setFeedback(null)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontWeight: 700 }}>✕</button>
        </div>
      )}

      {/* Filter tabs */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', overflowX: 'auto', paddingBottom: '4px' }}>
        {['payment_submitted', 'pending_payment', 'paid', 'payment_failed', 'refunded', ''].map((st) => (
          <button
            key={st}
            onClick={() => { setFilterStatus(st); setPage(1); }}
            style={{
              padding: '8px 16px',
              borderRadius: '999px',
              border: '1px solid',
              borderColor: filterStatus === st ? '#2563eb' : '#cbd5e1',
              background: filterStatus === st ? '#2563eb' : '#ffffff',
              color: filterStatus === st ? '#ffffff' : '#475569',
              fontWeight: 600,
              fontSize: '13px',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {st ? st.replace('_', ' ').toUpperCase() : 'ALL ORDERS'}
          </button>
        ))}
      </div>

      <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
        <table style={{ width: '100%', minWidth: '950px', borderCollapse: 'collapse', fontSize: '14px' }}>
          <thead>
            <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
              <th style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>Order No</th>
              <th style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>Dental Lab</th>
              <th style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>Order Item</th>
              <th style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>Amount</th>
              <th style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>Payment Ref</th>
              <th style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>Status</th>
              <th style={{ padding: '12px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} style={{ textAlign: 'center', padding: '24px', color: '#64748b' }}>Loading billing queue...</td></tr>
            ) : orders.length ? (
              orders.map((ord) => (
                <tr key={ord._id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                  <td style={{ padding: '12px 16px', fontWeight: 700, whiteSpace: 'nowrap' }}>{ord.orderNumber}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ fontWeight: 600 }}>{ord.labId?.labName || 'Lab'}</div>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>PAN: {ord.labId?.panNumber || 'N/A'}</div>
                  </td>
                  <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>{ord.items?.[0]?.name || ord.orderType}</td>
                  <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>
                    <div style={{ fontWeight: 700 }}>NPR {((ord.totalAmountPaisa || 0) / 100).toLocaleString()}</div>
                    {(ord.prorationDiscountPaisa > 0 || ord.discountPaisa > 0) && (
                      <div style={{ fontSize: '11px', color: '#166534', fontWeight: 600 }}>
                        Discount: -NPR {((ord.prorationDiscountPaisa || ord.discountPaisa) / 100).toLocaleString()} ({ord.remainingCreditsDiscounted || ord.metadata?.remainingCreditsDiscounted || 0} credits)
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ marginBottom: '4px' }}>
                      <span style={{
                        display: 'inline-block',
                        padding: '1px 8px',
                        borderRadius: '999px',
                        fontSize: '11px',
                        fontWeight: 700,
                        background: ord.paymentMethod === 'khalti' ? '#E0E7FF' : '#FEF3C7',
                        color: ord.paymentMethod === 'khalti' ? '#3730A3' : '#92400E',
                        marginBottom: '2px',
                      }}>
                        {ord.paymentMethod === 'khalti' ? '⚡ Khalti' : ['bank_transfer', 'manual_bank_qr', 'manual_qr'].includes(ord.paymentMethod) ? '🏦 Bank QR' : (ord.paymentMethod || 'Manual').toUpperCase()}
                      </span>
                    </div>
                    <div style={{ fontWeight: 600, color: '#1d4ed8' }}>{ord.paymentReference || 'N/A'}</div>
                    {ord.paymentDetailsSnapshot?.accountNumber && <div style={{ fontSize: 12 }}>
                      Receiving bank: {ord.paymentDetailsSnapshot.bankName}<br />
                      {ord.paymentDetailsSnapshot.accountHolder} · {ord.paymentDetailsSnapshot.accountNumber}<br />
                      {ord.paymentDetailsSnapshot.branch}
                    </div>}
                    {/^https?:\/\//.test(ord.paymentProofUrl || '') && <div><a href={ord.paymentProofUrl} target="_blank" rel="noopener noreferrer">View payment receipt</a></div>}
                    {ord.metadata?.paymentNote && <div style={{ fontSize: '12px', color: '#64748b' }}>{ord.metadata.paymentNote}</div>}
                    {ord.paymentMethod === 'khalti' && ord.metadata?.khaltiPidx && <div style={{ fontSize: '11px', color: '#94a3b8' }}>PIDX: {typeof ord.metadata.khaltiPidx === 'string' ? ord.metadata.khaltiPidx.slice(0, 12) : ''}...</div>}
                  </td>
                  <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>
                    <span style={{
                      padding: '2px 10px',
                      borderRadius: '999px',
                      fontSize: '12px',
                      fontWeight: 700,
                      background: ord.status === 'paid' ? '#dcfce7' : ord.status === 'payment_submitted' ? '#dbeafe' : '#fee2e2',
                      color: ord.status === 'paid' ? '#15803d' : ord.status === 'payment_submitted' ? '#1d4ed8' : '#b91c1c',
                    }}>{ord.status}</span>
                  </td>
                  <td style={{ padding: '12px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button 
                      onClick={() => setRecordId(ord._id)}
                      style={{
                        padding: '6px 12px',
                        background: '#f1f5f9',
                        color: '#334155',
                        border: '1px solid #cbd5e1',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        fontWeight: 600,
                        fontSize: '12px',
                        whiteSpace: 'nowrap',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        marginBottom: '8px',
                        transition: 'all 0.2s'
                      }}
                      onMouseOver={e => { e.currentTarget.style.background = '#e2e8f0'; e.currentTarget.style.borderColor = '#94a3b8'; }}
                      onMouseOut={e => { e.currentTarget.style.background = '#f1f5f9'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
                      View Details
                    </button>
                    {ord.currentPaymentSubmissionId?.proof && <div style={{ fontSize: '11px', color: '#16a34a', fontWeight: 600, marginBottom: '8px', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '4px' }}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg> Proof Attached</div>}
                    {!ord.currentPaymentSubmissionId && (ord.status === 'payment_submitted' || ord.status === 'pending_payment') ? (
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', alignItems: 'center' }}>
                        <button
                          onClick={() => handleVerify(ord._id)}
                          style={{
                            padding: '6px 12px',
                            background: ord.paymentMethod === 'khalti' ? '#4338CA' : '#16a34a',
                            color: '#fff',
                            border: 'none',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            fontWeight: 600,
                            fontSize: '12px',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {ord.paymentMethod === 'khalti' ? '⚡ Re-verify Khalti' : 'Approve & Fulfill'}
                        </button>
                        <button
                          onClick={() => setRejectingId(ord._id)}
                          style={{ padding: '6px 12px', background: '#dc2626', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 600, fontSize: '12px', whiteSpace: 'nowrap' }}
                        >
                          Reject
                        </button>
                      </div>
                    ) : ord.status === 'paid' ? (
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', alignItems: 'center' }}>
                        <span style={{ fontSize: '12px', color: '#94a3b8' }}>Processed</span>
                        <button
                          onClick={() => handleRefund(ord)}
                          style={{ padding: '6px 12px', background: '#fff', color: '#b91c1c', border: '1px solid #fca5a5', borderRadius: '6px', cursor: 'pointer', fontWeight: 600, fontSize: '12px', whiteSpace: 'nowrap' }}
                        >
                          Refund
                        </button>
                      </div>
                    ) : (
                      <div style={{ fontSize: '12px', color: '#94a3b8', display: 'block', marginTop: '2px' }}>{ord.status === 'payment_submitted' ? 'Awaiting review' : ord.status === 'refunded' ? 'Refunded' : 'Processed'}</div>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr><td colSpan={7} style={{ textAlign: 'center', padding: '24px', color: '#94a3b8' }}>No billing orders found for filter status.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <ListPager page={page} totalPages={pagination?.totalPages} totalItems={pagination?.totalItems} itemLabel="orders" onChange={setPage} disabled={loading} />

      {/* Reject Modal */}
      {rejectingId && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ background: '#fff', padding: '24px', borderRadius: '12px', maxWidth: '400px', width: '100%' }}>
            <h3 style={{ margin: '0 0 12px 0', fontSize: '18px' }}>Reject Payment Reference</h3>
            <textarea
              placeholder="Enter reason for rejection (e.g. Reference not found in bank statement)"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={3}
              style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', marginBottom: '16px' }}
            />
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button onClick={() => setRejectingId(null)} style={{ padding: '8px 16px', background: '#f1f5f9', border: 'none', borderRadius: '6px', cursor: 'pointer' }}>Cancel</button>
              <button onClick={() => handleReject(rejectingId)} disabled={!rejectReason.trim()} style={{ padding: '8px 16px', background: '#dc2626', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer' }}>Confirm Reject</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const BillingOrdersQueuePageWithErrorBoundary = (props) => (
  <ErrorBoundary>
    <BillingOrdersQueuePage {...props} />
  </ErrorBoundary>
);

export default BillingOrdersQueuePageWithErrorBoundary;
