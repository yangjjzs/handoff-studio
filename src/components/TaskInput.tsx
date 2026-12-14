import { MAX_NOTE_CHARS } from '../core/limits'
import type { Translate } from '../i18n/messages'

export function TaskInput({ value, onChange, t }: { value: string; onChange: (value: string) => void; t: Translate }) {
  return <div className="task-control"><label className="task-label" htmlFor="task">{t('taskLabel')}</label><textarea id="task" className="task-input" rows={2} value={value} maxLength={MAX_NOTE_CHARS} placeholder={t('taskPlaceholder')} onChange={event => onChange(event.target.value)} /></div>
}
