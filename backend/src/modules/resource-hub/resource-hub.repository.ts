import { campusRpc } from '../../common/utils/campus-rpc.util';
import type { ResourceFilterQuery, UpdateDocumentInput, UploadDocumentInput } from './resource-hub.types';

type ResourcePage = { items: unknown[]; meta: { page: number; limit: number; total: number } };

export class ResourceHubRepository {
  listDocuments(filter: ResourceFilterQuery, actor: string | null = null) {
    return campusRpc<ResourcePage>('campus_resource_query', {
      p_actor: actor, p_document: null, p_filter: { page: 1, limit: 20, ...filter },
    });
  }

  findDocumentById(docId: string) {
    return campusRpc('campus_resource_query', { p_actor: null, p_document: docId, p_filter: {} });
  }

  saveDocument(actor: string, docId: string | null, input: UploadDocumentInput | UpdateDocumentInput) {
    return campusRpc('campus_resource_save', { p_actor: actor, p_document: docId, p_input: input, p_remove: false });
  }

  softDeleteOwnedDocument(docId: string, actor: string) {
    return campusRpc<{ id: string; status: 'DELETED'; deleted: true }>('campus_resource_save', {
      p_actor: actor, p_document: docId, p_input: {}, p_remove: true,
    });
  }
}

export const resourceHubRepository = new ResourceHubRepository();
