export type DocumentType =
  | 'MIDTERM_EXAM'
  | 'FINAL_EXAM'
  | 'ASSIGNMENT_PROJECT'
  | 'LECTURE_SLIDE'
  | 'SUMMARY_NOTE';

export type DocumentStatus = 'PUBLISHED' | 'HIDDEN_PENDING_REVIEW' | 'DELETED';

export interface DocumentItem {
  id: string;
  uploader_id: string;
  faculty_id: string;
  course_id: string;
  semester: string;
  doc_type: DocumentType;
  title: string;
  description: string | null;
  file_url: string;
  preview_url: string | null;
  file_name: string;
  file_size: number;
  file_sha256: string;
  download_count: number;
  upvote_count: number;
  downvote_count: number;
  status?: DocumentStatus;
  created_at: string;
  faculty?: { id: string; code: string; name: string };
  course?: { id: string; code: string; name: string };
  uploader?: {
    user_id?: string;
    full_name: string;
    avatar_url?: string | null;
    student_code?: string | null;
  };
}

export interface ResourcePaginationMeta {
  page: number;
  limit: number;
  total: number;
}

export interface HierarchyFacultyNode {
  id: string;
  code: string;
  name: string;
  courses: Array<{
    id: string;
    code: string;
    name: string;
    faculty_id: string;
    credits: number;
    documentCount: number;
    semesters: string[];
  }>;
}
