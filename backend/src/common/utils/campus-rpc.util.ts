import { supabase } from '../../database';
import { AppError } from '../errors/app.error';

export function throwCampusDatabaseError(error: { code?: string; message?: string }): never {
  const code = error.code ?? '';
  const key = error.message ?? '';
  if (/^PT(400|403|404|409)$/.test(code) && /^[A-Z][A-Z0-9_]{1,60}$/.test(key)) {
    const status = Number(code.slice(2));
    const messages: Record<number, string> = {
      400: 'Thông tin không hợp lệ hoặc thao tác không được phép.',
      403: 'Bạn không có quyền thực hiện thao tác này.',
      404: 'Không tìm thấy dữ liệu yêu cầu.',
      409: 'Trạng thái đã thay đổi hoặc dữ liệu bị trùng. Hãy kiểm tra lại.',
    };
    throw new AppError(messages[status], status, key);
  }
  if (code === '22P02') throw new AppError('Thông tin không hợp lệ.', 400, 'VALIDATION_ERROR');
  throw new AppError('Không thể xử lý yêu cầu.', 500, 'DB_ERROR');
}

export async function campusRpc<T>(name: `campus_${string}`, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throwCampusDatabaseError(error);
  return data as T;
}
