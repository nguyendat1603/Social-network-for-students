import React, { useState } from 'react';
import { AcademicProfile } from '../../../types/identity.types';

interface AnonymousHandleManagerProps {
  profile: AcademicProfile;
  onUpdateHandle: (newHandle: string) => Promise<void>;
}

export const AnonymousHandleManager: React.FC<AnonymousHandleManagerProps> = ({
  profile,
  onUpdateHandle,
}) => {
  const [handle, setHandle] = useState(profile.anonymousHandle || '');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || !profile.isVerifiedStudent) return;
    setLoading(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await onUpdateHandle(handle.trim());
      setStatusMsg('Đã cập nhật Biệt danh Ẩn danh (Anonymous Handle) thành công!');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể đổi biệt danh ẩn danh.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--color-highlight-cyan)',
        borderRadius: 'var(--radius-lg)',
        padding: 24,
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h3 style={{ fontSize: 17, fontWeight: 700, color: 'var(--color-charcoal-ink)' }}>
            🎭 Định danh Ẩn danh (Anonymous Handle)
          </h3>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
            Hiển thị thay cho tên thật và MSSV khi bạn bật chế độ ẩn danh trong Hỏi đáp học tập hoặc Review Giảng viên/Học phần.
          </p>
        </div>
        <span
          style={{
            padding: '6px 12px',
            borderRadius: 999,
            background: 'var(--color-highlight-cyan)',
            color: 'var(--color-charcoal-ink)',
            fontSize: 13,
            fontWeight: 700,
          }}
        >
          @{profile.anonymousHandle}
        </span>
      </div>

      {statusMsg && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 9,
            background: 'var(--color-highlight-yellow)',
            color: 'var(--color-charcoal-ink)',
            fontSize: 13,
          }}
        >
          {statusMsg}
        </div>
      )}

      {errorMsg && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 9,
            background: 'var(--color-fog-mist)',
            color: 'var(--color-charcoal-ink)',
            fontSize: 13,
          }}
        >
          {errorMsg}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 12 }}>
        <input aria-label="Biệt danh ẩn danh"
          value={handle}
          onChange={(e) => setHandle(e.target.value)}
          disabled={!profile.isVerifiedStudent || loading}
          placeholder="VD: BachKhoaAnDanh_9999"
        />
        <button
          type="submit"
          disabled={loading || !profile.isVerifiedStudent}
          style={{
            background: 'var(--brand-primary)',
            color: '#fff',
            border: 'none',
            padding: '0 20px',
            borderRadius: 9,
            fontWeight: 600,
          }}
        >
          {loading ? 'Đang cập nhật...' : 'Đổi Biệt danh Ẩn danh'}
        </button>
      </div>
      <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Ảnh đại diện ẩn danh do hệ thống quản lý; không nhập ảnh riêng tại đây.</p>

      {!profile.isVerifiedStudent && <p role="note">Chỉ tài khoản đã xác minh sinh viên mới có thể đổi biệt danh.</p>}
      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
        Không dùng tên, mã số, email hoặc dấu hiệu nhận diện của bạn. Mỗi lần đổi cách nhau ít nhất 30 ngày.
        {profile.anonymousLastChangedAt && (
          <span>
            {' '}
            (Lần đổi gần nhất:{' '}
            {new Date(profile.anonymousLastChangedAt).toLocaleDateString('vi-VN')})
          </span>
        )}
      </div>
    </form>
  );
};
