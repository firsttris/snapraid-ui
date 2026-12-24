// The way to a protected array: the checklist on the dashboard, going back to an earlier snapraid.conf
// and how long logs are kept
import { readFile, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { createArray } from '../harness/array'
import { API_URL } from '../harness/env'
import { expect, test } from '../harness/fixtures'

test('the checklist appears after the first sync and ticks off schedule and test restore', async ({ page, app }) => {
  const array = await createArray('checklist')
  await array.writeFile('d1', 'test.txt', 10)
  await app.addArray(array, 'Checklist')
  await page.goto('/')
  const checklist = page.getByTestId('protection-checklist')
  await expect(page.getByRole('status').filter({ hasText: 'Details' })).toBeVisible()
  await expect(checklist).toHaveCount(0)

  await app.api.post(`${API_URL}/snapraid/execute`, { data: { command: 'sync', configPath: array.storedPath, args: [] } })
  await app.waitForIdle()
  await page.reload()
  await expect(checklist).toContainText('0 of 4 done')

  await app.api.post(`${API_URL}/schedules`, {
    data: { name: 'Nightly', command: 'sync', configPath: array.storedPath, cronExpression: '0 2 * * *', scrubAfter: [] },
  })
  await unlink(join(array.disk('d1'), 'test.txt'))
  await page.reload()
  await expect(checklist).toContainText('1 of 4 done')
  await checklist.getByRole('link', { name: 'Go to Changes' }).click()
  await page.getByRole('button', { name: 'Restore the deleted file' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Restore the deleted file' }).click()
  await app.expectFinished('Restore')

  await page.goto('/')
  await expect(checklist).toContainText('2 of 4 done')
  await checklist.getByRole('button', { name: 'Hide' }).click()
  await expect(checklist).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('status').filter({ hasText: 'Details' })).toBeVisible()
  await expect(checklist).toHaveCount(0)
})

test('an earlier snapraid.conf is restored', async ({ page, app }) => {
  const array = await createArray('versions')
  await app.addArray(array, 'Versions')
  const path = join(array.dir, 'snapraid.conf')
  const before = await readFile(path, 'utf8')

  await app.api.post(`${API_URL}/filesystem/write`, {
    data: { path: array.storedPath, content: `${before}\nexclude /mistake/\n` },
  })
  expect(await readFile(path, 'utf8')).toContain('exclude /mistake/')

  await page.goto('/array')
  await page.getByRole('button', { name: 'Earlier versions' }).click()
  const version = page.getByRole('dialog').getByTestId('config-version').first()
  await expect(version).toContainText('exclude /mistake/')
  await version.getByRole('button', { name: 'Restore' }).click()
  await expect(page.getByText('Earlier version restored')).toBeVisible()
  expect(await readFile(path, 'utf8')).toBe(before)
})

test('the log retention is set on the logs page', async ({ page, app }) => {
  const { logs } = await (await app.api.get(`${API_URL}/config`)).json()
  try {
    await page.goto('/logs')
    await page.getByRole('button', { name: 'Retention' }).click()
    const dialog = page.getByRole('dialog', { name: 'Retention' })
    await dialog.getByLabel('Number of logs').fill('250')
    await dialog.getByLabel('Days').fill('')
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog).toBeHidden()
    const saved = await (await app.api.get(`${API_URL}/config`)).json()
    expect(saved.logs).toMatchObject({ maxFiles: 250, maxAge: 0 })
  } finally {
    await app.api.put(`${API_URL}/logs/retention`, { data: { maxFiles: logs.maxFiles, maxAge: logs.maxAge } })
  }
})
