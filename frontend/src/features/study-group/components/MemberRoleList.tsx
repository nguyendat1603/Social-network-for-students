import React, { useState } from 'react';
import { isGroupExternalLink } from '../external-link';
import { StartDirectMessageButton } from '../../communication/components/StartDirectMessageButton';
import {
  GroupApplicationItem,
  GroupMemberItem,
} from '../../../types/study-group.types';

interface MemberRoleListProps {
  members: GroupMemberItem[];
  applications: GroupApplicationItem[];
  currentUserId?: string;
  isLead: boolean;
  onReviewApplication: (
    applicationId: string,
    status: 'APPROVED' | 'REJECTED'
  ) => Promise<void>;
  onRemoveMember?: (memberUserId: string) => Promise<void>;
  onTransferLead?: (targetUserId: string) => Promise<void>;
  onLeaveGroup?: () => Promise<void>;
}

export const MemberRoleList: React.FC<MemberRoleListProps> = ({
  members,
  applications,
  currentUserId,
  isLead,
  onReviewApplication,
  onRemoveMember,
  onTransferLead,
  onLeaveGroup,
}) => {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const pendingApps = applications.filter((a) => a.status === 'PENDING');

  const runAction = async (key: string, fn: () => Promise<void>, fallback: string) => {
    if (busyKey) return;
    setBusyKey(key);
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : fallback);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {actionError && (
        <div
          role="alert"
          style={{
            padding: '10px 14px',
            borderRadius: 12,
            background: 'var(--color-fog-mist)',
            color: '#b91c1c',
            fontSize: 13,
          }}
        >
          {actionError}
        </div>
      )}

      <div
        style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-color)',
          borderRadius: 16,
          padding: 18,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: 12,
          }}
        >
          <h4 style={{ margin: 0, fontSize: 15, color: 'var(--text-primary)' }}>
            👥 Thành viên Nhóm Đồ án ({members.length})
          </h4>
          {onLeaveGroup && !isLead && (
            <button
              type="button"
              disabled={Boolean(busyKey)}
              onClick={() => {
                if (
                  window.confirm(
                    'Bạn chắc chắn muốn rời nhóm này? Quyền truy cập Workspace, tài liệu nhóm và phòng chat nhóm sẽ bị thu hồi.'
                  )
                ) {
                  void runAction('leave', onLeaveGroup, 'Không thể rời nhóm đồ án.');
                }
              }}
              style={{
                padding: '6px 12px',
                borderRadius: 16,
                background: 'transparent',
                border: '1px solid var(--border-color)',
                color: '#b91c1c',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {busyKey === 'leave' ? 'Đang rời nhóm...' : 'Rời nhóm'}
            </button>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {members.map((m) => {
            const isSelf = currentUserId && m.user_id === currentUserId;
            return (
              <div
                key={m.user_id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                  padding: '12px 14px',
                  borderRadius: 14,
                  background: 'var(--bg-card)',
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
                          borderRadius: 12,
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
                    {m.user?.academic_profile?.cohort &&
                      ` • Khóa ${m.user.academic_profile.cohort}`}
                    {m.user?.academic_profile?.major &&
                      ` • ${m.user.academic_profile.major}`}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <StartDirectMessageButton targetUserId={m.user_id} />
                  {m.user?.karma_points !== undefined && (
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>
                      {m.user.karma_points} Karma
                    </span>
                  )}

                  {isLead && !isSelf && m.member_role !== 'LEAD' && (
                    <>
                      {onTransferLead && (
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Chuyển quyền Nhóm trưởng (LEAD) cho ${m.user?.full_name || 'thành viên này'}? Bạn sẽ trở thành thành viên thường.`
                              )
                            ) {
                              void runAction(
                                `transfer-${m.user_id}`,
                                () => onTransferLead(m.user_id),
                                'Không thể chuyển quyền Nhóm trưởng.'
                              );
                            }
                          }}
                          style={{
                            padding: '5px 10px',
                            borderRadius: 14,
                            background: 'var(--color-highlight-yellow)',
                            border: '1px solid var(--border-color)',
                            color: 'var(--color-charcoal-ink)',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          Chuyển LEAD
                        </button>
                      )}
                      {onRemoveMember && (
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Đưa ${m.user?.full_name || 'thành viên này'} ra khỏi nhóm? Thành viên sẽ mất quyền vào Workspace, tài liệu nội bộ và phòng chat nhóm.`
                              )
                            ) {
                              void runAction(
                                `remove-${m.user_id}`,
                                () => onRemoveMember(m.user_id),
                                'Không thể loại thành viên khỏi nhóm.'
                              );
                            }
                          }}
                          style={{
                            padding: '5px 10px',
                            borderRadius: 14,
                            background: 'transparent',
                            border: '1px solid var(--border-color)',
                            color: '#b91c1c',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          Loại khỏi nhóm
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {isLead && (
        <div
          style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: 16,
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
                    padding: 14,
                    borderRadius: 14,
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <strong style={{ color: 'var(--color-charcoal-ink)', fontSize: 14 }}>
                      {app.applicant?.full_name || 'Ứng viên'}
                    </strong>
                    <span
                      style={{
                        fontSize: 11,
                        padding: '2px 8px',
                        borderRadius: 12,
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
                  {app.portfolio_url && isGroupExternalLink(app.portfolio_url) && (
                    <a
                      href={app.portfolio_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        fontSize: 12,
                        color: 'var(--color-charcoal-ink)',
                        display: 'inline-block',
                        marginBottom: 8,
                      }}
                    >
                      🔗 Xem Portfolio / GitHub ↗
                    </a>
                  )}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() =>
                        runAction(
                          `approve-${app.id}`,
                          () => onReviewApplication(app.id, 'APPROVED'),
                          'Không thể duyệt đơn ứng tuyển.'
                        )
                      }
                      style={{
                        padding: '6px 12px',
                        borderRadius: 16,
                        background: 'var(--color-highlight-yellow)',
                        border: '1px solid var(--color-highlight-yellow)',
                        color: 'var(--color-charcoal-ink)',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      ✓ Duyệt vào nhóm &amp; Thêm vào Group Chat
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() =>
                        runAction(
                          `reject-${app.id}`,
                          () => onReviewApplication(app.id, 'REJECTED'),
                          'Không thể từ chối đơn ứng tuyển.'
                        )
                      }
                      style={{
                        padding: '6px 12px',
                        borderRadius: 16,
                        background: 'var(--color-fog-mist)',
                        border: '1px solid var(--border-color)',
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
