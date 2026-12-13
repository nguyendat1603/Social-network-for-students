import React, { useState } from 'react';
import { useDialog } from '../../../hooks/useDialog';
import { useAnonymousMode } from '../../../hooks/useAnonymousMode';
import { useAuth } from '../../../hooks/useAuth';
import { EmojiPickerButton } from '../../../components/common/EmojiPickerButton';
import { RichTextEditor } from '../../../components/common/RichTextEditor';
import { AttachmentInput, EditablePost } from '../../../services/feed.service';
import { FeedScope, PostItem, PostType } from '../../../types/feed.types';
import { CourseItem, FacultyItem } from '../../../types/identity.types';

type CreatePayload = EditablePost & {
  feedScope: FeedScope; facultyId?: string | null; courseId?: string | null; postType: PostType; isAnonymous: boolean;
};
type Props = {
  faculties: FacultyItem[]; courses: CourseItem[]; onClose: () => void;
} & ({
  post?: undefined; defaultScope: FeedScope; defaultPostType?: PostType; defaultCourseId?: string; defaultFacultyId?: string;
  onSubmit: (payload: CreatePayload) => Promise<void>;
} | {
  post: PostItem; onSubmit: (payload: EditablePost) => Promise<void>;
});

export function PostComposerModal(props: Props) {
  const { courses, faculties, onClose, post } = props;
  const { user } = useAuth();
  const { isAnonymousActive, anonymousHandle } = useAnonymousMode();
  const staff = user?.role === 'ADMIN' || user?.role === 'MODERATOR';
  const [scope, setScope] = useState<FeedScope>(post ? post.feed_scope : props.defaultScope);
  const [type, setType] = useState<PostType>(post ? post.post_type : (props.defaultPostType ?? 'QUESTION'));
  const [facultyId, setFacultyId] = useState(post ? post.faculty_id ?? '' : props.defaultFacultyId ?? '');
  const [courseId, setCourseId] = useState(post ? post.course_id ?? '' : props.defaultCourseId ?? '');
  const [title, setTitle] = useState(post?.title ?? '');
  const [body, setBody] = useState(post?.content_body ?? '');
  const [anonymous, setAnonymous] = useState(post?.is_anonymous ?? isAnonymousActive);
  const [tags, setTags] = useState(post?.courseTags?.filter(tag => tag.id !== post.course_id).map(tag => tag.id) ?? []);
  const [attachments, setAttachments] = useState<AttachmentInput[]>((post?.attachments ?? []).map(file => ({
    fileUrl: file.file_url, fileName: file.file_name, fileSize: file.file_size, fileType: file.file_type,
  })));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const dialogRef = useDialog(() => { if (!submitting) onClose(); });
  const availableTags = [...courses, ...(post?.courseTags ?? []).filter(tag => !courses.some(c => c.id === tag.id))];
  const label = post ? 'Sửa bài viết' : 'Đăng bài viết';

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;
    if (body.trim().length < 5) { setError('Nội dung phải có ít nhất 5 ký tự.'); return; }
    setSubmitting(true);
    setError('');
    try {
      const editable = { title, contentBody: body, courseTagIds: tags, attachments };
      if (props.post) await props.onSubmit(editable);
      else await props.onSubmit({ ...editable, feedScope: scope, postType: type,
        facultyId: scope === 'DEPARTMENT' ? facultyId || null : null,
        courseId: scope === 'COURSE' ? courseId || null : null,
        isAnonymous: type !== 'ANNOUNCEMENT' && anonymous });
      onClose();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Không thể lưu bài viết.');
    } finally { setSubmitting(false); }
  }
  function updateAttachment(index: number, value: Partial<AttachmentInput>) {
    setAttachments(items => items.map((item, i) => i === index ? { ...item, ...value } : item));
  }

  return <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} style={{
    position: 'fixed', inset: 0, background: 'rgba(2, 6, 23, .78)', display: 'flex',
    justifyContent: 'center', alignItems: 'center', zIndex: 90, padding: 20,
  }}>
    <form onSubmit={submit} className="campus-post-composer" style={{
      width: '100%', maxWidth: 680, minWidth: 0, maxHeight: 'calc(100dvh - 40px)', overflowY: 'auto',
      background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-lg)',
      padding: 24, display: 'flex', flexDirection: 'column', gap: 14,
    }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <h3 style={{ fontFamily: 'var(--font-cahuenga)', fontSize: 24 }}>{label}</h3>
        <button type="button" aria-label="Đóng trình soạn bài" onClick={onClose} disabled={submitting}>✕</button>
      </header>
      {error && <p role="alert">{error}</p>}
      {post ? <p>Giữ nguyên phạm vi, loại bài và chế độ {post.is_anonymous ? 'ẩn danh' : 'hiện tên'}.</p>
        : <>
          <div className="campus-post-composer-fields" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 180px),1fr))', gap: 12 }}>
            <label>Luồng bảng tin<select value={scope} onChange={e => setScope(e.target.value as FeedScope)}>
              <option value="CAMPUS">Toàn trường</option><option value="DEPARTMENT">Khoa / Viện</option><option value="COURSE">Học phần</option>
            </select></label>
            <label>Loại bài đăng<select value={type} onChange={e => setType(e.target.value as PostType)}>
              <option value="QUESTION">Hỏi đáp học tập (Q&A)</option><option value="DISCUSSION">Thảo luận chuyên môn</option>
              {staff && <option value="ANNOUNCEMENT">Thông báo / Sự kiện</option>}
            </select></label>
            {scope === 'DEPARTMENT' && <label>Khoa / Viện<select required value={facultyId} onChange={e => setFacultyId(e.target.value)}>
              <option value="">Chọn Khoa / Viện</option>
              {faculties.map(f => <option key={f.id} value={f.id}>{f.code} · {f.name}</option>)}
            </select></label>}
            {scope === 'COURSE' && <label>Học phần<select aria-label="Học phần" required value={courseId} onChange={e => setCourseId(e.target.value)}>
              <option value="">Chọn học phần</option>
              {courses.map(c => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}
            </select></label>}
          </div>
          {type !== 'ANNOUNCEMENT' && <label><input type="checkbox" checked={anonymous}
            onChange={e => setAnonymous(e.target.checked)} /> Đăng ẩn danh <strong>@{anonymousHandle}</strong></label>}
        </>}
      <label>Tiêu đề bài đăng / câu hỏi *
        <input required minLength={4} maxLength={255} value={title} onChange={e => setTitle(e.target.value)}
          placeholder="VD: Cách tính tích phân đường loại 2 trong #MI1131" />
      </label>
      <RichTextEditor value={body} onChange={setBody} />
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <EmojiPickerButton
          label="Chèn emoji vào bài viết"
          align="right"
          disabled={submitting}
          onSelect={(emoji) => setBody((prev) => `${prev}${emoji}`)}
        />
      </div>
      <label>Gắn thẻ học phần (cũng nhận #MãMôn hợp lệ trong bài)
        <select aria-label="Thêm thẻ học phần" value="" disabled={tags.length >= 30}
          onChange={e => { if (e.target.value) setTags([...tags, e.target.value]); }}>
          <option value="">Chọn thêm thẻ</option>
          {availableTags.filter(c => !tags.includes(c.id) && (!(post || scope === 'COURSE') || c.id !== courseId))
            .map(c => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}
        </select>
      </label>
      {!!tags.length && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {tags.map(id => <button key={id} type="button" onClick={() => setTags(items => items.filter(tag => tag !== id))}>
          Bỏ thẻ {availableTags.find(c => c.id === id)?.code}
        </button>)}
      </div>}
      {attachments.map((item, index) => <div key={index} style={{ display: 'grid', gap: 6 }}>
        <label>Tên tệp {index + 1}<input required maxLength={255} value={item.fileName}
          onChange={e => updateAttachment(index, { fileName: e.target.value })} /></label>
        <label>URL tệp {index + 1}<input type="url" required maxLength={2048} value={item.fileUrl}
          onChange={e => updateAttachment(index, { fileUrl: e.target.value })} /></label>
        <button type="button" onClick={() => setAttachments(items => items.filter((_, i) => i !== index))}>Bỏ tệp {index + 1}</button>
      </div>)}
      <button type="button" className="substack-btn-outline" disabled={attachments.length >= 10}
        onClick={() => setAttachments([...attachments, { fileName: '', fileUrl: '' }])}>Thêm liên kết tệp</button>
      <div className="campus-post-composer-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <button type="button" disabled={submitting} onClick={onClose} className="substack-btn-outline">Hủy</button>
        <button className="substack-btn-primary" type="submit" disabled={submitting}>
          {submitting ? 'Đang lưu…' : post ? 'Lưu thay đổi' : 'Đăng bài'}
        </button>
      </div>
    </form>
  </div>;
}
