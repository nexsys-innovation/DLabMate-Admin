import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api';

/**
 * Lab Team Accounts: staff logins for labs without a paid plan (trial and top-up only). Paid plans set
 * their own number in the plan editor. Superadmin only (the server refuses others).
 */
const StaffLimitSettingsCard = () => {
  const [form, setForm] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest('/api/admin/billing/team-settings')
      .then((data) => setForm({ trialAllowedStaff: data.settings.trialAllowedStaff, topupOnlyAllowedStaff: data.settings.topupOnlyAllowedStaff }))
      .catch((err) => setError(err.message));
  }, []);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const data = await apiRequest('/api/admin/billing/team-settings', {
        method: 'PUT',
        body: JSON.stringify({ trialAllowedStaff: Number(form.trialAllowedStaff), topupOnlyAllowedStaff: Number(form.topupOnlyAllowedStaff) }),
      });
      setForm({ trialAllowedStaff: data.settings.trialAllowedStaff, topupOnlyAllowedStaff: data.settings.topupOnlyAllowedStaff });
      setMessage('Saved. It applies to labs on a trial or top-up only from now on; labs that end up over the limit get 7 days’ notice.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ marginBottom: '32px', padding: '16px', border: '1px solid #E2E8F0', borderRadius: '10px', background: '#FAFCFC' }}>
      <h3 style={{ margin: '0 0 4px', fontSize: '16px', fontWeight: '700' }}>Staff Logins Outside Paid Plans</h3>
      <p style={{ margin: '0 0 12px', fontSize: '13px', color: '#64748B' }}>
        How many staff (besides the owner) a lab may add during the free trial, or with no plan (top-up only). Paid plans set their own number in "Allowed Staff". Labs that are not verified yet can't add staff.
      </p>
      {error && <div className="form-error" role="alert">{error}</div>}
      {message && <div style={{ color: '#166534', fontSize: '13px', marginBottom: '8px' }} role="status">{message}</div>}
      {form && (
        <form onSubmit={save} style={{ display: 'flex', gap: '16px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <label style={{ fontSize: '13px', fontWeight: 600 }}>
            Free trial
            <input type="number" min="0" max="100" step="1" required value={form.trialAllowedStaff}
              onChange={(e) => setForm({ ...form, trialAllowedStaff: e.target.value })}
              style={{ display: 'block', width: '120px', padding: '8px 12px', borderRadius: '6px', border: '1px solid #CBD5E1', marginTop: '4px' }} />
          </label>
          <label style={{ fontSize: '13px', fontWeight: 600 }}>
            Top-up only (no plan)
            <input type="number" min="0" max="100" step="1" required value={form.topupOnlyAllowedStaff}
              onChange={(e) => setForm({ ...form, topupOnlyAllowedStaff: e.target.value })}
              style={{ display: 'block', width: '120px', padding: '8px 12px', borderRadius: '6px', border: '1px solid #CBD5E1', marginTop: '4px' }} />
          </label>
          <button type="submit" className="primary-btn" disabled={saving}>{saving ? 'Saving…' : 'Save Staff Limits'}</button>
        </form>
      )}
    </div>
  );
};

export default StaffLimitSettingsCard;
