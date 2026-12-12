import { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../common/utils/response.util';
import { resourceHubService } from './resource-hub.service';
import { DocumentType } from './resource-hub.types';
import { queryInt, queryText, UUID_INPUT } from '../../common/utils/request-input.util';
import {
  documentVoteSchema,
  updateDocumentSchema,
  uploadDocumentSchema,
} from './resource-hub.validation';

export class ResourceHubController {
  async getHierarchy(
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const tree = await resourceHubService.getHierarchyTree();
      sendSuccess(res, tree);
    } catch (err) {
      next(err);
    }
  }

  async listResources(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const result = await resourceHubService.listResources({
        facultyId: queryText(req.query.facultyId, 36, UUID_INPUT),
        courseId: queryText(req.query.courseId, 36, UUID_INPUT),
        courseCode: queryText(req.query.courseCode, 20, /^[A-Z0-9][A-Z0-9._-]*$/i),
        semester: queryText(req.query.semester, 6, /^\d{4}\.[123]$/),
        docType: queryText(req.query.docType, 32, /^(MIDTERM_EXAM|FINAL_EXAM|ASSIGNMENT_PROJECT|LECTURE_SLIDE|SUMMARY_NOTE)$/) as DocumentType | undefined,
        q: queryText(req.query.q, 200),
        page: queryInt(req.query.page, 1, 1_000_000),
        limit: queryInt(req.query.limit, 20, 50),
      });
      sendSuccess(res, result.items, result.meta);
    } catch (err) {
      next(err);
    }
  }

  async listMyResources(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const page = queryInt(req.query.page, 1, 1_000_000);
      const limit = queryInt(req.query.limit, 20, 50);
      const result = await resourceHubService.listMyResources(
        req.user!.userId,
        page,
        limit
      );
      sendSuccess(res, result.items, result.meta);
    } catch (err) {
      next(err);
    }
  }

  async uploadResource(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const input = uploadDocumentSchema.parse(req.body);
      const created = await resourceHubService.uploadResource(
        req.user!.userId,
        input
      );
      sendSuccess(res, created, null, 201);
    } catch (err) {
      next(err);
    }
  }

  async getDetail(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const docId = String(req.params.docId);
      const doc = await resourceHubService.getResourceDetail(docId);
      sendSuccess(res, doc);
    } catch (err) {
      next(err);
    }
  }

  async updateOwnedResource(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const docId = String(req.params.docId);
      const input = updateDocumentSchema.parse(req.body);
      const updated = await resourceHubService.updateOwnedResource(
        docId,
        req.user!.userId,
        input
      );
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }

  async deleteOwnedResource(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const docId = String(req.params.docId);
      const result = await resourceHubService.deleteOwnedResource(
        docId,
        req.user!.userId
      );
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }

  async downloadResource(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const docId = String(req.params.docId);
      const result = await resourceHubService.downloadResource(
        docId,
        req.user!.userId
      );
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }

  async voteResource(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const docId = String(req.params.docId);
      const { voteType } = documentVoteSchema.parse(req.body);
      const result = await resourceHubService.voteResource(
        docId,
        req.user!.userId,
        voteType
      );
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
}

export const resourceHubController = new ResourceHubController();
