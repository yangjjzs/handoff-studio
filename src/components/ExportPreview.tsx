import type { CompileOptions, CompiledHandoff, Target } from '../core/types'
import { TARGET_PATHS } from '../core'
import type { Translate } from '../i18n/messages'
import { Icon } from './Icon'

const targets: Target[] = ['general', 'codex', 'claude', 'gemini', 'cursor']
export function ExportPreview({ options, compiled, fresh, importing, busy, active, t, number, onOptions, onPrivacy, onHelp, onBundle, onCopy, onDocument }: {
  options: CompileOptions; compiled?: CompiledHandoff; fresh: boolean; importing: boolean; busy: boolean; active: boolean; t: Translate; number: (value: number) => string
  onOptions: (options: Partial<CompileOptions>) => void; onPrivacy: () => void; onHelp: () => void; onBundle: () => void; onCopy: () => void; onDocument: () => void
}) {
  const path = TARGET_PATHS[options.target]
  const disabled = !fresh || importing || busy || !compiled || !!compiled.blockedReason || !compiled.includedNoteIds.length
  const reason = compiled?.blockedReason
  const reasonKey = reason === 'pinned-over-budget' ? 'blockedPins' : reason === 'pinned-over-size' ? 'blockedSize' : reason === 'invalid-budget' ? 'blockedBudget' : 'blockedEmpty'
  const pending = !fresh || importing
  return <aside id="panel-export" role="tabpanel" aria-labelledby="tab-export" className={`export region${active ? ' mobile-active' : ''}`} aria-label={t('export')}>
    <div className="panel-heading"><h2>{t('previewTitle')}</h2><button className="text-action" onClick={onHelp}>{t('howUse')}</button></div>
    <div className="target"><label className="visually-hidden" htmlFor="target">{t('target')}</label><select id="target" value={options.target} onChange={event => onOptions({ target: event.target.value as Target })}>{targets.map(target => <option value={target} key={target}>{t(target)}</option>)}</select><span className="target-code">{path}</span></div>
    <div className="budget-heading"><span>{t('estimatedContext')}</span><strong>{t('tokens', { used: number(compiled?.estimatedTokens ?? 0), budget: Number.isFinite(options.tokenBudget) ? number(options.tokenBudget) : '—' })}</strong></div>
    <progress className="budget-line" value={compiled?.estimatedTokens ?? 0} max={Number.isFinite(options.tokenBudget) && options.tokenBudget > 0 ? options.tokenBudget : 1} aria-label={t('estimatedContext')} />
    <div className="budget-status"><span>{t('inclusion', { included: compiled?.includedNoteIds.length ?? 0, omitted: compiled?.omittedNoteIds.length ?? 0 })}</span><details className="budget-details"><summary>{t('adjustBudget')}</summary><div><label htmlFor="budget">{t('budget')}</label><input id="budget" type="number" min="1" step="1" value={Number.isFinite(options.tokenBudget) ? options.tokenBudget : ''} onChange={event => onOptions({ tokenBudget: event.target.value === '' ? NaN : Number(event.target.value) })} /><p>{t('estimateHelp')}</p></div></details></div>
    <p className="selected-estimate">{t('selectedEstimate', { count: number(compiled?.sourceEstimatedTokens ?? 0) })}</p>
    <div className="privacy-check"><Icon name="shield" /><span>{t('privacyMasked', { count: compiled?.findingCount ?? 0 })}</span><button onClick={onPrivacy}>{t('privacyReview')}</button></div>
    {pending ? <p className="export-status" role="status">{t(importing ? 'importing' : 'compiling')}</p> : reason ? <p className="export-block" role="status">{t(reasonKey)}</p> : null}
    {compiled?.portableSizeLimited ? <p className="size-notice">{t('sizeLimited')}</p> : null}
    <div className="document" aria-busy={pending}><div className="doc-bar"><Icon name="file" />{path}</div><pre className="doc-text" tabIndex={0} aria-label={`${t('previewTitle')} ${path}`}>{compiled?.preview || t('emptyWorkspace')}</pre></div>
    <button className="download" disabled={disabled} onClick={onBundle}><Icon name="download" />{t(busy ? 'building' : 'downloadBundle')}</button>
    <div className="export-actions"><button disabled={disabled} onClick={onCopy}><Icon name="copy" />{t('copy')}</button><button disabled={disabled} onClick={onDocument}>{t('downloadTarget', { file: path.split('/').at(-1)! })}</button></div>
  </aside>
}
