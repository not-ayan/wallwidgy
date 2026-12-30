export interface WallpaperSearchData {
  title?: string
  art_style?: string
  series?: string
  category?: string
  mood?: string
  technique?: string
  environment?: string
  lighting?: string
  composition?: string
  art_quality?: string
  type?: string
  color_palette?: string
  scene_description?: string
  character_names?: string[]
  primary_colors?: string[]
  secondary_colors?: string[]
  tags?: string[]
  objects?: string[]
  textures?: string[]
  style_influences?: string[]
  character_details?: {
    hair_color?: string
    eye_color?: string
    clothing_style?: string
    pose?: string
    facial_expression?: string
  }
}

export interface WallpaperSearchItem {
  file_name?: string
  file_main_name?: string
  category?: string
  orientation?: string
  resolution?: string
  data?: WallpaperSearchData | null
}

const COLOR_FAMILY_SYNONYMS: Record<string, string[]> = {
  blue: ['azure', 'navy', 'sky', 'indigo', 'cyan'],
  red: ['crimson', 'maroon', 'burgundy', 'coral'],
  green: ['emerald', 'lime', 'forest', 'sage', 'mint'],
  purple: ['violet', 'lavender', 'magenta', 'indigo'],
  dark: ['black', 'charcoal', 'navy'],
  amoled: ['black', 'charcoal'],
  oled: ['black', 'charcoal'],
  warm: ['orange', 'red', 'yellow', 'gold', 'amber', 'peach', 'coral'],
  cool: ['blue', 'cyan', 'teal', 'azure', 'navy', 'indigo', 'purple'],
  pastel: ['pink', 'lavender', 'mint', 'peach', 'cream', 'beige'],
  monochrome: ['black', 'white', 'gray', 'silver', 'charcoal'],
  grayscale: ['black', 'white', 'gray', 'silver', 'charcoal'],
  bw: ['black', 'white', 'gray', 'silver', 'charcoal'],
}

const SYNONYMS: Record<string, string[]> = {
  cozy: ['warm', 'autumn', 'cabin', 'coffee', 'lamp', 'sunset', 'soft', 'home'],
  sad: ['rain', 'rainy', 'moody', 'lonely', 'melancholic', 'night', 'dark', 'fog', 'gloomy'],
  lonely: ['alone', 'solitude', 'minimal', 'mist', 'fog', 'empty', 'quiet', 'night'],
  calm: ['peaceful', 'serene', 'quiet', 'pastel', 'mist', 'lake', 'soft', 'minimal'],
  chill: ['calm', 'lofi', 'relax', 'sunset', 'pastel', 'evening', 'soft'],
  clean: ['minimal', 'minimalist', 'simple', 'modern', 'sleek', 'flat'],
  minimal: ['minimalist', 'simple', 'clean', 'subtle', 'geometric'],
  minimalist: ['minimal', 'simple', 'clean', 'subtle'],
  scifi: ['cyberpunk', 'futuristic', 'neon', 'space', 'sci-fi', 'robot', 'mech', 'tech'],
  futuristic: ['cyberpunk', 'scifi', 'sci-fi', 'neon', 'space', 'tech'],
  cyberpunk: ['neon', 'futuristic', 'scifi', 'night', 'city', 'synthwave'],
  retro: ['vintage', 'synthwave', 'vaporwave', '80s', '90s', 'classic', 'pixel'],
  vintage: ['retro', 'classic', 'film', 'grain', 'sepia', 'nostalgic'],
  space: ['galaxy', 'nebula', 'cosmos', 'stars', 'planet', 'moon', 'astronaut', 'universe'],
  cosmos: ['space', 'galaxy', 'nebula', 'stars', 'planet'],
  nature: ['forest', 'mountain', 'lake', 'river', 'ocean', 'tree', 'sky', 'landscape', 'field'],
  forest: ['woods', 'trees', 'nature', 'pine', 'jungle', 'moss', 'green'],
  mountain: ['peak', 'alps', 'ridge', 'cliff', 'snow', 'landscape', 'nature'],
  ocean: ['sea', 'wave', 'beach', 'coast', 'water', 'horizon'],
  sea: ['ocean', 'wave', 'beach', 'coast', 'water'],
  sunset: ['dusk', 'evening', 'twilight', 'golden', 'horizon', 'orange'],
  sunrise: ['dawn', 'morning', 'golden', 'horizon'],
  night: ['moon', 'stars', 'dark', 'midnight', 'evening', 'nocturne'],
  city: ['urban', 'street', 'skyline', 'building', 'architecture', 'tokyo', 'neon'],
  urban: ['city', 'street', 'building', 'architecture', 'alley'],
  car: ['cars', 'supercar', 'automotive', 'vehicle', 'sports', 'jdm', 'racing', 'porsche', 'bmw'],
  cars: ['car', 'supercar', 'automotive', 'vehicle', 'sports', 'jdm'],
  anime: ['manga', 'japanese', 'illustration', 'otaku', 'ghibli'],
  manga: ['anime', 'monochrome', 'ink', 'panel', 'comic', 'japanese'],
  fantasy: ['magic', 'dragon', 'castle', 'mystical', 'sword', 'myth', 'ethereal'],
  cute: ['kawaii', 'adorable', 'pastel', 'chibi', 'cat', 'kitty', 'soft'],
  cat: ['kitten', 'kitty', 'feline', 'neko'],
  flower: ['floral', 'blossom', 'sakura', 'rose', 'petal', 'botanical'],
  floral: ['flower', 'blossom', 'sakura', 'botanical', 'petal'],
  autumn: ['fall', 'maple', 'leaves', 'orange', 'warm'],
  winter: ['snow', 'ice', 'frost', 'cold', 'mountain', 'blizzard'],
  rain: ['rainy', 'storm', 'wet', 'umbrella', 'puddle', 'droplet', 'moody'],
  dark: ['amoled', 'oled', 'black', 'moody', 'shadow', 'night', 'noir'],
  amoled: ['oled', 'black', 'dark', 'pitch'],
  oled: ['amoled', 'black', 'dark', 'pitch'],
  abstract: ['geometric', 'gradient', 'fluid', '3d', 'shapes', 'surreal'],
  samurai: ['katana', 'sword', 'ronin', 'japan', 'warrior', 'ninja'],
  japan: ['japanese', 'tokyo', 'kyoto', 'sakura', 'torii', 'samurai', 'anime'],
  pastel: ['soft', 'light', 'pink', 'lavender', 'mint', 'cream'],
  monochrome: ['bw', 'grayscale', 'black', 'white', 'noir', 'ink'],
}

function normalizeText(text?: string): string {
  return (text || '').toLowerCase().replace(/[-_]+/g, ' ').trim()
}

function stemWord(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`
  if (word.length > 4 && word.endsWith('es')) return word.slice(0, -2)
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1)
  return word
}

function cleanDetails(cd?: WallpaperSearchData['character_details']): string {
  if (!cd) return ''
  return [cd.hair_color, cd.eye_color, cd.clothing_style, cd.pose, cd.facial_expression]
    .filter((v): v is string => Boolean(v && v.trim() && v.toLowerCase() !== 'unknown'))
    .map((v) => normalizeText(v))
    .join(' ')
}

function lowerStrings(arr?: string[]): string[] {
  if (!Array.isArray(arr)) return []
  return arr.filter((s): s is string => typeof s === 'string').map((s) => normalizeText(s))
}

interface CachedSearchDoc {
  title: string
  series: string
  category: string
  artStyle: string
  mood: string
  palette: string
  technique: string
  environment: string
  lighting: string
  composition: string
  type: string
  desc: string
  fileName: string
  orientation: string
  charDetails: string
  tags: string[]
  chars: string[]
  objects: string[]
  textures: string[]
  styleInfluences: string[]
  primaryColors: string[]
  secondaryColors: string[]
}

const docCache = new WeakMap<WallpaperSearchItem, CachedSearchDoc>()

function getOrBuildDoc(item: WallpaperSearchItem): CachedSearchDoc {
  const existing = docCache.get(item)
  if (existing) return existing
  const d = item.data
  const built: CachedSearchDoc = {
    title: normalizeText(d?.title),
    series: normalizeText(d?.series),
    category: normalizeText((item.category || d?.category || '').replace(/^#/, '')),
    artStyle: normalizeText(d?.art_style),
    mood: normalizeText(d?.mood),
    palette: normalizeText(d?.color_palette),
    technique: normalizeText(d?.technique),
    environment: normalizeText(d?.environment),
    lighting: normalizeText(d?.lighting),
    composition: normalizeText(d?.composition),
    type: normalizeText(d?.type),
    desc: normalizeText(d?.scene_description),
    fileName: normalizeText(item.file_name),
    orientation: (item.orientation || '').toLowerCase(),
    charDetails: cleanDetails(d?.character_details),
    tags: lowerStrings(d?.tags),
    chars: lowerStrings(d?.character_names),
    objects: lowerStrings(d?.objects),
    textures: lowerStrings(d?.textures),
    styleInfluences: lowerStrings(d?.style_influences),
    primaryColors: lowerStrings(d?.primary_colors),
    secondaryColors: lowerStrings(d?.secondary_colors),
  }
  docCache.set(item, built)
  return built
}

export function buildWallpaperSearchBlob(item: WallpaperSearchItem): string {
  const d = item.data
  const parts: string[] = [
    item.file_name || '',
    item.file_main_name || '',
    item.category || '',
    item.orientation || '',
  ]
  if (d) {
    parts.push(
      d.title || '',
      d.art_style || '',
      d.series || '',
      d.category || '',
      d.mood || '',
      d.technique || '',
      d.environment || '',
      d.lighting || '',
      d.composition || '',
      d.type || '',
      d.color_palette || '',
      d.scene_description || '',
      cleanDetails(d.character_details)
    )
    for (const arr of [
      d.character_names,
      d.primary_colors,
      d.secondary_colors,
      d.tags,
      d.objects,
      d.textures,
      d.style_influences,
    ]) {
      if (Array.isArray(arr)) {
        for (let i = 0; i < arr.length; i++) {
          if (typeof arr[i] === 'string') parts.push(arr[i])
        }
      }
    }
  }
  return parts.join('\n').toLowerCase()
}

export function scoreWallpaperSearchItem(
  item: WallpaperSearchItem,
  cleanQuery: string,
  terms: string[]
): number {
  const doc = getOrBuildDoc(item)
  const normQuery = normalizeText(cleanQuery)
  let total = 0
  let matchedTerms = 0

  if (terms.length > 1) {
    if (doc.title.includes(normQuery)) total += 2.2
    if (doc.series.includes(normQuery)) total += 1.8
    if (doc.chars.some((c) => c.includes(normQuery))) total += 1.8
    if (doc.tags.some((t) => t.includes(normQuery))) total += 1.5
    if (doc.desc.includes(normQuery)) total += 1.15
  }

  for (let i = 0; i < terms.length; i++) {
    const term = normalizeText(terms[i])
    const stem = stemWord(term)
    const colorAlias = term === 'grey' ? 'gray' : term
    let termScore = 0
    const matches = (field: string) =>
      field.length > 0 && (field.includes(term) || (stem !== term && field.includes(stem)))

    if (matches(doc.title)) termScore = Math.max(termScore, doc.title === term || doc.title === stem ? 2.5 : 1.7)
    if (doc.chars.some(matches)) termScore = Math.max(termScore, 1.7)
    if (matches(doc.series)) termScore = Math.max(termScore, 1.55)
    if (doc.tags.some((t) => t === term || t === stem)) termScore = Math.max(termScore, 1.45)
    else if (doc.tags.some(matches)) termScore = Math.max(termScore, 1.15)
    if (doc.category === term || doc.category === stem) termScore = Math.max(termScore, 1.4)
    else if (matches(doc.category)) termScore = Math.max(termScore, 1.1)
    if (doc.objects.some((o) => o === term || o === stem)) termScore = Math.max(termScore, 1.35)
    else if (doc.objects.some(matches)) termScore = Math.max(termScore, 1.1)
    if (doc.primaryColors.some((c) => c === colorAlias || c === term)) termScore = Math.max(termScore, 1.25)
    else if (doc.primaryColors.some((c) => c.includes(colorAlias))) termScore = Math.max(termScore, 1.0)
    if (doc.secondaryColors.some((c) => c === colorAlias || c === term)) termScore = Math.max(termScore, 0.92)
    else if (doc.secondaryColors.some((c) => c.includes(colorAlias))) termScore = Math.max(termScore, 0.78)
    if (matches(doc.artStyle)) termScore = Math.max(termScore, 1.05)
    if (doc.styleInfluences.some(matches)) termScore = Math.max(termScore, 0.95)
    if (matches(doc.mood)) termScore = Math.max(termScore, 1.05)
    if (matches(doc.environment)) termScore = Math.max(termScore, 0.95)
    if (matches(doc.lighting)) termScore = Math.max(termScore, 0.95)
    if (matches(doc.composition)) termScore = Math.max(termScore, 0.85)
    if (matches(doc.technique)) termScore = Math.max(termScore, 0.85)
    if (matches(doc.type)) termScore = Math.max(termScore, 0.9)
    if (doc.textures.some(matches)) termScore = Math.max(termScore, 0.9)
    if (matches(doc.charDetails)) termScore = Math.max(termScore, 0.92)
    if (matches(doc.palette)) termScore = Math.max(termScore, 0.9)
    if (doc.orientation === term) termScore = Math.max(termScore, 0.85)
    if (matches(doc.desc)) termScore = Math.max(termScore, 0.85)
    if (matches(doc.fileName)) termScore = Math.max(termScore, 0.55)

    // Color family proximity (e.g. blue -> azure/navy, dark -> charcoal/black)
    if (termScore < 0.75 && doc.primaryColors.length > 0) {
      const family = COLOR_FAMILY_SYNONYMS[term] || COLOR_FAMILY_SYNONYMS[stem]
      if (family) {
        if (doc.primaryColors.some((c) => family.some((f) => c.includes(f)))) {
          termScore = Math.max(termScore, 0.76)
        } else if (doc.secondaryColors.some((c) => family.some((f) => c.includes(f)))) {
          termScore = Math.max(termScore, 0.55)
        }
      }
    }

    // Visual/vibe synonym expansion
    if (termScore < 0.9) {
      const syns = SYNONYMS[term] || SYNONYMS[stem]
      if (syns) {
        for (let s = 0; s < syns.length; s++) {
          const syn = syns[s]
          if (
            doc.title.includes(syn) ||
            doc.category.includes(syn) ||
            doc.tags.some((t) => t.includes(syn)) ||
            doc.objects.some((o) => o.includes(syn)) ||
            doc.mood.includes(syn) ||
            doc.artStyle.includes(syn) ||
            doc.series.includes(syn) ||
            doc.environment.includes(syn) ||
            doc.lighting.includes(syn)
          ) {
            termScore = Math.max(termScore, 0.78)
            break
          } else if (doc.desc.includes(syn) || doc.palette.includes(syn) || doc.textures.some((t) => t.includes(syn))) {
            termScore = Math.max(termScore, 0.52)
          }
        }
      }
    }

    if (termScore > 0) {
      matchedTerms++
      total += termScore
    }
  }

  if (matchedTerms === 0) return 0
  const coverage = matchedTerms / terms.length
  return terms.length > 1 && matchedTerms < terms.length
    ? total * coverage * 0.65
    : total * (0.85 + 0.15 * coverage)
}

export function rankWallpapersSmart<T extends WallpaperSearchItem>(
  items: T[],
  query: string,
  limit?: number
): T[] {
  const cleanQuery = query.trim().toLowerCase()
  if (!cleanQuery) return limit ? items.slice(0, limit) : items
  const terms = cleanQuery.split(/\s+/).filter(Boolean)
  if (terms.length === 0) return limit ? items.slice(0, limit) : items

  const scored: { item: T; score: number }[] = []
  for (let i = 0; i < items.length; i++) {
    const score = scoreWallpaperSearchItem(items[i], cleanQuery, terms)
    if (score > 0) scored.push({ item: items[i], score })
  }
  scored.sort((a, b) => b.score - a.score)
  const capped = limit ? scored.slice(0, limit) : scored
  return capped.map((s) => s.item)
}
