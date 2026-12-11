import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'

export default function Markdown({text,localImages=false}:{text:string;localImages?:boolean}) {
  return <div className="research-markdown"><ReactMarkdown skipHtml remarkPlugins={[remarkGfm,remarkMath]}
    rehypePlugins={[[rehypeKatex,{trust:false,strict:'ignore'}]]}
    components={{
      a:({children,href})=><span title={href}>{children}</span>,
      img:({src,alt})=>localImages&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(src ?? '')
        ?<img src={src} alt={alt ?? ''}/>:<span>{alt}</span>,
    }}
    urlTransform={(url,key)=>key==='src'&&localImages&&url.startsWith('data:image/')?url:key==='href'&&/^https:\/\//.test(url)?url:''}
  >{text}</ReactMarkdown></div>
}
