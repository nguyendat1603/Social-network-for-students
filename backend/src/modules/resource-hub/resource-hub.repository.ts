import { supabase } from '../../database';
import { AppError } from '../../common/utils/response.util';
import {
  ResourceFilterQuery,
  UpdateDocumentInput,
  UploadDocumentInput,
} from './resource-hub.types';

function escapeIlikeFilter(raw: string): string {
  return raw
    .trim()
    .replace(/\\/g, '\\\\')
    .replace(/%/g, '\\%')
    .replace(/_/g, '\\_')
    .replace(/[(),]/g, ' ');
}

export class ResourceHubRepository {
  async assertFacultyCourseMatch(facultyId: string, courseId: string) {
    const { data: course, error } = await supabase
      .from('courses')
      .select('id, code, name, faculty_id')
      .eq('id', courseId)
      .maybeSingle();

    if (error) {
      throw new AppError(
        'Không thể kiểm tra danh mục học phần.',
        500,
        'RESOURCE_CATALOG_ERROR'
      );
    }

    if (!course) {
      throw new AppError(
        'Không tìm thấy học phần đã chọn.',
        404,
        'COURSE_NOT_FOUND'
      );
    }

    if (course.faculty_id !== facultyId) {
      throw new AppError(
        'Học phần đã chọn không thuộc Khoa/Viện tương ứng.',
        400,
        'FACULTY_COURSE_MISMATCH'
      );
    }

    return course;
  }

  async listDocuments(filter: ResourceFilterQuery) {
    const page = Math.max(1, Math.floor(Number(filter.page || 1)) || 1);
    const limit = Math.min(50, Math.max(1, Math.floor(Number(filter.limit || 20)) || 20));
    const offset = (page - 1) * limit;

    let courseId = filter.courseId;
    if (!courseId && filter.courseCode) {
      const normalizedCode = filter.courseCode.toUpperCase().trim();
      const { data: course, error: courseError } = await supabase
        .from('courses')
        .select('id')
        .eq('code', normalizedCode)
        .maybeSingle();

      if (courseError) {
        throw new AppError(
          'Không thể tra cứu mã học phần.',
          500,
          'RESOURCE_QUERY_ERROR'
        );
      }

      if (!course) {
        throw new AppError(
          `Không tìm thấy học phần với mã "${normalizedCode}".`,
          404,
          'COURSE_NOT_FOUND'
        );
      }

      courseId = course.id;
    }

    let query = supabase
      .from('documents')
      .select(
        `
        *,
        faculty:faculties(id, code, name),
        course:courses(id, code, name)
      `,
        { count: 'exact' }
      )
      .eq('status', 'PUBLISHED');

    if (filter.facultyId) {
      query = query.eq('faculty_id', filter.facultyId);
    }
    if (courseId) {
      query = query.eq('course_id', courseId);
    }
    if (filter.semester) {
      query = query.eq('semester', filter.semester.trim());
    }
    if (filter.docType) {
      query = query.eq('doc_type', filter.docType);
    }
    if (filter.q && filter.q.trim()) {
      const kw = escapeIlikeFilter(filter.q);
      if (kw) {
        query = query.or(
          `title.ilike.%${kw}%,description.ilike.%${kw}%,file_name.ilike.%${kw}%`
        );
      }
    }

    const { data, error, count } = await query
      .order('upvote_count', { ascending: false })
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      throw new AppError(
        'Không thể tải danh sách tài liệu.',
        500,
        'RESOURCE_QUERY_ERROR'
      );
    }

    return {
      rows: data || [],
      total: count || 0,
      page,
      limit,
    };
  }

  async listOwnedDocuments(uploaderId: string, pageInput = 1, limitInput = 20) {
    const page = Math.max(1, Math.floor(Number(pageInput || 1)) || 1);
    const limit = Math.min(50, Math.max(1, Math.floor(Number(limitInput || 20)) || 20));
    const offset = (page - 1) * limit;

    const { data, error, count } = await supabase
      .from('documents')
      .select(
        `
        *,
        faculty:faculties(id, code, name),
        course:courses(id, code, name)
      `,
        { count: 'exact' }
      )
      .eq('uploader_id', uploaderId)
      .neq('status', 'DELETED')
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      throw new AppError(
        'Không thể tải danh sách tài liệu của bạn.',
        500,
        'RESOURCE_QUERY_ERROR'
      );
    }

    return {
      rows: data || [],
      total: count || 0,
      page,
      limit,
    };
  }

  async findDuplicateBySha256(
    courseId: string,
    fileSha256: string,
    excludeDocId?: string
  ) {
    let query = supabase
      .from('documents')
      .select('id, title, file_url, semester, doc_type, status')
      .eq('course_id', courseId)
      .eq('file_sha256', fileSha256)
      .neq('status', 'DELETED');

    if (excludeDocId) {
      query = query.neq('id', excludeDocId);
    }

    const { data } = await query.maybeSingle();
    return data;
  }

  async createDocument(
    uploaderId: string,
    input: UploadDocumentInput,
    fileSha256: string
  ) {
    const { data, error } = await supabase
      .from('documents')
      .insert({
        uploader_id: uploaderId,
        faculty_id: input.facultyId,
        course_id: input.courseId,
        semester: input.semester.trim(),
        doc_type: input.docType,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        file_url: input.fileUrl.trim(),
        preview_url: input.previewUrl?.trim() || input.fileUrl.trim(),
        file_name: input.fileName.trim(),
        file_size: input.fileSize ?? 0,
        file_sha256: fileSha256,
      })
      .select(
        `
        *,
        faculty:faculties(id, code, name),
        course:courses(id, code, name)
      `
      )
      .single();

    if (error || !data) {
      if (error?.code === '23505') {
        throw new AppError(
          'Liên kết tài liệu này đã tồn tại trong học phần đã chọn.',
          409,
          'DUPLICATE_DOCUMENT_FILE'
        );
      }
      throw new AppError(
        'Không thể lưu thông tin tài liệu.',
        500,
        'DOCUMENT_CREATE_ERROR'
      );
    }

    return data;
  }

  async findDocumentById(
    docId: string,
    options: { includeNonPublished?: boolean } = {}
  ) {
    let query = supabase
      .from('documents')
      .select(
        `
        *,
        faculty:faculties(id, code, name),
        course:courses(id, code, name)
      `
      )
      .eq('id', docId);

    if (!options.includeNonPublished) {
      query = query.eq('status', 'PUBLISHED');
    }

    const { data, error } = await query.maybeSingle();

    if (error) {
      throw new AppError(
        'Không thể tải chi tiết tài liệu.',
        500,
        'DB_QUERY_ERROR'
      );
    }
    return data;
  }

  async updateOwnedDocument(
    docId: string,
    uploaderId: string,
    input: UpdateDocumentInput,
    nextSha256?: string
  ) {
    const patch: Record<string, unknown> = {};
    if (input.facultyId !== undefined) patch.faculty_id = input.facultyId;
    if (input.courseId !== undefined) patch.course_id = input.courseId;
    if (input.semester !== undefined) patch.semester = input.semester.trim();
    if (input.docType !== undefined) patch.doc_type = input.docType;
    if (input.title !== undefined) patch.title = input.title.trim();
    if (input.description !== undefined) {
      patch.description = input.description?.trim() || null;
    }
    if (input.fileUrl !== undefined) {
      patch.file_url = input.fileUrl.trim();
      if (input.previewUrl === undefined) {
        patch.preview_url = input.fileUrl.trim();
      }
    }
    if (input.previewUrl !== undefined) {
      patch.preview_url = input.previewUrl?.trim() || null;
    }
    if (input.fileName !== undefined) patch.file_name = input.fileName.trim();
    if (input.fileSize !== undefined) patch.file_size = input.fileSize;
    if (nextSha256) patch.file_sha256 = nextSha256;

    const { data, error } = await supabase
      .from('documents')
      .update(patch)
      .eq('id', docId)
      .eq('uploader_id', uploaderId)
      .eq('status', 'PUBLISHED')
      .select(
        `
        *,
        faculty:faculties(id, code, name),
        course:courses(id, code, name)
      `
      )
      .maybeSingle();

    if (error) {
      if (error.code === '23505') {
        throw new AppError(
          'Liên kết tài liệu này đã tồn tại trong học phần đã chọn.',
          409,
          'DUPLICATE_DOCUMENT_FILE'
        );
      }
      throw new AppError(
        'Không thể cập nhật thông tin tài liệu.',
        500,
        'DOCUMENT_UPDATE_ERROR'
      );
    }

    return data;
  }

  async softDeleteOwnedDocument(docId: string, uploaderId: string) {
    const { data, error } = await supabase
      .from('documents')
      .update({ status: 'DELETED' })
      .eq('id', docId)
      .eq('uploader_id', uploaderId)
      .neq('status', 'DELETED')
      .select('id, status')
      .maybeSingle();

    if (error) {
      throw new AppError(
        'Không thể gỡ tài liệu khỏi kho.',
        500,
        'DOCUMENT_DELETE_ERROR'
      );
    }

    return data;
  }
}

export const resourceHubRepository = new ResourceHubRepository();
