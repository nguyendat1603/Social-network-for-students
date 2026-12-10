import React, { useState } from 'react';
import {
  GroupMemberItem,
  KanbanTaskItem,
  KanbanTaskStatus,
} from '../../../types/study-group.types';
import { KanbanTaskCard } from './KanbanTaskCard';

interface MiniKanbanBoardProps {
  tasks: KanbanTaskItem[];
  members: GroupMemberItem[];
  onCreateTask: (payload: {
    title: string;
    description?: string;
    assigneeId?: string | null;
    dueDate?: string | null;
    status?: KanbanTaskStatus;
  }) => Promise<void>;
  onUpdateTask: (
    taskId: string,
    payload: {
      title?: string;
      description?: string;
      status?: KanbanTaskStatus;
      assigneeId?: string | null;
      dueDate?: string | null;
    }
  ) => Promise<void>;
  onStatusChange: (taskId: string, nextStatus: KanbanTaskStatus) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
}

const COLUMNS: Array<{ key: KanbanTaskStatus; label: string; badgeColor: string }> = [
  { key: 'TODO', label: '📋 Cần làm (TODO)', badgeColor: '#64748b' },
  { key: 'IN_PROGRESS', label: '⚡ Đang thực hiện', badgeColor: '#446878' },
  { key: 'REVIEW', label: '🔍 Đang Review', badgeColor: '#8b6227' },
  { key: 'DONE', label: '✅ Hoàn thành', badgeColor: '#347052' },
];

export const MiniKanbanBoard: React.FC<MiniKanbanBoardProps> = ({
  tasks,
  members,
  onCreateTask,
  onUpdateTask,
  onStatusChange,
  onDeleteTask,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assigneeId, setAssigneeId] = useState<string>('');
  const [dueDate, setDueDate] = useState('');
  const [creating, setCreating] = useState(false);
  const [boardError, setBoardError] = useState<string | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    setBoardError(null);
    try {
      await onCreateTask({
        title: title.trim(),
        description: description.trim() || undefined,
        assigneeId: assigneeId || null,
        dueDate: dueDate ? new Date(`${dueDate}T23:59:59.000Z`).toISOString() : null,
        status: 'TODO',
      });
      setTitle('');
      setDescription('');
      setDueDate('');
    } catch (err) {
      setBoardError(err instanceof Error ? err.message : 'Không thể thêm công việc.');
    } finally {
      setCreating(false);
    }
  };

  const runAction = async (fn: () => Promise<void>, fallbackMsg: string) => {
    setBoardError(null);
    try {
      await fn();
    } catch (err) {
      setBoardError(err instanceof Error ? err.message : fallbackMsg);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {boardError && (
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
          {boardError}
        </div>
      )}

      {/* Quick Add Task Bar */}
      <form
        onSubmit={handleAdd}
        style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-color)',
          borderRadius: 16,
          padding: 14,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
          gap: 10,
          alignItems: 'center',
        }}
      >
        <input
          aria-label="Tên công việc mới"
          required
          placeholder="Tên công việc mới (VD: Thiết kế ERD, Code API...)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          style={{
            padding: '8px 12px',
            borderRadius: 14,
            background: '#ffffff',
            border: '1px solid var(--border-color)',
            color: 'var(--color-charcoal-ink)',
            fontSize: 13,
          }}
        />
        <input
          aria-label="Mô tả công việc"
          placeholder="Mô tả chi tiết (tùy chọn)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          style={{
            padding: '8px 12px',
            borderRadius: 14,
            background: '#ffffff',
            border: '1px solid var(--border-color)',
            color: 'var(--color-charcoal-ink)',
            fontSize: 13,
          }}
        />
        <select
          aria-label="Giao cho thành viên"
          value={assigneeId}
          onChange={(e) => setAssigneeId(e.target.value)}
          style={{
            padding: '8px 10px',
            borderRadius: 14,
            background: '#ffffff',
            border: '1px solid var(--border-color)',
            color: 'var(--color-charcoal-ink)',
            fontSize: 13,
          }}
        >
          <option value="">-- Giao cho thành viên --</option>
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
          style={{
            padding: '8px 10px',
            borderRadius: 14,
            background: '#ffffff',
            border: '1px solid var(--border-color)',
            color: 'var(--color-charcoal-ink)',
            fontSize: 13,
          }}
        />
        <button
          type="submit"
          disabled={creating}
          style={{
            padding: '8px 14px',
            borderRadius: 14,
            background: 'var(--brand-primary)',
            border: 'none',
            color: '#fff',
            fontWeight: 600,
            fontSize: 13,
            cursor: 'pointer',
          }}
        >
          {creating ? 'Đang thêm...' : '+ Thêm Task'}
        </button>
      </form>

      {/* 4-Column Responsive Board */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 14,
          alignItems: 'start',
        }}
      >
        {COLUMNS.map((col) => {
          const colTasks = tasks.filter((t) => t.status === col.key);
          return (
            <div
              key={col.key}
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
                borderRadius: 16,
                padding: 12,
                minHeight: 280,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingBottom: 8,
                  borderBottom: '1px solid var(--border-color)',
                }}
              >
                <span style={{ fontSize: 13, fontWeight: 700, color: col.badgeColor }}>
                  {col.label}
                </span>
                <span
                  style={{
                    fontSize: 11,
                    padding: '2px 7px',
                    borderRadius: 999,
                    background: 'var(--color-fog-mist)',
                    color: 'var(--color-charcoal-ink)',
                  }}
                >
                  {colTasks.length}
                </span>
              </div>

              {colTasks.map((task) => (
                <KanbanTaskCard
                  key={task.id}
                  task={task}
                  members={members}
                  onStatusChange={(id, status) =>
                    runAction(
                      () => onStatusChange(id, status),
                      'Không thể chuyển trạng thái công việc.'
                    )
                  }
                  onUpdateTask={(id, payload) => onUpdateTask(id, payload)}
                  onDelete={(id) =>
                    runAction(
                      () => onDeleteTask(id),
                      'Không thể xóa công việc.'
                    )
                  }
                />
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
};
