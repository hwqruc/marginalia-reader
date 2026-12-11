import { expect,test } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { randomUUID } from 'node:crypto'

const output=resolve('../output/playwright')
mkdirSync(output,{recursive:true})

test('idea to project, structured citation, evidence, scoped review and Word export',async ({page})=>{
  await page.setViewportSize({width:1280,height:800})
  const aiRequests:string[]=[]
  page.on('request',request=>{
    if(request.url().includes('/api/translate')||request.url().endsWith('/review'))aiRequests.push(request.url())
  })
  const {hasKey,canRemember,keySaved,...prefs}=await (await page.request.get('/api/settings')).json()
  void hasKey;void canRemember;void keySaved
  expect((await page.request.put('/api/settings',{headers:{'X-Marginalia':'local'},
    data:{...prefs,language:'en',provider:'off',base:'',model:''}})).ok()).toBeTruthy()
  await page.goto('/')
  await page.getByRole('button',{name:'New idea',exact:true}).click()
  let dialog=page.getByRole('dialog')
  await dialog.getByLabel('Title').fill('How do claims earn trust?')
  await dialog.getByLabel('Markdown').fill('Compare how authors move from evidence to claims.')
  await dialog.getByRole('button',{name:'Save',exact:true}).click()
  await page.getByRole('button',{name:'Create research project',exact:true}).click()
  await expect(page.getByRole('heading',{name:'How do claims earn trust?'})).toBeVisible()
  await page.screenshot({path:resolve(output,'writing-project.png')})
  const library=page.getByRole('button',{name:'Project library',exact:true})
  await library.click()
  await page.getByRole('combobox',{name:'Project library',exact:true}).selectOption('all')
  const paper=page.locator('.studio-source').filter({hasText:'Reading as a Method'}).filter({hasText:'Close reading'})
  await paper.getByRole('button',{name:'Add to project',exact:true}).click()
  await expect(paper.getByRole('button',{name:'Remove from project'})).toBeVisible()
  await page.getByRole('button',{name:'Overview',exact:true}).click()
  await page.getByRole('button',{name:'New document',exact:true}).click()
  dialog=page.getByRole('dialog')
  await dialog.getByLabel('Title').fill('A study of evidence')
  await dialog.getByLabel('Template').selectOption('blank')
  await dialog.getByRole('button',{name:'Save',exact:true}).click()
  const editor=page.getByRole('textbox',{name:'Manuscript',exact:true})
  await expect(editor).toBeVisible()
  await editor.fill('Claims require a warrant. ')
  await editor.press('End')
  await page.keyboard.type('@')
  dialog=page.getByRole('dialog')
  await expect(dialog.getByText('Reading as a Method',{exact:false})).toBeVisible()
  await dialog.getByLabel(/Reading as a Method/).check()
  await dialog.getByLabel('Page locator').fill('1')
  await dialog.getByRole('button',{name:'Insert citation',exact:true}).click()
  await expect(page.locator('.studio-citation')).not.toHaveText('[@]')
  await expect(page.locator('.studio-bibliography')).toContainText('Reading as a Method')
  await page.getByRole('combobox',{name:'Citation style'}).selectOption('ieee')
  await expect(page.locator('.studio-citation')).toContainText('[1')
  await expect.poll(()=>aiRequests.length).toBe(0)

  const sample=(await (await page.request.get('/api/papers')).json()).find((paper:{filename:string})=>paper.filename==='reading-as-a-method.pdf')
  const evidence=randomUUID()
  const saved=await page.request.put('/api/knowledge/items/'+evidence,{headers:{'X-Marginalia':'local'},data:{
    id:evidence,kind:'evidence',title:'Evidence for a warrant',text:'Source for the claim',sources:[
      {paper:sample.id,page:1,quote:'Read for the work a passage performs.',rects:[{x:.12,y:.44,w:.3,h:.03}]},
    ],
  }})
  expect(saved.ok()).toBeTruthy()
  await library.click()
  await page.locator('.studio-source').filter({hasText:'Reading as a Method'}).getByRole('button',{name:'Read PDF'}).click()
  await expect(page.locator('.studio-pdf canvas[data-rendered=true]').first()).toBeVisible()
  await page.screenshot({path:resolve(output,'writing-split.png')})
  await page.getByRole('button',{name:'Close PDF'}).click()
  await page.reload()
  await page.getByRole('button',{name:'Research Studio',exact:true}).click()
  await expect(editor).toBeVisible()
  await editor.press('Home')
  await page.getByRole('button',{name:'Evidence',exact:true}).last().click()
  const evidenceCard=page.locator('.studio-source').filter({hasText:'Evidence for a warrant'})
  await evidenceCard.getByRole('button',{name:'Link to paragraph'}).click()
  await expect(editor.locator('p[data-evidence="1"]')).toBeVisible()
  await page.screenshot({path:resolve(output,'writing-evidence.png')})

  await page.getByRole('button',{name:'Settings',exact:true}).first().click()
  dialog=page.getByRole('dialog')
  await dialog.getByRole('combobox',{name:'AI provider',exact:true}).selectOption('custom')
  await dialog.getByLabel('API base URL').fill('http://127.0.0.1:8766/v1')
  await dialog.getByLabel('Model ID').fill('fixture')
  await dialog.getByRole('button',{name:'Save',exact:true}).click()
  await page.getByRole('button',{name:'Writing review',exact:true}).click()
  await editor.evaluate(node=>{
    const paragraph=node.querySelector('p')!
    const selection=window.getSelection()!
    const range=document.createRange()
    range.setStart(paragraph.firstChild!,0)
    range.setEnd(paragraph.firstChild!,Math.min(25,paragraph.firstChild!.textContent!.length))
    selection.removeAllRanges();selection.addRange(range)
    document.dispatchEvent(new Event('selectionchange'))
  })
  await page.getByRole('button',{name:'Request review'}).click()
  await expect(page.locator('.studio-review')).toContainText("Make that warrant explicit")
  await page.screenshot({path:resolve(output,'writing-review.png')})
  await page.getByRole('button',{name:'Accept change'}).click()
  await expect(editor).toContainText('Make that warrant explicit.')
  expect(aiRequests).toHaveLength(1)
  await page.getByText('Export',{exact:true}).click()
  const delivered=page.waitForEvent('download')
  await page.getByRole('button',{name:'Word (.docx)',exact:true}).click()
  const download=await delivered
  await download.saveAs(resolve(output,'writing-sample.docx'))
  await expect(page.getByText(/Saved locally/)).toBeVisible()
})
