import express from 'express';
import cors from 'cors';
import { envConfig } from './config/env.config';
import { errorMiddleware } from './common/middlewares/error.middleware';
import { sendSuccess } from './common/utils/response.util';
import { identityRoutes } from './modules/identity/identity.routes';
import { feedRoutes } from './modules/feed/feed.routes';
import { studyGroupRoutes } from './modules/study-group/study-group.routes';
import { courseReviewRoutes } from './modules/course-review/course-review.routes';
import { resourceHubRoutes } from './modules/resource-hub/resource-hub.routes';
import { retiredMarketplaceMiddleware } from './common/middlewares/retired-marketplace.middleware';
import { communicationRoutes } from './modules/communication/communication.routes';
import { moderationRoutes } from './modules/moderation/moderation.routes';
import { authMiddleware } from './common/middlewares/auth.middleware';
import { verifiedStudentMiddleware } from './common/middlewares/verified-student.middleware';

const app = express();
// Never trust arbitrary Forwarded/X-Forwarded-For values for identity rate limits.
if (envConfig.trustedProxyCidrs?.length) app.set('trust proxy', envConfig.trustedProxyCidrs);

app.use(
  cors({
    origin: envConfig.corsOrigin,
    credentials: true,
  })
);
// Health Check Endpoint
app.get('/api/v1/health', (_req, res) => {
  sendSuccess(res, {
    service: 'mxh-hssv-backend',
    phase: 'Shared development baseline - 5 business modules (implementation in progress)',
    database: 'Supabase Online PostgreSQL',
    timestamp: new Date().toISOString(),
  });
});

// Module 1: Identity & Student Verification
app.use('/api/v1/identity', express.json({ limit: '32kb', inflate: false }), identityRoutes);
app.use(express.json({ limit: '10mb' }));

// Module 2: Academic Discussion & Feed
app.use('/api/v1/feed', feedRoutes);

// Module 3: Study Group & Team Matching
// M1 boundary for existing Dev 2 contracts; domain membership/participant checks remain in Dev 2 code.
app.use('/api/v1/study-groups', (req, res, next) => {
  if (['GET', 'HEAD'].includes(req.method) && req.path === '/') return next();
  authMiddleware(req, res, error => error ? next(error) : verifiedStudentMiddleware(req, res, next));
});
app.use('/api/v1/study-groups', studyGroupRoutes);

// Module 4: Course Review & Peer Q&A
app.use('/api/v1/course-reviews', courseReviewRoutes);

// Module 5: Document & Resource Hub
app.use('/api/v1/resources', resourceHubRoutes);

// Retired API prefix, including all historical item/housing operations.
app.use('/api/v1/marketplace', retiredMarketplaceMiddleware);

// Module 7: Realtime Communication & Notifications
app.use('/api/v1/communication/conversations', authMiddleware, verifiedStudentMiddleware);
app.use('/api/v1/communication', communicationRoutes);

// Module 8: Moderation & Reputation System
app.use('/api/v1/moderation', moderationRoutes);

// Global Error Handler
app.use(errorMiddleware);

export default app;
