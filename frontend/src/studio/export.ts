import { Document, HeadingLevel, ImageRun, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx'
import type { ParagraphChild } from 'docx'
import type { JSONContent } from '@tiptap/react'
import type { Cite, Formatted } from './citations'
import type { Manuscript } from './data'

function inlineText(node:JSONContent,formatted:Formatted):string {
  if(node.type==='citation')return formatted.citations[(node.attrs as Cite).id]??'[@]'
  if(node.type==='formula')return '$'+String(node.attrs?.latex??'')+'$'
  if(node.type==='placeholder')return '['+String(node.attrs?.label??'')+']'
  return node.type==='hardBreak'?'\n':node.text??''
}
function inlineMarkdown(node:JSONContent,formatted:Formatted) {
  let text=inlineText(node,formatted)
  for(const mark of node.marks??[]){
    const wrap:Record<string,string>={bold:'**',italic:'*',strike:'~~',code:'`'}
    if(wrap[mark.type])text=wrap[mark.type]+text+wrap[mark.type]
    if(mark.type==='link'&&/^https?:\/\//.test(String(mark.attrs?.href)))text='['+text+']('+mark.attrs?.href+')'
  }
  return text
}
function markdown(node:JSONContent,formatted:Formatted,depth=0):string {
  if(node.type==='doc')return (node.content??[]).map(child=>markdown(child,formatted,depth)).join('\n\n')
  if(node.type==='table'){
    const rows=(node.content??[]).map(row=>(row.content??[]).map(cell=>markdown({type:'doc',content:cell.content},formatted,depth)
      .replaceAll('|','\\|').replaceAll('\n',' ')))
    if(!rows.length)return ''
    const line=(cells:string[])=>'| '+cells.join(' | ')+' |'
    return [line(rows[0]),line(rows[0].map(()=>'---')),...rows.slice(1).map(line)].join('\n')
  }
  if(node.type==='orderedList'||node.type==='bulletList')return (node.content??[]).map((child,index)=>
    '  '.repeat(depth)+(node.type==='orderedList'?(Number(node.attrs?.start??1)+index)+'. ':'- ')+
    (child.content??[]).map(block=>markdown(block,formatted,depth+1)).join('\n')).join('\n')
  if(node.type==='blockquote')return markdown({type:'doc',content:node.content},formatted,depth).split('\n').map(line=>'> '+line).join('\n')
  if(node.type==='horizontalRule')return '---'
  if(node.type==='figure')return '!['+String(node.attrs?.alt??'').replaceAll(']','\\]')+']('+node.attrs?.src+')'

  const contents=(node.content??[]).map(child=>inlineMarkdown(child,formatted)).join('')
  if(node.type==='heading')return '#'.repeat(Math.min(6,Number(node.attrs?.level??1)+1))+' '+contents
  if(node.type==='codeBlock')return '```\n'+contents+'\n```'
  return contents
}
function runs(node:JSONContent,formatted:Formatted):ParagraphChild[] {
  return (node.content??[]).map(child=>{
    const marks=new Set((child.marks??[]).map(mark=>mark.type))
    return new TextRun({text:inlineText(child,formatted),bold:marks.has('bold'),italics:marks.has('italic'),
      underline:marks.has('underline')?{}:undefined,strike:marks.has('strike'),font:marks.has('code')?'Courier New':undefined,
      break:child.type==='hardBreak'?1:undefined})
  })
}
const levels=[HeadingLevel.HEADING_1,HeadingLevel.HEADING_2,HeadingLevel.HEADING_3,HeadingLevel.HEADING_4,HeadingLevel.HEADING_5,HeadingLevel.HEADING_6]
function word(node:JSONContent,formatted:Formatted): (Paragraph|Table)[] {
  if(node.type==='doc'||node.type==='blockquote')return (node.content??[]).flatMap(child=>word(child,formatted))
  if(node.type==='table'){
    const rows=(node.content??[]).map(row=>new TableRow({children:(row.content??[]).map(cell=>
      new TableCell({children:word({type:'doc',content:cell.content},formatted),columnSpan:Number(cell.attrs?.colspan??1),
        rowSpan:Number(cell.attrs?.rowspan??1)}))}))
    return rows.length?[new Table({rows,width:{size:100,type:WidthType.PERCENTAGE}})]:[]
  }
  if(node.type==='figure'){
    const match=/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(String(node.attrs?.src??''))
    const alt=String(node.attrs?.alt??'')
    if(!match)return []
    const data=Uint8Array.from(atob(match[2]),char=>char.charCodeAt(0))
    const image=new ImageRun({type:match[1]==='png'?'png':'jpg',data,
      transformation:{width:Number(node.attrs?.width??280),height:Number(node.attrs?.height??220)}})
    return [new Paragraph({children:[image]}),...(alt?[new Paragraph({text:alt})]:[])]
  }
  if(node.type==='orderedList'||node.type==='bulletList')return (node.content??[]).flatMap((item,index)=>{
    const [first,...rest]=item.content??[]
    const firstRuns=first?runs(first,formatted):[]
    return [
      new Paragraph({children:node.type==='orderedList'?[new TextRun((Number(node.attrs?.start??1)+index)+'. '),...firstRuns]:firstRuns,
        bullet:node.type==='bulletList'?{level:0}:undefined}),
      ...rest.flatMap(child=>word(child,formatted)),
    ]
  })
  return [new Paragraph({children:runs(node,formatted),
    heading:node.type==='heading'?levels[Number(node.attrs?.level??1)-1]:undefined})]
}

function download(blob:Blob,name:string) {
  const url=URL.createObjectURL(blob)
  const link=document.createElement('a')
  link.href=url
  link.download=name
  link.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),10000)
}

export async function exportManuscript(doc:Manuscript,formatted:Formatted,kind:'docx'|'md',heading:string,appendix:string[]) {
  const filename=doc.title.trim().replace(/[<>:"/\\|?*]/g,'-').replace(/\s+/g,' ').slice(0,100)||'Manuscript'
  if(kind==='md'){
    const body=['# '+doc.title,markdown(doc.content,formatted),
      formatted.references.length?'## '+heading+'\n\n'+formatted.references.join('\n\n'):'',
      appendix.join('\n\n')].filter(Boolean).join('\n\n')
    download(new Blob([body],{type:'text/markdown;charset=utf-8'}),filename+'.md')
    return
  }
  const children=[new Paragraph({text:doc.title,heading:HeadingLevel.TITLE}), ...word(doc.content,formatted)]
  if(formatted.references.length)children.push(new Paragraph({text:heading,heading:HeadingLevel.HEADING_1}),
    ...formatted.references.map(text=>new Paragraph({text,indent:{left:360,hanging:360}})))
  children.push(...appendix.map(text=>new Paragraph({text})))
  const report=new Document({title:doc.title,creator:'Marginalia',styles:{default:{document:{
    run:{font:'Times New Roman',size:24},paragraph:{spacing:{line:360,after:160}},
  }}},sections:[{properties:{page:{margin:{top:1440,bottom:1440,left:1440,right:1440}}},children}]})
  download(await Packer.toBlob(report),filename+'.docx')
}
