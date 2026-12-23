// Bundle a downloadable extension restricted to this deployment.
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const origin = process.env.SCREENMATE_WEB_ORIGIN?.replace(/\/$/, '')
if (!origin || !origin.startsWith('https://') || new URL(origin).origin !== origin) {
  throw new Error('Set SCREENMATE_WEB_ORIGIN to the public HTTPS origin.')
}
for (const cwd of ['web', 'extension']) {
  const env = { ...process.env, VITE_SCREENMATE_WEB_ORIGIN: origin, VITE_WEB_BASE_URL: origin,
    VITE_API_BASE_URL: cwd === 'web' ? '/api' : origin + '/api', VITE_SITE_BUILD: 'true' }
  execFileSync('npm', ['run', 'build'], { cwd, env, stdio: 'inherit' })
}
const path = 'extension/dist/manifest.json'
const manifest = JSON.parse(readFileSync(path))
manifest.name = 'ScreenMate 배포용'
manifest.host_permissions = [origin + '/*']
manifest.externally_connectable.matches = [origin + '/*']
writeFileSync(path, JSON.stringify(manifest, null, 2))
