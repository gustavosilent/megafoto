type Entry = 'direct' | 'tag' | 'invitation'
type Device = 'mobile' | 'desktop'
type Payload = Record<string, string | number>
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

export function createViewAnalytics(
  matchId: string, entry: Entry, device: Device, send: (event: Payload) => void
) {
  const started = Date.now()
  const seen = new Set<string>()
  const submitted = new Set<string>()
  let attempt = ''
  let revisions = 0

  function emit(name: string, fields: Payload = {}) {
    if (!uuid.test(matchId)) return
    try {
      send({
        name, schema_version: 1, event_id: crypto.randomUUID(),
        timestamp: new Date().toISOString(), match_id: matchId,
        entry_source: entry === 'tag' || entry === 'invitation' ? entry : 'direct',
        device_class: device === 'mobile' ? device : 'desktop',
        ...fields
      })
    } catch { /* Measurement must never affect the viewer. */ }
  }

  function once(name: string, fields?: Payload) {
    if (seen.has(name)) return
    seen.add(name)
    emit(name, fields)
  }

  function start() {
    if (attempt) return
    try { attempt = crypto.randomUUID() } catch { return }
    revisions = 0
    emit('tag_started', { attempt_id: attempt })
  }

  return {
    open: () => once('panorama_opened'),
    ready: () => once('panorama_ready', { elapsed_ms: Math.max(0, Date.now() - started) }),
    interact: () => once('first_interaction'),
    skip: () => once('intro_skipped'),
    threshold: () => once('zoom_threshold_reached'),
    sector(method: 'click' | 'keyboard') {
      if (method === 'click' || method === 'keyboard') emit('sector_selected', { method })
    },
    sharedOpen: () => once('shared_link_opened'),
    invitation: () => emit('friend_invitation_created'),
    referral: () => once('referred_tag_created'),
    huntStart: () => emit('challenge_started'),
    huntComplete: () => emit('challenge_completed'),
    archive: () => emit('archive_opened'),
    passport: () => once('passport_linked'),
    story: () => emit('story_opened'),
    reaction: () => emit('reaction_saved'),
    share(channel: 'copy' | 'whatsapp' | 'native' | 'x') {
      if (['copy', 'whatsapp', 'native', 'x'].includes(channel)) emit('share_clicked', { channel })
    },
    souvenir(format: string, version: string, downloaded = false) {
      if (!['story', 'feed', 'square', 'preview'].includes(format)) return
      const key = 'asset:' + version + ':' + format
      if (downloaded) emit('souvenir_downloaded', { format })
      else if (!seen.has(key)) {
        seen.add(key)
        emit('souvenir_generated', { format })
      }
    },
    start,
    position() {
      start()
      if (attempt) emit('tag_position_selected', { attempt_id: attempt, revision_count: revisions++ })
    },
    cancel() {
      if (attempt) emit('tag_abandoned', { attempt_id: attempt })
      attempt = ''
    },
    submit(record: string) {
      if (!attempt || !record || submitted.has(record)) return
      submitted.add(record)
      emit('tag_submitted', { attempt_id: attempt })
      attempt = ''
    }
  }
}
