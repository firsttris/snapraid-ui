// A failed data disk replaced in the wizard: fix restores it onto the new disk from parity
import { chmod, chown, mkdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createArray } from '../harness/array'
import { expect, test } from '../harness/fixtures'

const ownership = async (path: string) => {
  const info = await stat(path)
  return { uid: info.uid, gid: info.gid, mode: info.mode & 0o7777 }
}

test('a replaced disk gets its files back, owned like the same folders on the other disks', async ({ page, app }) => {
  const array = await createArray('replace', {
    files: { d1: { 'movies/old.mkv': 60 }, d2: { 'movies/trailer.mkv': 120, 'music/song.flac': 40 } },
  })
  const original = await array.readFile('d2', 'movies/trailer.mkv')
  const movies = join(array.disk('d1'), 'movies')
  await chmod(movies, 0o750)
  // As root here, a folder of another user shows the owner being taken over (in CI it is the runner's)
  if (process.getuid?.() === 0) await chown(movies, 1234, 2345)
  // d2 fails, an empty disk takes its place
  await rm(array.disk('d2'), { recursive: true })
  const newDisk = array.disk('d2-new')
  await mkdir(newDisk)
  await app.addArray(array, 'Replace')

  await page.goto('/array')
  await page.getByRole('listitem').filter({ hasText: '/d2/' }).getByRole('button', { name: 'Replace' }).click()
  const wizard = page.getByRole('dialog', { name: 'Replace disk d2' })
  await wizard.getByLabel('Mount point of the new disk').fill(`${newDisk}/`)
  await wizard.getByRole('button', { name: 'Start recovery' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Start recovery' }).click()
  await app.expectFinished('Restore')

  expect((await array.readFile('d2-new', 'movies/trailer.mkv')).equals(original)).toBe(true)
  // Not root and mode 600: the folder on d1 tells, there is nothing older on the new disk
  const source = await ownership(movies)
  expect(await ownership(join(newDisk, 'movies'))).toEqual(source)
  expect(await ownership(join(newDisk, 'movies/trailer.mkv'))).toEqual({ ...source, mode: 0o640 })
  // A folder no other disk has: like the new disk's top folder
  const root = await ownership(newDisk)
  expect(await ownership(join(newDisk, 'music'))).toEqual(root)
  expect(await ownership(join(newDisk, 'music/song.flac'))).toEqual({ ...root, mode: root.mode & 0o666 })

  // Until the wizard's own sync, no other one starts: files not restored yet would drop out of the parity
  await page.goto('/')
  await page.getByRole('button', { name: 'Sync', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Start sync' }).click()
  await expect(page.getByText("Disk 'd2' is being replaced").first()).toBeVisible()
  await page.goto('/array')
  await page.getByRole('button', { name: 'Continue replacing' }).click()

  // The check finds a restored file missing again: the sync would drop it, so it asks
  await rm(join(newDisk, 'music/song.flac'))
  await wizard.getByRole('listitem').filter({ hasText: 'snapraid check' }).getByRole('button', { name: 'Run' }).click()
  await expect(wizard.getByText('Log: check-')).toBeVisible()
  await app.waitForIdle()
  await wizard.getByRole('button', { name: 'Start sync' }).click()
  await expect(page.getByRole('alertdialog')).toContainText('The check found')
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click()
  // A new fix restores it and clears what the check found
  await wizard.getByRole('button', { name: 'Run again' }).first().click()
  await app.expectFinished('Restore')
  await expect(wizard.getByText('Log: check-')).toHaveCount(0)

  // The sync completes the replacement
  await wizard.getByRole('button', { name: 'Start sync' }).click()
  await app.expectFinished('Sync')
  await expect(wizard.getByText('d2 has been replaced')).toBeVisible()
  await wizard.getByRole('button', { name: 'Done' }).click()
  expect(await array.snapraid('diff')).toMatch(/No differences/)
})

test('after a failed fix the wizard asks before the sync drops the missing files', async ({ page, app }) => {
  const array = await createArray('replace-failed', {
    files: { d1: { 'movies/old.mkv': 60 }, d2: { 'movies/trailer.mkv': 120, 'music/song.flac': 40 } },
  })
  await rm(array.disk('d2'), { recursive: true })
  const newDisk = array.disk('d2-new')
  await mkdir(newDisk)
  // Damaged content files: fix stops before it restores or counts anything
  const contents = ['parity', 'content'].map((dir) => join(array.dir, dir, 'snapraid.content'))
  // Moved, not read: against the image they belong to root
  for (const content of contents) {
    await rename(content, `${content}.intact`)
    await writeFile(content, 'damaged')
  }
  await app.addArray(array, 'Replace failed')

  await page.goto('/array')
  await page.getByRole('listitem').filter({ hasText: '/d2/' }).getByRole('button', { name: 'Replace' }).click()
  const wizard = page.getByRole('dialog', { name: 'Replace disk d2' })
  await wizard.getByLabel('Mount point of the new disk').fill(`${newDisk}/`)
  await wizard.getByRole('button', { name: 'Start recovery' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Start recovery' }).click()
  await app.waitForIdle()

  await expect(wizard.getByText('The fix failed.')).toBeVisible()
  for (const content of contents) await rename(`${content}.intact`, content)

  const confirmation = page.getByRole('alertdialog')
  await wizard.getByRole('button', { name: 'Start sync' }).click()
  await expect(confirmation).toContainText('run the fix again')
  await page.screenshot({ path: test.info().outputPath('confirm.png'), animations: 'disabled' })
  await confirmation.getByRole('button', { name: 'Cancel' }).click()
  await expect(wizard.getByRole('button', { name: 'Start sync' })).toBeEnabled()

  // Still possible, some disks can't be restored completely
  await wizard.getByRole('button', { name: 'Start sync' }).click()
  await confirmation.getByRole('button', { name: 'Start sync' }).click()
  // The sync runs; here SnapRAID itself then refuses, as not one file of d2 came back
  await expect(wizard.getByText('Log: sync-')).toBeVisible()
  await app.waitForIdle()
  // and the wizard says why, and what to do
  await expect(wizard.getByText('SnapRAID refused the sync')).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('refused.png'), animations: 'disabled' })

  // Files lost for good: the dashboard's own confirmed “Sync anyway” is the way, once the wizard is stopped
  await wizard.getByRole('button', { name: 'Stop replacing' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Stop replacing' }).click()
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Sync anyway' })).toBeVisible()
})
