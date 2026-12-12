import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { APP_ROUTES } from '../../../config/routes.config';
import { identityService } from '../../../services/identity.service';
import { isHustEmail, isValidEmail } from '../email-policy';
import { useAuthDemoMode } from '../useAuthDemoMode';

export const OtpVerificationPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state || {}) as { email?: string; message?: string; sentAt?: number; demoMode?: boolean };
  const { demoMode, demoOtpCode } = useAuthDemoMode(Boolean(state.demoMode));
  const [email, setEmail] = useState(state.email || '');
  const [otpCode, setOtpCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'verify' | 'resend' | null>(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState(state.message || '');
  const [cooldown, setCooldown] = useState(Math.max(0, Math.ceil(((state.sentAt ?? 0) + 60_000 - Date.now()) / 1000)));

  useEffect(() => {
    if (!cooldown) return;
    const timer = window.setTimeout(() => setCooldown(value => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  async function submit(operation: 'verify' | 'resend') {
    if (busy || (operation === 'resend' && cooldown)) return;
    if (demoMode) {
      if (!isValidEmail(email)) { setError('Vui lòng nhập địa chỉ email hợp lệ.'); return; }
    } else if (!isHustEmail(email)) {
      setError('Vui lòng dùng email @hust.edu.vn hoặc @sis.hust.edu.vn.');
      return;
    }
    setBusy(operation); setError(''); setInfo('');
    try {
      if (operation === 'resend') {
        const response = await identityService.resendOtp(email);
        setInfo(response.message); setCooldown(60); setOtpCode('');
      } else {
        await identityService.verifyOtp(email, otpCode, password);
        navigate(APP_ROUTES.ACADEMIC_PROFILE, { replace: true });
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Không thể xử lý yêu cầu.'); }
    finally { setBusy(null); }
  }

  return <main className="campus-auth" style={{ display: 'grid', placeItems: 'center', padding: 24 }}>
    <section className="campus-auth-card">
      <h1>Xác thực OTP Email sinh viên</h1>
      {demoMode ? (
        <div className="campus-demo-notice" role="status">
          <strong>Chế độ demo cục bộ đang bật:</strong> Nhập mã OTP cố định <strong>{demoOtpCode || '123456'}</strong> cùng mật khẩu tài khoản vừa đăng ký (chỉ áp dụng cho tài khoản demo mới tạo, không áp dụng cho tài khoản thật sẵn có).
        </div>
      ) : (
        <p>Nhập mã 6 chữ số gửi đến hộp thư và mật khẩu tài khoản. Mã có hiệu lực 5 phút, tối đa 5 lần thử.</p>
      )}
      {info && <p role="status">{info}</p>}
      {error && <p className="campus-error" role="alert">{error}</p>}
      <form aria-busy={Boolean(busy)} onSubmit={e => { e.preventDefault(); void submit('verify'); }}>
        <label htmlFor="verify-email">{demoMode ? 'Email tài khoản' : 'Email sinh viên HUST'}</label>
        <input id="verify-email" type="email" autoComplete="email" required maxLength={255} value={email} onChange={e => setEmail(e.target.value)} />
        <label htmlFor="verify-otp">Mã OTP (6 chữ số)</label>
        <input id="verify-otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={otpCode} onChange={e => setOtpCode(e.target.value)} />
        <label htmlFor="verify-password">Mật khẩu tài khoản</label>
        <input id="verify-password" type="password" autoComplete="current-password" required maxLength={100} value={password} onChange={e => setPassword(e.target.value)} />
        <button type="submit" disabled={Boolean(busy)}>{busy === 'verify' ? 'Đang xác minh…' : 'Xác nhận OTP'}</button>
        <button type="button" disabled={Boolean(busy) || !email || cooldown > 0} onClick={() => void submit('resend')}>
          {busy === 'resend' ? 'Đang gửi…' : cooldown ? `Gửi lại sau ${cooldown} giây` : 'Gửi lại mã OTP'}
        </button>
      </form>
      <p><Link to={APP_ROUTES.LOGIN}>Về đăng nhập</Link> · <Link to={APP_ROUTES.FORGOT_PASSWORD}>Quên mật khẩu?</Link></p>
    </section>
  </main>;
};
