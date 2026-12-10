import { defineConfig } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const data = process.env.MARGINALIA_E2E_DATA ?? mkdtempSync(join(tmpdir(), 'marginalia-e2e-'))
const local = 'http://127.0.0.1:8765'
const mock = 'http://127.0.0.1:8766'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  use: {baseURL:local, viewport:{width:1440,height:1000},
    channel:process.env.MARGINALIA_CHROME === '1' ? 'chrome' : undefined,
    trace:'retain-on-failure', screenshot:'only-on-failure'},
  webServer: [
    { command:`${process.env.MARGINALIA_PYTHON ?? 'python3'} scripts/start.py`, cwd:'..',
      url:local + '/api/health', env:{MARGINALIA_DATA_DIR:data}, reuseExistingServer:false },
    { command:`${process.env.MARGINALIA_PYTHON ?? 'python3'} tests/mock_provider.py`, cwd:'..',
      url:mock + '/health', reuseExistingServer:false },
  ],
})
