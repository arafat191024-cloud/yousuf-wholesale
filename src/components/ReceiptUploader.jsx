import { useEffect, useState } from 'react'

export function ReceiptUploader({ lang, file, onFile, disabled }) {
  const bn = lang === 'bn'
  const [preview, setPreview] = useState('')

  useEffect(() => {
    if (!file) {
      setPreview('')
      return undefined
    }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  return (
    <div className="mt-3">
      <p className="text-xs font-bold text-slate-600">
        {bn ? 'রিসিটের ছবি যুক্ত করুন (ঐচ্ছিক)' : 'Upload Receipt Photo (Optional)'}
      </p>
      {preview ? (
        <div className="mt-2 flex items-center gap-3">
          <img src={preview} alt="" className="h-20 w-20 shrink-0 rounded-xl border border-slate-200 object-cover" />
          <button
            type="button"
            disabled={disabled}
            onClick={() => onFile(null)}
            className="inline-flex h-11 items-center rounded-xl border border-slate-200 px-3 text-xs font-bold text-red-600"
          >
            {bn ? 'সরান' : 'Remove'}
          </button>
        </div>
      ) : (
        <label className="mt-2 flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-3 text-center text-xs font-bold text-ink">
          {bn ? 'ক্যামেরা বা গ্যালারি থেকে ছবি বাছুন' : 'Choose from camera or gallery'}
          <input
            type="file"
            accept="image/*"
            disabled={disabled}
            className="sr-only"
            onChange={(event) => {
              const next = event.target.files?.[0] || null
              event.target.value = ''
              if (next) onFile(next)
            }}
          />
        </label>
      )}
    </div>
  )
}
