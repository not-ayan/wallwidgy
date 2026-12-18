export interface SetupWallpaper {
  id?: string
  name?: string
  previewUrl: string
  downloadUrl?: string
}

export interface UserSetup {
  id: string
  name: string
  homescreen?: SetupWallpaper | null
  lockscreen?: SetupWallpaper | null
}

export const MAX_SETUPS = 4

export function sanitizeSetups(raw: any): UserSetup[] {
  if (!Array.isArray(raw)) return []

  return raw.slice(0, MAX_SETUPS).map((item, index) => {
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `setup-${Date.now()}-${index}`
    const name = typeof item.name === 'string' && item.name.trim() ? item.name.trim() : `Setup ${index + 1}`

    const homescreen =
      item.homescreen && typeof item.homescreen.previewUrl === 'string' && item.homescreen.previewUrl.trim()
        ? {
            id: item.homescreen.id || item.homescreen.name || 'home',
            name: item.homescreen.name || 'Home Wallpaper',
            previewUrl: item.homescreen.previewUrl.trim(),
            downloadUrl: item.homescreen.downloadUrl || undefined,
          }
        : null

    const lockscreen =
      item.lockscreen && typeof item.lockscreen.previewUrl === 'string' && item.lockscreen.previewUrl.trim()
        ? {
            id: item.lockscreen.id || item.lockscreen.name || 'lock',
            name: item.lockscreen.name || 'Lockscreen Wallpaper',
            previewUrl: item.lockscreen.previewUrl.trim(),
            downloadUrl: item.lockscreen.downloadUrl || undefined,
          }
        : null

    return {
      id,
      name,
      homescreen,
      lockscreen,
    }
  })
}

