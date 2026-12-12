import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { APP_ROUTES } from '../../../config/routes.config';
import { identityService } from '../../../services/identity.service';
import { isHustEmail, isValidEmail } from '../email-policy';
import { useAuthDemoMode } from '../useAuthDemoMode';

export const RegisterEduPage: React.FC = () => {
  const navigate = useNavigate();
  const { demoMode, demoOtpCode } = useAuthDemoMode();
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (demoMode) {
      if (!isValidEmail(email)) { setError('Vui lòng nhập địa chỉ email hợp lệ.'); return; }
    } else if (!isHustEmail(email)) {
      setError('Vui lòng dùng email @hust.edu.vn hoặc @sis.hust.edu.vn.');
      return;
    }
    if (fullName.trim().length < 2) { setError('Vui lòng nhập họ và tên.'); return; }
    if (password !== passwordConfirmation) { setError('Mật khẩu xác nhận không khớp.'); return; }
    setBusy(true); setError('');
    try {
      const result = await identityService.registerEdu({ email, fullName, password, passwordConfirmation });
      navigate(APP_ROUTES.VERIFY_OTP, { state: { email: result.email, message: result.message, sentAt: Date.now(), demoMode } });
    } catch (e) { setError(e instanceof Error ? e.message : 'Không thể đăng ký.'); }
    finally { setBusy(false); }
  };

  return <main className="campus-auth" style={{ display: 'grid', placeItems: 'center', padding: 24 }}>
    <section className="campus-auth-card">
      <p className="campus-eyebrow">CAMPUS SOCIAL</p>
      <h1>Đăng ký tài khoản Campus Social</h1>
      {demoMode ? (
        <div className="campus-demo-notice" role="status">
          <strong>Chế độ demo cục bộ đang bật:</strong> Chấp nhận mọi địa chỉ email hợp lệ để tạo tài khoản thật trên Supabase. Tài khoản demo mới dùng mã OTP cố định <strong>{demoOtpCode || '123456'}</strong> (không gửi email ra ngoài).
        </div>
      ) : (
        <p>Dùng email HUST để xác minh quyền kiểm soát hộp thư. Bạn có thể bổ sung thông tin học thuật sau.</p>
      )}
      {error && <p className="campus-error" role="alert">{error}</p>}
      <form onSubmit={submit} aria-busy={busy}>
        <label htmlFor="register-name">Họ và tên</label>
        <input id="register-name" autoComplete="name" required minLength={2} maxLength={120} value={fullName} onChange={e => setFullName(e.target.value)} />
        <label htmlFor="register-email">{demoMode ? 'Email đăng ký' : 'Email sinh viên HUST'}</label>
        <input id="register-email" type="email" autoComplete="email" required maxLength={255} value={email} onChange={e => setEmail(e.target.value)} />
        <label htmlFor="register-password">Mật khẩu (10–100 ký tự)</label>
        <input id="register-password" type="password" autoComplete="new-password" required minLength={10} maxLength={100} value={password} onChange={e => setPassword(e.target.value)} />
        <label htmlFor="register-confirm">Xác nhận mật khẩu</label>
        <input id="register-confirm" type="password" autoComplete="new-password" required minLength={10} maxLength={100} value={passwordConfirmation} onChange={e => setPasswordConfirmation(e.target.value)} />
        <button type="submit" disabled={busy}>
          {busy ? 'Đang gửi yêu cầu…' : demoMode ? `Tạo tài khoản & dùng OTP demo (${demoOtpCode || '123456'})` : 'Nhận mã OTP qua email trường'}
        </button>
      </form>
      <p>Đã có tài khoản? <Link to={APP_ROUTES.LOGIN}>Đăng nhập ngay</Link></p>
    </section>
  </main>;
};
