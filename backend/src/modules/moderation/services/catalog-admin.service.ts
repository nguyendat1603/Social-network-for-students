import { moderationRpc } from '../moderation.rpc';
import {
  CatalogArchiveDTO,
  CatalogListQuery,
  SaveCourseDTO,
  SaveFacultyDTO,
  SaveLecturerDTO,
} from '../moderation.types';
import { moderationUuidSchema } from '../moderation.validation';

export class CatalogAdminService {
  /**
   * Shared archive-aware catalog validation contract for Developer 1 & Developer 2.
   * Rejects missing or archived catalog records and mismatched faculty relations.
   */
  async assertActiveCatalogContext(params: {
    facultyId?: string | null;
    courseId?: string | null;
    lecturerId?: string | null;
  }): Promise<boolean> {
    return moderationRpc<boolean>('m5_assert_active_catalog', {
      p_faculty: params.facultyId ? moderationUuidSchema.parse(params.facultyId) : null,
      p_course: params.courseId ? moderationUuidSchema.parse(params.courseId) : null,
      p_lecturer: params.lecturerId ? moderationUuidSchema.parse(params.lecturerId) : null,
    });
  }

  async listCatalog(actorId: string, query: CatalogListQuery) {
    return moderationRpc<{
      faculties: Array<Record<string, unknown>>;
      courses: Array<Record<string, unknown>>;
      lecturers: Array<Record<string, unknown>>;
    }>('m5_catalog_list', {
      p_actor: actorId,
      p_filter: {
        q: query.q ?? null,
        facultyId: query.facultyId ?? null,
        includeArchived: query.includeArchived ?? true,
      },
    });
  }

  async createFaculty(actorId: string, dto: SaveFacultyDTO) {
    return moderationRpc<Record<string, unknown>>('m5_catalog_save_faculty', {
      p_actor: actorId,
      p_id: null,
      p_input: { code: dto.code, name: dto.name, description: dto.description ?? null },
      p_reason: dto.reason ?? null,
    });
  }

  async updateFaculty(actorId: string, id: string, dto: SaveFacultyDTO) {
    const patch: Record<string, unknown> = {};
    if (dto.code !== undefined) patch.code = dto.code;
    if (dto.name !== undefined) patch.name = dto.name;
    if (dto.description !== undefined) patch.description = dto.description;
    return moderationRpc<Record<string, unknown>>('m5_catalog_save_faculty', {
      p_actor: actorId,
      p_id: moderationUuidSchema.parse(id),
      p_input: patch,
      p_reason: dto.reason ?? null,
    });
  }

  async archiveFaculty(actorId: string, id: string, dto: CatalogArchiveDTO) {
    return moderationRpc<Record<string, unknown>>('m5_catalog_archive_faculty', {
      p_actor: actorId,
      p_id: moderationUuidSchema.parse(id),
      p_archive: true,
      p_reason: dto.reason,
    });
  }

  async restoreFaculty(actorId: string, id: string, dto: CatalogArchiveDTO) {
    return moderationRpc<Record<string, unknown>>('m5_catalog_archive_faculty', {
      p_actor: actorId,
      p_id: moderationUuidSchema.parse(id),
      p_archive: false,
      p_reason: dto.reason,
    });
  }

  async createCourse(actorId: string, dto: SaveCourseDTO) {
    return moderationRpc<Record<string, unknown>>('m5_catalog_save_course', {
      p_actor: actorId,
      p_id: null,
      p_input: {
        code: dto.code,
        name: dto.name,
        facultyId: dto.facultyId,
        credits: dto.credits ?? 3,
        description: dto.description ?? null,
      },
      p_reason: dto.reason ?? null,
    });
  }

  async updateCourse(actorId: string, id: string, dto: SaveCourseDTO) {
    const patch: Record<string, unknown> = {};
    if (dto.code !== undefined) patch.code = dto.code;
    if (dto.name !== undefined) patch.name = dto.name;
    if (dto.facultyId !== undefined) patch.facultyId = dto.facultyId;
    if (dto.credits !== undefined) patch.credits = dto.credits;
    if (dto.description !== undefined) patch.description = dto.description;
    return moderationRpc<Record<string, unknown>>('m5_catalog_save_course', {
      p_actor: actorId,
      p_id: moderationUuidSchema.parse(id),
      p_input: patch,
      p_reason: dto.reason ?? null,
    });
  }

  async archiveCourse(actorId: string, id: string, dto: CatalogArchiveDTO) {
    return moderationRpc<Record<string, unknown>>('m5_catalog_archive_course', {
      p_actor: actorId,
      p_id: moderationUuidSchema.parse(id),
      p_archive: true,
      p_reason: dto.reason,
    });
  }

  async restoreCourse(actorId: string, id: string, dto: CatalogArchiveDTO) {
    return moderationRpc<Record<string, unknown>>('m5_catalog_archive_course', {
      p_actor: actorId,
      p_id: moderationUuidSchema.parse(id),
      p_archive: false,
      p_reason: dto.reason,
    });
  }

  async createLecturer(actorId: string, dto: SaveLecturerDTO) {
    return moderationRpc<Record<string, unknown>>('m5_catalog_save_lecturer', {
      p_actor: actorId,
      p_id: null,
      p_input: {
        fullName: dto.fullName,
        email: dto.email ?? null,
        facultyId: dto.facultyId,
        academicTitle: dto.academicTitle ?? 'Giảng viên',
        bio: dto.bio ?? null,
      },
      p_reason: dto.reason ?? null,
    });
  }

  async updateLecturer(actorId: string, id: string, dto: SaveLecturerDTO) {
    const patch: Record<string, unknown> = {};
    if (dto.fullName !== undefined) patch.fullName = dto.fullName;
    if (dto.email !== undefined) patch.email = dto.email;
    if (dto.facultyId !== undefined) patch.facultyId = dto.facultyId;
    if (dto.academicTitle !== undefined) patch.academicTitle = dto.academicTitle;
    if (dto.bio !== undefined) patch.bio = dto.bio;
    return moderationRpc<Record<string, unknown>>('m5_catalog_save_lecturer', {
      p_actor: actorId,
      p_id: moderationUuidSchema.parse(id),
      p_input: patch,
      p_reason: dto.reason ?? null,
    });
  }

  async archiveLecturer(actorId: string, id: string, dto: CatalogArchiveDTO) {
    return moderationRpc<Record<string, unknown>>('m5_catalog_archive_lecturer', {
      p_actor: actorId,
      p_id: moderationUuidSchema.parse(id),
      p_archive: true,
      p_reason: dto.reason,
    });
  }

  async restoreLecturer(actorId: string, id: string, dto: CatalogArchiveDTO) {
    return moderationRpc<Record<string, unknown>>('m5_catalog_archive_lecturer', {
      p_actor: actorId,
      p_id: moderationUuidSchema.parse(id),
      p_archive: false,
      p_reason: dto.reason,
    });
  }
}

export const catalogAdminService = new CatalogAdminService();
