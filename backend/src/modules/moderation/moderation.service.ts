import { academicKarmaService } from './services/academic-karma.service';
import { privilegeUnlockService } from './services/privilege-unlock.service';
import { reportEngineService } from './services/report-engine.service';
import { userAdminService } from './services/user-admin.service';
import { catalogAdminService } from './services/catalog-admin.service';
import { moderationRepository } from './moderation.repository';
import {
  AdminUserListQuery,
  AuditLogsQuery,
  CatalogArchiveDTO,
  CatalogListQuery,
  DirectContentModerationDTO,
  ExecuteModerationActionDTO,
  KarmaHistoryQuery,
  KarmaLeaderboardQuery,
  ModerationQueueQuery,
  ResolveReportDTO,
  RestoreUserDTO,
  SanctionUserDTO,
  SaveCourseDTO,
  SaveFacultyDTO,
  SaveLecturerDTO,
  SubmitReportDTO,
  TraceAnonymousAuthorDTO,
  UpdateAutoModSettingDTO,
} from './moderation.types';

export class ModerationService {
  getMyKarma(userId: string, query?: KarmaHistoryQuery) {
    return academicKarmaService.getMyKarmaSummary(userId, query);
  }

  getMyKarmaHistory(userId: string, query: KarmaHistoryQuery) {
    return academicKarmaService.getMyKarmaHistory(userId, query);
  }

  getMyPrivileges(userId: string) {
    return privilegeUnlockService.getUserPrivileges(userId);
  }

  getLeaderboard(query: KarmaLeaderboardQuery) {
    return academicKarmaService.getKarmaLeaderboard(query);
  }

  submitReport(reporterId: string, dto: SubmitReportDTO) {
    return reportEngineService.submitReport(reporterId, dto);
  }

  getModerationQueue(actorId: string, query: ModerationQueueQuery) {
    return reportEngineService.getModerationQueue(actorId, query);
  }

  resolveReports(
    moderatorId: string,
    targetType: string,
    targetId: string,
    dto: ResolveReportDTO
  ) {
    return reportEngineService.resolveReportsForTarget(moderatorId, targetType, targetId, dto);
  }

  moderateContent(
    moderatorId: string,
    targetType: string,
    targetId: string,
    dto: DirectContentModerationDTO
  ) {
    return reportEngineService.moderateContent(moderatorId, targetType, targetId, dto);
  }

  traceAnonymousAuthor(moderatorId: string, dto: TraceAnonymousAuthorDTO) {
    return reportEngineService.traceAnonymousAuthor(moderatorId, dto);
  }

  executeDirectAction(moderatorId: string, dto: ExecuteModerationActionDTO) {
    return reportEngineService.executeDirectAction(moderatorId, dto);
  }

  listModerationActions(actorId: string, page?: number, limit?: number) {
    return reportEngineService.listModerationActions(actorId, page, limit);
  }

  listAuditLogs(actorId: string, query: AuditLogsQuery) {
    return reportEngineService.listAuditLogs(actorId, query);
  }

  listUsers(actorId: string, query: AdminUserListQuery) {
    return userAdminService.listUsers(actorId, query);
  }

  sanctionUser(actorId: string, targetUserId: string, dto: SanctionUserDTO) {
    return userAdminService.sanctionUser(actorId, targetUserId, dto);
  }

  restoreUser(actorId: string, targetUserId: string, dto: RestoreUserDTO) {
    return userAdminService.restoreUser(actorId, targetUserId, dto);
  }

  getAutoModSettings(actorId: string) {
    return moderationRepository.getAutoModSettings(actorId);
  }

  updateAutoModSetting(
    actorId: string,
    reasonCode: string,
    dto: UpdateAutoModSettingDTO
  ) {
    return moderationRepository.updateAutoModSetting(
      actorId,
      reasonCode,
      dto.thresholdCount,
      dto.isEnabled,
      dto.reason
    );
  }

  listCatalogAdmin(actorId: string, query: CatalogListQuery) {
    return catalogAdminService.listCatalog(actorId, query);
  }

  createFaculty(actorId: string, dto: SaveFacultyDTO) {
    return catalogAdminService.createFaculty(actorId, dto);
  }

  updateFaculty(actorId: string, id: string, dto: SaveFacultyDTO) {
    return catalogAdminService.updateFaculty(actorId, id, dto);
  }

  archiveFaculty(actorId: string, id: string, dto: CatalogArchiveDTO) {
    return catalogAdminService.archiveFaculty(actorId, id, dto);
  }

  restoreFaculty(actorId: string, id: string, dto: CatalogArchiveDTO) {
    return catalogAdminService.restoreFaculty(actorId, id, dto);
  }

  createCourse(actorId: string, dto: SaveCourseDTO) {
    return catalogAdminService.createCourse(actorId, dto);
  }

  updateCourse(actorId: string, id: string, dto: SaveCourseDTO) {
    return catalogAdminService.updateCourse(actorId, id, dto);
  }

  archiveCourse(actorId: string, id: string, dto: CatalogArchiveDTO) {
    return catalogAdminService.archiveCourse(actorId, id, dto);
  }

  restoreCourse(actorId: string, id: string, dto: CatalogArchiveDTO) {
    return catalogAdminService.restoreCourse(actorId, id, dto);
  }

  createLecturer(actorId: string, dto: SaveLecturerDTO) {
    return catalogAdminService.createLecturer(actorId, dto);
  }

  updateLecturer(actorId: string, id: string, dto: SaveLecturerDTO) {
    return catalogAdminService.updateLecturer(actorId, id, dto);
  }

  archiveLecturer(actorId: string, id: string, dto: CatalogArchiveDTO) {
    return catalogAdminService.archiveLecturer(actorId, id, dto);
  }

  restoreLecturer(actorId: string, id: string, dto: CatalogArchiveDTO) {
    return catalogAdminService.restoreLecturer(actorId, id, dto);
  }
}

export const moderationService = new ModerationService();
