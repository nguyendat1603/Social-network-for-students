import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MainLayout } from '../../../components/layout/MainLayout';
import { APP_ROUTES } from '../../../config/routes.config';
import { useAuth } from '../../../hooks/useAuth';
import { studyGroupService } from '../../../services/study-group.service';
import {
  GroupWorkspaceData,
  TargetGradeGoal,
} from '../../../types/study-group.types';
import { MemberRoleList } from '../components/MemberRoleList';
import { MiniKanbanBoard } from '../components/MiniKanbanBoard';
import { GroupSharedDocuments } from '../components/GroupSharedDocuments';

export const GroupWorkspacePage: React.FC = () => {
  const { groupId } = useParams<{ groupId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [workspace, setWorkspace] = useState<GroupWorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'KANBAN' | 'MEMBERS' | 'DOCUMENTS'>(
    'KANBAN'
  );

  // LEAD group settings editor (M4.2)
  const [editingGroup, setEditingGroup] = useState(false);
  const [editName, setEditName] = useState('');
  const [editTopic, setEditTopic] = useState('');
  const [editGrade, setEditGrade] = useState<TargetGradeGoal>('A');
  const [editMaxMembers, setEditMaxMembers] = useState(4);
  const [savingGroup, setSavingGroup] = useState(false);
  const request = useRef(0);
  const current = useRef(groupId);
  current.current = groupId;

  const loadWorkspace = useCallback(async () => {
    if (!groupId || current.current !== groupId) return;
    const version = ++request.current;
    setLoading(true);
    setError(null);
    try {
      const data = await studyGroupService.getWorkspace(groupId);
      if (version === request.current && current.current === groupId) setWorkspace(data);
    } catch (err) {
      if (version !== request.current || current.current !== groupId) return;
      setWorkspace(null);
      setError(
        err instanceof Error
          ? err.message
          : 'Bạn không có quyền truy cập không gian làm việc này'
      );
    } finally {
      if (version === request.current && current.current === groupId) setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    setEditingGroup(false);
    setActionError(null);
    setActiveTab('KANBAN');
    void loadWorkspace();
    return () => { request.current++; };
  }, [loadWorkspace]);

  const isLead = workspace?.myMembership.member_role === 'LEAD';

  const handleOpenEditGroup = () => {
    if (!workspace) return;
    setEditName(workspace.group.group_name);
    setEditTopic(workspace.group.project_topic || '');
    setEditGrade(workspace.group.target_grade);
    setEditMaxMembers(workspace.group.max_members);
    setActionError(null);
    setEditingGroup(true);
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    setSavingGroup(true);
    setActionError(null);
    try {
      await studyGroupService.updateStudyGroup(workspace.group.id, {
        groupName: editName.trim(),
        projectTopic: editTopic.trim() || null,
        targetGrade: editGrade,
        maxMembers: Number(editMaxMembers),
      });
      setEditingGroup(false);
      await loadWorkspace();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Không thể cập nhật thông tin nhóm.'
      );
    } finally {
      setSavingGroup(false);
    }
  };

  const handleToggleRecruiting = async () => {
    if (!workspace) return;
    setActionError(null);
    try {
      await studyGroupService.updateStudyGroup(workspace.group.id, {
        isRecruiting: !workspace.group.is_recruiting,
      });
      await loadWorkspace();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Không thể đổi trạng thái tuyển thành viên.'
      );
    }
  };

  return (
    <MainLayout courseCode={workspace?.group.course?.code}>
      {loading || (workspace && workspace.group.id !== groupId) ? (
        <div style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)' }}>
          Đang tải Không gian Nhóm Đồ án...
        </div>
      ) : error || !workspace ? (
        <div
          role="alert"
          style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--color-fog-mist)',
            borderRadius: 20,
            padding: 32,
            textAlign: 'center',
          }}
        >
          <h3 style={{ color: 'var(--color-charcoal-ink)', marginTop: 0 }}>
            🔒 Không thể truy cập Workspace
          </h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>{error}</p>
          <Link
            to={APP_ROUTES.STUDY_GROUPS}
            style={{
              display: 'inline-block',
              marginTop: 12,
              padding: '9px 16px',
              borderRadius: 20,
              background: 'var(--brand-primary)',
              color: '#fff',
              fontWeight: 600,
              fontSize: 13,
            }}
          >
            ← Quay lại danh sách Nhóm Đồ án
          </Link>
        </div>
      ) : (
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

          {/* Workspace Header */}
          <div
            style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: 16,
              padding: 20,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
                <Link
                  to={APP_ROUTES.STUDY_GROUPS}
                  style={{ fontSize: 12, color: 'var(--color-charcoal-ink)' }}
                >
                  ← Danh sách nhóm
                </Link>
                {workspace.group.course && (
                  <span
                    style={{
                      fontSize: 12,
                      padding: '2px 8px',
                      borderRadius: 14,
                      background: 'var(--color-fog-mist)',
                      color: 'var(--color-charcoal-ink)',
                      fontWeight: 700,
                    }}
                  >
                    #{workspace.group.course.code}
                  </span>
                )}
                <span
                  style={{
                    fontSize: 12,
                    padding: '2px 8px',
                    borderRadius: 14,
                    background: 'var(--color-highlight-yellow)',
                    color: 'var(--color-charcoal-ink)',
                    fontWeight: 700,
                  }}
                >
                  Mục tiêu: {workspace.group.target_grade}
                </span>
                <span
                  style={{
                    fontSize: 11,
                    padding: '2px 8px',
                    borderRadius: 14,
                    background: 'var(--color-fog-mist)',
                    color: workspace.group.is_recruiting ? '#347052' : 'var(--text-muted)',
                    fontWeight: 600,
                  }}
                >
                  {workspace.group.is_recruiting ? '🟢 Đang tuyển' : '🔒 Đã đóng tuyển'}
                </span>
              </div>
              <h1 style={{ margin: 0, fontSize: 21, color: 'var(--text-primary)' }}>
                🛠️ {workspace.group.group_name}
              </h1>
              {workspace.group.project_topic && (
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
                  Đề tài: {workspace.group.project_topic}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {isLead && (
                <>
                  <button
                    type="button"
                    onClick={handleToggleRecruiting}
                    style={{
                      padding: '8px 14px',
                      borderRadius: 16,
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-color)',
                      color: 'var(--color-charcoal-ink)',
                      fontWeight: 600,
                      fontSize: 12,
                      cursor: 'pointer',
                    }}
                  >
                    {workspace.group.is_recruiting ? 'Đóng tin tuyển' : 'Mở lại tin tuyển'}
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenEditGroup}
                    style={{
                      padding: '8px 14px',
                      borderRadius: 16,
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-color)',
                      color: 'var(--color-charcoal-ink)',
                      fontWeight: 600,
                      fontSize: 12,
                      cursor: 'pointer',
                    }}
                  >
                    ✏️ Quản lý nhóm
                  </button>
                </>
              )}
              {workspace.conversationId && (
                <Link
                  to={`${APP_ROUTES.MESSENGER}?convId=${workspace.conversationId}`}
                  style={{
                    padding: '8px 14px',
                    borderRadius: 16,
                    background: 'var(--color-fog-mist)',
                    border: '1px solid var(--border-color)',
                    color: 'var(--color-charcoal-ink)',
                    fontWeight: 600,
                    fontSize: 13,
                  }}
                >
                  💬 Mở Phòng Chat Nhóm
                </Link>
              )}
            </div>
          </div>

          {/* Inline Group Settings Form for LEAD (M4.2) */}
          {isLead && editingGroup && (
            <form
              onSubmit={handleSaveGroup}
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--brand-primary)',
                borderRadius: 16,
                padding: 16,
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: 10,
                alignItems: 'end',
              }}
            >
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Tên nhóm</label>
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
              </div>
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Đề tài</label>
                <input
                  value={editTopic}
                  onChange={(e) => setEditTopic(e.target.value)}
                />
              </div>
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Mục tiêu điểm</label>
                <select
                  value={editGrade}
                  onChange={(e) => setEditGrade(e.target.value as TargetGradeGoal)}
                >
                  <option value="A+">A+</option>
                  <option value="A">A</option>
                  <option value="B+">B+</option>
                  <option value="PASS">PASS</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Số thành viên tối đa (gồm LEAD)
                </label>
                <input
                  type="number"
                  min={Math.max(2, workspace.members.length)}
                  max={15}
                  value={editMaxMembers}
                  onChange={(e) => setEditMaxMembers(Number(e.target.value))}
                />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="submit"
                  disabled={savingGroup}
                  style={{
                    padding: '9px 14px',
                    borderRadius: 14,
                    background: 'var(--brand-primary)',
                    color: '#fff',
                    border: 'none',
                    fontWeight: 600,
                    fontSize: 12,
                    cursor: 'pointer',
                  }}
                >
                  {savingGroup ? 'Đang lưu...' : 'Lưu'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingGroup(false)}
                  style={{
                    padding: '9px 14px',
                    borderRadius: 14,
                    background: 'var(--color-fog-mist)',
                    border: 'none',
                    fontSize: 12,
                    cursor: 'pointer',
                  }}
                >
                  Hủy
                </button>
              </div>
            </form>
          )}

          {/* Sub-navigation Tabs */}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {[
              { key: 'KANBAN', label: `📋 Mini-Kanban (${workspace.tasks.length})` },
              {
                key: 'MEMBERS',
                label: `👥 Thành viên & Duyệt đơn (${workspace.members.length}/${workspace.group.max_members})`,
              },
              {
                key: 'DOCUMENTS',
                label: `📂 Tài liệu Nhóm (${workspace.documents.length})`,
              },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() =>
                  setActiveTab(tab.key as 'KANBAN' | 'MEMBERS' | 'DOCUMENTS')
                }
                style={{
                  padding: '9px 16px',
                  borderRadius: 16,
                  border: '1px solid var(--border-color)',
                  background:
                    activeTab === tab.key
                      ? 'var(--brand-primary)'
                      : 'var(--bg-secondary)',
                  color: activeTab === tab.key ? '#fff' : 'var(--text-secondary)',
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: 'pointer',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'KANBAN' && (
            <MiniKanbanBoard
              tasks={workspace.tasks}
              members={workspace.members}
              onCreateTask={async (payload) => {
                await studyGroupService.createKanbanTask(workspace.group.id, payload);
                await loadWorkspace();
              }}
              onUpdateTask={async (taskId, payload) => {
                await studyGroupService.updateKanbanTask(
                  workspace.group.id,
                  taskId,
                  payload
                );
                await loadWorkspace();
              }}
              onStatusChange={async (taskId, nextStatus) => {
                await studyGroupService.updateKanbanTask(
                  workspace.group.id,
                  taskId,
                  { status: nextStatus }
                );
                await loadWorkspace();
              }}
              onDeleteTask={async (taskId) => {
                await studyGroupService.deleteKanbanTask(workspace.group.id, taskId);
                await loadWorkspace();
              }}
            />
          )}

          {activeTab === 'MEMBERS' && (
            <MemberRoleList
              members={workspace.members}
              applications={workspace.applications}
              currentUserId={user?.userId || workspace.myMembership.user_id}
              isLead={Boolean(isLead)}
              onReviewApplication={async (applicationId, status) => {
                await studyGroupService.reviewApplication(
                  workspace.group.id,
                  applicationId,
                  status
                );
                await loadWorkspace();
              }}
              onRemoveMember={async (memberUserId) => {
                await studyGroupService.removeMember(workspace.group.id, memberUserId);
                await loadWorkspace();
              }}
              onTransferLead={async (targetUserId) => {
                await studyGroupService.transferLead(workspace.group.id, targetUserId);
                await loadWorkspace();
              }}
              onLeaveGroup={async () => {
                await studyGroupService.leaveGroup(workspace.group.id);
                navigate(APP_ROUTES.STUDY_GROUPS);
              }}
            />
          )}

          {activeTab === 'DOCUMENTS' && (
            <GroupSharedDocuments
              documents={workspace.documents}
              currentUserId={user?.userId || workspace.myMembership.user_id}
              isLead={Boolean(isLead)}
              onUpload={async (payload) => {
                await studyGroupService.uploadGroupDocument(
                  workspace.group.id,
                  payload
                );
                await loadWorkspace();
              }}
              onDelete={async (docId) => {
                await studyGroupService.deleteGroupDocument(
                  workspace.group.id,
                  docId
                );
                await loadWorkspace();
              }}
            />
          )}
        </div>
      )}
    </MainLayout>
  );
};
