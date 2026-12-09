import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError, sendError } from '../utils/response.util';

export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): Response {
  if (err instanceof AppError) {
    if (err.statusCode >= 500 && err.statusCode !== 503 && err.statusCode !== 501) {
      return sendError(res, 'Lỗi hệ thống. Vui lòng thử lại sau.', 'INTERNAL_SERVER_ERROR', 500);
    }
    return sendError(res, err.message, err.code, err.statusCode, err.details);
  }

  if (err instanceof ZodError) {
    return sendError(
      res,
      'Dữ liệu đầu vào không hợp lệ.',
      'VALIDATION_ERROR',
      400,
      err.errors.map((e) => ({
        field: e.path.join('.'),
        message: e.message,
      }))
    );
  }

  if (err instanceof SyntaxError && 'type' in err && err.type === 'entity.parse.failed') {
    return sendError(res, 'JSON không hợp lệ.', 'INVALID_JSON', 400);
  }
  if (err && typeof err === 'object' && 'type' in err) {
    if (err.type === 'entity.too.large') return sendError(res, 'Yêu cầu quá lớn.', 'REQUEST_TOO_LARGE', 413);
    if (err.type === 'encoding.unsupported' || err.type === 'charset.unsupported') {
      return sendError(res, 'Mã hóa yêu cầu không được hỗ trợ.', 'UNSUPPORTED_BODY_ENCODING', 415);
    }
  }
  return sendError(res, 'Lỗi hệ thống. Vui lòng thử lại sau.', 'INTERNAL_SERVER_ERROR', 500);
}
