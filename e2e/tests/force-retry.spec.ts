// “Sync anyway” runs a forced sync on the array shown, so it shows only for the one SnapRAID refused
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { createArray } from '../harness/array'
import { API_URL } from '../harness/env'
import { expect, test } from '../harness/fixtures'

// In the app, without a reload: what a tab remembers from a job must not follow to another array
const show = async (page: Page, name: string) => {
  await page.getByRole('button', { name: /Active array/ }).click()
  await page.getByRole('menuitemradio', { name }).or(page.getByRole('menuitem', { name })).click()
  // Closed: while open it hides the page, and nothing would be found
  await expect(page.getByRole('menu')).toHaveCount(0)
  await expect(page.getByRole('button', { name: `Active array ${name}` })).toBeVisible()
}

test('“Sync anyway” stays with the array whose sync was refused', async ({ page, app }) => {
  const refused = await createArray('force-refused')
  const other = await createArray('force-other')
  await app.addArray(other, 'Other')
  await app.addArray(refused, 'Refused')
  // Not one file of d2 is left, SnapRAID refuses the sync
  for (const folder of ['movies', 'music']) await rm(join(refused.disk('d2'), folder), { recursive: true })
  const anyway = page.getByRole('button', { name: 'Sync anyway' })

  // Run in this tab
  await page.goto('/')
  await show(page, 'Refused')
  await page.getByRole('button', { name: 'Sync', exact: true }).click()
  await page.getByRole('dialog', { name: 'Prepare sync' }).getByRole('button', { name: 'Start sync' }).click()
  await expect(anyway).toBeVisible()
  await show(page, 'Other')
  await expect(anyway).toHaveCount(0)
  await show(page, 'Refused')
  await expect(anyway).toBeVisible()

  // Started elsewhere, while the tab shows the other array: a later job must not hide the refusal
  await show(page, 'Other')
  await app.waitForIdle()
  await app.api.post(`${API_URL}/snapraid/execute`, { data: { command: 'sync', configPath: other.storedPath } })
  await app.waitForIdle()
  await expect(anyway).toHaveCount(0)
  await show(page, 'Refused')
  await expect(anyway).toBeVisible()
})

test('a schedule shows only on its own array, though both are a snapraid.conf', async ({ page, app }) => {
  const scheduled = await createArray('schedule-own')
  const other = await createArray('schedule-other')
  await app.addArray(other, 'Other')
  await app.addArray(scheduled, 'Scheduled')
  await app.api.post(`${API_URL}/schedules`, {
    data: { name: 'Nightly of one', command: 'sync', configPath: scheduled.storedPath, cronExpression: '0 3 * * *', enabled: true },
  })

  await page.goto('/')
  await show(page, 'Scheduled')
  await expect(page.getByText('Nightly of one')).toBeVisible()
  await show(page, 'Other')
  await expect(page.getByText('Nightly of one')).toHaveCount(0)
  await expect(page.getByText('No schedule')).toBeVisible()
})
