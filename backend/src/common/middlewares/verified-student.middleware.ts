import { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/response.util';

export function verifiedStudentMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    next(new AppError('Vui lòng đăng nhập.', 401, 'UNAUTHORIZED'));
    return;
  }

  if (!req.user.isVerifiedStudent) {
    next(
      new AppError(
        'Vui lòng xác minh email sinh viên HUST để sử dụng tính năng này.',
        403,
        'VERIFIED_STUDENT_REQUIRED'
      )
    );
    return;
  }

  next();
}
