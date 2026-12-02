export interface FanTag {
  id: string
  x: number
  y: number
  name: string
  sector: string
  comment: string
  created_at: string
  is_owner?: boolean
}

export interface CreateFanTagRequest {
  x: number
  y: number
  name: string
  sector: string
  comment: string
}

export interface UpdateFanTagRequest {
  name: string
  sector: string
  comment: string
}

export interface TagsApiResponse {
  tags: FanTag[]
  total: number
  visitors: number
  source: 'database' | 'local'
}

export interface VisitStatsApiResponse {
  visitors: number
  totalTags: number
  source: 'database' | 'local'
}

export interface CreateTagApiResponse {
  tag: FanTag
  source: 'database' | 'local'
}

export interface UpdateTagApiResponse {
  tag: FanTag
  source: 'database' | 'local'
}

export interface DeleteTagApiResponse {
  deleted: true
  id: string
  source: 'database' | 'local'
}

export interface ProjectedMarker {
  key: string
  tag: FanTag
  xPx: number
  yPx: number
}

export interface PendingTagPoint {
  x: number
  y: number
  xPx: number
  yPx: number
}

export interface SiteTextsConfig {
  splashTitle: string
  headerBrand: string
  headerSub: string
  headerRightTitle: string
  headerRightSub: string
  homeTeam: string
  homeScore: string
  awayTeam: string
  awayScore: string
  matchMinute: string
  posterBrand: string
  posterVenue: string
}

export interface AdminOverviewResponse {
  texts: SiteTextsConfig
  blockedWords: string[]
  tags: FanTag[]
  totalTags: number
  visitors: number
}

export interface GigapixelConfig {
  imageWidth: number
  imageHeight: number
  tileSize: number
  tilesBaseUrl: string
  panoramaPreviewUrl: string
}
