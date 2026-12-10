import { apiRequest, apiRequestWithMeta } from './api.client';
import {
  DocumentItem,
  DocumentType,
  HierarchyFacultyNode,
  ResourcePaginationMeta,
} from '../types/resource-hub.types';

export interface ResourceListParams {
  facultyId?: string;
  courseId?: string;
  courseCode?: string;
  semester?: string;
  docType?: DocumentType;
  q?: string;
  page?: number;
  limit?: number;
}

function buildResourceQuery(params: ResourceListParams): string {
  const qs = new URLSearchParams();
  if (params.facultyId) qs.set('facultyId', params.facultyId);
  if (params.courseId) qs.set('courseId', params.courseId);
  if (params.courseCode) qs.set('courseCode', params.courseCode);
  if (params.semester) qs.set('semester', params.semester);
  if (params.docType) qs.set('docType', params.docType);
  if (params.q) qs.set('q', params.q);
  if (params.page && params.page > 1) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  return qs.toString() ? `?${qs.toString()}` : '';
}

export const resourceHubService = {
  getHierarchyTree() {
    return apiRequest<HierarchyFacultyNode[]>('/resources/hierarchy');
  },

  listResources(params: ResourceListParams) {
    return apiRequest<DocumentItem[]>(`/resources${buildResourceQuery(params)}`);
  },

  async listResourcesWithMeta(params: ResourceListParams): Promise<{
    items: DocumentItem[];
    meta: ResourcePaginationMeta | null;
  }> {
    const res = await apiRequestWithMeta<DocumentItem[]>(
      `/resources${buildResourceQuery(params)}`
    );
    const meta = res.meta
      ? {
          page: Number(res.meta.page || params.page || 1),
          limit: Number(res.meta.limit || params.limit || 20),
          total: Number(res.meta.total ?? res.data.length),
        }
      : null;
    return { items: res.data, meta };
  },

  async listMyResources(page = 1, limit = 20): Promise<{
    items: DocumentItem[];
    meta: ResourcePaginationMeta | null;
  }> {
    const qs = new URLSearchParams();
    if (page > 1) qs.set('page', String(page));
    if (limit !== 20) qs.set('limit', String(limit));
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiRequestWithMeta<DocumentItem[]>(`/resources/mine${queryStr}`);
    const meta = res.meta
      ? {
          page: Number(res.meta.page || page),
          limit: Number(res.meta.limit || limit),
          total: Number(res.meta.total ?? res.data.length),
        }
      : null;
    return { items: res.data, meta };
  },

  getDetail(docId: string) {
    return apiRequest<DocumentItem>(`/resources/${docId}`);
  },

  uploadResource(payload: {
    facultyId: string;
    courseId: string;
    semester: string;
    docType: DocumentType;
    title: string;
    description?: string | null;
    fileUrl: string;
    previewUrl?: string | null;
    fileName: string;
    fileSize?: number;
  }) {
    return apiRequest<DocumentItem>('/resources/upload', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateResource(
    docId: string,
    payload: {
      facultyId?: string;
      courseId?: string;
      semester?: string;
      docType?: DocumentType;
      title?: string;
      description?: string | null;
      fileUrl?: string;
      previewUrl?: string | null;
      fileName?: string;
      fileSize?: number;
    }
  ) {
    return apiRequest<DocumentItem>(`/resources/${docId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteResource(docId: string) {
    return apiRequest<{
      id: string;
      status: string;
      deleted: boolean;
      externalFileNote?: string;
    }>(`/resources/${docId}`, {
      method: 'DELETE',
    });
  },

  downloadResource(docId: string) {
    return apiRequest<{
      documentId: string;
      title: string;
      fileName: string;
      downloadUrl: string;
      previewUrl: string;
      downloadCount: number;
      isExternalHost?: boolean;
    }>(`/resources/${docId}/download`, {
      method: 'POST',
    });
  },

  voteResource(docId: string, voteType: 'UPVOTE' | 'DOWNVOTE') {
    return apiRequest<{
      documentId: string;
      currentVote: 'UPVOTE' | 'DOWNVOTE' | null;
      upvote_count: number;
      downvote_count: number;
    }>(`/resources/${docId}/vote`, {
      method: 'POST',
      body: JSON.stringify({ voteType }),
    });
  },
};
