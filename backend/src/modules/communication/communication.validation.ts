import { AppError } from '../../common/errors/app.error';
import { SendMessageDTO, StartDirectConversationDTO } from './communication.types';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function sanitizeInternalReferenceUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;
  return trimmed.slice(0, 500);
}

export const validateStartDirectConversation = (
  body: Record<string, unknown>
): StartDirectConversationDTO => {
  const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId.trim() : '';
  const initialMessage =
    typeof body.initialMessage === 'string' ? body.initialMessage.trim() : undefined;

  if (!targetUserId || !UUID_RE.test(targetUserId)) {
    throw new AppError('Vui lòng chọn người nhận tin nhắn hợp lệ', 400, 'VALIDATION_ERROR');
  }

  if (initialMessage && initialMessage.length > 5000) {
    throw new AppError('Tin nhắn mở đầu tối đa 5000 ký tự', 400, 'VALIDATION_ERROR');
  }

  return {
    targetUserId,
    initialMessage: initialMessage || undefined,
  };
};

export const validateSendMessage = (body: Record<string, unknown>): SendMessageDTO => {
  const rawType = typeof body.messageType === 'string' ? body.messageType.trim() : 'TEXT';
  if (rawType === 'SYSTEM') {
    throw new AppError(
      'Người dùng không được gửi tin nhắn loại SYSTEM',
      400,
      'VALIDATION_ERROR'
    );
  }
  if (rawType !== 'TEXT' && rawType !== 'FILE') {
    throw new AppError('Loại tin nhắn không hợp lệ (chỉ hỗ trợ TEXT hoặc FILE)', 400, 'VALIDATION_ERROR');
  }

  const content = typeof body.content === 'string' ? body.content.trim() : undefined;
  const fileUrl = typeof body.fileUrl === 'string' ? body.fileUrl.trim() : undefined;
  const fileName = typeof body.fileName === 'string' ? body.fileName.trim() : undefined;
  const fileSizeBytes =
    typeof body.fileSizeBytes === 'number' && Number.isFinite(body.fileSizeBytes)
      ? Math.max(0, Math.floor(body.fileSizeBytes))
      : body.fileSizeBytes !== undefined && body.fileSizeBytes !== null && body.fileSizeBytes !== ''
      ? Math.max(0, Math.floor(Number(body.fileSizeBytes) || 0))
      : undefined;

  if (!content && !fileUrl) {
    throw new AppError('Tin nhắn phải có nội dung văn bản hoặc tệp đính kèm', 400, 'VALIDATION_ERROR');
  }

  if (content && content.length > 5000) {
    throw new AppError('Nội dung tin nhắn tối đa 5000 ký tự', 400, 'VALIDATION_ERROR');
  }

  if (fileUrl && !isSafeHttpUrl(fileUrl)) {
    throw new AppError(
      'Đường dẫn tệp đính kèm phải bắt đầu bằng http:// hoặc https://',
      400,
      'VALIDATION_ERROR'
    );
  }

  if (rawType === 'FILE' && !fileUrl) {
    throw new AppError('Tin nhắn loại FILE cần có đường dẫn tệp đính kèm hợp lệ', 400, 'VALIDATION_ERROR');
  }

  return {
    messageType: fileUrl ? 'FILE' : 'TEXT',
    content: content || (fileName ? `Đã gửi tệp đính kèm: ${fileName}` : ''),
    fileUrl,
    fileName: fileName?.slice(0, 255),
    fileSizeBytes,
  };
};
