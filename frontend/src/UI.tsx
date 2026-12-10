import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function IconButton({ label, className, children, ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" className={`icon-button ${className ?? ''}`} title={label}
    aria-label={label} {...props}>{children}</button>
}

export function Dialog({ title, closeLabel, close, children }:
  {title: string; closeLabel: string; close: () => void; children: ReactNode}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = ref.current
    element?.showModal()
    return () => element?.close()
  }, [])
  return <dialog ref={ref} className="dialog" aria-label={title}
    onCancel={(event) => { event.preventDefault(); close() }}
    onClick={(event) => { if (event.target === event.currentTarget) close() }}>
    <section>
      <header><h2>{title}</h2><IconButton label={closeLabel} onClick={close}><X /></IconButton></header>
      {children}
    </section>
  </dialog>
}

export function copy(value: string) {
  return navigator.clipboard.writeText(value)
}

export function download(value: string, filename: string, mime: string) {
  const url = URL.createObjectURL(new Blob([value], {type:mime}))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename.replace(/[<>:"/\\|?*\p{Cc}]/gu, '-')
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
