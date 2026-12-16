# Megafoto — Arquitetura Industrial Multi-Match

## 1. Visão Geral & Stack

O **Megafoto** é uma plataforma web mobile-first de visualização gigapixel voltada para panoramas de estádios e grandes eventos. Cada partida/foto armazena suas dimensões reais, URL base de tiles (Cloudflare R2 ou rota local `/tiles`), setores navegáveis, placar e metadados de SEO diretamente no banco de dados.

- **Frontend / SSR**: Nuxt 3 (`<script setup>`, TypeScript estrito), Tailwind CSS, OpenSeadragon e GSAP.
- **Backend / Edge**: Nuxt Nitro Server Routes com validação Zod e rate limiting por IP.
- **Banco de Dados**: Neon Postgres com Drizzle ORM (`DATABASE_URL`), com fallback JSON isolado em `.data/store.json` apenas quando `DATABASE_URL` não está configurada em desenvolvimento local.
- **Armazenamento de Tiles & Mídia**: Cloudflare R2 (API S3 + CORS habilitado para o domínio de produção) e pasta `public/` para logos estáticos.
- **Deploy**: Vercel (Single-Service Nuxt 3).

---

## 2. Pipeline de Tiles Remotos (Cloudflare R2 & CORS)

1. **`../scripts/generate_tiles.py`** ([ver arquivo](../scripts/generate_tiles.py)):
   - Fatiamento piramidal XYZ (`256×256` px em JPEG otimizado, com suporte a imagens gigantes incluindo TIFF/JPEG) gravado em `photos/tiles/{z}/{x}/{y}.jpg`.
   - Gera `photos/tiles/meta.json` com `width`, `height` e `tileSize` exatos da foto processada.
2. **`../scripts/upload_tiles.py`** ([ver arquivo](../scripts/upload_tiles.py)):
   - Envia os tiles de forma paralela e incremental via API S3 para um prefixo dedicado no bucket R2 (`--prefix <slug>`), pulando arquivos já sincronizados e aplicando `Cache-Control: public, max-age=31536000, immutable`.
   - Ao final, imprime os metadados (`width`, `height`, `tileSize`) prontos para cadastro no painel `/admin`.
3. **`../scripts/cleanup_root_tiles.py`** ([ver arquivo](../scripts/cleanup_root_tiles.py)):
   - Remove de forma segura objetos legados da raiz do bucket (`0/...`, `meta.json`) preservando todos os prefixos de partidas (`--yes` para confirmar).
4. **Política de CORS no Cloudflare R2**:
   - O bucket público R2 precisa permitir `GET` (e `HEAD`) para `AllowedOrigins` incluindo o domínio canônico de produção (ex.: `https://gremio360.com.br`) e, se necessário, domínios de preview. Sem o cabeçalho `Access-Control-Allow-Origin`, o OpenSeadragon ou a geração do pôster PNG no Canvas sofrem bloqueio CORS.
5. **Fallback Local**:
   - [`../server/routes/tiles/[...path].get.ts`](../server/routes/tiles/[...path].get.ts) serve tiles locais de `photos/tiles/` durante desenvolvimento offline (`tilesBaseUrl = '/tiles'`).

---

## 3. Banco de Dados Conectado (Neon Postgres + Drizzle ORM)

A conexão e o instância Drizzle ficam centralizadas em [`../server/utils/db.ts`](../server/utils/db.ts), utilizando o schema definido em [`../server/database/schema.ts`](../server/database/schema.ts):

- **`matches`**: Catálogo de jogos/fotos gigapixel:
  - Identidade & publicação: `id` (UUID), `slug` (único), `title`, `match_date`, `is_published`, `is_featured`.
  - Mídia & geometria: `tiles_base_url`, `preview_image_url`, `image_width`, `image_height`, `tile_size`, `wrap_horizontal`.
  - Placar & contexto: `home_team`, `home_score`, `away_team`, `away_score`, `match_minute`, `venue`, `competition`.
  - Overrides & métricas: `splash_title`, `header_right_title`, `header_right_sub`, `poster_venue`, `seo_title`, `seo_description`, `sectors_json`, `text_overrides_json`, `visitors`.
- **`tags`**: Marcações dos torcedores:
  - `id`, `match_id` (`REFERENCES matches(id) ON DELETE CASCADE`), coordenadas normalizadas `(x, y)`, `name`, `sector`, `comment`, `owner_token`, `created_at`.
- **`site_stats`**: Contador global persistente (`key = 'global'`, `visitors`).
- **`site_config`**: Configuração global JSON (`key = 'main'`):
  - `dictionary` (textos padrão da interface + objetos `sponsor1` e `sponsor2` com `{ text, image, link }`).
  - `blockedWords` (lista normalizada de termos proibidos).

### Migração & Compatibilidade

- **[`../scripts/migrate_multimatch.mjs`](../scripts/migrate_multimatch.mjs)**: Script idempotente (com suporte a `--dry-run`) que cria/atualiza as tabelas no Neon Postgres, converte tags legadas sem `match_id`, transfere antigas dimensões/URLs de `.env` para o registro de jogo na tabela `matches` e limpa chaves obsoletas.
- [`../server/utils/siteConfigStore.ts`](../server/utils/siteConfigStore.ts) e `sanitizePlatformDictionary` em [`../shared/defaults.ts`](../shared/defaults.ts) normalizam leituras antigas de `site_config` automaticamente, sem exigir alteração de DDL ao adicionar ou ajustar patrocinadores.

---

## 4. Roteamento SEO Multi-Match & Contadores (4 Métricas)

- **`/` ([`../pages/index.vue`](../pages/index.vue))**: Renderiza em SSR o jogo marcado como principal (`is_featured`) e publicado mais recente via `/api/matches/latest`.
- **`/[match]` ([`../pages/[match].vue`](../pages/[match].vue))**: Rota SEO direta para qualquer partida pelo `slug` (`/api/matches/[slug]`), injetando `useSeoMeta`, OpenGraph e `<link rel="canonical">` no servidor com base em `NUXT_PUBLIC_SITE_URL` ([`../components/MatchExperience.vue`](../components/MatchExperience.vue)).
- **Seletor de Jogos**: Quando há mais de uma partida publicada, o header exibe um seletor rápido para alternar entre as fotos.
- **Contadores ao Vivo ([`../components/LiveStatsHud.vue`](../components/LiveStatsHud.vue))**:
  - Exibe 4 métricas sincronizadas com o banco: **Visitas do Jogo**, **Visitas Globais**, **Tags do Jogo** e **Tags Globais**.
  - `POST /api/stats/visit` incrementa atomicamente `matches.visitors` e `site_stats`, com deduplicação por cookie HTTP-only de 30 minutos por partida.

---

## 5. Engine Gigapixel, Spotlight Vignette & Share Poster

- **Visualizador & Culling ([`../components/GigapixelViewer.vue`](../components/GigapixelViewer.vue), [`../composables/useGigapixel.ts`](../composables/useGigapixel.ts))**:
  - Inicializa o OpenSeadragon com suporte a `wrapHorizontal` cilíndrico e limites verticais (`visibilityRatio`).
  - Converte cliques via `pointFromPixel` e projeta os pins via `pixelFromPoint` no evento `update-viewport` com DOM culling (incluindo réplica fantasma nas extremidades do loop horizontal).
- **Vinheta / Spotlight Adaptativa ao Zoom (`FOCO`)**:
  - Camada `z-10` (`pointer-events-none`) entre o canvas OpenSeadragon (`z-0`) e os marcadores (`z-20`/`z-30`) escurece suavemente as bordas para destacar o centro da busca sem bloquear arraste ou cliques.
  - A intensidade (`vignetteOpacity`) suaviza automaticamente em níveis profundos de zoom e pode ser ligada/desligada a qualquer momento pelo botão **FOCO** no header direito ([`../composables/useMegafotoState.ts`](../composables/useMegafotoState.ts), [`../components/MatchExperience.vue`](../components/MatchExperience.vue)).
- **Gerador de Pôster PNG ([`../components/SharePosterModal.vue`](../components/SharePosterModal.vue))**:
  - Renderiza client-side em Canvas `1080×1350` costurando tiles diretamente da URL R2 do jogo ativo, com recorte ampliado PiP do ponto marcado, placar broadcast, nome/setor/comentário do torcedor e barra publicitária com os logos dos patrocinadores no rodapé.
  - Compartilhamento nativo: em navegadores com Web Share de arquivos (`navigator.canShare({ files })`, tipicamente mobile), o botão principal abre o share sheet do SO (Instagram Stories, WhatsApp etc.) com uma variante `1080×1920` (9:16, com safe zones para a UI de Stories) gerada após o preview; sem suporte, mantém o download do PNG `1080×1350`. Eventos GA4: `poster_share` (`outcome`: `shared`/`cancelled`/`fallback_download`) e `poster_download`.

---

## 6. Patrocinadores & Descoberta de Logos (`public/`)

- **Slots de Patrocínio**: `sponsor1` e `sponsor2` (`{ text, image, link }`) substituem o antigo subtítulo fixo do header e podem ser configurados globalmente no `/admin` (ou sobrescritos por jogo via `text_overrides_json`).
- **Descoberta Automática de Arquivos**:
  - [`../shared/scanPublicLogos.ts`](../shared/scanPublicLogos.ts) varre `public/` recursivamente (`.png`, `.svg`, `.webp`, `.jpg`, `.jpeg`, `.avif`, ignorando dotfiles e `tiles/`).
  - Executado em build time no [`../nuxt.config.ts`](../nuxt.config.ts) (`runtimeConfig.publicLogos`) e em runtime no endpoint autenticado [`../server/api/admin/logos.get.ts`](../server/api/admin/logos.get.ts), garantindo funcionamento tanto local quanto no runtime serverless da Vercel.
- **Renderização**:
  - No header esquerdo (`MatchExperience.vue`), exibe logo e/ou texto com link externo opcional (`target="_blank" rel="noopener noreferrer"`).
  - No pôster PNG (`SharePosterModal.vue`), carrega os logos com `crossOrigin="anonymous"` (para não invalidar o export do canvas) e desenha a faixa inferior de patrocínio.

---

## 7. Segurança, Moderação & Painel Admin (`/admin`)

- **Autenticação Admin ([`../server/utils/adminAuth.ts`](../server/utils/adminAuth.ts))**: Cookie HTTP-only assinado com HMAC-SHA256, expiração de 12h e comparação em tempo constante (`timingSafeEqual`); exige `ADMIN_PASSWORD` em produção.
- **Proteção de Cache & Headers**: Middleware [`../server/middleware/adminNoStore.ts`](../server/middleware/adminNoStore.ts) e `routeRules` em [`../nuxt.config.ts`](../nuxt.config.ts) garantem `Cache-Control: no-store` em `/api/admin/**`, além de `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` e `Permissions-Policy`.
- **Rate Limiting & Validação**:
  - [`../server/utils/rateLimit.ts`](../server/utils/rateLimit.ts) aplica limites por IP em login admin, criação de tags e contagem de visitas.
  - [`../server/utils/validators.ts`](../server/utils/validators.ts) valida UUIDs, dimensões, setores e URLs seguras (`isSafeMediaUrl` / `isSafeLinkUrl`), bloqueando esquemas `javascript:` e `data:`.
  - [`../server/utils/ownerAuth.ts`](../server/utils/ownerAuth.ts) vincula cada marcação ao cookie `owner_token` do criador (1 pin por sessão por jogo, permitindo edição/exclusão pelo próprio torcedor).
- **Moderação Anti-Evasão ([`../server/utils/moderation.ts`](../server/utils/moderation.ts))**: Normaliza acentos, separadores e substituições l33t antes de persistir marcações ou edições.
- **Painel Admin ([`../pages/admin.vue`](../pages/admin.vue))**:
  - **Marcações**: Busca instantânea (nome, jogo, setor, comentário, ID), filtro por partida, edição inline e exclusão definitiva.
  - **Jogos / Fotos**: CRUD completo com URL base R2, dimensões (`width × height`, `tileSize`), setores da arquibancada, placar, flags de publicação/capa principal (`/`) e SEO por partida.
  - **Dicionário Global & Patrocinadores**: Edição de todos os rótulos da interface + seleção de logos em `public/` (ou URL externa) para `sponsor1` e `sponsor2` com preview ao vivo.
  - **Palavras Bloqueadas**: Adição em lote e remoção em tempo real.

---

## 8. Variáveis de Ambiente & Deploy (Vercel)

Consulte [`../.env.example`](../.env.example) para o modelo completo:

| Variável | Tipo na Vercel | Escopo | Finalidade |
| --- | --- | --- | --- |
| `DATABASE_URL` | **Secret** | Servidor | String de conexão do Neon Postgres |
| `ADMIN_PASSWORD` | **Secret** | Servidor | Senha do painel `/admin` e assinatura HMAC da sessão |
| `NUXT_PUBLIC_SITE_URL` | **Config** | Público / SSR | URL canônica do domínio (ex.: `https://gremio360.com.br`) para SEO/OG |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | **Local** (`.env`) | Scripts Python | Upload e manutenção de tiles no Cloudflare R2 via `scripts/` |
