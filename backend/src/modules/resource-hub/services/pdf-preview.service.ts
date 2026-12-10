import { supabase } from '../../../database';
import { sha256Hash } from '../../../common/utils/hash.util';
import { AppError } from '../../../common/utils/response.util';
import { isSafeHttpUrl } from '../resource-hub.validation';

export class PdfPreviewService {
  /**
   * Computes a deterministic metadata fingerprint for URL-first resource entries.
   * Note: This hashes link metadata (URL/filename), NOT external file bytes.
   */
  computeDocumentSha256(
    explicitHash: string | undefined,
    fileUrl: string,
    fileName: string,
    fileSize: number
  ): string {
    if (explicitHash && /^[a-fA-F0-9]{64}$/.test(explicitHash.trim())) {
      return explicitHash.trim().toLowerCase();
    }
    return sha256Hash(
      `${fileUrl.trim().toLowerCase()}|${fileName.trim().toLowerCase()}|${fileSize || 0}`
    );
  }

  /**
   * Records a download/access event for a PUBLISHED external-URL resource.
   * Per M3.4 contract: NO Karma download quota or tier gate is enforced.
   */
  async authorizeAndRecordDownload(documentId: string, userId: string) {
    const { data: doc, error: docError } = await supabase
      .from('documents')
      .select(
        'id, uploader_id, title, file_name, file_url, preview_url, download_count, status'
      )
      .eq('id', documentId)
      .eq('status', 'PUBLISHED')
      .maybeSingle();

    if (docError) {
      throw new AppError(
        'Không thể kiểm tra thông tin tài liệu.',
        500,
        'DOCUMENT_DOWNLOAD_ERROR'
      );
    }

    if (!doc) {
      throw new AppError(
        'Không tìm thấy tài liệu hoặc tài liệu đã bị gỡ.',
        404,
        'DOCUMENT_NOT_FOUND'
      );
    }

    if (!isSafeHttpUrl(doc.file_url)) {
      throw new AppError(
        'Liên kết tài liệu không hợp lệ hoặc không an toàn.',
        400,
        'INVALID_RESOURCE_URL'
      );
    }

    // Record download event once per non-uploader student to keep counters accurate
    const { data: alreadyDownloaded, error: checkError } = await supabase
      .from('document_downloads')
      .select('id')
      .eq('document_id', documentId)
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle();

    if (checkError) {
      throw new AppError(
        'Không thể kiểm tra lịch sử tải tài liệu.',
        500,
        'DOCUMENT_DOWNLOAD_ERROR'
      );
    }

    let downloadCount = doc.download_count || 0;

    if (doc.uploader_id !== userId && !alreadyDownloaded) {
      const { error: insertError } = await supabase
        .from('document_downloads')
        .insert({
          document_id: documentId,
          user_id: userId,
        });

      if (insertError) {
        throw new AppError(
          'Không thể ghi nhận lượt mở tài liệu.',
          500,
          'DOCUMENT_DOWNLOAD_ERROR'
        );
      }

      const { count } = await supabase
        .from('document_downloads')
        .select('id', { count: 'exact', head: true })
        .eq('document_id', documentId);

      downloadCount =
        typeof count === 'number'
          ? Math.max(count, (doc.download_count || 0) + 1)
          : (doc.download_count || 0) + 1;

      await supabase
        .from('documents')
        .update({ download_count: downloadCount })
        .eq('id', documentId);
    }

    const safePreviewUrl =
      doc.preview_url && isSafeHttpUrl(doc.preview_url)
        ? doc.preview_url
        : doc.file_url;

    return {
      documentId: doc.id,
      title: doc.title,
      fileName: doc.file_name,
      downloadUrl: doc.file_url,
      previewUrl: safePreviewUrl,
      downloadCount,
      isExternalHost: true,
    };
  }
}

export const pdfPreviewService = new PdfPreviewService();
