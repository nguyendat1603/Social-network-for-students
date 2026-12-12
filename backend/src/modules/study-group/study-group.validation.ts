import { AppError } from '../../common/errors/app.error';
import { isSafeHttpUrl } from '../../common/utils/external-url.util';
import { inputRecord, invalidInput } from '../../common/utils/request-input.util';
export { isSafeHttpUrl };
import {
  ApplyToStudyGroupDTO,
  CreateGroupDocumentDTO,
  CreateKanbanTaskDTO,
  CreateStudyGroupDTO,
  KanbanTaskStatus,
  RecruitmentSlotInput,
  ReviewGroupApplicationDTO,
  TargetGradeGoal,
  TransferGroupLeadDTO,
  UpdateKanbanTaskDTO,
  UpdateStudyGroupDTO,
} from './study-group.types';

const VALID_GRADES: TargetGradeGoal[] = ['A+', 'A', 'B+', 'PASS'];
const VALID_KANBAN_STATUSES: KanbanTaskStatus[] = ['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SEMESTER_RE = /^\d{4}\.[123]$/;

function validateOptionalDueDate(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') {
    throw new AppError('Định dạng hạn hoàn thành (dueDate) không hợp lệ', 400, 'VALIDATION_ERROR');
  }
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  const validShape = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:[0-5]\d)$/.test(trimmed);
  const day = new Date(`${trimmed.slice(0, 10)}T00:00:00.000Z`);
  if (!validShape || Number.isNaN(parsed.getTime()) || Number.isNaN(day.getTime()) ||
    day.toISOString().slice(0, 10) !== trimmed.slice(0, 10)) {
    throw new AppError('Hạn hoàn thành (dueDate) phải là ngày giờ ISO-8601 hợp lệ', 400, 'VALIDATION_ERROR');
  }
  return parsed.toISOString();
}

function parseSlots(rawSlots: unknown, maxMembers: number): RecruitmentSlotInput[] {
  if (!Array.isArray(rawSlots) || rawSlots.length > 14) invalidInput();
  const list = rawSlots.map(inputRecord);
  const slots: RecruitmentSlotInput[] = list
    .map((item: Record<string, unknown>) => ({
      roleName: typeof item.roleName === 'string' ? item.roleName.trim() : '',
      requiredSkills: Array.isArray(item.requiredSkills)
        ? item.requiredSkills.map((s) => String(s).trim()).filter(Boolean).slice(0, 12)
        : [],
      quantityNeeded: Number(item.quantityNeeded ?? 1),
    }))
    .filter((s) => s.roleName.length > 0);

  if (slots.length === 0) {
    throw new AppError(
      'Vui lòng thêm ít nhất 1 vị trí cần tuyển (ví dụ: Backend, Frontend, Embedded)',
      400,
      'VALIDATION_ERROR'
    );
  }

  for (const slot of slots) {
    if (!Number.isInteger(slot.quantityNeeded) || slot.quantityNeeded < 1 || slot.roleName.length > 80) {
      throw new AppError('Số lượng cần tuyển ở mỗi vị trí phải là số nguyên >= 1', 400, 'VALIDATION_ERROR');
    }
  }

  const totalSlots = slots.reduce((sum, s) => sum + s.quantityNeeded, 0);
  if (totalSlots > maxMembers - 1) {
    throw new AppError(
      `Tổng số vị trí tuyển (${totalSlots}) vượt quá sức chứa còn lại của nhóm (tối đa ${maxMembers - 1} thành viên ngoài Nhóm trưởng).`,
      400,
      'VALIDATION_ERROR'
    );
  }

  return slots;
}

// Deployed catalogs may use legacy integer IDs or UUIDs. Never coerce UUIDs to NaN.
export const validateStudyGroupCourseId = (value: unknown): string | number => {
  if (typeof value === 'string' && UUID_RE.test(value)) return value;
  if (
    (typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value))) &&
    Number.isSafeInteger(Number(value)) &&
    Number(value) > 0
  ) {
    return Number(value);
  }
  throw new AppError('Vui lòng chọn học phần hợp lệ cho nhóm đồ án', 400, 'VALIDATION_ERROR');
};

export const validateCreateStudyGroup = (body: Record<string, unknown>): CreateStudyGroupDTO => {
  const courseId = validateStudyGroupCourseId(body.courseId);
  if (typeof courseId !== 'string') invalidInput();
  const semester = typeof body.semester === 'string' ? body.semester.trim() : '2026.1';
  const groupName = typeof body.groupName === 'string' ? body.groupName.trim() : '';
  const projectTopic =
    typeof body.projectTopic === 'string' ? body.projectTopic.trim() : undefined;
  const targetGrade = (body.targetGrade as TargetGradeGoal) || 'A';
  const maxMembers = Number(body.maxMembers ?? 4);

  if (!SEMESTER_RE.test(semester)) {
    throw new AppError('Học kỳ phải có định dạng YYYY.1, YYYY.2 hoặc YYYY.3', 400, 'VALIDATION_ERROR');
  }
  if (!groupName || groupName.length < 3 || groupName.length > 150) {
    throw new AppError('Tên nhóm đồ án phải từ 3 đến 150 ký tự', 400, 'VALIDATION_ERROR');
  }
  if (!VALID_GRADES.includes(targetGrade)) {
    throw new AppError('Mục tiêu điểm số không hợp lệ', 400, 'VALIDATION_ERROR');
  }
  if (!Number.isInteger(maxMembers) || maxMembers < 2 || maxMembers > 15) {
    throw new AppError('Số lượng thành viên tối đa phải từ 2 đến 15', 400, 'VALIDATION_ERROR');
  }

  const slots = parseSlots(body.slots, maxMembers);

  return {
    courseId,
    semester,
    groupName,
    projectTopic,
    targetGrade,
    maxMembers,
    slots,
  };
};

export const validateUpdateStudyGroup = (body: Record<string, unknown>): UpdateStudyGroupDTO => {
  const dto: UpdateStudyGroupDTO = {};

  if (body.groupName !== undefined) {
    const name = typeof body.groupName === 'string' ? body.groupName.trim() : '';
    if (name.length < 3 || name.length > 150) {
      throw new AppError('Tên nhóm đồ án phải từ 3 đến 150 ký tự', 400, 'VALIDATION_ERROR');
    }
    dto.groupName = name;
  }

  if (body.projectTopic !== undefined) {
    dto.projectTopic =
      typeof body.projectTopic === 'string' && body.projectTopic.trim()
        ? body.projectTopic.trim()
        : null;
  }

  if (body.targetGrade !== undefined) {
    const grade = body.targetGrade as TargetGradeGoal;
    if (!VALID_GRADES.includes(grade)) {
      throw new AppError('Mục tiêu điểm số không hợp lệ', 400, 'VALIDATION_ERROR');
    }
    dto.targetGrade = grade;
  }

  if (body.maxMembers !== undefined) {
    const max = Number(body.maxMembers);
    if (!Number.isInteger(max) || max < 2 || max > 15) {
      throw new AppError('Số lượng thành viên tối đa phải từ 2 đến 15', 400, 'VALIDATION_ERROR');
    }
    dto.maxMembers = max;
  }

  if (body.isRecruiting !== undefined) {
    if (typeof body.isRecruiting !== 'boolean') {
      throw new AppError('Trạng thái tuyển thành viên không hợp lệ', 400, 'VALIDATION_ERROR');
    }
    dto.isRecruiting = body.isRecruiting;
  }

  if (body.slots !== undefined) {
    dto.slots = parseSlots(body.slots, dto.maxMembers ?? 15);
  }

  if (Object.keys(dto).length === 0) {
    throw new AppError('Cần cung cấp ít nhất một thông tin để cập nhật nhóm', 400, 'VALIDATION_ERROR');
  }

  return dto;
};

export const validateTransferLead = (body: Record<string, unknown>): TransferGroupLeadDTO => {
  const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId.trim() : '';
  if (!targetUserId || !UUID_RE.test(targetUserId)) {
    throw new AppError('Vui lòng chọn thành viên hợp lệ để chuyển quyền Nhóm trưởng', 400, 'VALIDATION_ERROR');
  }
  return { targetUserId };
};

export const validateApplyToStudyGroup = (body: Record<string, unknown>): ApplyToStudyGroupDTO => {
  const slotId = typeof body.slotId === 'string' ? body.slotId.trim() : '';
  const coverLetter = typeof body.coverLetter === 'string' ? body.coverLetter.trim() : '';
  const portfolioUrl =
    typeof body.portfolioUrl === 'string' ? body.portfolioUrl.trim() : undefined;

  if (!UUID_RE.test(slotId)) {
    throw new AppError('Vui lòng chọn vị trí ứng tuyển trong nhóm', 400, 'VALIDATION_ERROR');
  }
  if (!coverLetter || coverLetter.length < 10) {
    throw new AppError(
      'Lời giới thiệu / kỹ năng ứng tuyển phải từ 10 ký tự trở lên',
      400,
      'VALIDATION_ERROR'
    );
  }
  if (portfolioUrl && (portfolioUrl.length > 2048 || !isSafeHttpUrl(portfolioUrl))) {
    throw new AppError(
      'Đường dẫn Portfolio / GitHub phải bắt đầu bằng http:// hoặc https://',
      400,
      'VALIDATION_ERROR'
    );
  }

  return {
    slotId,
    coverLetter,
    portfolioUrl: portfolioUrl || undefined,
  };
};

export const validateReviewApplication = (
  body: Record<string, unknown>
): ReviewGroupApplicationDTO => {
  const status = body.status as 'APPROVED' | 'REJECTED';
  if (status !== 'APPROVED' && status !== 'REJECTED') {
    throw new AppError('Trạng thái duyệt đơn phải là APPROVED hoặc REJECTED', 400, 'VALIDATION_ERROR');
  }
  return { status };
};

export const validateCreateKanbanTask = (body: Record<string, unknown>): CreateKanbanTaskDTO => {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description =
    typeof body.description === 'string' ? body.description.trim() : undefined;
  const assigneeId =
    typeof body.assigneeId === 'string' && body.assigneeId.trim()
      ? body.assigneeId.trim()
      : null;
  const dueDate = validateOptionalDueDate(body.dueDate);
  if (assigneeId && !UUID_RE.test(assigneeId)) invalidInput();
  const status = (body.status as KanbanTaskStatus) || 'TODO';

  if (!title || title.length < 2 || title.length > 200) {
    throw new AppError('Tiêu đề công việc phải từ 2 đến 200 ký tự', 400, 'VALIDATION_ERROR');
  }
  if (!VALID_KANBAN_STATUSES.includes(status)) {
    throw new AppError('Cột trạng thái Kanban không hợp lệ', 400, 'VALIDATION_ERROR');
  }

  return {
    title,
    description,
    assigneeId,
    dueDate,
    status,
  };
};

export const validateUpdateKanbanTask = (body: Record<string, unknown>): UpdateKanbanTaskDTO => {
  const dto: UpdateKanbanTaskDTO = {};
  if (body.title !== undefined) {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (title.length < 2 || title.length > 200) {
      throw new AppError('Tiêu đề công việc phải từ 2 đến 200 ký tự', 400, 'VALIDATION_ERROR');
    }
    dto.title = title;
  }
  if (body.description !== undefined) {
    dto.description = typeof body.description === 'string' ? body.description.trim() : '';
  }
  if (body.status !== undefined) {
    if (typeof body.status !== 'string' || !VALID_KANBAN_STATUSES.includes(body.status as KanbanTaskStatus)) {
      throw new AppError('Cột trạng thái Kanban không hợp lệ', 400, 'VALIDATION_ERROR');
    }
    dto.status = body.status as KanbanTaskStatus;
  }
  if (body.assigneeId !== undefined) {
    dto.assigneeId =
      typeof body.assigneeId === 'string' && body.assigneeId.trim()
        ? body.assigneeId.trim()
        : null;
    if (dto.assigneeId && !UUID_RE.test(dto.assigneeId)) invalidInput();
  }
  if (body.dueDate !== undefined) {
    dto.dueDate = validateOptionalDueDate(body.dueDate);
  }
  if (body.positionOrder !== undefined) {
    if (typeof body.positionOrder !== 'number' || !Number.isInteger(body.positionOrder)
      || body.positionOrder < 0 || body.positionOrder > 1_000_000) invalidInput();
    dto.positionOrder = body.positionOrder;
  }
  if (!Object.keys(dto).length) invalidInput();
  return dto;
};

export const validateCreateGroupDocument = (
  body: Record<string, unknown>
): CreateGroupDocumentDTO => {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const fileUrl = typeof body.fileUrl === 'string' ? body.fileUrl.trim() : '';
  const fileName =
    typeof body.fileName === 'string' && body.fileName.trim()
      ? body.fileName.trim()
      : title
      ? title
      : 'group-document';
  const fileSizeBytes =
    typeof body.fileSizeBytes === 'number' && Number.isFinite(body.fileSizeBytes)
      ? Math.max(0, Math.floor(body.fileSizeBytes))
      : body.fileSizeBytes !== undefined && body.fileSizeBytes !== null && body.fileSizeBytes !== ''
      ? Math.max(0, Math.floor(Number(body.fileSizeBytes) || 0))
      : 0;

  if (!title || title.length < 2 || title.length > 200) {
    throw new AppError('Tên tài liệu phải từ 2 đến 200 ký tự', 400, 'VALIDATION_ERROR');
  }
  if (fileName.length > 255 || !Number.isSafeInteger(fileSizeBytes) || fileSizeBytes > 2_147_483_647) invalidInput();
  if (!fileUrl || fileUrl.length > 2048 || !isSafeHttpUrl(fileUrl)) {
    throw new AppError(
      'Đường dẫn tài liệu phải là URL hợp lệ bắt đầu bằng http:// hoặc https://',
      400,
      'VALIDATION_ERROR'
    );
  }

  return {
    title,
    fileUrl,
    fileName,
    fileSizeBytes,
  };
};
