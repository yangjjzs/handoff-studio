import type { SVGProps } from 'react'

export type IconName = 'arrow' | 'file' | 'shield' | 'upload' | 'download' | 'check' | 'pin' | 'search' | 'copy' | 'plus' | 'close' | 'chevron'
const paths: Record<Exclude<IconName, 'search' | 'copy'>, string> = {
  arrow: 'M7 17 17 7M7 7h10v10', file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8ZM14 2v6h6M8 13h8M8 17h6',
  shield: 'M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6ZM8 12l3 3 5-6', upload: 'M12 16V3m-5 5 5-5 5 5M4 16v4h16v-4', download: 'M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4',
  check: 'm5 12 4 4L19 6', pin: 'm16 3 5 5-5 2-3 6-2-2-6 7m4-9-2-2 6-3Z', plus: 'M12 5v14M5 12h14', close: 'm6 6 12 12M18 6 6 18', chevron: 'm7 10 5 5 5-5',
}
export function Icon({ name, ...props }: SVGProps<SVGSVGElement> & { name: IconName }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    {name === 'search' ? <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></> : name === 'copy' ? <><rect x="8" y="8" width="12" height="13" rx="2" /><path d="M16 8V3H3v13h5" /></> : <path d={paths[name]} />}
  </svg>
}
export function BrandMark() {
  return <svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><rect x="4" y="3" width="17" height="23" rx="4" stroke="currentColor" strokeWidth="2" /><rect x="11" y="8" width="17" height="21" rx="4" fill="white" stroke="currentColor" strokeWidth="2" /><path d="M15 18h9m-4-4 4 4-4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
}
