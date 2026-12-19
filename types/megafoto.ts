export interface Challenge {
  id: string
  title?: string
  published?: boolean
  clue: string
  hint: string
  revision: string
  left: number
  right: number
  top: number
  bottom: number
}

export interface MatchSector {
  challenge?: Challenge
  challenges?: readonly Challenge[]
  region?: {
    revision: string
    left: number
    right: number
    top: number
    bottom: number
    tier?: string
    gate?: string
    block?: string
  }
  id: string
  label: string
  shortLabel: string
  x: number
  y: number
  zoom: number
}

export interface SponsorSlot {
  text: string
  image: string
  link: string
}

export interface PublicLogoItem {
  label: string
  url: string
}

export interface PlatformDictionary {
  siteTitle: string
  siteDescription: string
  splashTitle: string
  headerBrand: string
  sponsor1: SponsorSlot
  sponsor2: SponsorSlot
  headerRightSub: string
  posterBrand: string
  adminBrand: string
  liveBadge: string
  matchVisitorsLabel: string
  globalVisitorsLabel: string
  matchTagsLabel: string
  globalTagsLabel: string
  cameraZoomLabel: string
  cameraCoordLabel: string
  newTagEyebrow: string
  newTagTitle: string
  newTagSubmit: string
  shareButtonLabel: string
  ownerBadgeLabel: string
  onePinNotice: string
  posterZoomLabel: string
  posterDownloadLabel: string
  posterShareLabel: string
  matchesArchiveLabel: string
}

export interface MatchConfig {
  id: string
  slug: string
  title: string
  matchDate: string | null
  isPublished: boolean
  isFeatured: boolean
  tilesBaseUrl: string
  previewImageUrl: string | null
  imageWidth: number
  imageHeight: number
  tileSize: number
  wrapHorizontal: boolean
  homeTeam: string
  homeScore: string
  awayTeam: string
  awayScore: string
  matchMinute: string
  venue: string
  competition: string
  splashTitle: string | null
  headerRightTitle: string | null
  headerRightSub: string | null
  posterVenue: string | null
  seoTitle: string | null
  seoDescription: string | null
  sectors: MatchSector[]
  textOverrides: Partial<PlatformDictionary>
  visitors: number
  createdAt: string
  updatedAt: string
}

export interface MatchSummary {
  thumbnail?: string | null
  id: string
  slug: string
  title: string
  homeTeam: string
  homeScore: string
  awayTeam: string
  awayScore: string
  matchMinute: string
  venue: string
  matchDate: string | null
  isPublished: boolean
  isFeatured: boolean
  matchVisitors: number
  matchTags: number
}

export interface ResolvedMatchTexts extends PlatformDictionary {
  headerRightTitle: string
  homeTeam: string
  homeScore: string
  awayTeam: string
  awayScore: string
  matchMinute: string
  venue: string
  competition: string
  posterVenue: string
  seoTitle: string
  seoDescription: string
}

export interface PlatformStats {
  matchVisitors: number
  globalVisitors: number
  matchTags: number
  globalTags: number
}

export interface FanTag {
  story?: string | null
  reported?: boolean
  id: string
  match_id: string
  x: number
  y: number
  name: string
  sector: string
  comment: string
  created_at: string
  is_owner?: boolean
  match_title?: string
  match_slug?: string
}

export interface CreateFanTagRequest {
  matchId: string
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

export interface UpsertMatchRequest {
  slug: string
  title: string
  matchDate?: string | null
  isPublished: boolean
  isFeatured: boolean
  tilesBaseUrl: string
  previewImageUrl?: string | null
  imageWidth: number
  imageHeight: number
  tileSize: number
  wrapHorizontal: boolean
  homeTeam: string
  homeScore: string
  awayTeam: string
  awayScore: string
  matchMinute: string
  venue: string
  competition?: string
  splashTitle?: string | null
  headerRightTitle?: string | null
  headerRightSub?: string | null
  posterVenue?: string | null
  seoTitle?: string | null
  seoDescription?: string | null
  sectors: MatchSector[]
  textOverrides?: Partial<PlatformDictionary>
}

export interface MatchPayloadResponse {
  match: MatchConfig
  dictionary: PlatformDictionary
  resolved: ResolvedMatchTexts
  stats: PlatformStats
  matches: MatchSummary[]
  source: 'database' | 'local'
}

export interface TagsApiResponse {
  tags: FanTag[]
  total: number
  stats: PlatformStats
  source: 'database' | 'local'
}

export interface VisitStatsApiResponse {
  stats: PlatformStats
  counted: boolean
  source: 'database' | 'local'
}

export interface CreateTagApiResponse {
  tag: FanTag
  source: 'database' | 'local'
  passportLinked?: boolean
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

export interface SubscriberEntry {
  contact: string
  channel: 'email' | 'whatsapp'
  matchSlug: string
  source: string
  createdAt: string
}

export type PassportStatus = 'active' | 'deactivated'

export interface PassportProfile {
  id: string
  displayName: string
  autoFillName: boolean
  recoveryEmail: string | null
  emailVerified: boolean
  pendingEmail: string | null
  status: PassportStatus
  createdAt: string
  hasDownloadableKey: boolean
}

export interface PassportStats {
  totalMatches: number
  totalBadges: number
  totalLikesReceived: number
  totalLikesGiven: number
}

export interface PassportMergeSummary {
  tags: number
  badges: number
  likes: number
}

export interface PassportMergeConflict {
  matchId: string
  matchTitle: string
  matchSlug: string
  existingTag: {
    id: string
    name: string
    sector: string
    comment: string
    createdAt: string
  }
  pendingTag: {
    id: string
    name: string
    sector: string
    comment: string
    createdAt: string
  }
}

export interface PassportStampBadge {
  id: string
  title: string
}

export interface PassportStampDetail {
  id: string
  matchId: string
  title: string
  slug: string
  date: string | null
  home?: string
  away?: string
  homeScore?: string
  awayScore?: string
  venue?: string
  name: string
  sector: string
  comment: string
  story: string | null
  likesCount: number
  badges: PassportStampBadge[]
}

export interface PassportEarnedBadge {
  matchId: string
  matchTitle: string
  matchSlug: string
  matchDate: string | null
  challengeId: string
  title: string
}

export interface PassportSessionSummary {
  signedIn: boolean
  displayName: string
  autoFillName: boolean
  hasRecoveryEmail: boolean
  totalStamps: number
  totalBadges: number
  totalLikesReceived: number
  unlinkedDeviceCount: number
}

export interface AdminPassportEntry {
  id: string
  shortId: string
  displayName: string
  recoveryEmail: string | null
  emailVerified: boolean
  status: PassportStatus
  matchesCount: number
  badgesCount: number
  likesReceived: number
  createdAt: string
  lastSeenAt: string
  deactivatedAt: string | null
}

export interface AdminOverviewResponse {
  dictionary: PlatformDictionary
  blockedWords: string[]
  matches: MatchConfig[]
  matchSummaries: MatchSummary[]
  tags: FanTag[]
  subscribers: SubscriberEntry[]
  passports: AdminPassportEntry[]
  stats: {
    globalVisitors: number
    globalTags: number
    totalMatches: number
  }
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
