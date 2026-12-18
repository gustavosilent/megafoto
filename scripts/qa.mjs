import { spawn, spawnSync } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { DEFAULT_MATCH_SECTORS } from '../shared/defaults.ts'

// Use a separate working directory for Nitro, including legacy JSON and subscriber data.
const cwd = mkdtempSync(resolve(tmpdir(), 'megafoto-qa-'))
const tiles = resolve('photos/tiles')
const { width, height, tileSize } = JSON.parse(readFileSync(resolve(tiles, 'meta.json'), 'utf8'))
mkdirSync(resolve(cwd, 'photos'))
symlinkSync(tiles, resolve(cwd, 'photos/tiles'), 'dir')
mkdirSync(resolve(cwd, '.data'))

const aspect = height / width
const sectors = DEFAULT_MATCH_SECTORS.map(s => ({ ...s, y: aspect / 2, zoom: 8 }))
sectors[2].challenge = {
  id: 'qa-center', revision: ['/tiles', width, height].join('|'),
  clue: 'Teste local · centraliza a foto no setor Central.', hint: 'Usa o mapa para ir ao setor Central.',
  left: 0.47, right: 0.53, top: aspect * 0.4, bottom: aspect * 0.6
}
sectors[2].challenges = [
  { ...sectors[2].challenge, id: 'qa-left', title: 'Lado esquerdo', left: 0.18, right: 0.32,
    clue: 'Encontra a faixa central no quarto esquerdo da foto.', hint: 'Tenta mais perto da lateral esquerda, na metade da altura.' },
  { ...sectors[2].challenge, id: 'qa-draft', title: 'Rascunho de teste', published: false }
]
const matches = [1, 2].map(n => ({
  id: randomUUID(), slug: 'teste-' + n, title: 'Grêmio × Teste ' + n,
  matchDate: '2026-06-0' + n + 'T20:00:00Z', isPublished: true, isFeatured: n === 2,
  tilesBaseUrl: '/tiles', imageWidth: width, imageHeight: height, tileSize, wrapHorizontal: false,
  homeTeam: 'GRE', awayTeam: 'QA', homeScore: '3', awayScore: '0', matchMinute: '90′',
  venue: 'Arena do Grêmio', competition: 'Teste local', sectors, visitors: 0, textOverrides: {},
  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
}))
const tags = matches.flatMap(match => ['Torcida', 'Família', 'Viagem'].map((story, i) => ({
  id: randomUUID(), match_id: match.id, x: 0.48 + i * 0.02, y: aspect * 0.5,
  name: 'Teste ' + (i + 1), sector: sectors[2].label, story,
  comment: ['Dá-lhe, Grêmio!', 'Minha primeira vez na Arena!', 'Vim de longe!'][i],
  owner_token: null, created_at: new Date().toISOString()
})))
// Keep the featured match sparse. Use the archive entry for dense marker testing.
for (let i = 0; i < 200; i++) {
  tags.push({
    id: randomUUID(), match_id: matches[0].id, x: 0.43 + (i % 20) * 0.007,
    y: aspect * (0.32 + Math.floor(i / 20) * 0.04), reported: i === 0, name: 'Teste de grupo ' + (i + 1),
    sector: sectors[2].label, comment: '', owner_token: null, created_at: new Date().toISOString()
  })
}
writeFileSync(resolve(cwd, '.data/store.json'), JSON.stringify({ matches, tags }))

// Do not inherit DATABASE_URL, R2 keys, site origin, analytics or admin credentials.
const dotenv = resolve(cwd, 'empty.env')
writeFileSync(dotenv, '')
const build = spawnSync(process.execPath, ['node_modules/nuxt/bin/nuxt.mjs', 'build', '--dotenv', dotenv], {
  env: { G360_QA: '1', PATH: process.env.PATH, HOME: process.env.HOME, NUXT_TELEMETRY_DISABLED: '1' },
  stdio: 'inherit'
})
if (build.status !== 0) process.exit(build.status || 1)

const port = process.env.QA_PORT || '4311'
if (!/^\d+$/.test(port) || Number(port) < 1024 || Number(port) > 65535) throw Error('Invalid QA_PORT')
const origin = 'http://127.0.0.1:' + port
const password = randomBytes(12).toString('hex')
// A subsequent repository build must not change the running fixture server.
cpSync(resolve('.output'), resolve(cwd, '.output'), { recursive: true })
const server = spawn(process.execPath, ['.output/server/index.mjs'], {
  cwd, stdio: 'inherit',
  env: { HOST: '127.0.0.1', PORT: port, NUXT_ADMIN_PASSWORD: password,
    NUXT_PUBLIC_SITE_URL: origin, NUXT_PUBLIC_GA_MEASUREMENT_ID: 'off' }
})
console.log('QA local · ' + origin + ' · dados temporários em ' + cwd)
console.log('Senha temporária de /admin · ' + password)
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal))
server.on('exit', code => { process.exitCode = code ?? 0 })
