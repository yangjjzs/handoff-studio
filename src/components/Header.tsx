import type { Translate } from '../i18n/messages'
import { BrandMark, Icon } from './Icon'

export function Header({ t, onLanguage, onHelp }: { t: Translate; onLanguage: () => void; onHelp: () => void }) {
  return <header className="header"><div className="header-inner">
    <a className="brand" href="#main"><BrandMark />Handoff Studio</a>
    <nav className="header-actions" aria-label="Handoff Studio">
      <button className="header-help" onClick={onHelp}>{t('how')}</button>
      <button className="language" onClick={onLanguage} aria-label={t('language')}>EN / 中文</button>
      <a className="github" href="https://github.com/yangjjzs/handoff-studio" target="_blank" rel="noreferrer" aria-label={t('github')}><span>{t('github')}</span><Icon name="arrow" /></a>
    </nav>
  </div></header>
}
