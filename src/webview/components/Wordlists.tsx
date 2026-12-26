import { useCallback, useEffect, useRef, useState } from 'react'
import { vscode } from '../lib/vscode'
import { t } from '../lib/i18n'
import type { HostMessage, PanelMessage, WordlistDir } from '../types/messages'

/** Splits textarea text into one payload per line, trimming empty trailing lines. */
export function payloadsOf(text: string): string[] {
    const lines = text.split('\n')
    let end = lines.length
    while (end > 0 && lines[end - 1] === '') end--
    return lines.slice(0, end)
}

export function Wordlists({ onClose }: { onClose(): void }) {
    const [lists, setLists] = useState<WordlistDir[]>([])
    const [selected, setSelected] = useState<string | undefined>(undefined)
    const [words, setWords] = useState<string[]>([])
    const [draft, setDraft] = useState('')
    const [saving, setSaving] = useState(false)
    const [feedback, setFeedback] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null)
    const textarea = useRef<HTMLTextAreaElement>(null)

    const clearFeedback = () => setTimeout(() => setFeedback(null), 3000)

    /** Ask the host for the directory and the selected list's payloads. */
    useEffect(() => {
        vscode.postMessage({ type: 'ready' })
    }, [])

    /** Host → panel: directory, selection and payloads. */
    useEffect(() => {
        const onMessage = (event: MessageEvent<HostMessage>) => {
            const message = event.data
            if (!message || typeof message !== 'object') return
            switch (message.type) {
                case 'wordlists':
                    setLists(message.lists)
                    setSelected(message.selected ?? undefined)
                    setWords(message.words ?? [])
                    setDraft((message.words ?? []).join('\n'))
                    break
                case 'wordlistSaved':
                    setFeedback({ text: t('saved'), kind: 'ok' })
                    clearFeedback()
                    break
                case 'wordlistError':
                    setFeedback({ text: message.error, kind: 'error' })
                    clearFeedback()
                    break
            }
        }
        window.addEventListener('message', onMessage)
        return () => window.removeEventListener('message', onMessage)
    }, [])

    const isBuiltin = selected ? selected.startsWith('builtin/') : false
    const list = lists.find((l) => l.path === selected)
    const modified = list?.modified ?? false

    const selectList = (path: string) => {
        setSelected(path)
        vscode.postMessage({ type: 'readWordlist', path })
    }

    const handleSave = useCallback(() => {
        if (!selected) return
        setSaving(true)
        try {
            vscode.postMessage({ type: 'saveWordlist', path: selected, words: payloadsOf(draft) })
        } finally {
            setSaving(false)
        }
    }, [selected, draft])

    const handleNew = () => {
        vscode.postMessage({ type: 'newWordlist' })
    }

    const handleReset = () => {
        if (!selected || !isBuiltin) return
        vscode.postMessage({ type: 'resetWordlist', path: selected })
    }

    const handleDelete = () => {
        if (!selected || isBuiltin) return
        vscode.postMessage({ type: 'deleteWordlist', path: selected })
    }

    const handleResetAll = () => {
        vscode.postMessage({ type: 'resetAllWordlists' })
    }

    const item = (l: WordlistDir) => (
        <li
            key={l.path}
            className={`wordlists-item${selected === l.path ? ' wordlists-item-active' : ''}`}
            role="button"
            tabIndex={0}
            aria-selected={selected === l.path}
            onClick={() => selectList(l.path)}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') selectList(l.path)
            }}
        >
            {l.path}
            <span className="wordlists-count">({t('payloads', l.lines)})</span>
            {l.builtin && l.modified && (
                <span className="tag wordlists-badge">{t('modified')}</span>
            )}
        </li>
    )

    return (
        <div className="wordlists" role="region" aria-label={t('title')}>
            <aside className="wordlists-column-left">
                {lists.filter((l) => l.builtin).length > 0 && (
                    <section className="wordlists-section">
                        <h2 className="wordlists-section-title">{t('builtin')}</h2>
                        <ul className="wordlists-list">
                            {lists.filter((l) => l.builtin).map(item)}
                        </ul>
                    </section>
                )}
                {lists.filter((l) => !l.builtin).length > 0 && (
                    <section className="wordlists-section">
                        <h2 className="wordlists-section-title">{t('custom')}</h2>
                        <ul className="wordlists-list">
                            {lists.filter((l) => !l.builtin).map(item)}
                        </ul>
                    </section>
                )}
                {lists.length === 0 && <p className="wordlists-empty muted">{t('select')}</p>}
            </aside>
            <main className="wordlists-column-right">
                {selected ? (
                    <>
                        <header className="wordlists-header">
                            <span className="wordlists-name">{selected}</span>
                            <span className="wordlists-count">{t('payloads', words.length)}</span>
                        </header>
                        <textarea
                            className="wordlists-editor mono"
                            spellCheck={false}
                            value={draft}
                            onChange={(e) => setDraft(e.target.value)}
                            placeholder={t('loading')}
                            rows={20}
                            ref={textarea}
                        />
                        <div className="wordlists-actions">
                            <button
                                type="button"
                                className="button"
                                disabled={!selected || saving}
                                onClick={handleSave}
                            >
                                {t('save')}
                            </button>
                            <button type="button" className="button secondary" onClick={handleNew}>
                                {t('newCustom')}
                            </button>
                            <button
                                type="button"
                                className="button secondary"
                                disabled={!selected || !isBuiltin || saving}
                                onClick={handleReset}
                            >
                                {t('reset')}
                            </button>
                            <button
                                type="button"
                                className="button secondary"
                                onClick={handleResetAll}
                            >
                                {t('resetAll')}
                            </button>
                            <button
                                type="button"
                                className="button secondary"
                                disabled={!selected || isBuiltin || saving}
                                onClick={handleDelete}
                            >
                                {t('delete')}
                            </button>
                        </div>
                        {feedback && (
                            <p className={`wordlists-feedback ${feedback.kind}`}>{feedback.text}</p>
                        )}
                    </>
                ) : (
                    <p className="wordlists-empty muted">{t('select')}</p>
                )}
            </main>
        </div>
    )
}
