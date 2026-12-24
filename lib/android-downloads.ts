export function formatDownloads(count: number) {
  if (count >= 1_000_000) return `${Math.floor(count / 1_000_000)}M+`
  if (count >= 1_000) return `${Math.floor(count / 1_000)}k+`
  return String(count)
}

type Release = {
  assets: { name: string, download_count: number }[]
}

export async function fetchAndroidDownloads(signal: AbortSignal) {
  let total = 0
  for (let page = 1; ; page++) {
    const response = await fetch(
      `https://api.github.com/repos/not-ayan/Wallwidgy_Android/releases?per_page=100&page=${page}`,
      { signal }
    )
    if (!response.ok) throw new Error(`GitHub releases request failed (${response.status})`)
    const releases: Release[] = await response.json()
    for (const release of releases) {
      for (const asset of release.assets) {
        if (/\.apk$/i.test(asset.name)) total += asset.download_count
      }
    }
    if (releases.length < 100) return total
  }
}
