import { supabase } from '../../database';
import { AppError } from '../../common/utils/response.util';
import { resourceHubRepository } from './resource-hub.repository';
import {
  ResourceFilterQuery,
  UpdateDocumentInput,
  UploadDocumentInput,
} from './resource-hub.types';
import { documentHierarchyService } from './services/document-hierarchy.service';
import { documentRatingService } from './services/document-rating.service';
import { pdfPreviewService } from './services/pdf-preview.service';

interface PublicUploaderSummary {
  user_id?: string;
  full_name: string;
  avatar_url: string | null;
  student_code: null;
}

function toPublicUploader(
  profile?: { user_id?: string; full_name?: string | null; avatar_url?: string | null } | null
): PublicUploaderSummary {
  return {
    user_id: profile?.user_id,
    full_name: profile?.full_name || 'Sinh viên đóng góp',
    avatar_url: profile?.avatar_url ?? null,
    // Privacy contract (SHARED_CONTRACTS §3): never expose other students' MSSV
    student_code: null,
  };
}

export class ResourceHubService {
  async getHierarchyTree() {
    return documentHierarchyService.getHierarchyTree();
  }

  private async attachPublicUploaders<T extends { uploader_id: string }>(
    rows: T[]
  ): Promise<Array<T & { uploader: PublicUploaderSummary }>> {
    const uploaderIds = Array.from(new Set(rows.map((r) => r.uploader_id).filter(Boolean)));
    const profileMap = new Map<
      string,
      { user_id: string; full_name: string | null; avatar_url: string | null }
    >();

    if (uploaderIds.length > 0) {
      const { data: profiles } = await supabase
        .from('academic_profiles')
        .select('user_id, full_name, avatar_url')
        .in('user_id', uploaderIds);

      for (const p of profiles || []) {
        profileMap.set(p.user_id, p);
      }
    }

    return rows.map((row) => ({
      ...row,
      uploader: toPublicUploader(profileMap.get(row.uploader_id)),
    }));
  }

  async listResources(filter: ResourceFilterQuery) {
    const { rows, total, page, limit } =
      await resourceHubRepository.listDocuments(filter);

    const items = await this.attachPublicUploaders(rows);

    return {
      items,
      meta: { page, limit, total },
    };
  }

  async listMyResources(uploaderId: string, page?: number, limit?: number) {
    const { rows, total, page: p, limit: l } =
      await resourceHubRepository.listOwnedDocuments(uploaderId, page, limit);

    const items = await this.attachPublicUploaders(rows);

    return {
      items,
      meta: { page: p, limit: l, total },
    };
  }

  async uploadResource(uploaderId: string, input: UploadDocumentInput) {
    await resourceHubRepository.assertFacultyCourseMatch(
      input.facultyId,
      input.courseId
    );

    const computedSha256 = pdfPreviewService.computeDocumentSha256(
      input.fileSha256,
      input.fileUrl,
      input.fileName,
      input.fileSize || 0
    );

    const duplicate = await resourceHubRepository.findDuplicateBySha256(
      input.courseId,
      computedSha256
    );

    if (duplicate) {
      throw new AppError(
        `Liên kết tài liệu này đã tồn tại trong học phần đã chọn ("${duplicate.title}" - kỳ ${duplicate.semester}).`,
        409,
        'DUPLICATE_DOCUMENT_FILE',
        { existingDocument: duplicate }
      );
    }

    const created = await resourceHubRepository.createDocument(
      uploaderId,
      input,
      computedSha256
    );

    const [enriched] = await this.attachPublicUploaders([created]);
    return enriched;
  }

  async getResourceDetail(docId: string) {
    const doc = await resourceHubRepository.findDocumentById(docId);
    if (!doc) {
      throw new AppError(
        'Không tìm thấy tài liệu.',
        404,
        'DOCUMENT_NOT_FOUND'
      );
    }

    const [enriched] = await this.attachPublicUploaders([doc]);
    return enriched;
  }

  async updateOwnedResource(
    docId: string,
    userId: string,
    input: UpdateDocumentInput
  ) {
    const existing = await resourceHubRepository.findDocumentById(docId, {
      includeNonPublished: true,
    });

    if (!existing || existing.status === 'DELETED') {
      throw new AppError(
        'Không tìm thấy tài liệu.',
        404,
        'DOCUMENT_NOT_FOUND'
      );
    }

    if (existing.uploader_id !== userId) {
      throw new AppError(
        'Bạn chỉ có thể chỉnh sửa tài liệu do chính mình đăng.',
        403,
        'FORBIDDEN'
      );
    }

    if (existing.status !== 'PUBLISHED') {
      throw new AppError(
        'Tài liệu đang tạm ẩn chờ kiểm duyệt nên chưa thể chỉnh sửa.',
        409,
        'DOCUMENT_UNDER_REVIEW'
      );
    }

    const nextFacultyId = input.facultyId ?? existing.faculty_id;
    const nextCourseId = input.courseId ?? existing.course_id;
    await resourceHubRepository.assertFacultyCourseMatch(
      nextFacultyId,
      nextCourseId
    );

    const nextFileUrl = input.fileUrl ?? existing.file_url;
    const nextFileName = input.fileName ?? existing.file_name;
    const nextFileSize = input.fileSize ?? existing.file_size ?? 0;

    let nextSha256: string | undefined;
    if (
      input.fileUrl !== undefined ||
      input.fileName !== undefined ||
      input.fileSize !== undefined ||
      input.courseId !== undefined
    ) {
      nextSha256 = pdfPreviewService.computeDocumentSha256(
        undefined,
        nextFileUrl,
        nextFileName,
        nextFileSize
      );

      const duplicate = await resourceHubRepository.findDuplicateBySha256(
        nextCourseId,
        nextSha256,
        docId
      );

      if (duplicate) {
        throw new AppError(
          `Liên kết tài liệu này đã tồn tại trong học phần đã chọn ("${duplicate.title}" - kỳ ${duplicate.semester}).`,
          409,
          'DUPLICATE_DOCUMENT_FILE',
          { existingDocument: duplicate }
        );
      }
    }

    const updated = await resourceHubRepository.updateOwnedDocument(
      docId,
      userId,
      input,
      nextSha256
    );

    if (!updated) {
      throw new AppError(
        'Không thể cập nhật tài liệu.',
        404,
        'DOCUMENT_NOT_FOUND'
      );
    }

    const [enriched] = await this.attachPublicUploaders([updated]);
    return enriched;
  }

  async deleteOwnedResource(docId: string, userId: string) {
    const existing = await resourceHubRepository.findDocumentById(docId, {
      includeNonPublished: true,
    });

    if (!existing || existing.status === 'DELETED') {
      throw new AppError(
        'Không tìm thấy tài liệu.',
        404,
        'DOCUMENT_NOT_FOUND'
      );
    }

    if (existing.uploader_id !== userId) {
      throw new AppError(
        'Bạn chỉ có thể gỡ tài liệu do chính mình đăng.',
        403,
        'FORBIDDEN'
      );
    }

    const removed = await resourceHubRepository.softDeleteOwnedDocument(
      docId,
      userId
    );

    if (!removed) {
      throw new AppError(
        'Không thể gỡ tài liệu.',
        404,
        'DOCUMENT_NOT_FOUND'
      );
    }

    return {
      id: removed.id,
      status: removed.status,
      deleted: true,
      externalFileNote:
        'Đã gỡ liên kết khỏi Kho Tài liệu. Tệp trên dịch vụ lưu trữ bên ngoài không bị xóa tự động.',
    };
  }

  async downloadResource(docId: string, userId: string) {
    return pdfPreviewService.authorizeAndRecordDownload(docId, userId);
  }

  async voteResource(
    docId: string,
    userId: string,
    voteType: 'UPVOTE' | 'DOWNVOTE'
  ) {
    return documentRatingService.voteDocument(docId, userId, voteType);
  }
}

export const resourceHubService = new ResourceHubService();
