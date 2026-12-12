const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { createTypeScriptLoader } = require('../../../scripts/test-typescript.cjs');
const root = path.resolve(__dirname, '../../src');

// Transactional vote/download behavior, visibility/ownership and soft-removal
// invariants formerly simulated through table mocks belong to the real SQL/RPC
// integration suite; these unit tests intentionally assert only the RPC seam.
function harness() {
  const calls = [];
  const load = createTypeScriptLoader({
    [path.join(root, 'config/env.config.ts')]: { envConfig: { jwtAccessSecret: '11'.repeat(32), identityPepper: '22'.repeat(32) } },
    [path.join(root, 'database/index.ts')]: { supabase: { rpc: async (name, args) => {
      calls.push({ name, args: structuredClone(args) });
      if (name === 'campus_document_download') return { data: { downloadUrl: 'https://academic.invalid/example', previewUrl: null }, error: null };
      if (name === 'campus_resource_save' && args.p_remove) return { data: { id: args.p_document, status: 'DELETED', deleted: true }, error: null };
      return { data: { items: [], meta: { page: 1, limit: 20, total: 0 } }, error: null };
    } } },
  }, { Buffer });
  return { load, calls };
}

test('M3 validation enforces safe URL-first metadata and non-empty updates', () => {
  const v = harness().load(path.join(root, 'modules/resource-hub/resource-hub.validation.ts'));
  assert.equal(v.isSafeHttpUrl('https://docs.example.invalid/file.pdf'), true);
  for (const url of ['javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', 'ftp://example.invalid/a']) assert.equal(v.isSafeHttpUrl(url), false);
  const valid = v.uploadDocumentSchema.safeParse({ facultyId: randomUUID(), courseId: randomUUID(), semester: '2025.2', docType: 'LECTURE_SLIDE', title: 'Notes', fileUrl: 'https://docs.example.invalid/a', fileName: 'a.pdf' });
  assert.equal(valid.success, true);
  assert.equal(valid.data.fileSize, 0);
  assert.equal(v.updateDocumentSchema.safeParse({}).success, false);
});

test('M3 repository maps callers to versioned RPC boundary; soft removal does not hard-delete', async () => {
  const { load, calls } = harness();
  const repo = load(path.join(root, 'modules/resource-hub/resource-hub.repository.ts')).resourceHubRepository;
  const actor = randomUUID(), document = randomUUID();
  await repo.listDocuments({ courseId: document }, actor);
  assert.deepEqual(calls[0], { name: 'campus_resource_query', args: { p_actor: actor, p_document: null, p_filter: { page: 1, limit: 20, courseId: document } } });
  await repo.softDeleteOwnedDocument(document, actor);
  assert.deepEqual(calls[1], { name: 'campus_resource_save', args: { p_actor: actor, p_document: document, p_input: {}, p_remove: true } });
  assert.equal(calls.some(c => c.name === 'delete'), false);
});

test('M3 vote/download RPCs receive server actor and provider errors are safely mapped', async () => {
  const { load, calls } = harness();
  const id = randomUUID(), actor = randomUUID();
  await load(path.join(root, 'modules/resource-hub/services/document-rating.service.ts')).documentRatingService.voteDocument(id, actor, 'UPVOTE');
  assert.deepEqual(calls[0], { name: 'campus_document_vote', args: { p_actor: actor, p_document: id, p_vote: 'UPVOTE' } });
  const downloaded = await load(path.join(root, 'modules/resource-hub/services/pdf-preview.service.ts')).pdfPreviewService.authorizeAndRecordDownload(id, actor);
  assert.deepEqual(calls[1], { name: 'campus_document_download', args: { p_actor: actor, p_document: id } });
  assert.equal(downloaded.previewUrl, downloaded.downloadUrl);

  const brokenLoad = createTypeScriptLoader({
    [path.join(root, 'database/index.ts')]: { supabase: { rpc: async () => ({ data: null, error: { code: 'PT403', message: 'FORBIDDEN' } }) } },
  }, { Buffer });
  const repo = brokenLoad(path.join(root, 'modules/resource-hub/resource-hub.repository.ts')).resourceHubRepository;
  await assert.rejects(repo.listDocuments({}), e => e.statusCode === 403 && e.code === 'FORBIDDEN' && !e.message.includes('database'));
});
