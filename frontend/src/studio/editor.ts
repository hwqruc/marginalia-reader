import { Extension,Node, mergeAttributes } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { TableKit } from '@tiptap/extension-table'
import { UniqueID } from '@tiptap/extension-unique-id'
import katex from 'katex'
import 'katex/dist/katex.min.css'

const Citation=Node.create({
  name:'citation', inline:true, group:'inline', atom:true, selectable:true,
  addAttributes(){return {
    id:{default:''},papers:{default:[]},page:{default:''},prefix:{default:''},suffix:{default:''},narrative:{default:false},
  }},
  renderHTML({node}){return ['span',{'data-cite':node.attrs.id, class:'studio-citation'},'[@]']},
  addNodeView(){return ({node})=>{
    const dom=document.createElement('span')
    dom.className='studio-citation';dom.dataset.cite=node.attrs.id;dom.textContent='[@]'
    return {dom,ignoreMutation:()=>true}
  }},
})
const Formula=Node.create({
  name:'formula',inline:true,group:'inline',atom:true,
  addAttributes(){return {latex:{default:''}}},
  addNodeView(){return ({node})=>{
    const dom=document.createElement('span')
    dom.className='studio-formula'
    katex.render(String(node.attrs.latex),dom,{throwOnError:false,strict:'ignore',trust:false,maxExpand:150,maxSize:10})
    return {dom,ignoreMutation:()=>true}
  }},
  renderHTML({node}){return ['span',{class:'studio-formula'},`$${node.attrs.latex}$`]},
})
const Placeholder=Node.create({
  name:'placeholder', inline:true, group:'inline', atom:true,
  addAttributes(){return {label:{default:''}}},
  renderHTML({node}){return ['span',{class:'studio-placeholder'},node.attrs.label]},
})


const Figure=Node.create({
  name:'figure',group:'block',atom:true,draggable:true,
  addAttributes(){return {src:{default:''},alt:{default:''},width:{default:0},height:{default:0}}},
  renderHTML({node}){
    const {src,alt,width,height}=node.attrs
    if(!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(src))return ['figure',{},alt]
    return ['figure',{},['img',{src,alt,width,height}],['figcaption',{},alt]]
  },
})

const Evidence=Extension.create({
  name:'evidence',
  addGlobalAttributes(){return [{types:['paragraph','heading'],attributes:{
    evidence:{default:[],renderHTML:attributes=>attributes.evidence.length?mergeAttributes({'data-evidence':attributes.evidence.length}):{}},
  }}]},
})

export const writingExtensions=[
  StarterKit.configure({link:{openOnClick:false}}),TableKit,
  UniqueID.configure({types:['paragraph','heading']}),Evidence,Citation,Formula,Placeholder,Figure,
]
