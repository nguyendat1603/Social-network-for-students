import { supabase } from '../../../database';
import { AppError } from '../../../common/utils/response.util';

export class DocumentHierarchyService {
  /**
   * Builds a 4-level hierarchical summary tree:
   * Faculty -> Course -> Semester -> Document counts (PUBLISHED only).
   */
  async getHierarchyTree() {
    const [facultiesRes, coursesRes, docsRes] = await Promise.all([
      supabase.from('faculties').select('id, code, name').order('code'),
      supabase
        .from('courses')
        .select('id, code, name, faculty_id, credits')
        .order('code'),
      supabase
        .from('documents')
        .select('id, faculty_id, course_id, semester, doc_type')
        .eq('status', 'PUBLISHED'),
    ]);

    if (facultiesRes.error || coursesRes.error || docsRes.error) {
      throw new AppError(
        'Không thể tải danh mục phân tầng tài liệu học phần.',
        500,
        'RESOURCE_HIERARCHY_ERROR'
      );
    }

    const faculties = facultiesRes.data || [];
    const courses = coursesRes.data || [];
    const docRows = docsRes.data || [];

    const courseList = courses.map((course) => {
      const courseDocs = docRows.filter((d) => d.course_id === course.id);
      const semesters = Array.from(
        new Set(courseDocs.map((d) => d.semester))
      ).sort((a, b) => b.localeCompare(a));

      return {
        ...course,
        documentCount: courseDocs.length,
        semesters,
      };
    });

    return faculties.map((fac) => ({
      ...fac,
      courses: courseList.filter((c) => c.faculty_id === fac.id),
    }));
  }
}

export const documentHierarchyService = new DocumentHierarchyService();
