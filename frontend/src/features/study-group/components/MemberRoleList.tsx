import React from 'react';
import { StartDirectMessageButton } from '../../communication/components/StartDirectMessageButton';
import {
  GroupApplicationItem,
  GroupMemberItem,
} from '../../../types/study-group.types';

interface MemberRoleListProps {
  members: GroupMemberItem[];
  applications: GroupApplicationItem[];
  isLead: boolean;
  onReviewApplication: (
    applicationId: string,
    status: 'APPROVED' | 'REJECTED'
  ) => Promise<void>;
}

export const MemberRoleList: React.FC<MemberRoleListProps> = ({
  members,
  applications,
  isLead,
  onReviewApplication,
}) => {
  const pendingApps = applications.filter((a) => a.status === 'PENDING');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div
        style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-color)',
          borderRadius: 20,
          padding: 18,
        }}
      >
        <h4 style={{ margin: '0 0 12px', fontSize: 15, color: 'var(--text-primary)' }}>
          👥 Thành viên Nhóm Đồ án ({members.length})
        </h4>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {members.map((m) => (
            <div
              key={m.user_id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '10px 12px',
                borderRadius: 20,
                background: 'rgba(15, 23, 42, 0.55)',
                border: '1px solid var(--border-color)',
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--color-charcoal-ink)' }}>
                  {m.user?.full_name || 'Sinh viên'}
                  {m.member_role === 'LEAD' && (
                    <span
                      style={{
                        marginLeft: 8,
                        fontSize: 11,
                        padding: '2px 7px',
                        borderRadius: 20,
                        background: 'var(--color-sand-wash)',
                        color: 'var(--color-charcoal-ink)',
                      }}
                    >
                      👑 LEAD
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Vị trí: <strong>{m.assigned_role}</strong>
                  {m.user?.academic_profile?.student_id &&
                    ` • MSSV: ${m.user.academic_profile.student_id}`}
                </div>
              </div>
              <StartDirectMessageButton targetUserId={m.user_id} />
              {m.user?.karma_points !== undefined && (
                <span style={{ fontSize: 12, color: 'var(--color-charcoal-ink)', fontWeight: 600 }}>
                  {m.user.karma_points} Karma
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      {isLead && (
        <div
          style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: 20,
            padding: 18,
          }}
        >
          <h4 style={{ margin: '0 0 12px', fontSize: 15, color: 'var(--text-primary)' }}>
            📥 Đơn Ứng tuyển đang chờ duyệt ({pendingApps.length})
          </h4>
          {pendingApps.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              Hiện không có đơn ứng tuyển nào đang chờ duyệt.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {pendingApps.map((app) => (
                <div
                  key={app.id}
                  style={{
                    padding: 12,
                    borderRadius: 20,
                    background: 'rgba(15, 23, 42, 0.6)',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <strong style={{ color: 'var(--color-charcoal-ink)', fontSize: 14 }}>
                      {app.applicant?.full_name || 'Ứng viên'}
                    </strong>
                    <span
                      style={{
                        fontSize: 11,
                        padding: '2px 8px',
                        borderRadius: 20,
                        background: 'var(--color-fog-mist)',
                        color: 'var(--color-charcoal-ink)',
                      }}
                    >
                      Ứng tuyển: {app.slot?.role_name}
                    </span>
                  </div>
                  <p
                    style={{
                      margin: '8px 0',
                      fontSize: 13,
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {app.cover_letter}
                  </p>
                  {app.portfolio_url && (
                    <a
                      href={app.portfolio_url}
                      target="_blank"
                      rel="noreferrer"
                      style={{ fontSize: 12, color: 'var(--color-charcoal-ink)', display: 'inline-block', marginBottom: 8 }}
                    >
                      🔗 Xem Portfolio / GitHub
                    </a>
                  )}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      onClick={() => onReviewApplication(app.id, 'APPROVED')}
                      style={{
                        padding: '6px 12px',
                        borderRadius: 20,
                        background: 'var(--color-highlight-yellow)',
                        border: '1px solid var(--color-highlight-yellow)',
                        color: 'var(--color-charcoal-ink)',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      ✓ Duyệt vào nhóm & Thêm vào Group Chat
                    </button>
                    <button
                      type="button"
                      onClick={() => onReviewApplication(app.id, 'REJECTED')}
                      style={{
                        padding: '6px 12px',
                        borderRadius: 20,
                        background: 'var(--color-fog-mist)',
                        border: '1px solid var(--color-fog-mist)',
                        color: 'var(--color-charcoal-ink)',
                        fontSize: 12,
                        cursor: 'pointer',
                      }}
                    >
                      ✕ Từ chối
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
