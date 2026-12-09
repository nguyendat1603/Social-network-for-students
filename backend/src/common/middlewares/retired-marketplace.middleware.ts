import { Request, Response } from 'express';
import { sendError } from '../utils/response.util';

/** Compatibility tombstone: never queries or mutates the retired schema. */
export function retiredMarketplaceMiddleware(_req: Request, res: Response): void {
  sendError(res, 'Marketplace và Housing đã ngừng hỗ trợ.', 'FEATURE_RETIRED', 410);
}
