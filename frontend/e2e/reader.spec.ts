import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

test.beforeEach(async ({page})=>{
  await page.addInitScript(()=>localStorage.setItem('marginalia-v3-home','seen'))
})

const model = 'http://127.0.0.1:8766/v1'
async function configure(page: Page, modelId = 'fixture') {
  await page.getByRole('button', {name:'Settings',exact:true}).first().click()
  await page.getByRole('combobox',{name:'AI provider',exact:true}).selectOption('custom')
  await page.getByLabel('API base URL').fill(model)
  await page.getByLabel('Model ID').fill(modelId)
  await page.getByRole('button', {name:'Save',exact:true}).click()
  await expect(page.getByRole('button', {name:'Model configured'})).toBeVisible()
}

async function select(page: Page, text: string) {
  const target = page.locator('.textLayer span').filter({hasText:text}).first()
  await target.scrollIntoViewIfNeeded()
  await target.evaluate(() => new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  const rect = (await target.boundingBox())!
  await page.mouse.move(rect.x+1,rect.y+rect.height/2)
  await page.mouse.down()
  await page.mouse.move(rect.x+rect.width-1,rect.y+rect.height/2,{steps:15})
  await page.mouse.up()
  await expect(page.locator('.translation')).toBeVisible()
  return rect
}

test('translate a true PDF selection, pin and drag, and restore anchored notes after zoom and reload', async ({page}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await configure(page)
  const selected = await select(page,'Read for the work a passage performs.')
  const popup = page.locator('.translation')
  await expect(popup.locator('.translation-result')).toContainText('Read for the work')
  const bounds = (await popup.boundingBox())!
  expect(bounds.y >= selected.y + selected.height || bounds.y + bounds.height <= selected.y).toBeTruthy()
  await popup.getByRole('button',{name:'Pin result'}).click()
  const handle = (await popup.locator('.drag-handle').boundingBox())!
  await page.mouse.move(handle.x+5,handle.y+5)
  await page.mouse.down()
  await page.mouse.move(handle.x+58,handle.y-40,{steps:8})
  await page.mouse.up()
  const moved = (await popup.boundingBox())!
  expect(Math.abs(moved.x-bounds.x)).toBeGreaterThan(25)
  await page.locator('.reader-scroll').evaluate((el) => el.scrollTop += 30)
  await expect(popup).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(popup).toBeHidden()

  await select(page,'Keep the evidence beside the inference.')
  await expect(popup.locator('.translation-result')).toContainText('Keep the evidence')
  await popup.getByRole('button',{name:'New margin note',exact:true}).click()
  await page.getByPlaceholder('Write in the margin…').fill('Ground this inference in the original measurement.')
  await page.getByRole('button',{name:'Save',exact:true}).click()
  const anchor = page.locator('.note-body').getByText('Ground this inference in the original measurement.')
  await expect(anchor).toBeVisible()
  const note = page.locator('.margin-note').filter({hasText:'Ground this inference'})
  const noteId = await note.getAttribute('data-note')
  const mark = page.locator(`[data-mark="${noteId}"]`).first()
  const position = await mark.evaluate((el) => [(el as HTMLElement).style.left,(el as HTMLElement).style.top])
  await page.getByRole('button',{name:'Zoom in',exact:true}).click()
  await expect(mark).toBeVisible()
  expect(await mark.evaluate((el) => [(el as HTMLElement).style.left,(el as HTMLElement).style.top])).toEqual(position)
  await page.reload()
  await expect(anchor).toBeVisible()
  await expect(mark).toBeVisible()
  const notes = await page.locator('.page-row').first().locator('.note-position').evaluateAll((nodes) =>
    nodes.map((entry) => ({ top: entry.getBoundingClientRect().top, bottom: entry.getBoundingClientRect().bottom })))
  for (let i=1;i<notes.length;i++) expect(notes[i].top).toBeGreaterThanOrEqual(notes[i-1].bottom)
  expect(errors).toEqual([])
})

test('cancel obsolete work and keep reading after an upstream error', async ({page}) => {
  await page.goto('/')
  await configure(page)
  await select(page,'Annotation turns an encounter')
  await select(page,'Read for the work a passage performs.')
  await expect(page.locator('.translation-result')).toContainText('Read for the work')
  await expect(page.locator('.translation-result')).not.toContainText('Annotation turns')
  await page.keyboard.press('Escape')
  await configure(page,'failure')
  await select(page,'Read for the work a passage performs.')
  await expect(page.locator('.translation').getByRole('alert')).toContainText('503')
  await page.keyboard.press('Escape')
  await page.getByRole('button',{name:'Next page',exact:true}).click()
  await expect(page.getByLabel('Current page')).toHaveValue('2')
  await expect.poll(async () => (await (await page.request.get('/api/papers')).json())[0].page).toBe(2)
  await page.reload()
  await expect(page.getByLabel('Current page')).toHaveValue('2')
})

test('batch import, duplicate detection, tabs, metadata, search and localization', async ({page}) => {
  await page.goto('/')
  await page.getByRole('button',{name:'New folder',exact:true}).click()
  await page.getByLabel('Folder name',{exact:true}).fill('Browser imports')
  await page.getByRole('button',{name:'Create',exact:true}).click()
  await expect(page.getByRole('button',{name:'Browser imports',exact:true})).toBeVisible()
  const file = readFileSync(resolve('../assets/reading-as-a-method.pdf'))
  const appendix = Buffer.concat([file,Buffer.from('\n% importer fixture\n')])
  const second = Buffer.concat([file,Buffer.from('\n% another importer fixture\n')])
  await page.locator('input[type=file]').setInputFiles([
    {name:'fixture copy.pdf',mimeType:'application/pdf',buffer:appendix},
    {name:'双栏测试.pdf',mimeType:'application/pdf',buffer:second},
    {name:'duplicate.pdf',mimeType:'application/pdf',buffer:second},
  ])
  await expect(page.locator('.tab')).toHaveCount(3)
  await expect(page.locator('.library-paper')).toHaveCount(2)
  await expect(page.getByRole('status')).toContainText('Saved to the library')
  await page.screenshot({path:resolve('../output/playwright/research-import.png')})
  await page.getByRole('button',{name:/All papers/}).click()
  await page.getByRole('button',{name:'Paper details'}).click()
  await page.getByLabel('Title',{exact:true}).fill('Field notes on methods')
  await page.getByLabel('Collection path').fill('Projects/Methods')
  await page.getByLabel('Tags, separated by commas').fill('methodology, reading')
  await page.getByRole('button',{name:'Save',exact:true}).click()
  await expect(page.getByRole('button',{name:'Methods',exact:true})).toBeVisible()
  await page.getByPlaceholder('Find a paper…').fill('Field notes')
  await expect(page.locator('.library-paper')).toHaveCount(1)
  await page.getByRole('button',{name:'Search PDF',exact:true}).click()
  await page.getByPlaceholder('Find in this paper…').fill('correct predictions')
  await page.getByRole('button',{name:'Find',exact:true}).click()
  await expect(page.locator('.panel-search').locator('..').getByRole('button',{name:/Page 3/})).toBeVisible()
  await page.getByRole('button',{name:'Interface language'}).click()
  await expect(page.getByRole('heading',{name:'文献库',exact:true})).toBeVisible()
  await page.reload()
  await expect(page.locator('.selected-tab')).toContainText('Field notes on methods')
})
