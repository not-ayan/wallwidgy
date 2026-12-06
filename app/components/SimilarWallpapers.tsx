"use client"

import { useState, useEffect, useRef } from "react"
import Image from "next/image"
import { useState as useStableState } from "react"
import { getRawWallpaperIndex } from "@/lib/wallpaper-store"
import { createLatestRequestGuard, findIndexItemForWallpaper } from "@/lib/ui-state-helpers"
// StableImageComponent: robust image loader with CDN fallback and error UI
function StableImageComponent({ src, alt, on404, ...props }: { src: string; alt: string; on404?: () => void; [key: string]: any }) {
  const [imgSrc, setImgSrc] = useStableState(src);
  const [error, setError] = useStableState(false);
  const [loading, setLoading] = useStableState(true);

  useEffect(() => {
    setImgSrc(src);
    setError(false);
    setLoading(true);
  }, [src]);

  // If error is set, do not render anything (skip image)
  if (error) {
    return null;
  }

  return (
    <Image
      src={imgSrc}
      alt={alt}
      fill
      loading="lazy"
      decoding="async"
      unoptimized={true}
      onError={async (e: any) => {
        const fallback = getCdnFallbackUrl(imgSrc);
        if (fallback && fallback !== imgSrc) {
          setImgSrc(fallback);
          return;
        }
        // Try to detect 404 (Not Found) and skip rendering
        if (e?.target?.src) {
          try {
            const res = await fetch(e.target.src, { method: 'HEAD' });
            if (res.status === 404) {
              setError(true);
              on404?.();
              return;
            }
          } catch {}
        }
        setError(true);
        on404?.();
      }}
      onLoad={() => setLoading(false)}
      className={
        "object-cover transition-all duration-200 group-hover:brightness-110" +
        (loading ? " animate-pulse bg-white/10" : "")
      }
      {...props}
    />
  );
}
import { RefreshCw, Images, X } from "lucide-react"
import { Wallpaper } from "./WallpaperModal"
import { shouldDisableBlurEffects, getCdnFallbackUrl } from "@/lib/utils"
import { useBackHandler } from "@/hooks/use-back-handler"

interface SimilarWallpapersProps {
  currentWallpaper: Wallpaper
  isVisible: boolean
  onClose: () => void
  onSelectWallpaper: (wallpaper: Wallpaper) => void
}


export default function SimilarWallpapers({
  currentWallpaper,
  isVisible,
  onClose,
  onSelectWallpaper,
}: SimilarWallpapersProps) {
  const [similarWallpapers, setSimilarWallpapers] = useState<Wallpaper[]>([])
  const [allSimilarWallpapers, setAllSimilarWallpapers] = useState<Wallpaper[]>([])
  const [currentPage, setCurrentPage] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [disableBlur, setDisableBlur] = useState(false)
  // Track which wallpapers to show (not 404)
  const [showMap, setShowMap] = useState<{ [sha: string]: boolean }>({});
  const fetchGuardRef = useRef(createLatestRequestGuard())
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Handle browser back button when similar wallpapers view is open
  useBackHandler({
    isActive: isVisible,
    onBack: onClose,
    priority: 3 // Higher priority than wallpaper modal
  })

  // Calculate wallpapers per row based on screen width
  const getWallpapersPerRow = () => {
    if (typeof window === 'undefined') return 8 // Default for SSR
    const width = window.innerWidth
    if (width < 475) return 4        // xs: 4 columns
    if (width < 640) return 5        // sm: 5 columns  
    if (width < 768) return 6        // md: 6 columns
    if (width < 1024) return 8       // lg: 8 columns
    return 10                        // xl: 10 columns
  }

  const [wallpapersPerRow, setWallpapersPerRow] = useState(getWallpapersPerRow())

  useEffect(() => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current)
      refreshTimerRef.current = null
    }
    setIsRefreshing(false)

    if (currentWallpaper?.sha && isVisible) {
      fetchSimilarWallpapers(currentWallpaper)
      setCurrentPage(0) // Reset to first page when wallpaper changes
      setShowMap({}); // Reset showMap on new wallpaper
    }

    return () => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current)
        refreshTimerRef.current = null
      }
    }
  }, [currentWallpaper?.sha, isVisible])

  // Check for blur effect support
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setDisableBlur(shouldDisableBlurEffects())
    }
  }, [])

  // Update wallpapers per row on window resize
  useEffect(() => {
    const handleResize = () => {
      setWallpapersPerRow(getWallpapersPerRow())
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  useEffect(() => {
    // Update displayed wallpapers when page changes or wallpapers per row changes
    const startIndex = currentPage * wallpapersPerRow
    const endIndex = startIndex + wallpapersPerRow
    setSimilarWallpapers(allSimilarWallpapers.slice(startIndex, endIndex))
  }, [allSimilarWallpapers, currentPage, wallpapersPerRow])

  const fetchSimilarWallpapers = async (wallpaper: Wallpaper) => {
    const requestId = fetchGuardRef.current.next()
    setIsLoading(true)
    try {
      // Use cached wallpaper index (0ms if already loaded by grid)
      const data = await getRawWallpaperIndex()
      if (!fetchGuardRef.current.isCurrent(requestId)) return

      // Find the current wallpaper's full data including metadata
      const currentWallpaperData = findIndexItemForWallpaper(data, wallpaper)

      if (!currentWallpaperData || !currentWallpaperData.data) {
        setAllSimilarWallpapers([])
        setSimilarWallpapers([])
        return
      }
      
      // Calculate similarity scores for all other wallpapers
      const wallpapersWithScores = data
        .filter((item: any) => 
          // Don't include the current wallpaper
          (item.file_name !== currentWallpaperData.file_name) && 
          item.data // Must have metadata
        )
        .map((item: any) => {
          const similarityScore = calculateSimilarity(currentWallpaperData.data, item.data)
          
          // Ensure we have proper file names with extensions
          const mainFileName = item.file_main_name || `${item.file_name}.png`
          const cacheFileName = item.file_cache_name || `${item.file_name}.webp`
          
          // Convert to our Wallpaper interface format
          const wallpaperObj: Wallpaper = {
            sha: item.file_name, // Use filename as identifier
            name: mainFileName,
            download_url: `https://raw.githubusercontent.com/not-ayan/storage/main/main/${mainFileName}`,
            preview_url: `https://cdn.jsdelivr.net/gh/not-ayan/storage@main/cache/${cacheFileName}`,
            resolution: item.resolution || `${item.width}x${item.height}`, // Use resolution from index, fallback to calculated
            platform: item.orientation === "Mobile" ? "Mobile" : "Desktop",
            width: item.width,
            height: item.height,
          }
          
          return { wallpaper: wallpaperObj, score: similarityScore }
        })
        .sort((a: any, b: any) => b.score - a.score) // Sort by similarity score
        .map((item: any) => item.wallpaper)
      
      if (!fetchGuardRef.current.isCurrent(requestId)) return

      // Store all similar wallpapers and show first row
      setAllSimilarWallpapers(wallpapersWithScores)
      setSimilarWallpapers(wallpapersWithScores.slice(0, wallpapersPerRow))
    } catch (error) {
      if (!fetchGuardRef.current.isCurrent(requestId)) return
      console.error("Error fetching similar wallpapers:", error)
      setSimilarWallpapers([])
      setAllSimilarWallpapers([])
    } finally {
      if (fetchGuardRef.current.isCurrent(requestId)) {
        setIsLoading(false)
      }
    }
  }

  const handleShowMore = () => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current)
    }
    setIsRefreshing(true)
    refreshTimerRef.current = setTimeout(() => {
      refreshTimerRef.current = null
      const totalPages = Math.ceil(allSimilarWallpapers.length / wallpapersPerRow)
      if (totalPages > 0) {
        setCurrentPage((prev) => (prev + 1 >= totalPages ? 0 : prev + 1))
      } else {
        setCurrentPage(0)
      }
      setIsRefreshing(false)
    }, 300) // Small delay for visual feedback
  }

  if (!isVisible) {
    return null
  }

  const calculateSimilarity = (currentData: any, otherData: any): number => {
    let score = 0
    
    // Compare art style - high importance
    if (currentData.art_style === otherData.art_style) score += 5
    
    // Compare series - very high importance
    if (currentData.series && otherData.series && 
        currentData.series === otherData.series) score += 10
    
    // Compare character names - high importance
    if (currentData.character_names && otherData.character_names) {
      const commonCharacters = currentData.character_names.filter((char: string) => 
        otherData.character_names.includes(char)
      )
      score += commonCharacters.length * 3
    }
    
    // Compare primary colors - medium importance
    if (currentData.primary_colors && otherData.primary_colors) {
      const commonColors = currentData.primary_colors.filter((color: string) => 
        otherData.primary_colors.includes(color)
      )
      score += commonColors.length * 1.5
    }
    
    // Compare secondary colors - low importance
    if (currentData.secondary_colors && otherData.secondary_colors) {
      const commonColors = currentData.secondary_colors.filter((color: string) => 
        otherData.secondary_colors.includes(color)
      )
      score += commonColors.length * 0.75
    }
    
    // Compare color palette - medium importance
    if (currentData.color_palette === otherData.color_palette) score += 2
    
    // Compare mood - medium importance
    if (currentData.mood === otherData.mood) score += 2
    
    // Compare technique - low importance
    if (currentData.technique === otherData.technique) score += 1
    
    // Compare tags - medium importance
    if (currentData.tags && otherData.tags) {
      const commonTags = currentData.tags.filter((tag: string) => 
        otherData.tags.includes(tag)
      )
      score += commonTags.length * 0.5
    }
    
    // Compare category (anime, minimal, etc) - high importance
    if (currentData.category === otherData.category) score += 4
    
    return score
  }

  if (isLoading) {
    // Generate the appropriate number of placeholder items based on viewport size
    const placeholderCount = wallpapersPerRow;
    
    return (
      <div className="fixed left-2 right-2 sm:left-4 sm:right-4 z-50 max-w-7xl mx-auto" style={{ bottom: 'calc(5rem + 1rem)' }}>
        <div className={`bg-black/${disableBlur ? '80' : '50'} ${disableBlur ? '' : 'backdrop-blur-xl'} rounded-xl sm:rounded-2xl border border-white/20 shadow-2xl p-2 sm:p-4`}>
          <div className="flex items-center justify-between mb-2 sm:mb-4">
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="w-4 h-4 sm:w-5 sm:h-5 bg-white/10 rounded animate-pulse" />
              <div className="w-20 sm:w-32 h-2 sm:h-3 bg-white/10 rounded animate-pulse" />
            </div>
            <button
              onClick={onClose}
              className="p-2 sm:p-2 rounded-md sm:rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 transition-all"
            >
              <X className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-white/70" />
            </button>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 gap-1.5 sm:gap-2 md:gap-3">
            {[...Array(placeholderCount)].map((_, i) => (
              <div 
                key={i} 
                className="aspect-[9/16] bg-white/5 rounded-md sm:rounded-lg animate-pulse border border-white/5"
              />
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (similarWallpapers.length === 0 && allSimilarWallpapers.length === 0) {
    return (
      <div className="fixed left-2 right-2 sm:left-4 sm:right-4 z-50 max-w-4xl mx-auto" style={{ bottom: 'calc(5rem + 1rem)' }}>
        <div className={`bg-black/${disableBlur ? '80' : '50'} ${disableBlur ? '' : 'backdrop-blur-xl'} rounded-xl sm:rounded-2xl border border-white/20 shadow-2xl p-3 sm:p-6`}>
          <div className="flex items-center justify-between mb-2 sm:mb-4">
            <div className="flex items-center gap-2">
              <Images className="w-4 h-4 sm:w-5 sm:h-5 text-white/80" />
              <h3 className="text-white/90 text-sm sm:text-base font-medium">Similar Wallpapers</h3>
            </div>
            <button
              onClick={onClose}
              className="p-2 sm:p-2 rounded-md sm:rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 transition-all"
            >
              <X className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-white/70" />
            </button>
          </div>
          <div className="text-center py-3 sm:py-6">
            <div className="flex items-center justify-center gap-2 mb-2 sm:mb-3">
              <Images className="w-5 h-5 sm:w-6 sm:h-6 text-white/40" />
            </div>
            <p className="text-white/60 text-xs sm:text-sm">No similar wallpapers found</p>
            <p className="text-white/40 text-xs mt-1">Try exploring other categories</p>
          </div>
        </div>
      </div>
    )
  }

  const hasMorePages = allSimilarWallpapers.length > wallpapersPerRow

  return (
    <div className="fixed left-2 right-2 sm:left-4 sm:right-4 z-50 max-w-7xl mx-auto" style={{ bottom: 'calc(5rem + 1rem)' }}>
      <div className={`bg-black/${disableBlur ? '80' : '50'} ${disableBlur ? '' : 'backdrop-blur-xl'} rounded-xl sm:rounded-2xl border border-white/20 shadow-2xl`}>
        {/* Header */}
        <div className="flex items-center justify-between p-2 sm:p-4 border-b border-white/20">
          <div className="flex items-center gap-2 sm:gap-3">
            <Images className="w-4 h-4 sm:w-5 sm:h-5 text-white/80" />
            <h3 className="text-white/90 text-sm sm:text-base font-medium">Similar Wallpapers</h3>
          </div>
          
          <div className="flex items-center gap-1 sm:gap-2">
            {hasMorePages && (
              <button
                onClick={handleShowMore}
                disabled={isRefreshing}
                className="flex items-center gap-1 sm:gap-2 px-3 py-2 sm:px-3.5 sm:py-2 bg-white/5 hover:bg-white/10 rounded-md sm:rounded-lg transition-all duration-200 border border-white/10 hover:border-white/20"
              >
                <RefreshCw className={`w-4 h-4 sm:w-4 sm:h-4 text-white/70 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span className="text-white/80 text-xs sm:text-sm font-medium hidden xs:inline">
                  {isRefreshing ? 'Loading...' : 'More'}
                </span>
              </button>
            )}
            
            <button
              onClick={onClose}
              className="p-2 sm:p-2 rounded-md sm:rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 transition-all"
            >
              <X className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-white/70" />
            </button>
          </div>
        </div>
        
        {/* Wallpapers Grid */}
        <div className="p-2 sm:p-4">
          <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 gap-1.5 sm:gap-2 md:gap-3 max-h-52 sm:max-h-60 lg:max-h-72 overflow-y-auto scrollbar-hide">
            {similarWallpapers.map((wallpaper, index) => {
              if (showMap[wallpaper.sha] === false) return null;
              return (
                <div 
                  key={`${wallpaper.sha}-${currentPage}-${index}`}
                  className="group cursor-pointer transform transition-all duration-200 hover:scale-105"
                  onClick={() => onSelectWallpaper(wallpaper)}
                >
                  <div className="relative overflow-hidden rounded-md sm:rounded-lg border border-white/10 group-hover:border-white/30 transition-all duration-200 aspect-[9/16]">
                    <StableImageComponent
                      src={wallpaper.preview_url}
                      alt={wallpaper.name}
                      sizes="(max-width: 480px) 25vw, (max-width: 640px) 20vw, (max-width: 768px) 16.66vw, (max-width: 1024px) 14.28vw, (max-width: 1280px) 12.5vw, 10vw"
                      on404={() => setShowMap(prev => ({ ...prev, [wallpaper.sha]: false }))}
                    />
                    {/* Hover overlay */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-all duration-200" />
                    {/* Resolution badge - responsive sizing */}
                    <div className="absolute bottom-0.5 left-0.5 right-0.5 sm:bottom-1 sm:left-1 sm:right-1">
                      <div className={`bg-black/80 ${disableBlur ? '' : 'backdrop-blur-sm'} rounded px-1 py-0.5 opacity-0 group-hover:opacity-100 transition-all duration-200`}>
                        <p className="text-white text-[8px] sm:text-[10px] font-medium truncate text-center">
                          {wallpaper.resolution}
                        </p>
                      </div>
                    </div>
                    {/* Platform indicator - responsive sizing */}
                    <div className="absolute top-0.5 right-0.5 sm:top-1 sm:right-1">
                      <div className="w-1 h-1 sm:w-1.5 sm:h-1.5 rounded-full bg-yellow-400/60 opacity-0 group-hover:opacity-100 transition-all duration-200" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
