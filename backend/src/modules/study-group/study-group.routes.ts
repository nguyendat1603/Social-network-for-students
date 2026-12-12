import { Router } from 'express';
import { authMiddleware } from '../../common/middlewares/auth.middleware';
import { verifiedStudentMiddleware } from '../../common/middlewares/verified-student.middleware';
import { studyGroupController } from './study-group.controller';

const router = Router();

router.use(authMiddleware);

// Discovery (M4.1): any authenticated student (ACTIVE/WARNED)
router.get('/', (req, res, next) => studyGroupController.listStudyGroups(req, res, next));

// Group creation, management, recruitment, workspace, members, Kanban & group documents (Verified required)
router.post('/', verifiedStudentMiddleware, (req, res, next) =>
  studyGroupController.createStudyGroup(req, res, next)
);
router.patch('/:groupId', verifiedStudentMiddleware, (req, res, next) =>
  studyGroupController.updateStudyGroup(req, res, next)
);
router.post('/:groupId/apply', verifiedStudentMiddleware, (req, res, next) =>
  studyGroupController.applyToStudyGroup(req, res, next)
);
router.patch(
  '/:groupId/applications/:applicationId',
  verifiedStudentMiddleware,
  (req, res, next) => studyGroupController.reviewApplication(req, res, next)
);
router.get('/:groupId/workspace', verifiedStudentMiddleware, (req, res, next) =>
  studyGroupController.getWorkspace(req, res, next)
);
router.post('/:groupId/leave', verifiedStudentMiddleware, (req, res, next) =>
  studyGroupController.leaveGroup(req, res, next)
);
router.delete(
  '/:groupId/members/:memberUserId',
  verifiedStudentMiddleware,
  (req, res, next) => studyGroupController.removeMember(req, res, next)
);
router.post('/:groupId/transfer-lead', verifiedStudentMiddleware, (req, res, next) =>
  studyGroupController.transferLead(req, res, next)
);
router.post('/:groupId/tasks', verifiedStudentMiddleware, (req, res, next) =>
  studyGroupController.createKanbanTask(req, res, next)
);
router.patch('/:groupId/tasks/:taskId', verifiedStudentMiddleware, (req, res, next) =>
  studyGroupController.updateKanbanTask(req, res, next)
);
router.delete('/:groupId/tasks/:taskId', verifiedStudentMiddleware, (req, res, next) =>
  studyGroupController.deleteKanbanTask(req, res, next)
);
router.get('/:groupId/documents', verifiedStudentMiddleware, (req, res, next) =>
  studyGroupController.listGroupDocuments(req, res, next)
);
router.post('/:groupId/documents', verifiedStudentMiddleware, (req, res, next) =>
  studyGroupController.uploadGroupDocument(req, res, next)
);
router.delete('/:groupId/documents/:docId', verifiedStudentMiddleware, (req, res, next) =>
  studyGroupController.deleteGroupDocument(req, res, next)
);

export const studyGroupRoutes = router;
