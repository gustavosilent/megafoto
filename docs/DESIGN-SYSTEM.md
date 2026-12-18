# Interface and interaction

Preserve the current full-screen photo, dark broadcast styling, blue pins, scoreboard and sponsor hierarchy. Extract the actual palette, typography, spacing and motion from source before adding tokens. Keep the primary action visible above safe-area insets. Keep technical camera details secondary.

| Mode | Primary action | Behavior |
|---|---|---|
| First visit | Me encontrar | Dismissible hint, free exploration always available |
| Browse | Marcar minha presença | Keep search and sectors accessible |
| Placement | Toque em você na foto | Fade other markers, retain movement, explicit cancel |
| Preview | Confirmar posição | Show crop, adjust and return without losing zoom |
| Saved | Encontrar um amigo | Preserve download and share choices |
| Invite | Sou eu! | Reveal privately, require deliberate confirmation before publication |

Use a compact bottom sheet on narrow screens and an anchored panel on wide screens. Reposition panels to keep the target visible. Support 320 CSS px through desktop, landscape, virtual keyboard and enlarged text. Aim for 44 CSS px touch targets, visible focus, labeled buttons and non-color status cues. Escape dismisses the active layer and restores focus. Provide keyboard camera movement and a center-target placement alternative. Respect reduced motion. Announce loading and errors without announcing camera updates every frame.

## M7 implementation

Nuxt imports `design system/tokens.css`. Tailwind maps display and condensed to Barlow Condensed, UI to the system stack and mono to IBM Plex Mono. The Google Fonts request retains the poster's Archivo and Inter faces. The canvas keeps its original palette and type settings. Use `text-accent` on panels and dark labels on solid `bg-gremio`.

- G3Button passes native attributes and events through to a button. Set type explicitly inside forms. Loading sets busy and disabled. Use primary for the main action, secondary by default, quiet for contextual controls and danger for destructive actions.
- G3Toggle uses aria-pressed. G3Icon defaults to 20 px and stroke 1.5. G3Field wraps a native input or select so v-model, labels and constraints remain on the form.
- G3Header, G3Scoreboard, G3ZoomControl and G3SectorNav expose their native roots to the existing intro. G3HudReadout, G3LiveBadge and G3StatCounter render camera and match information.
- G3Dialog uses showModal and closes before unmount to restore focus. G3Notice announces status. G3Badge labels achievements.
- The 131 original sites include 127 G3Button uses (21 primary, 9 danger, 55 quiet, 42 default including the conditional presence CTA), two G3Toggle uses and two native photo overlays. The pin and cluster require the viewer's direct positioning and hit testing. Quiet controls retain layout-specific classes for tabs, list rows, disclosure and close buttons.

Use /styleguide in development or the isolated QA build. The gallery demonstrates variants and uses real browser hover, focus and press states.
