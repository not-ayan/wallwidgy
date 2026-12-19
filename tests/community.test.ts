import test from 'node:test'
import assert from 'node:assert/strict'
import {
  assertAppAdmin,
  CommunityError,
  createCommunitySubmission,
  deleteOwnCommunitySubmission,
  getCommunitySubmissionById,
  listAdminCommunitySubmissions,
  listApprovedCommunitySubmissions,
  listUserCommunitySubmissions,
  normalizeCommunityMetadata,
  reportCommunitySubmission,
  resetCommunityDevStoreForTests,
  reviewCommunitySubmission,
  setCommunityEnvForTests,
  toggleCommunityLike,
} from '../lib/community'

const TINY_PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])

test.beforeEach(() => {
  resetCommunityDevStoreForTests()
  setCommunityEnvForTests({
    db: null,
    r2: null,
    adminUserIds: 'user_admin_owner',
  })
})

test('normalizeCommunityMetadata validates categories, strips unsafe URLs, and infers orientation', () => {
  const normalized = normalizeCommunityMetadata({
    title: '  Kyoto   Rain  ',
    category: 'anime',
    series: 'Garden of Words',
    characterNames: ['Takao', 'takao', 'Yukino'],
    tags: 'rain, neon,  Neon , park',
    sourceUrl: 'javascript:alert(1)',
    primaryColors: ['#ff00aa', 'bad', '#123456'],
    width: 1080,
    height: 2400,
  })

  assert.equal(normalized.title, 'Kyoto Rain')
  assert.equal(normalized.category, 'Anime')
  assert.equal(normalized.orientation, 'Mobile')
  assert.equal(normalized.sourceUrl, null)
  assert.deepEqual(normalized.characterNames, ['Takao', 'Yukino'])
  assert.deepEqual(normalized.tags, ['rain', 'neon', 'park'])
  assert.deepEqual(normalized.primaryColors, ['#FF00AA', '#123456'])

  assert.throws(
    () =>
      normalizeCommunityMetadata({
        title: 'Tiny',
        category: 'Abstract',
        width: 200,
        height: 200,
      }),
    CommunityError
  )
})

test('submission lifecycle: pending privacy, admin approval to public R2 URL, likes, reports auto-hide, delete', async () => {
  const created = await createCommunitySubmission({
    author: { id: 'user_alice', name: 'Alice', handle: 'alice', avatarUrl: null },
    metadata: {
      title: 'Obsidian Ridge',
      category: 'Nature',
      tags: ['mountain', 'night'],
      width: 2160,
      height: 3840,
      primaryColors: ['#101820', '#335577'],
      colorPalette: 'Midnight Blue',
    },
    fullBytes: TINY_PNG,
    fullMimeType: 'image/png',
    thumbBytes: TINY_PNG,
    thumbMimeType: 'image/png',
    mediaApiBase: '/api/community',
  })

  assert.equal(created.status, 'pending')
  assert.ok(created.r2FullKey.startsWith('pending/'))
  assert.ok(created.fullUrl.startsWith('/api/community/'))

  // Stranger cannot see pending submission
  const hidden = await getCommunitySubmissionById(created.id, 'user_bob', {
    allowOwnerOrAdmin: true,
    isAdmin: false,
  })
  assert.equal(hidden, null)

  // Owner can see their own pending submission
  const ownerView = await getCommunitySubmissionById(created.id, 'user_alice', {
    allowOwnerOrAdmin: true,
    isAdmin: false,
  })
  assert.equal(ownerView?.id, created.id)

  // Public gallery excludes pending
  const beforeApprove = await listApprovedCommunitySubmissions({ viewerUserId: 'user_bob' })
  assert.equal(beforeApprove.total, 0)

  // Admin approves with edited metadata
  const queue = await listAdminCommunitySubmissions({
    adminUserId: 'user_admin_owner',
    filter: 'pending',
  })
  assert.equal(queue.counts.pending, 1)

  const approved = await reviewCommunitySubmission({
    id: created.id,
    adminUserId: 'user_admin_owner',
    action: 'approve',
    metadataPatch: { title: 'Obsidian Ridge Night', category: 'Scenery' },
  })
  assert.equal(approved.status, 'approved')
  assert.equal(approved.title, 'Obsidian Ridge Night')
  assert.equal(approved.category, 'Scenery')
  assert.ok(approved.r2FullKey.startsWith(`public/${created.id}/`))
  assert.ok(approved.fullUrl.startsWith('/api/community/'))

  // Visible in gallery now
  const afterApprove = await listApprovedCommunitySubmissions({
    viewerUserId: 'user_bob',
    category: 'Scenery',
  })
  assert.equal(afterApprove.total, 1)

  // Toggle like on & off
  const liked = await toggleCommunityLike(created.id, 'user_bob')
  assert.deepEqual(liked, { liked: true, likeCount: 1 })
  const unliked = await toggleCommunityLike(created.id, 'user_bob')
  assert.deepEqual(unliked, { liked: false, likeCount: 0 })

  // 3 distinct reports auto-hide back to pending
  await reportCommunitySubmission({ submissionId: created.id, reporterUserId: 'u1', reason: 'spam' })
  await reportCommunitySubmission({ submissionId: created.id, reporterUserId: 'u2', reason: 'copyright' })
  const third = await reportCommunitySubmission({
    submissionId: created.id,
    reporterUserId: 'u3',
    reason: 'other',
  })
  assert.equal(third.reportCount, 3)
  assert.equal(third.autoHidden, true)

  const mine = await listUserCommunitySubmissions('user_alice')
  assert.equal(mine.length, 1)
  assert.equal(mine[0].status, 'pending')

  // Non-owner cannot delete
  await assert.rejects(
    () => deleteOwnCommunitySubmission(created.id, 'user_bob', false),
    (err: unknown) => err instanceof CommunityError && err.status === 403
  )

  // Owner can delete
  const deleted = await deleteOwnCommunitySubmission(created.id, 'user_alice', false)
  assert.equal(deleted, true)
})

test('assertAppAdmin enforces server-side ADMIN_USER_IDS allowlist', async () => {
  await assert.doesNotReject(() =>
    assertAppAdmin({
      sessionId: 's1',
      userId: 'user_admin_owner',
      clientId: 'wallwidgy-android',
      deviceName: 'Pixel',
      scopes: ['profile'],
    })
  )

  await assert.rejects(
    () =>
      assertAppAdmin({
        sessionId: 's2',
        userId: 'user_regular',
        clientId: 'wallwidgy-android',
        deviceName: 'Pixel',
        scopes: ['profile'],
      }),
    (err: unknown) => err instanceof CommunityError && err.status === 403
  )
})
