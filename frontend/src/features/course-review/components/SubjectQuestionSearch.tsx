import React from 'react';
import { CourseItem } from '../../../types/identity.types';

interface SubjectQuestionSearchProps {
  courses: CourseItem[];
  selectedCourseCode: string;
  keyword: string;
  onlyAccepted: boolean;
  onlyUnanswered?: boolean;
  onCourseChange: (code: string) => void;
  onKeywordChange: (kw: string) => void;
  onOnlyAcceptedChange: (val: boolean) => void;
  onOnlyUnansweredChange?: (val: boolean) => void;
}

export const SubjectQuestionSearch: React.FC<SubjectQuestionSearchProps> = ({
  courses,
  selectedCourseCode,
  keyword,
  onlyAccepted,
  onlyUnanswered = false,
  onCourseChange,
  onKeywordChange,
  onOnlyAcceptedChange,
  onOnlyUnansweredChange,
}) => {
  return (
    <div
      style={{
        backgroundColor: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        borderRadius: 'var(--radius-lg)',
        padding: 18,
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 180px),1fr))',
        gap: 12,
        alignItems: 'center',
      }}
    >
      <select aria-label="Học phần"
        value={selectedCourseCode}
        onChange={(e) => onCourseChange(e.target.value)}
      >
        <option value="">-- Tất cả Mã học phần --</option>
        {courses.map((c) => (
          <option key={c.id} value={c.code}>
            [{c.code}] {c.name}
          </option>
        ))}
      </select>

      <input aria-label="Từ khóa"
        type="search" maxLength={200}
        value={keyword}
        onChange={(e) => onKeywordChange(e.target.value)}
        placeholder="Tìm từ khóa trong câu hỏi"
      />

      <label
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 13,
          color: 'var(--color-charcoal-ink)',
          cursor: 'pointer',
        }}
      >
        <input
          type="checkbox"
          checked={onlyAccepted}
          onChange={(e) => onOnlyAcceptedChange(e.target.checked)}
          style={{ width: 15, height: 15 }}
        />
        Chỉ câu đã có Accepted Answer
      </label>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
        <input type="checkbox" checked={onlyUnanswered} onChange={e => onOnlyUnansweredChange?.(e.target.checked)} />
        Chưa có câu trả lời được chấp nhận
      </label>
    </div>
  );
};
