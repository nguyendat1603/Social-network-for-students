import { supabase } from '../../../database';
import { AppError } from '../../../common/errors/app.error';
import { toPublicGroupUser } from '../study-group.privacy';
import { CreateGroupDocumentDTO } from '../study-group.types';
import { groupWorkspaceService } from './group-workspace.service';

export class GroupStorageService {
  async uploadGroupDocument(groupId: string, userId: string, dto: CreateGroupDocumentDTO) {
    await groupWorkspaceService.assertGroupMember(groupId, userId);

    const fileName =
      dto.fileName && dto.fileName.trim()
        ? dto.fileName.trim()
        : `${dto.title.replace(/\s+/g, '_')}.pdf`;

    const { data, error } = await supabase
      .from('group_documents')
      .insert({
        group_id: groupId,
        uploader_id: userId,
        title: dto.title,
        file_url: dto.fileUrl,
        file_name: fileName,
        file_size: dto.fileSizeBytes ?? 0,
      })
      .select(
        `
        *,
        uploader:users!group_documents_uploader_id_fkey(
          id,
          academic_profile:academic_profiles(full_name, avatar_url)
        )
      `
      )
      .single();

    if (error || !data) {
      throw new AppError(
        'Không thể lưu liên kết tài liệu nhóm',
        500,
        'GROUP_DOCUMENT_UPLOAD_FAILED'
      );
    }

    return {
      ...data,
      uploaded_by: data.uploader_id ?? userId,
      file_size_bytes: data.file_size ?? dto.fileSizeBytes ?? null,
      uploader: toPublicGroupUser(data.uploader),
    };
  }

  async listGroupDocuments(groupId: string, userId: string) {
    await groupWorkspaceService.assertGroupMember(groupId, userId);

    const { data, error } = await supabase
      .from('group_documents')
      .select(
        `
        *,
        uploader:users!group_documents_uploader_id_fkey(
          id,
          academic_profile:academic_profiles(full_name, avatar_url)
        )
      `
      )
      .eq('group_id', groupId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new AppError('Không thể tải danh sách tài liệu nhóm', 500, 'DB_ERROR');
    }

    return (data || []).map((d) => ({
      ...d,
      uploaded_by: d.uploader_id ?? d.uploaded_by,
      file_size_bytes: d.file_size ?? d.file_size_bytes ?? null,
      uploader: toPublicGroupUser(d.uploader),
    }));
  }

  async deleteGroupDocument(groupId: string, docId: string, userId: string) {
    const membership = await groupWorkspaceService.assertGroupMember(groupId, userId);

    const { data: doc } = await supabase
      .from('group_documents')
      .select('id, uploader_id')
      .eq('id', docId)
      .eq('group_id', groupId)
      .maybeSingle();

    if (!doc) {
      throw new AppError('Không tìm thấy tài liệu nhóm', 404, 'GROUP_DOCUMENT_NOT_FOUND');
    }

    if (doc.uploader_id !== userId && membership.member_role !== 'LEAD') {
      throw new AppError(
        'Chỉ người chia sẻ hoặc Nhóm trưởng mới được gỡ liên kết tài liệu này.',
        403,
        'FORBIDDEN'
      );
    }

    const { error } = await supabase
      .from('group_documents')
      .delete()
      .eq('id', docId)
      .eq('group_id', groupId);

    if (error) {
      throw new AppError('Không thể gỡ tài liệu nhóm', 500, 'GROUP_DOCUMENT_DELETE_FAILED');
    }

    return {
      deleted: true,
      id: docId,
      externalFileNote:
        'Đã gỡ liên kết khỏi danh sách tài liệu nhóm. Quyền truy cập tệp trên dịch vụ lưu trữ bên ngoài không bị thu hồi tự động.',
    };
  }
}

export const groupStorageService = new GroupStorageService();
