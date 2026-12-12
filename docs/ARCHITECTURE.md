# Megafoto — Arquitetura Industrial Multi-Match

## 1. Visão Geral

O **Megafoto** é uma plataforma web Nuxt 3 + Neon Postgres (Drizzle ORM) + OpenSeadragon para navegação em fotografias panorâmicas gigapixel de múltiplas partidas e eventos. Todos os metadados visuais, dimensões da imagem, URL base dos tiles (Cloudflare R2 ou local `/tiles`) e setores navegáveis residem diretamente no banco de dados.

## 2. Pipeline de Tiles & Armazenamento (Cloudflare R2)

1. `scripts/generate_tiles.py`: Fatiamento piramidal XYZ (`256×256` px, JPEG otimizado) em `photos/tiles/{z}/{x}/{y}.jpg`, gerando `photos/tiles/meta.json` com `width`, `height` e `tileSize`.
2. `scripts/upload_tiles.py`: Envia os tiles incrementalmente para um prefixo dedicado no Cloudflare R2 (`--prefix <slug>`), imprimindo os valores de `meta.json` ao final para cadastro no painel administrativo (`/admin`).

## 3. Modelo de Dados (`server/database/schema.ts`)

- **`matches`**: Registro por partida/foto (`id`, `slug` único, `title`, `match_date`, `is_published`, `is_featured`, `tiles_base_url`, `preview_image_url`, `image_width`, `image_height`, `tile_size`, `wrap_horizontal`, `home_team`, `home_score`, `away_team`, `away_score`, `match_minute`, `venue`, `competition`, overrides opcionais de textos/SEO, `sectors_json`, `text_overrides_json`, `visitors`).
- **`tags`**: Marcações vinculadas via `match_id` (`REFERENCES matches(id) ON DELETE CASCADE`), coordenadas normalizadas `(x, y)`, `name`, `sector`, `comment` e `owner_token`.
- **`site_stats`**: Contador global (`key = 'global'`, `visitors`).
- **`site_config`**: Dicionário genérico padrão da plataforma (`dictionary`) e `blockedWords` (`key = 'main'`).

## 4. Roteamento SEO & Contadores

- **`/` ([pages/index.vue](file:///Users/gustavo.pereira/Web/Megafoto/pages/index.vue))**: Renderiza em SSR o jogo mais recente marcado como principal/publicado (`/api/matches/latest`).
- **`/[match]` ([pages/[match].vue](file:///Users/gustavo.pereira/Web/Megafoto/pages/[match].vue))**: Rota SEO dedicada para qualquer jogo pelo `slug` (`/api/matches/[slug]`), injetando `useSeoMeta` e canonical URL no servidor.
- **Métricas**: `POST /api/stats/visit` incrementa atomicamente as visitas do jogo (`matches.visitors`) e globais (`site_stats`), com deduplicação por cookie HTTP-only de 30 minutos; os totais de tags por jogo e globais são calculados diretamente sobre `tags`.

## 5. Segurança & Moderação

- Autenticação administrativa via HMAC-SHA256 com timestamp de expiração e comparação `timingSafeEqual` ([server/utils/adminAuth.ts](file:///Users/gustavo.pereira/Web/Megafoto/server/utils/adminAuth.ts)); em produção exige `ADMIN_PASSWORD`.
- Rate limiting em memória por IP ([server/utils/rateLimit.ts](file:///Users/gustavo.pereira/Web/Megafoto/server/utils/rateLimit.ts)) para login admin, criação de tags e visitas.
- Validação UUID, cabeçalhos de segurança globais (`routeRules` no `nuxt.config.ts`) e filtro anti-evasão com suporte a acentos, separadores e l33t speak em [server/utils/moderation.ts](file:///Users/gustavo.pereira/Web/Megafoto/server/utils/moderation.ts).
- Admin completo em [pages/admin.vue](file:///Users/gustavo.pereira/Web/Megafoto/pages/admin.vue) com busca rápida + filtro por jogo, edição e exclusão de marcações, CRUD de jogos/fotos e gerenciamento de dicionário e palavras bloqueadas.
