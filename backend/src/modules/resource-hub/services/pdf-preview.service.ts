import { AppError } from '../../../common/utils/response.util';
import { campusRpc } from '../../../common/utils/campus-rpc.util';
import { isSafeHttpUrl } from '../resource-hub.validation';

export class PdfPreviewService {
  async authorizeAndRecordDownload(documentId: string, userId: string) {
    const result = await campusRpc<{
      documentId: string; title: string; fileName: string; downloadUrl: string;
      previewUrl: string | null; downloadCount: number; isExternalHost: boolean;
    }>('campus_document_download', { p_actor: userId, p_document: documentId });
    if (!isSafeHttpUrl(result.downloadUrl)) throw new AppError('Liên kết không hợp lệ.', 400, 'INVALID_RESOURCE_URL');
    return { ...result, previewUrl: result.previewUrl && isSafeHttpUrl(result.previewUrl)
      ? result.previewUrl : result.downloadUrl };
  }
}

export const pdfPreviewService = new PdfPreviewService();
