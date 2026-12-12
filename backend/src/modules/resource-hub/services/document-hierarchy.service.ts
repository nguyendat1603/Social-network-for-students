import { campusRpc } from '../../../common/utils/campus-rpc.util';

export class DocumentHierarchyService {
  getHierarchyTree() {
    return campusRpc('campus_resource_hierarchy', {});
  }
}

export const documentHierarchyService = new DocumentHierarchyService();
