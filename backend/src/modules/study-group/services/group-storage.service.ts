import { campusRpc } from '../../../common/utils/campus-rpc.util';
import type { CreateGroupDocumentDTO } from '../study-group.types';
import { groupCommand } from './teammate-matching.service';

export class GroupStorageService {
  async uploadGroupDocument(groupId: string, userId: string, dto: CreateGroupDocumentDTO) {
    const fileName = dto.fileName?.trim() || dto.title.trim();
    const doc = await groupCommand<{ uploader_id: string; file_size: number }>(
      userId, groupId, 'document_create', { ...dto, fileName },
    );
    return { ...doc, uploaded_by: doc.uploader_id, file_size_bytes: doc.file_size || null };
  }

  listGroupDocuments(groupId: string, userId: string) {
    return campusRpc('campus_workspace', { p_actor: userId, p_group: groupId, p_docs_only: true });
  }

  async deleteGroupDocument(groupId: string, docId: string, userId: string) {
    const result = await groupCommand<{ id: string; deleted: boolean }>(userId, groupId, 'document_delete', { docId });
    return {
      ...result,
      externalFileNote: 'Đã gỡ liên kết khỏi nhóm. Quyền truy cập tệp trên dịch vụ lưu trữ bên ngoài không bị thu hồi tự động.',
    };
  }
}

export const groupStorageService = new GroupStorageService();
