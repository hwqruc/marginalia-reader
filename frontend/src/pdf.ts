import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs'
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import type { Capture, Paper, Segment } from './types'

GlobalWorkerOptions.workerSrc = worker

export function openPdf(source: {url: string} | {data: ArrayBuffer}) {
  return getDocument({
    ...source, cMapUrl: '/pdfjs/cmaps/', cMapPacked: true, standardFontDataUrl: '/pdfjs/standard_fonts/',
    wasmUrl: '/pdfjs/wasm/', iccUrl: '/pdfjs/iccs/',
    enableXfa: false, disableAutoFetch: true, disableStream: true,
  })
}

export async function inspect(file: File) {
  if (file.size > 180 * 1024 * 1024) throw new Error('PDF exceeds 180 MiB')
  const task = openPdf({data: await file.arrayBuffer()})
  try {
    const doc = await task.promise
    const info = (await doc.getMetadata().catch(() => null))?.info as Record<string, unknown> | undefined
    const label = (name: string) => typeof info?.[name] === 'string' ? info[name].trim() : ''
    return {
      title: (label('Title') || file.name.replace(/\.pdf$/i, '')).slice(0, 500),
      author: label('Author').slice(0, 500), year: '', doi: '', folder: '', tags: [],
      pages: doc.numPages, filename: file.name.slice(0, 300),
    } satisfies Pick<Paper, 'title' | 'author' | 'year' | 'doi' | 'folder' | 'tags' | 'pages' | 'filename'>
  } finally {
    await task.destroy()
  }
}

export function cleanText(text: string) {
  return text.normalize('NFC').replace(/\u00ad/g, '')
    .replace(/(\p{L})-\s*\n\s*(?=\p{Ll})/gu, '$1')
    .replace(/[\t\n\r\f\p{Zs}]+/gu, ' ').trim()
}

export async function getPageText(doc: PDFDocumentProxy, page: number) {
  const text = await (await doc.getPage(page)).getTextContent()
  return cleanText(text.items.map((item) => 'str' in item ? item.str + (item.hasEOL ? '\n' : '') : '').join(''))
}

function rangeText(range: Range) {
  const fragment = range.cloneContents()
  const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
  const pieces: string[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) pieces.push(node.nodeValue ?? '')
    else if (node.nodeName === 'BR') pieces.push('\n')
  }
  return pieces.join('')
}

export function collectSelection(root: HTMLElement, term = false): Capture | null {
  const selection = window.getSelection()
  if (!selection || selection.isCollapsed || !selection.rangeCount) return null
  const selectionRange = selection.getRangeAt(0)
  const element = (node: Node) => node.nodeType === Node.ELEMENT_NODE ? node as Element : node.parentElement
  const start = element(selectionRange.startContainer)?.closest('.textLayer')
  const end = element(selectionRange.endContainer)?.closest('.textLayer')
  if (!start || !end || !root.contains(start) || !root.contains(end)) return null

  const segments: Segment[] = []
  for (const layer of root.querySelectorAll<HTMLElement>('.textLayer')) {
    if (!selectionRange.intersectsNode(layer)) continue
    const paper = layer.closest<HTMLElement>('[data-pdf-page]')
    if (!paper) continue
    const bounds = paper.getBoundingClientRect()
    const range = document.createRange()
    range.selectNodeContents(layer)
    if (layer.contains(selectionRange.startContainer)) {
      range.setStart(selectionRange.startContainer, selectionRange.startOffset)
    }
    if (layer.contains(selectionRange.endContainer)) {
      range.setEnd(selectionRange.endContainer, selectionRange.endOffset)
    }
    const quote = cleanText(rangeText(range))
    const rects = Array.from(range.getClientRects()).flatMap((rect) => {
      const left = Math.max(rect.left, bounds.left)
      const right = Math.min(rect.right, bounds.right)
      const top = Math.max(rect.top, bounds.top)
      const bottom = Math.min(rect.bottom, bounds.bottom)
      if (right - left < 1 || bottom - top < 2 || right - left >= bounds.width ||
          bottom - top >= bounds.height) return []
      return [{ x:(left-bounds.left)/bounds.width, y:(top-bounds.top)/bounds.height,
        w:(right-left)/bounds.width, h:(bottom-top)/bounds.height }]
    }).slice(0, 500)
    if (quote && rects.length) segments.push({ page: Number(paper.dataset.pdfPage), rects, quote: quote.slice(0, 15000) })
  }
  const text = segments.map((segment) => segment.quote).join('\n').slice(0, 12000)
  if (!text) return null
  const before = document.createRange()
  before.selectNodeContents(start)
  before.setEnd(selectionRange.startContainer, selectionRange.startOffset)
  const after = document.createRange()
  after.selectNodeContents(end)
  after.setStart(selectionRange.endContainer, selectionRange.endOffset)
  const context = cleanText(rangeText(before)).slice(-600) + ' […] ' + cleanText(rangeText(after)).slice(0, 600)
  return {segments, text, box: selectionRange.getBoundingClientRect(), context, ...(term && {mode: 'term'})}
}

export function placePopover(anchor: Pick<DOMRect, 'left' | 'top' | 'bottom'>,
  width: number, height: number, viewport: {width: number; height: number}) {
  const gap = 12
  const gutter = 12
  const below = anchor.bottom + gap
  const ideal = below + height < viewport.height - gutter || anchor.top < viewport.height - anchor.bottom
    ? below : anchor.top - gap - height
  return {
    x: Math.max(gutter, Math.min(anchor.left, viewport.width - width - gutter)),
    y: Math.max(gutter, Math.min(ideal, viewport.height - height - gutter)),
  }
}

/** Resolve a verified model quotation in the live text layer without changing PDF text. */
export function quoteGeometry(layer:Element, quote:string, bounds:DOMRect) {
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
  const chars:{value:string; node:Node; offset:number}[] = []
  for (let node=walker.nextNode();node;node=walker.nextNode()) {
    if (node.nodeName==='BR' && chars.at(-1)?.value!==' ') chars.push({value:' ',node,offset:0})
    if (node.nodeType!==Node.TEXT_NODE) continue
    const value = node.nodeValue ?? ''
    for (let offset=0;offset<value.length;offset++) {
      const character = /\s/.test(value[offset]) ? ' ' : value[offset]
      if (character!==' ' || chars.at(-1)?.value!==' ') chars.push({value:character,node,offset})
    }
  }
  const value = chars.map(item=>item.value).join('')
  const exact = cleanText(quote)
  const index = value.indexOf(exact)
  if (index<0 || value.indexOf(exact,index+1)>=0) return []
  const first=chars[index],last=chars[index+exact.length-1]
  if (first.node.nodeType!==Node.TEXT_NODE || last.node.nodeType!==Node.TEXT_NODE) return []
  const range=document.createRange()
  range.setStart(first.node,first.offset);range.setEnd(last.node,last.offset+1)
  return [...range.getClientRects()].filter(rect=>rect.width>1 && rect.width<bounds.width && rect.height>2)
    .map(rect=>({x:(rect.left-bounds.left)/bounds.width,y:(rect.top-bounds.top)/bounds.height,
      w:rect.width/bounds.width,h:rect.height/bounds.height}))
}
