import { resourceHubRepository } from './resource-hub.repository';
import type { ResourceFilterQuery, UpdateDocumentInput, UploadDocumentInput } from './resource-hub.types';
import { documentHierarchyService } from './services/document-hierarchy.service';
import { documentRatingService } from './services/document-rating.service';
import { pdfPreviewService } from './services/pdf-preview.service';

export class ResourceHubService {
  getHierarchyTree() {
    return documentHierarchyService.getHierarchyTree();
  }

  listResources(filter: ResourceFilterQuery) {
    return resourceHubRepository.listDocuments(filter);
  }

  listMyResources(uploaderId: string, page = 1, limit = 20) {
    return resourceHubRepository.listDocuments({ page, limit }, uploaderId);
  }

  uploadResource(uploaderId: string, input: UploadDocumentInput) {
    return resourceHubRepository.saveDocument(uploaderId, null, input);
  }

  getResourceDetail(docId: string) {
    return resourceHubRepository.findDocumentById(docId);
  }

  updateOwnedResource(docId: string, userId: string, input: UpdateDocumentInput) {
    return resourceHubRepository.saveDocument(userId, docId, input);
  }

  async deleteOwnedResource(docId: string, userId: string) {
    return {
      ...await resourceHubRepository.softDeleteOwnedDocument(docId, userId),
      externalFileNote: 'Đã gỡ liên kết khỏi Kho Tài liệu. Tệp trên dịch vụ lưu trữ bên ngoài không bị xóa tự động.',
    };
  }

  downloadResource(docId: string, userId: string) {
    return pdfPreviewService.authorizeAndRecordDownload(docId, userId);
  }

  voteResource(docId: string, userId: string, voteType: 'UPVOTE' | 'DOWNVOTE') {
    return documentRatingService.voteDocument(docId, userId, voteType);
  }
}

export const resourceHubService = new ResourceHubService();
