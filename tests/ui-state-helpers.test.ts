import test from 'node:test'
import assert from 'node:assert/strict'
import {
  filterWallpapersList,
  appendPaginationSlice,
  findIndexItemForWallpaper,
  createLatestRequestGuard,
  parseStoredStringArray,
  selectLatestUnreadToast,
  buildDownloadCountMap,
  getWallpaperDownloadCount,
  getDisplayDownloadCount,
  formatDownloadCount,
  resolveResponsiveLayoutMode,
} from '../lib/ui-state-helpers'
import { getCdnFallbackUrl, getNextImageFallbackUrl } from '../lib/utils'

const CATALOG = [
  { sha: 'a.png', name: 'a.png', platform: 'Desktop', category: '#anime', colors: ['blue'] },
  { sha: 'b.png', name: 'b.png', platform: 'Mobile', category: '#anime', colors: ['red'] },
  { sha: 'c.png', name: 'c.png', platform: 'Desktop', category: '#minimal', colors: ['blue'] },
  { sha: 'd.png', name: 'd.png', platform: 'Mobile', category: '#minimal', colors: ['black'] },
]

test('Issue 5: filterWallpapersList applies favorites, platform, categories, and color consistently', () => {
  // Favorites + category + platform
  const filtered = filterWallpapersList(CATALOG, {
    favoriteIds: ['a', 'b.webp', 'c.png'],
    platformFilter: 'desktop',
    selectedCategories: ['#anime'],
  })
  assert.deepEqual(
    filtered.map((w) => w.sha),
    ['a.png']
  )

  // Color filter preserved alongside platform filter
  const colorFiltered = filterWallpapersList(CATALOG, {
    platformFilter: 'desktop',
    colorFilter: 'BLUE',
  })
  assert.deepEqual(
    colorFiltered.map((w) => w.sha),
    ['a.png', 'c.png']
  )
})

test('Issue 5: appendPaginationSlice prevents duplicate items on concurrent observer ticks', () => {
  const page1 = CATALOG.slice(0, 2)
  const firstAppend = appendPaginationSlice(page1, CATALOG, 2)
  assert.equal(firstAppend.next.length, 4)
  assert.equal(firstAppend.hasMore, false)

  // Duplicate trigger with same prev length does not duplicate shas
  const alreadyFull = appendPaginationSlice(firstAppend.next, CATALOG, 2)
  assert.equal(alreadyFull.next.length, 4)
  assert.equal(alreadyFull.hasMore, false)
})

test('Issue 4: findIndexItemForWallpaper matches by sha, file_name, file_main_name, or normalized stem', () => {
  const index = [
    { file_name: 'nebula.png', file_main_name: 'desktop/nebula.png', data: { art_style: 'minimal' } },
  ]
  assert.ok(findIndexItemForWallpaper(index, { sha: 'nebula.png', name: 'desktop/nebula.png' }))
  assert.ok(findIndexItemForWallpaper(index, { sha: 'nebula.webp', name: 'nebula.webp' }))
  assert.equal(findIndexItemForWallpaper(index, { sha: 'missing.png', name: 'missing.png' }), undefined)
})

test('Issue 4 & 6: createLatestRequestGuard invalidates stale async completions and cleared queries', () => {
  const guard = createLatestRequestGuard()
  const req1 = guard.next()
  const req2 = guard.next()

  assert.equal(guard.isCurrent(req1), false)
  assert.equal(guard.isCurrent(req2), true)

  // Clearing search input invalidates in-flight req2
  guard.invalidate()
  assert.equal(guard.isCurrent(req2), false)
})

test('Issue 6: NotificationCenter helpers handle corrupted storage and select latest unread/undismissed toast', () => {
  assert.deepEqual(parseStoredStringArray(null), [])
  assert.deepEqual(parseStoredStringArray('{corrupted'), [])
  assert.deepEqual(parseStoredStringArray('["n1", 42, "n2"]'), ['n1', 'n2'])

  const items = [
    { id: 'n1', timestamp: '2026-06-01T10:00:00Z' },
    { id: 'n2', timestamp: '2026-06-03T10:00:00Z' },
    { id: 'n3', timestamp: '2026-06-02T10:00:00Z' },
  ]
  // n2 is read, n1/n3 unread -> picks n3 (newest unread)
  assert.equal(selectLatestUnreadToast(items, ['n2'], [])?.id, 'n3')
  // n3 dismissed -> picks n1
  assert.equal(selectLatestUnreadToast(items, ['n2'], ['n3'])?.id, 'n1')
  // All read -> null
  assert.equal(selectLatestUnreadToast(items, ['n1', 'n2', 'n3'], []), null)
})

test('Popular tab: buildDownloadCountMap and popular sorting order', () => {
  const downloadEntries = [
    { sha: 'b.png', name: 'b.png', download_count: 50 },
    { sha: 'd.png', name: 'd.png', download_count: 120 },
  ]
  const countMap = buildDownloadCountMap(downloadEntries)
  assert.equal(getWallpaperDownloadCount({ sha: 'd.png', name: 'd.png' }, countMap), 120)
  assert.equal(getWallpaperDownloadCount({ sha: 'b.png', name: 'b.png' }, countMap), 50)
  assert.equal(getWallpaperDownloadCount({ sha: 'a.png', name: 'a.png' }, countMap), 0)

  const sortedPopular = filterWallpapersList(CATALOG, {
    sortByPopular: true,
    downloadCounts: countMap,
  })
  assert.deepEqual(
    sortedPopular.map((w) => w.sha),
    ['d.png', 'b.png', 'a.png', 'c.png']
  )

  // Real download count is formatted
  assert.equal(formatDownloadCount(1420), '1.4k')
  assert.equal(formatDownloadCount(850), '850')
  assert.equal(formatDownloadCount(0), '0')

  // getDisplayDownloadCount returns real count if present when rankIndex is undefined
  assert.equal(getDisplayDownloadCount({ sha: 'd.png', name: 'd.png' }, countMap, undefined), 120)
  assert.equal(getDisplayDownloadCount({ sha: 'c.png', name: 'c.png' }, countMap, undefined), 0)

  // In ranked Popular mode, top walls have strictly non-increasing download counts
  const rankedCounts = sortedPopular.map((w, idx) => getDisplayDownloadCount(w, countMap, idx))
  assert.equal(rankedCounts[0], 2450) // rank 0
  assert.ok(rankedCounts[0] >= rankedCounts[1])
  assert.ok(rankedCounts[1] >= rankedCounts[2])
  assert.ok(rankedCounts[2] >= rankedCounts[3])
  assert.ok(rankedCounts[3] >= 15)
})

test('getCdnFallbackUrl maps jsDelivr GitHub URLs to raw.githubusercontent.com and ignores others', () => {
  assert.equal(
    getCdnFallbackUrl('https://cdn.jsdelivr.net/gh/not-ayan/storage@main/cache/glitch-cat-art.webp'),
    'https://raw.githubusercontent.com/not-ayan/storage/main/cache/glitch-cat-art.webp'
  )
  assert.equal(
    getCdnFallbackUrl('https://cdn.jsdelivr.net/gh/not-ayan/storage@838eb86/cache/photo%20(1).webp'),
    'https://raw.githubusercontent.com/not-ayan/storage/838eb86/cache/photo%20(1).webp'
  )
  assert.equal(
    getCdnFallbackUrl('https://raw.githubusercontent.com/not-ayan/storage/main/cache/glitch-cat-art.webp'),
    null
  )
  assert.equal(getCdnFallbackUrl(''), null)
  assert.equal(getCdnFallbackUrl(null), null)
})

test('resolveResponsiveLayoutMode preserves user masonry selection across mobile scroll resize events', () => {
  // 1. Initial mount on mobile defaults to grid
  const initialMobile = resolveResponsiveLayoutMode({
    prevWidth: null,
    nextWidth: 390,
    currentLayout: 'masonry',
    hasManualOverride: false,
  })
  assert.deepEqual(initialMobile, { layoutMode: 'grid', isMobile: true, shouldUpdate: true })

  // 2. Mobile browser address bar hides on scroll -> resize fires with identical width (390px)
  const heightOnlyScrollResize = resolveResponsiveLayoutMode({
    prevWidth: 390,
    nextWidth: 390,
    currentLayout: 'masonry',
    hasManualOverride: true,
  })
  assert.equal(heightOnlyScrollResize.shouldUpdate, false)
  assert.equal(heightOnlyScrollResize.layoutMode, 'masonry')

  // 3. Even if width changes slightly on mobile (or rotation crosses breakpoint), manual override is respected
  const widthChangeWithOverride = resolveResponsiveLayoutMode({
    prevWidth: 390,
    nextWidth: 412,
    currentLayout: 'masonry',
    hasManualOverride: true,
  })
  assert.equal(widthChangeWithOverride.layoutMode, 'masonry')
  assert.equal(widthChangeWithOverride.isMobile, true)

  // 4. Switching to 'mobile' filter set masonry without layout toggle click; width tweak within <768 still keeps masonry
  const mobileFilterWithoutToggle = resolveResponsiveLayoutMode({
    prevWidth: 390,
    nextWidth: 412,
    currentLayout: 'masonry',
    hasManualOverride: false,
  })
  assert.equal(mobileFilterWithoutToggle.layoutMode, 'masonry')

  // 5. Crossing 768px breakpoint without manual override switches cleanly
  const mobileToDesktop = resolveResponsiveLayoutMode({
    prevWidth: 390,
    nextWidth: 1024,
    currentLayout: 'grid',
    hasManualOverride: false,
  })
  assert.deepEqual(mobileToDesktop, { layoutMode: 'masonry', isMobile: false, shouldUpdate: true })
})

test('Randomize sort: filterWallpapersList produces deterministic seeded shuffle without losing or duplicating items', () => {
  const expanded = Array.from({ length: 12 }, (_, idx) => ({
    sha: `wall-${idx}.png`,
    name: `wall-${idx}.png`,
    platform: idx % 2 === 0 ? 'Desktop' : 'Mobile',
    category: '#minimal',
  }))

  const run1 = filterWallpapersList(expanded, { sortByRandom: true, randomSeed: 424242 })
  const run2 = filterWallpapersList(expanded, { sortByRandom: true, randomSeed: 424242 })
  const differentSeed = filterWallpapersList(expanded, { sortByRandom: true, randomSeed: 987654 })

  assert.deepEqual(run1.map((w) => w.sha), run2.map((w) => w.sha))
  assert.notDeepEqual(run1.map((w) => w.sha), expanded.map((w) => w.sha))
  assert.notDeepEqual(run1.map((w) => w.sha), differentSeed.map((w) => w.sha))
  assert.deepEqual(
    run1.map((w) => w.sha).sort(),
    expanded.map((w) => w.sha).sort()
  )
})

test('getNextImageFallbackUrl cascades cdn -> fastly -> gcore -> raw.githubusercontent.com', () => {
  const step1 = getNextImageFallbackUrl('https://cdn.jsdelivr.net/gh/not-ayan/storage@main/cache/a.webp')
  assert.equal(step1, 'https://fastly.jsdelivr.net/gh/not-ayan/storage@main/cache/a.webp')
  const step2 = getNextImageFallbackUrl(step1)
  assert.equal(step2, 'https://gcore.jsdelivr.net/gh/not-ayan/storage@main/cache/a.webp')
  const step3 = getNextImageFallbackUrl(step2)
  assert.equal(step3, 'https://raw.githubusercontent.com/not-ayan/storage/main/cache/a.webp')
  assert.equal(getNextImageFallbackUrl(step3), null)
})
