// Auditoría Lighthouse (móvil y escritorio) de la PWA. Guarda los informes en docs/lighthouse/.
//   npm run lighthouse                          → audita http://localhost:4173 (antes: npm start)
//   npm run lighthouse -- https://mi-app.onrender.com
// Si Chrome no está en la ruta habitual: CHROME_PATH=/ruta/a/chrome npm run lighthouse
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const url = (process.argv[2] || 'http://localhost:4173').replace(/\/$/, '') + '/'
const out = 'docs/lighthouse'
mkdirSync(out, { recursive: true })
const bin = createRequire(import.meta.url).resolve('lighthouse/cli/index.js')
const stamp = new Date().toISOString().slice(0, 10)
let failed = false

for (const preset of ['mobile', 'desktop']) {
  const base = `${out}/${new URL(url).hostname}-${preset}-${stamp}`
  const args = [bin, url, '--quiet', '--chrome-flags=--headless=new --no-sandbox', '--output=json', '--output=html', `--output-path=${base}`]
  if (preset === 'desktop') args.push('--preset=desktop')
  console.log(`\n▶ Lighthouse (${preset}) → ${url}`)
  const run = spawnSync(process.execPath, args, { stdio: 'inherit' })
  if (run.status !== 0) {
    failed = true
    continue
  }
  const report = JSON.parse(readFileSync(`${base}.report.json`, 'utf8'))
  for (const [name, c] of Object.entries(report.categories)) {
    if (name === 'agentic-browsing') continue
    const score = Math.round((c.score ?? 0) * 100)
    console.log(`  ${score >= 90 ? '✔' : '✖'} ${c.title}: ${score}`)
  }
}
process.exit(failed ? 1 : 0)
