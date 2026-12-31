// The experimental daemon mode: snapraid-daemon runs the jobs of its array
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { rm } from 'node:fs/promises'
import { createArray, openArray } from '../harness/array'
import { API_URL, DAEMON_ARRAY, DAEMON_URL, ROOT, SNAPRAID15 } from '../harness/env'
import { expect, expectHealth, test } from '../harness/fixtures'

// The version scripts/setup-tools.sh builds
const DAEMON_VERSION = readFileSync(join(ROOT, 'apps/server/src/engine/REVIEWED_DAEMON_VERSION'), 'utf8').trim()

interface DaemonTask {
  command: string
  status: string
  exit_code?: number
}

const useDaemon = async (page: Page, configPath: string) => {
  await page.goto('/automation')
  await page.getByRole('switch', { name: 'snapraid-daemon' }).click()
  await page.getByRole('combobox', { name: 'Configuration the daemon serves' }).click()
  await page.getByRole('option', { name: /Daemon array/ }).click()
  await page.getByLabel('Daemon address').fill(DAEMON_URL)
  await page.getByRole('button', { name: 'Test connection' }).click()
  await expect(page.getByText(`Connected: snapraid-daemon ${DAEMON_VERSION} with SnapRAID`)).toContainText(
    `serving ${configPath}`,
  )
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Settings saved')).toBeVisible()
}

test('a sync of the daemon\'s array runs as a task of snapraid-daemon', async ({ page, app }) => {
  const array = openArray(DAEMON_ARRAY, { snapraid: SNAPRAID15 })
  await array.writeFile('d1', `photos/daemon-${Date.now()}.jpg`, 150)
  await app.addArray(array, 'Daemon array')
  try {
    await useDaemon(page, array.configPath)

    await page.goto('/')
    await expectHealth(page, 'All good')
    await page.getByRole('button', { name: 'Sync', exact: true }).click()
    const preview = page.getByRole('dialog', { name: 'Prepare sync' })
    await expect(preview).toContainText('New')
    await preview.getByRole('button', { name: 'Start sync' }).click()
    await app.expectFinished('Sync')

    const tasks: { history: DaemonTask[] } = await (await fetch(`${DAEMON_URL}/snapraid/v1/tasks`)).json()
    expect(tasks.history.filter((task) => task.command === 'sync').at(-1)).toMatchObject({ status: 'terminated', exit_code: 0 })
    expect(await array.snapraid('diff')).toMatch(/No differences/)
  } finally {
    await app.api.put(`${API_URL}/engine`, { data: { mode: 'cli', daemons: [] } })
  }
})

test('a sync the daemon\'s SnapRAID refused runs anyway only after the confirmation', async ({ page, app }) => {
  const array = openArray(DAEMON_ARRAY, { snapraid: SNAPRAID15 })
  const other = await createArray('daemon-other')
  // The array added last is the one selected after a reload
  await app.addArray(other, 'Other array')
  await app.addArray(array, 'Daemon array')
  const syncs = async () => {
    const tasks: { history: DaemonTask[] } = await (await fetch(`${DAEMON_URL}/snapraid/v1/tasks`)).json()
    return tasks.history.filter((task) => task.command === 'sync')
  }
  const show = async (name: string) => {
    await page.getByRole('button', { name: /Active array/ }).click()
    await page.getByRole('menuitemradio', { name }).or(page.getByRole('menuitem', { name })).click()
    // Closed: while open it hides the page, and nothing would be found
    await expect(page.getByRole('menu')).toHaveCount(0)
    await expect(page.getByRole('button', { name: `Active array ${name}` })).toBeVisible()
  }
  // Not one file of d2 is left, as after a replacement that restored nothing
  for (const folder of ['movies', 'music']) await rm(join(array.disk('d2'), folder), { recursive: true, force: true })
  try {
    await useDaemon(page, array.configPath)
    await page.goto('/')
    await show('Daemon array')
    await page.getByRole('button', { name: 'Sync', exact: true }).click()
    await page.getByRole('dialog', { name: 'Prepare sync' }).getByRole('button', { name: 'Start sync' }).click()
    const anyway = page.getByRole('button', { name: 'Sync anyway' })
    await expect(anyway).toBeVisible()
    await app.waitForIdle()

    // It would force the array shown: only the refused one offers it
    await show('Other array')
    await expect(anyway).toHaveCount(0)
    await show('Daemon array')

    // Also from the daemon's task history, so it is there after a reload
    await page.reload()
    await anyway.click()
    const before = (await syncs()).length
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click()
    // Gone, not only fading out: the next click would land in the old dialog
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    expect((await syncs()).length).toBe(before)

    await anyway.click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Sync anyway' }).click()
    await app.expectFinished('Sync')
    expect((await syncs()).at(-1)).toMatchObject({ status: 'terminated', exit_code: 0 })
    expect(await array.snapraid('diff')).toMatch(/No differences/)
  } finally {
    await app.api.put(`${API_URL}/engine`, { data: { mode: 'cli', daemons: [] } })
  }
})
