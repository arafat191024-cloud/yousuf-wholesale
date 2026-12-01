import { useEffect } from 'react'
import { useScrollLock } from '../lib/useScrollLock'

export function ImageLightbox({ src, title, closeLabel, onClose }) {
  useScrollLock(true)

  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-ink/80 p-4">
      <button type="button" aria-label={closeLabel} className="absolute inset-0" onClick={onClose} />
      <div className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
          <p className="min-w-0 truncate text-sm font-extrabold text-ink">{title}</p>
          <button type="button" onClick={onClose} className="inline-flex h-11 items-center rounded-xl border border-slate-200 px-3 text-xs font-bold">
            {closeLabel}
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto bg-slate-50 p-3">
          <img src={src} alt="" className="mx-auto max-h-[75vh] w-full object-contain" />
        </div>
      </div>
    </div>
  )
}
