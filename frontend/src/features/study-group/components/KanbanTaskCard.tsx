import React, { useState } from 'react';
import {
  GroupMemberItem,
  KanbanTaskItem,
  KanbanTaskStatus,
} from '../../../types/study-group.types';

interface KanbanTaskCardProps {
  task: KanbanTaskItem;
  members: GroupMemberItem[];
  onStatusChange: (taskId: string, nextStatus: KanbanTaskStatus) => Promise<void>;
  onUpdateTask: (
    taskId: string,
    payload: {
      title?: string;
      description?: string;
      assigneeId?: string | null;
      dueDate?: string | null;
    }
  ) => Promise<void>;
  onDelete: (taskId: string) => Promise<void>;
}

const STATUS_FLOW: KanbanTaskStatus[] = ['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE'];

function toDateInputValue(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export const KanbanTaskCard: React.FC<KanbanTaskCardProps> = ({
  task,
  members,
  onStatusChange,
  onUpdateTask,
  onDelete,
}) => {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description || '');
  const [assigneeId, setAssigneeId] = useState(task.assignee_id || '');
  const [dueDate, setDueDate] = useState(toDateInputValue(task.due_date));
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const currentIndex = STATUS_FLOW.indexOf(task.status);
  const prevStatus = currentIndex > 0 ? STATUS_FLOW[currentIndex - 1] : null;
  const nextStatus =
    currentIndex < STATUS_FLOW.length - 1 ? STATUS_FLOW[currentIndex + 1] : null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setEditError(null);
    try {
      await onUpdateTask(task.id, {
        title: title.trim(),
        description: description.trim(),
        assigneeId: assigneeId || null,
        dueDate: dueDate ? new Date(`${dueDate}T23:59:59.000Z`).toISOString() : null,
      });
      setEditing(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Không thể cập nhật công việc.');
    } finally {
      setSaving(false);
    }
  };

  if (editing) {
    return (
      <form
        onSubmit={handleSave}
        style={{
          background: '#ffffff',
          border: '1px solid var(--brand-primary)',
          borderRadius: 16,
          padding: 12,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        {editError && (
          <div role="alert" style={{ fontSize: 11, color: '#b91c1c' }}>
            {editError}
          </div>
        )}
        <input
          aria-label="Tiêu đề công việc"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          style={{ fontSize: 12, padding: '6px 8px' }}
        />
        <textarea
          aria-label="Mô tả công việc"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Mô tả chi tiết..."
          style={{ fontSize: 12, padding: '6px 8px' }}
        />
        <select
          aria-label="Người phụ trách"
          value={assigneeId}
          onChange={(e) => setAssigneeId(e.target.value)}
          style={{ fontSize: 12, padding: '6px 8px' }}
        >
          <option value="">-- Chưa gán thành viên --</option>
          {members.map((m) => (
            <option key={m.user_id} value={m.user_id}>
              {m.user?.full_name || m.assigned_role}
            </option>
          ))}
        </select>
        <input
          aria-label="Hạn hoàn thành"
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          style={{ fontSize: 12, padding: '6px 8px' }}
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
          <button
            type="button"
            onClick={() => {
              setEditing(false);
              setEditError(null);
            }}
            style={{
              padding: '4px 10px',
              borderRadius: 12,
              background: 'var(--color-fog-mist)',
              border: 'none',
              fontSize: 11,
              cursor: 'pointer',
            }}
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            style={{
              padding: '4px 10px',
              borderRadius: 12,
              background: 'var(--brand-primary)',
              color: '#fff',
              border: 'none',
              fontSize: 11,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {saving ? 'Đang lưu...' : 'Lưu'}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div
      style={{
        background: '#ffffff',
        border: '1px solid var(--border-color)',
        borderRadius: 16,
        padding: 12,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--color-charcoal-ink)' }}>
          {task.title}
        </div>
        <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => {
              setTitle(task.title);
              setDescription(task.description || '');
              setAssigneeId(task.assignee_id || '');
              setDueDate(toDateInputValue(task.due_date));
              setEditing(true);
            }}
            title="Chỉnh sửa task"
            aria-label={`Chỉnh sửa công việc ${task.title}`}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-secondary)',
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            ✏️
          </button>
          <button
            type="button"
            onClick={() => onDelete(task.id)}
            title="Xóa task"
            aria-label={`Xóa công việc ${task.title}`}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            ✕
          </button>
        </div>
      </div>

      {task.description && (
        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          {task.description}
        </div>
      )}

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: 11,
          color: 'var(--text-muted)',
          flexWrap: 'wrap',
          gap: 6,
        }}
      >
        <span>👤 {task.assignee?.full_name || 'Chưa gán'}</span>
        {task.due_date && (
          <span>⏰ {new Date(task.due_date).toLocaleDateString('vi-VN')}</span>
        )}
      </div>

      {task.status === 'DONE' && task.completed_at && (
        <div style={{ fontSize: 11, color: '#347052' }}>
          ✓ Hoàn thành: {new Date(task.completed_at).toLocaleDateString('vi-VN')}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, marginTop: 4 }}>
        {prevStatus ? (
          <button
            type="button"
            onClick={() => onStatusChange(task.id, prevStatus)}
            style={{
              padding: '4px 8px',
              borderRadius: 14,
              background: 'var(--color-fog-mist)',
              border: 'none',
              color: 'var(--text-secondary)',
              fontSize: 11,
              cursor: 'pointer',
            }}
          >
            ← {prevStatus}
          </button>
        ) : (
          <span />
        )}

        {nextStatus && (
          <button
            type="button"
            onClick={() => onStatusChange(task.id, nextStatus)}
            style={{
              padding: '4px 8px',
              borderRadius: 14,
              background:
                nextStatus === 'DONE'
                  ? 'var(--color-highlight-yellow)'
                  : 'var(--color-fog-mist)',
              border: 'none',
              color: nextStatus === 'DONE' ? '#347052' : '#446878',
              fontSize: 11,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {nextStatus === 'DONE' ? '✓ Hoàn thành' : `${nextStatus} →`}
          </button>
        )}
      </div>
    </div>
  );
};
