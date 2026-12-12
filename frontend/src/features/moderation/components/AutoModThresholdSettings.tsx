import React, { useState } from 'react';
import {
  AutoModSettingItem,
  ReportReasonCode,
} from '../../../types/moderation.types';
import styles from '../ModerationAdmin.module.css';

interface AutoModThresholdSettingsProps {
  settings: AutoModSettingItem[];
  canEdit: boolean;
  onUpdate: (
    reasonCode: ReportReasonCode,
    thresholdCount: number,
    isEnabled: boolean,
    reason?: string
  ) => Promise<void>;
}

const REASON_TITLES: Record<string, string> = {
  LEAKED_EXAM: 'Đề thi cấm tiết lộ / Bảo mật đề thi',
  SCAM_HOUSING: 'Lịch sử đã ngừng: SCAM_HOUSING',
  HARASSMENT_TOXIC: 'Công kích cá nhân / Ngôn từ độc hại',
  COPYRIGHT_WRONG_DOC: 'Tài liệu sai kiến thức / Bản quyền',
  SPAM: 'Spam tin rác / Quảng cáo dịch vụ',
};

export const AutoModThresholdSettings: React.FC<AutoModThresholdSettingsProps> = ({
  settings,
  canEdit,
  onUpdate,
}) => {
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [tempThreshold, setTempThreshold] = useState<number>(3);
  const [tempEnabled, setTempEnabled] = useState<boolean>(true);
  const [tempReason, setTempReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const startEdit = (s: AutoModSettingItem) => {
    setError('');
    setEditingCode(s.reason_code);
    setTempThreshold(s.threshold_count);
    setTempEnabled(s.is_enabled);
    setTempReason('');
  };

  const handleSave = async (reasonCode: ReportReasonCode) => {
    if (saving) return;
    if (!Number.isInteger(tempThreshold) || tempThreshold < 1 || tempThreshold > 50) {
      setError('Ngưỡng tự động tạm ẩn phải là số nguyên từ 1 đến 50.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onUpdate(reasonCode, tempThreshold, tempEnabled, tempReason.trim() || undefined);
      setEditingCode(null);
      setTempReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cập nhật cấu hình thất bại.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.panel}>
      <div>
        <h3 style={{ margin: 0, fontSize: 16, color: 'var(--text-primary)' }}>
          ⚙️ Cấu hình ngưỡng tự động tạm ẩn (Auto-Moderation)
        </h3>
        <p className={styles.subtitle}>
          Hệ thống chỉ đếm số <strong>sinh viên xác minh độc lập</strong> báo cáo cùng lý do. Khi đạt ngưỡng, nội dung chỉ bị <strong>tạm ẩn chờ duyệt (AUTO_HIDE)</strong> — tuyệt đối không tự động xóa vĩnh viễn, không trừ Karma và không đình chỉ tài khoản.
        </p>
      </div>

      {!canEdit && (
        <div className={styles.infoBox}>
          Chế độ chỉ đọc: chỉ <strong>Quản trị viên (ADMIN)</strong> mới có quyền chỉnh sửa cấu hình kiểm duyệt tự động.
        </div>
      )}

      {error && (
        <div role="alert" className={styles.alert}>
          <span>{error}</span>
        </div>
      )}

      <div className={styles.list}>
        {settings
          .filter((s) => s.reason_code !== 'SCAM_HOUSING' && !s.is_retired)
          .map((s) => {
            const isEditing = editingCode === s.reason_code && canEdit;
            return (
              <div key={s.reason_code} className={styles.card}>
                <div className={styles.cardHeader}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>
                      {REASON_TITLES[s.reason_code] || s.reason_code}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                      Mã lý do: <code>{s.reason_code}</code> • Hành động duy nhất:{' '}
                      <strong>{s.action_to_take}</strong>
                    </div>
                  </div>

                  {!isEditing && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <span className={`${styles.badge} ${s.is_enabled ? styles.badgeSuccess : styles.badgeMuted}`}>
                        {s.is_enabled ? `Ngưỡng: ${s.threshold_count} SV độc lập` : 'Đang tắt'}
                      </span>
                      {canEdit && (
                        <button type="button" onClick={() => startEdit(s)} className={styles.btn}>
                          Chỉnh sửa
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {isEditing && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div className={styles.formGrid}>
                      <label className={styles.filterField}>
                        Ngưỡng sinh viên độc lập (1–50)
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={tempThreshold}
                          onChange={(e) => setTempThreshold(Number(e.target.value))}
                          className={styles.input}
                        />
                      </label>
                      <label className={styles.filterField}>
                        Ghi chú cho nhật ký quản trị (tùy chọn)
                        <input
                          type="text"
                          maxLength={500}
                          placeholder="VD: Điều chỉnh ngưỡng kỳ thi cuối kỳ"
                          value={tempReason}
                          onChange={(e) => setTempReason(e.target.value)}
                          className={styles.input}
                        />
                      </label>
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                      <input
                        type="checkbox"
                        checked={tempEnabled}
                        onChange={(e) => setTempEnabled(e.target.checked)}
                      />
                      Bật tự động tạm ẩn cho lý do này
                    </label>
                    <div className={styles.actionsRow}>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setEditingCode(null)}
                        className={styles.btn}
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleSave(s.reason_code)}
                        className={`${styles.btn} ${styles.btnPrimary}`}
                      >
                        {saving ? 'Đang lưu...' : 'Lưu cấu hình'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
      </div>
    </div>
  );
};
