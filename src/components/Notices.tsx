import type { AppNotice } from '../app/state'
import { issueKey } from '../i18n/messages'
import type { Translate } from '../i18n/messages'
import { Icon } from './Icon'

export function Notices({ notices, t, onDismiss }: { notices: AppNotice[]; t: Translate; onDismiss: () => void }) {
  if (!notices.length) return null
  return <section className="notices" aria-label={t('noticeTitle')}>
    <div className="notice-heading"><strong>{t('noticeTitle')}</strong><button className="icon-button" aria-label={t('dismiss')} onClick={onDismiss}><Icon name="close" /></button></div>
    <ul>{notices.map((notice, i) => <li key={i} className={`notice-${notice.kind}`}>
      {notice.file ? <strong>{notice.file} · </strong> : null}{t(issueKey(notice.code))}
      {notice.detail ? <details><summary>{t('parserDetail')}</summary><p>{notice.detail}</p></details> : null}
    </li>)}</ul>
  </section>
}
