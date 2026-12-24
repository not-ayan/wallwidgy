import assert from "node:assert/strict"
import test from "node:test"
import { fetchAndroidDownloads, formatDownloads } from "../lib/android-downloads"

test("download milestones always round down", () => {
  assert.equal(formatDownloads(999), "999")
  assert.equal(formatDownloads(1000), "1k+")
  assert.equal(formatDownloads(5389), "5k+")
  assert.equal(formatDownloads(999999), "999k+")
  assert.equal(formatDownloads(1000000), "1M+")
})

test("all pages and APK variants count, excluding unrelated assets", async (t) => {
  const release = { assets: [
    { name: "arm64.apk", download_count: 12 },
    { name: "universal.APK", download_count: 3 },
    { name: "checksums.txt", download_count: 10 },
  ] }
  const pages = [Array(100).fill(release), [release]]
  t.mock.method(globalThis, "fetch", async (url: string) => {
    const page = Number(new URL(url).searchParams.get("page"))
    return Response.json(pages[page - 1])
  })
  assert.equal(await fetchAndroidDownloads(new AbortController().signal), 1515)
})
