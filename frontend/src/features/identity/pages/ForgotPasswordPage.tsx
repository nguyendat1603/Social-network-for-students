import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { identityService } from '../../../services/identity.service';
import { useAuthDemoMode } from '../useAuthDemoMode';

export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const { demoMode, demoOtpCode } = useAuthDemoMode();
  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [requested, setRequested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const request = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const response = await identityService.forgotPassword(email.trim());
      setRequested(true);
      setMessage(response.message);
    } catch (e) { setError(e instanceof Error ? e.message : 'Không thể gửi yêu cầu.'); }
    finally { setBusy(false); }
  };

  const reset = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (password.length < 10 || password.length > 100) { setError('Mật khẩu phải có từ 10 đến 100 ký tự.'); return; }
    if (password !== passwordConfirmation) { setError('Mật khẩu xác nhận không khớp.'); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      const response = await identityService.resetPassword(email.trim(), otpCode, password, passwordConfirmation);
      setMessage(response.message);
      navigate('/login', { state: { recoveryMessage: response.message } });
    } catch (e) { setError(e instanceof Error ? e.message : 'Không thể đặt lại mật khẩu.'); }
    finally { setBusy(false); }
  };

  return <main className="campus-auth campus-login"><section className="campus-auth-card">
    <p className="campus-eyebrow">KHÔI PHỤC TÀI KHOẢN</p><h1>Đặt lại mật khẩu</h1>
    {demoMode ? (
      <div className="campus-demo-notice" role="status">
        <strong>Chế độ demo cục bộ đang bật:</strong> Chỉ các tài khoản tạo trong chế độ demo mới có thể khôi phục bằng mã OTP cố định <strong>{demoOtpCode || '123456'}</strong>. Tài khoản thật sẵn có không thể đặt lại bằng OTP demo.
      </div>
    ) : (
      <p>Mã xác minh sẽ được gửi nếu địa chỉ có thể nhận yêu cầu.</p>
    )}
    {message && <p role="status">{message}</p>}{error && <p role="alert" className="campus-error">{error}</p>}
    <form onSubmit={request}>
      <label htmlFor="recovery-email">{demoMode ? 'Email tài khoản' : 'Email trường'}</label>
      <input id="recovery-email" type="email" required maxLength={255} autoComplete="email" value={email}
        onChange={e => { setEmail(e.target.value); setRequested(false); setOtpCode(''); setMessage(''); }} />
      <button disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi mã khôi phục'}</button>
    </form>
    {requested && <form onSubmit={reset} aria-busy={busy}>
      <label htmlFor="recovery-code">Mã OTP</label><input id="recovery-code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={otpCode} onChange={e => setOtpCode(e.target.value)} />
      <label htmlFor="recovery-password">Mật khẩu mới (10–100 ký tự)</label><input id="recovery-password" type="password" required minLength={10} maxLength={100} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
      <label htmlFor="recovery-confirm">Xác nhận mật khẩu mới</label><input id="recovery-confirm" type="password" required minLength={10} maxLength={100} autoComplete="new-password" value={passwordConfirmation} onChange={e => setPasswordConfirmation(e.target.value)} />
      <button disabled={busy}>{busy ? 'Đang cập nhật…' : 'Đặt lại mật khẩu'}</button>
    </form>}
    <Link to="/login">← Về đăng nhập</Link>
  </section></main>;
};
