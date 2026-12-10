const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { createTypeScriptLoader } = require('../../../scripts/test-typescript.cjs');

const root = path.resolve(__dirname, '../../src');

function makeLoader(overrides = {}) {
  return createTypeScriptLoader(
    {
      [path.join(root, 'config/env.config.ts')]: {
        envConfig: { jwtAccessSecret: '11'.repeat(32), identityPepper: '22'.repeat(32) },
      },
      ...overrides,
    },
    { Buffer }
  );
}

test('M3 validation enforces strict http/https URLs, optional fileSize, and non-empty PATCH payloads', () => {
  const load = makeLoader();
  const v = load(path.join(root, 'modules/resource-hub/resource-hub.validation.ts'));

  assert.equal(v.isSafeHttpUrl('https://docs.example.invalid/slide.pdf'), true);
  assert.equal(v.isSafeHttpUrl('http://ocw.example.invalid/notes.pdf'), true);
  for (const bad of ['javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', 'ftp://example.invalid/a.pdf', 'not-a-url']) {
    assert.equal(v.isSafeHttpUrl(bad), false, `expected ${bad} to be rejected`);
  }

  const validUpload = v.uploadDocumentSchema.safeParse({
    facultyId: randomUUID(),
    courseId: randomUUID(),
    semester: '2025.2',
    docType: 'LECTURE_SLIDE',
    title: 'Slide tuần 1 - Giải tích',
    fileUrl: 'https://drive.example.invalid/file/abc',
    fileName: 'Tuan1.pdf',
  });
  assert.equal(validUpload.success, true);
  assert.equal(validUpload.data.fileSize, 0);

  const badUpload = v.uploadDocumentSchema.safeParse({
    facultyId: randomUUID(),
    courseId: randomUUID(),
    semester: '2025.2',
    docType: 'LECTURE_SLIDE',
    title: 'Slide XSS',
    fileUrl: 'javascript:alert(1)',
    fileName: 'xss.pdf',
  });
  assert.equal(badUpload.success, false);

  assert.equal(v.updateDocumentSchema.safeParse({}).success, false);
  assert.equal(
    v.updateDocumentSchema.safeParse({ title: 'Tên mới hợp lệ', fileUrl: 'https://docs.example.invalid/v2.pdf' }).success,
    true
  );
  assert.equal(
    v.updateDocumentSchema.safeParse({ fileUrl: 'javascript:void(0)' }).success,
    false
  );
});

test('M3 repository returns 404 COURSE_NOT_FOUND for unknown courseCode and rejects faculty/course mismatch', async () => {
  const courseId = randomUUID();
  const facultyA = randomUUID();
  const facultyB = randomUUID();

  const db = {
    from(table) {
      const filters = {};
      const q = {
        select: () => q,
        eq: (k, val) => { filters[k] = val; return q; },
        ilike: (k, val) => { filters[k] = val; return q; },
        maybeSingle: async () => {
          if (table === 'courses' && filters.code === 'UNKNOWN999') {
            return { data: null, error: null };
          }
          if (table === 'courses' && filters.id === courseId) {
            return { data: { id: courseId, faculty_id: facultyA }, error: null };
          }
          return { data: null, error: null };
        },
      };
      return q;
    },
  };

  const load = makeLoader({
    [path.join(root, 'database/index.ts')]: { supabase: db },
  });
  const { resourceHubRepository } = load(path.join(root, 'modules/resource-hub/resource-hub.repository.ts'));

  await assert.rejects(
    () => resourceHubRepository.listDocuments({ courseCode: 'UNKNOWN999' }),
    (err) => err.statusCode === 404 && err.code === 'COURSE_NOT_FOUND'
  );

  await assert.rejects(
    () => resourceHubRepository.assertFacultyCourseMatch(facultyB, courseId),
    (err) => err.statusCode === 400 && err.code === 'FACULTY_COURSE_MISMATCH'
  );

  await resourceHubRepository.assertFacultyCourseMatch(facultyA, courseId);
});

test('M3.4 download works without Karma quota gate, records unique download once, and blocks unsafe URLs', async () => {
  const docId = randomUUID();
  const uploaderId = randomUUID();
  const studentId = randomUUID();
  const downloads = [];
  let docRow = {
    id: docId,
    uploader_id: uploaderId,
    title: 'Đề cương IT3080',
    file_name: 'IT3080.pdf',
    file_url: 'https://storage.example.invalid/IT3080.pdf',
    preview_url: null,
    download_count: 0,
    status: 'PUBLISHED',
  };

  const db = {
    from(table) {
      const state = { filters: {}, head: false, insertPayload: null, updatePayload: null };
      const q = {
        select: (_fields, opts) => { state.head = Boolean(opts?.head); return q; },
        eq: (k, v) => { state.filters[k] = v; return q; },
        limit: () => q,
        insert: (payload) => {
          if (table === 'document_downloads') downloads.push(payload);
          return Promise.resolve({ error: null });
        },
        update: (payload) => {
          state.updatePayload = payload;
          return {
            eq: async () => {
              if (table === 'documents') docRow = { ...docRow, ...payload };
              return { error: null };
            },
          };
        },
        maybeSingle: async () => {
          if (table === 'documents') {
            if (state.filters.id === docRow.id && state.filters.status === docRow.status) {
              return { data: docRow, error: null };
            }
            return { data: null, error: null };
          }
          if (table === 'document_downloads') {
            const hit = downloads.find(
              (d) => d.document_id === state.filters.document_id && d.user_id === state.filters.user_id
            );
            return { data: hit ? { id: 'dl-1' } : null, error: null };
          }
          return { data: null, error: null };
        },
        then: (resolve) => {
          if (table === 'document_downloads' && state.head) {
            return resolve({ count: downloads.length, error: null });
          }
          return resolve({ data: null, error: null });
        },
      };
      return q;
    },
  };

  const load = makeLoader({
    [path.join(root, 'database/index.ts')]: { supabase: db },
  });
  const { pdfPreviewService } = load(path.join(root, 'modules/resource-hub/services/pdf-preview.service.ts'));

  // First download by non-uploader succeeds with zero Karma lookup and increments count
  const first = await pdfPreviewService.authorizeAndRecordDownload(docId, studentId);
  assert.equal(first.downloadCount, 1);
  assert.equal(first.isExternalHost, true);
  assert.equal(downloads.length, 1);

  // Repeat download by same student does not duplicate row or over-increment
  const second = await pdfPreviewService.authorizeAndRecordDownload(docId, studentId);
  assert.equal(second.downloadCount, 1);
  assert.equal(downloads.length, 1);

  // Unsafe URL stored in DB is rejected before returning link
  docRow = { ...docRow, file_url: 'javascript:alert(1)' };
  await assert.rejects(
    () => pdfPreviewService.authorizeAndRecordDownload(docId, studentId),
    (err) => err.statusCode === 400 && err.code === 'INVALID_RESOURCE_URL'
  );
});

test('M3.5 document voting blocks non-PUBLISHED docs and records one-time DOCUMENT_UPVOTED without self-reward', async () => {
  const docId = randomUUID();
  const uploaderId = randomUUID();
  const voterId = randomUUID();
  const votes = [];
  const karmaEvents = [];
  let docStatus = 'HIDDEN_PENDING_REVIEW';

  const db = {
    from(table) {
      const state = { filters: {}, head: false };
      const q = {
        select: (_f, opts) => { state.head = Boolean(opts?.head); return q; },
        eq: (k, v) => { state.filters[k] = v; return q; },
        insert: async (payload) => {
          votes.push({ id: randomUUID(), ...payload });
          return { error: null };
        },
        update: (payload) => ({
          eq: async (_k, id) => {
            if (table === 'document_votes') {
              const target = votes.find((v) => v.id === id);
              if (target) Object.assign(target, payload);
            }
            return { error: null };
          },
        }),
        delete: () => ({
          eq: async (_k, id) => {
            const idx = votes.findIndex((v) => v.id === id);
            if (idx >= 0) votes.splice(idx, 1);
            return { error: null };
          },
        }),
        maybeSingle: async () => {
          if (table === 'documents') {
            return {
              data: { id: docId, uploader_id: uploaderId, status: docStatus, upvote_count: 0, downvote_count: 0 },
              error: null,
            };
          }
          if (table === 'document_votes') {
            const hit = votes.find((v) => v.document_id === state.filters.document_id && v.user_id === state.filters.user_id);
            return { data: hit || null, error: null };
          }
          return { data: null, error: null };
        },
        then: (resolve) => {
          if (table === 'document_votes' && state.head) {
            const count = votes.filter(
              (v) => v.document_id === state.filters.document_id && v.vote_type === state.filters.vote_type
            ).length;
            return resolve({ count, error: null });
          }
          return resolve({ data: null, error: null });
        },
      };
      return q;
    },
  };

  const load = makeLoader({
    [path.join(root, 'database/index.ts')]: { supabase: db },
    [path.join(root, 'modules/moderation/services/academic-karma.service.ts')]: {
      academicKarmaService: {
        recordKarmaTransaction: async (tx) => { karmaEvents.push(tx); },
      },
    },
  });
  const { documentRatingService } = load(path.join(root, 'modules/resource-hub/services/document-rating.service.ts'));

  // Hidden doc cannot be voted
  await assert.rejects(
    () => documentRatingService.voteDocument(docId, voterId, 'UPVOTE'),
    (err) => err.statusCode === 404 && err.code === 'DOCUMENT_NOT_FOUND'
  );

  // Published doc: self-upvote does NOT grant karma
  docStatus = 'PUBLISHED';
  const selfVote = await documentRatingService.voteDocument(docId, uploaderId, 'UPVOTE');
  assert.equal(selfVote.upvote_count, 1);
  assert.equal(karmaEvents.length, 0);

  // Another student upvotes -> grants DOCUMENT_UPVOTED
  const peerVote = await documentRatingService.voteDocument(docId, voterId, 'UPVOTE');
  assert.equal(peerVote.upvote_count, 2);
  assert.equal(karmaEvents.length, 1);
  assert.equal(karmaEvents[0].actionType, 'DOCUMENT_UPVOTED');
  assert.equal(karmaEvents[0].userId, uploaderId);
  assert.equal(karmaEvents[0].actorUserId, voterId);
});

test('M3.6 own-document edit/soft-delete enforces ownership, review lock, soft status=DELETED, and MSSV redaction', async () => {
  const docId = randomUUID();
  const ownerId = randomUUID();
  const outsiderId = randomUUID();
  let deletedCalled = false;
  let storedDoc = {
    id: docId,
    uploader_id: ownerId,
    faculty_id: randomUUID(),
    course_id: randomUUID(),
    semester: '2025.2',
    doc_type: 'SUMMARY_NOTE',
    title: 'Tóm tắt môn học',
    file_url: 'https://docs.example.invalid/note.pdf',
    file_name: 'note.pdf',
    file_size: 0,
    status: 'HIDDEN_PENDING_REVIEW',
  };

  const db = {
    from(table) {
      const state = { selectFields: '' };
      const q = {
        select: (fields) => { state.selectFields = fields || ''; return q; },
        eq: () => q,
        neq: () => q,
        in: async () => {
          assert.equal(state.selectFields.includes('student_code'), false, 'must never select student_code');
          return {
            data: [{ user_id: ownerId, full_name: 'Nguyễn Văn A', avatar_url: null }],
            error: null,
          };
        },
        update: (payload) => {
          storedDoc = { ...storedDoc, ...payload };
          return q;
        },
        delete: () => {
          deletedCalled = true;
          return q;
        },
        maybeSingle: async () => ({ data: storedDoc, error: null }),
        single: async () => ({ data: storedDoc, error: null }),
      };
      return q;
    },
  };

  const load = makeLoader({
    [path.join(root, 'database/index.ts')]: { supabase: db },
  });
  const { resourceHubService } = load(path.join(root, 'modules/resource-hub/resource-hub.service.ts'));

  // Outsider blocked from editing or removing
  await assert.rejects(
    () => resourceHubService.updateOwnedResource(docId, outsiderId, { title: 'Hacked' }),
    (err) => err.statusCode === 403 && err.code === 'FORBIDDEN'
  );
  await assert.rejects(
    () => resourceHubService.deleteOwnedResource(docId, outsiderId),
    (err) => err.statusCode === 403 && err.code === 'FORBIDDEN'
  );

  // Owner cannot edit while HIDDEN_PENDING_REVIEW
  await assert.rejects(
    () => resourceHubService.updateOwnedResource(docId, ownerId, { title: 'Sửa khi đang ẩn' }),
    (err) => err.statusCode === 409 && err.code === 'DOCUMENT_UNDER_REVIEW'
  );

  // Owner CAN soft-delete -> sets status = 'DELETED' without hard delete
  const removed = await resourceHubService.deleteOwnedResource(docId, ownerId);
  assert.equal(removed.deleted, true);
  assert.equal(removed.status, 'DELETED');
  assert.equal(storedDoc.status, 'DELETED');
  assert.equal(deletedCalled, false);
});
