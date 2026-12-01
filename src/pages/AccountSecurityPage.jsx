import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { apiRequest } from '../api';

// Lets the signed-in admin turn email-code two-factor authentication on or off.
const AccountSecurityPage = () => {
  const [status, setStatus] = useState(null);
  const [step, setStep] = useState('idle'); // idle | confirmEnable | confirmDisable
  const [code, setCode] = useState('');
  const [passcode, setPasscode] = useState('');
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => apiRequest('/api/admin/2fa/status').then(setStatus).catch((error) => setMessage({ type: 'error', text: error.message }));
  useEffect(() => { load(); }, []);

  const run = async (fn) => {
    setBusy(true); setMessage(null);
    try { await fn(); } catch (error) { setMessage({ type: 'error', text: error.message }); } finally { setBusy(false); }
  };

  const startEnable = () => run(async () => {
    const data = await apiRequest('/api/admin/2fa/request-enable', { method: 'POST', body: JSON.stringify({}) });
    setStep('confirmEnable'); setMessage({ type: 'info', text: data.message });
  });
  const confirmEnable = (event) => { event.preventDefault(); run(async () => {
    const data = await apiRequest('/api/admin/2fa/confirm-enable', { method: 'POST', body: JSON.stringify({ otp: code.trim() }) });
    setStep('idle'); setCode(''); setMessage({ type: 'success', text: data.message }); await load();
  }); };
  const confirmDisable = (event) => { event.preventDefault(); run(async () => {
    const data = await apiRequest('/api/admin/2fa/disable', { method: 'POST', body: JSON.stringify({ currentPasscode: passcode }) });
    setStep('idle'); setPasscode(''); setMessage({ type: 'success', text: data.message }); await load();
  }); };

  const box = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 24, maxWidth: 640 };
  const note = (type) => ({ padding: '10px 14px', borderRadius: 8, marginBottom: 16, background: type === 'error' ? '#fee2e2' : type === 'success' ? '#dcfce7' : '#eff6ff', color: type === 'error' ? '#991b1b' : type === 'success' ? '#166534' : '#1e3a8a' });

  return (
    <div style={{ padding: 24 }}>
      <h1 style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 24, margin: '0 0 4px' }}><ShieldCheck /> Account Security</h1>
      <p style={{ color: '#64748b', marginTop: 0 }}>Two-factor authentication asks for a 6-digit code from your email each time you sign in.</p>
      {message ? <div role={message.type === 'error' ? 'alert' : 'status'} style={note(message.type)}>{message.text}</div> : null}
      <section style={box}>
        {!status ? <p>Loading…</p> : (
          <>
            <p><strong>Status:</strong> {status.twoFactorEnabled ? 'On' : 'Off'} · codes go to {status.email}</p>
            <p style={{ color: '#64748b' }}>Your role: <strong>{status.role}</strong>{status.role !== 'superadmin' ? ' (refunds, plan pricing and payment settings need a superadmin)' : ''}</p>
            {step === 'idle' && (status.twoFactorEnabled
              ? <button type="button" disabled={busy} onClick={() => setStep('confirmDisable')}>Turn off two-factor authentication</button>
              : <button type="button" disabled={busy} onClick={startEnable}>Turn on two-factor authentication</button>)}
            {step === 'confirmEnable' && (
              <form onSubmit={confirmEnable} style={{ display: 'grid', gap: 12, maxWidth: 320 }}>
                <label>6-digit code from your email<input inputMode="numeric" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} required /></label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="submit" disabled={busy || code.length !== 6}>Confirm</button>
                  <button type="button" disabled={busy} onClick={() => { setStep('idle'); setCode(''); }}>Cancel</button>
                </div>
              </form>
            )}
            {step === 'confirmDisable' && (
              <form onSubmit={confirmDisable} style={{ display: 'grid', gap: 12, maxWidth: 320 }}>
                <label>Current passcode<input type="password" value={passcode} onChange={(event) => setPasscode(event.target.value)} required /></label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="submit" disabled={busy || !passcode}>Turn off</button>
                  <button type="button" disabled={busy} onClick={() => { setStep('idle'); setPasscode(''); }}>Cancel</button>
                </div>
              </form>
            )}
          </>
        )}
      </section>
    </div>
  );
};

export default AccountSecurityPage;
