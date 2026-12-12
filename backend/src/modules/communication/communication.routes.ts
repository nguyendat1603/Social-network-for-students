import { Router } from 'express';
import { authMiddleware } from '../../common/middlewares/auth.middleware';
import { verifiedStudentMiddleware } from '../../common/middlewares/verified-student.middleware';
import { communicationController } from './communication.controller';

const router = Router();

router.use(authMiddleware);

// Direct & Group Conversations (Verified Student required)
router.get('/conversations', verifiedStudentMiddleware, (req, res, next) =>
  communicationController.listConversations(req, res, next)
);
router.post('/conversations/direct', verifiedStudentMiddleware, (req, res, next) =>
  communicationController.startDirectConversation(req, res, next)
);
router.get(
  '/conversations/:conversationId/messages',
  verifiedStudentMiddleware,
  (req, res, next) => communicationController.listMessages(req, res, next)
);
router.post(
  '/conversations/:conversationId/messages',
  verifiedStudentMiddleware,
  (req, res, next) => communicationController.sendMessage(req, res, next)
);

// Notifications (Any authenticated ACTIVE/WARNED user)
router.get('/notifications', (req, res, next) =>
  communicationController.listNotifications(req, res, next)
);
router.patch('/notifications/read', (req, res, next) =>
  communicationController.markNotificationsRead(req, res, next)
);

export const communicationRoutes = router;
