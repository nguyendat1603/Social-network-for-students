const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createTypeScriptLoader } = require('../../../scripts/test-typescript.cjs');

const root = path.resolve(__dirname, '../../..');

test('postReactionSchema accepts allowlisted emojis and rejects arbitrary input', () => {
  const load = createTypeScriptLoader({});
  const { postReactionSchema } = load(path.join(root, 'backend/src/modules/feed/feed.validation.ts'));
  for (const emoji of ['👍', '❤️', '😂', '😮', '🔥', '👏']) {
    assert.equal(postReactionSchema.parse({ emoji }).emoji, emoji);
  }
  assert.throws(() => postReactionSchema.parse({ emoji: '💀' }));
  assert.throws(() => postReactionSchema.parse({ emoji: '<script>' }));
  assert.throws(() => postReactionSchema.parse({ emoji: '👍', extra: true }));
});

test('togglePostReaction inserts, switches, toggles off, and rejects non-published posts', async () => {
  const rows = [];
  let postStatus = 'PUBLISHED';
  const fakeDb = {
    from(table) {
      if (table === 'posts') {
        return {
          select() { return this; },
          eq() { return this; },
          async maybeSingle() {
            return { data: postStatus ? { id: 'p1', status: postStatus } : null, error: null };
          },
        };
      }
      if (table === 'post_reactions') {
        const filters = {};
        return {
          select() { return this; },
          in(_col, ids) { filters.ids = ids; return Promise.resolve({ data: rows.filter(r => ids.includes(r.post_id)), error: null }); },
          eq(col, val) { filters[col] = val; return this; },
          async maybeSingle() {
            const found = rows.find(r => r.post_id === filters.post_id && r.user_id === filters.user_id) || null;
            return { data: found, error: null };
          },
          async insert(payload) {
            rows.push({ id: `r${rows.length + 1}`, ...payload });
            return { error: null };
          },
          update(payload) {
            return {
              async eq(_col, id) {
                const target = rows.find(r => r.id === id);
                if (target) Object.assign(target, payload);
                return { error: null };
              },
            };
          },
          delete() {
            return {
              async eq(_col, id) {
                const idx = rows.findIndex(r => r.id === id);
                if (idx >= 0) rows.splice(idx, 1);
                return { error: null };
              },
            };
          },
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  };

  const load = createTypeScriptLoader({
    [path.join(root, 'backend/src/database/index.ts')]: { supabase: fakeDb },
  });
  const { togglePostReaction } = load(path.join(root, 'backend/src/modules/feed/feed.repository.ts'));

  // 1. Add reaction
  const r1 = await togglePostReaction('p1', 'u1', '👍');
  assert.equal(r1.myReaction, '👍');
  assert.deepEqual({ ...r1.reactionCounts }, { '👍': 1 });

  // 2. Switch reaction
  const r2 = await togglePostReaction('p1', 'u1', '🔥');
  assert.equal(r2.myReaction, '🔥');
  assert.deepEqual({ ...r2.reactionCounts }, { '🔥': 1 });

  // 3. Toggle off same reaction
  const r3 = await togglePostReaction('p1', 'u1', '🔥');
  assert.equal(r3.myReaction, null);
  assert.deepEqual({ ...r3.reactionCounts }, {});

  // 4. Reject non-published post
  postStatus = 'HIDDEN_PENDING_REVIEW';
  await assert.rejects(togglePostReaction('p1', 'u1', '👍'), (err) => err.statusCode === 404);
});
