import { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../common/utils/response.util';
import { communicationService } from './communication.service';
import { inputRecord, queryInt, queryText, UUID_INPUT, invalidInput } from '../../common/utils/request-input.util';
import {
  validateSendMessage,
  validateStartDirectConversation,
} from './communication.validation';

export class CommunicationController {
  async listConversations(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const conversations = await communicationService.listMyConversations(userId);
      sendSuccess(res, conversations);
    } catch (error) {
      next(error);
    }
  }

  async startDirectConversation(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const dto = validateStartDirectConversation(inputRecord(req.body));
      const conversation = await communicationService.startDirectConversation(userId, dto);
      sendSuccess(res, conversation, null, 201);
    } catch (error) {
      next(error);
    }
  }

  async listMessages(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const conversationId = String(req.params.conversationId);
      const cursor = queryText(req.query.cursor, 85, /.+/);
      const limit = queryInt(req.query.limit, 50, 50);
      const result = await communicationService.listMessages(
        conversationId,
        userId,
        cursor,
        limit
      );
      sendSuccess(res, result.items, result.meta);
    } catch (error) {
      next(error);
    }
  }

  async sendMessage(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const conversationId = String(req.params.conversationId);
      const dto = validateSendMessage(inputRecord(req.body));
      const message = await communicationService.sendMessage(conversationId, userId, dto);
      sendSuccess(res, message, null, 201);
    } catch (error) {
      next(error);
    }
  }

  async listNotifications(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const limit = queryInt(req.query.limit, 30, 50);
      const page = queryInt(req.query.page, 1, 1_000_000);
      const unread = queryText(req.query.unread, 5, /^(true|false)$/) === 'true';
      const result = await communicationService.listNotifications(userId, limit, page, unread);
      sendSuccess(res, result, { page, limit, total: result.total });
    } catch (error) {
      next(error);
    }
  }

  async markNotificationsRead(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const body = inputRecord(req.body ?? {});
      if (Object.keys(body).some(key => key !== 'notificationId')) invalidInput();
      const notificationId = queryText(body.notificationId, 36, UUID_INPUT);
      const result = await communicationService.markNotificationsRead(userId, notificationId);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  }
}

export const communicationController = new CommunicationController();
