import React, { useState } from 'react';
import { LockKeyhole } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiUrl } from '../api';

const postJson = async (path, body) => {
  const response = await fetch(apiUrl(path), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.success) throw new Error(data.message || 'Request failed.');
  return data;
};

const LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  // Set when the account has two-factor authentication on: the second step asks for the emailed code.
  const [challenge, setChallenge] = useState(null);
  const [code, setCode] = useState('');

  const finish = (data) => {
    localStorage.setItem('adminToken', data.token);
    if (data.role) localStorage.setItem('adminRole', data.role);
    const target = location.state?.from?.pathname;
    navigate(target?.startsWith('/') ? target : '/dashboard', { replace: true });
  };

  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const data = await postJson('/api/admin/login', { email, passcode });
      if (data.requires2FA) {
        setChallenge({ token: data.twoFactorToken, maskedEmail: data.maskedEmail });
        setNotice(`We sent a 6-digit code to ${data.maskedEmail}.`);
        return;
      }
      finish(data);
    } catch (requestError) { setError(requestError.message); } finally { setBusy(false); }
  };

  const verify = async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      finish(await postJson('/api/admin/login/verify-2fa', { twoFactorToken: challenge.token, otp: code.trim() }));
    } catch (requestError) { setError(requestError.message); } finally { setBusy(false); }
  };

  const resend = async () => {
    setBusy(true); setError('');
    try {
      const data = await postJson('/api/admin/login/resend-2fa', { twoFactorToken: challenge.token });
      setNotice(data.message);
    } catch (requestError) { setError(requestError.message); } finally { setBusy(false); }
  };

  return (
    <div className="admin-login-page">
      {!challenge ? (
        <form className="admin-login-card" onSubmit={submit}>
          <div className="login-mark"><LockKeyhole /></div><span className="eyebrow">Secure administration</span>
          <h1>DLabMate Admin</h1><p>Review platform activity, organizations, and verification documents.</p>
          {error ? <div className="form-error" role="alert">{error}</div> : null}
          <label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
          <label>Passcode<input type="password" value={passcode} onChange={(event) => setPasscode(event.target.value)} required /></label>
          <button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
      ) : (
        <form className="admin-login-card" onSubmit={verify}>
          <div className="login-mark"><LockKeyhole /></div><span className="eyebrow">Two-factor authentication</span>
          <h1>Enter your code</h1>
          {notice ? <p role="status">{notice}</p> : null}
          {error ? <div className="form-error" role="alert">{error}</div> : null}
          <label>6-digit code<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} required /></label>
          <button type="submit" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Verify and sign in'}</button>
          <button type="button" className="secondary" disabled={busy} onClick={resend} style={{ marginTop: 8 }}>Send a new code</button>
          <button type="button" className="secondary" disabled={busy} onClick={() => { setChallenge(null); setCode(''); setError(''); setNotice(''); }} style={{ marginTop: 8 }}>Back</button>
        </form>
      )}
    </div>
  );
};
export default LoginPage;
