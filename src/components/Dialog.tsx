import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import type { Translate } from '../i18n/messages'
import { Icon } from './Icon'

export function Dialog({ title, t, onClose, children, wide = false }: { title: string; t: Translate; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  useEffect(() => {
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const main = document.getElementById('app-surface')
    if (main) main.inert = true
    const focusable = ref.current?.querySelector<HTMLElement>('input, textarea, select, button, [tabindex="0"]')
    focusable?.focus()
    return () => {
      if (main) main.inert = false
      if (trigger?.isConnected) trigger.focus()
    }
  }, [])
  return <div className="dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <div className={`dialog${wide ? ' dialog-wide' : ''}`} ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); onClose() }
      if (event.key !== 'Tab') return
      const items = [...event.currentTarget.querySelectorAll<HTMLElement>('a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), [tabindex="0"]')].filter(item => !item.hidden)
      const first = items[0]
      const last = items.at(-1)
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }}>
      <div className="dialog-heading"><h2 id={id}>{title}</h2><button className="icon-button" aria-label={t('close')} onClick={onClose}><Icon name="close" /></button></div>
      {children}
    </div>
  </div>
}
