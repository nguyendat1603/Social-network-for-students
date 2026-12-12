import { Router } from 'express';
import { authMiddleware } from '../../common/middlewares/auth.middleware';
import { verifiedStudentMiddleware } from '../../common/middlewares/verified-student.middleware';
import { requireRoles } from '../../common/middlewares/role.middleware';
import { UserRole } from '../../common/constants/roles.constant';
import { moderationController } from './moderation.controller';

const router = Router();

router.use(authMiddleware);

// Simplified Academic Karma (Student-facing)
router.get('/karma/me', (req, res, next) => moderationController.getMyKarma(req, res, next));
router.get('/karma/history', (req, res, next) => moderationController.getMyKarmaHistory(req, res, next));
router.get('/karma/privileges', (req, res, next) => moderationController.getMyPrivileges(req, res, next));
router.get('/karma/leaderboard', (req, res, next) => moderationController.getLeaderboard(req, res, next));

// Reporting (Verified students)
router.post('/reports', verifiedStudentMiddleware, (req, res, next) =>
  moderationController.submitReport(req, res, next)
);

// Staff Administration & Moderation Area
router.use('/admin', requireRoles(UserRole.MODERATOR, UserRole.ADMIN));

// M5.1 & M5.2: Report queue, content lifecycle moderation & controlled anonymous tracing
router.get('/admin/queue', (req, res, next) => moderationController.getModerationQueue(req, res, next));
router.patch('/admin/queue/:targetType/:targetId/resolve', (req, res, next) =>
  moderationController.resolveReports(req, res, next)
);
router.post('/admin/content/:targetType/:targetId/moderate', (req, res, next) =>
  moderationController.moderateContent(req, res, next)
);
router.post('/admin/trace-anonymous', (req, res, next) =>
  moderationController.traceAnonymousAuthor(req, res, next)
);
router.post('/admin/actions', (req, res, next) =>
  moderationController.executeDirectAction(req, res, next)
);
router.get('/admin/actions', (req, res, next) =>
  moderationController.listModerationActions(req, res, next)
);

// M5.5: Administrative audit logs (role-scoped inside RPC)
router.get('/admin/audit-logs', (req, res, next) =>
  moderationController.listAuditLogs(req, res, next)
);

// M5.3: User administration, sanctions & restoration
router.get('/admin/users', (req, res, next) => moderationController.listUsers(req, res, next));
router.post('/admin/users/:userId/sanction', (req, res, next) =>
  moderationController.sanctionUser(req, res, next)
);
router.post('/admin/users/:userId/restore', (req, res, next) =>
  moderationController.restoreUser(req, res, next)
);

// M5.2: Auto-moderation threshold settings (read for staff, write ADMIN-only)
router.get('/admin/settings', (req, res, next) =>
  moderationController.getAutoModSettings(req, res, next)
);
router.patch('/admin/settings/:reasonCode', requireRoles(UserRole.ADMIN), (req, res, next) =>
  moderationController.updateAutoModSetting(req, res, next)
);

// M5.4: Academic catalog administration (ADMIN-only)
router.use('/admin/catalog', requireRoles(UserRole.ADMIN));
router.get('/admin/catalog', (req, res, next) =>
  moderationController.listCatalogAdmin(req, res, next)
);
router.post('/admin/catalog/faculties', (req, res, next) =>
  moderationController.createFaculty(req, res, next)
);
router.patch('/admin/catalog/faculties/:id', (req, res, next) =>
  moderationController.updateFaculty(req, res, next)
);
router.post('/admin/catalog/faculties/:id/archive', (req, res, next) =>
  moderationController.archiveFaculty(req, res, next)
);
router.post('/admin/catalog/faculties/:id/restore', (req, res, next) =>
  moderationController.restoreFaculty(req, res, next)
);
router.post('/admin/catalog/courses', (req, res, next) =>
  moderationController.createCourse(req, res, next)
);
router.patch('/admin/catalog/courses/:id', (req, res, next) =>
  moderationController.updateCourse(req, res, next)
);
router.post('/admin/catalog/courses/:id/archive', (req, res, next) =>
  moderationController.archiveCourse(req, res, next)
);
router.post('/admin/catalog/courses/:id/restore', (req, res, next) =>
  moderationController.restoreCourse(req, res, next)
);
router.post('/admin/catalog/lecturers', (req, res, next) =>
  moderationController.createLecturer(req, res, next)
);
router.patch('/admin/catalog/lecturers/:id', (req, res, next) =>
  moderationController.updateLecturer(req, res, next)
);
router.post('/admin/catalog/lecturers/:id/archive', (req, res, next) =>
  moderationController.archiveLecturer(req, res, next)
);
router.post('/admin/catalog/lecturers/:id/restore', (req, res, next) =>
  moderationController.restoreLecturer(req, res, next)
);

export const moderationRoutes = router;
