import { useState } from 'react'
import { useCart } from '../context/CartContext'
import { useLanguage } from '../context/LanguageContext'
import { formatTaka } from '../lib/format'

function feedback(result, lang) {
  if (!result) return null
  const bn = lang === 'bn'
  if (result.ok) {
    return {
      tone: 'ok',
      text: bn
        ? `প্রোমোকোড সফলভাবে প্রয়োগ হয়েছে! ${formatTaka(result.amount, lang)} ছাড়`
        : `Promo code applied! ${formatTaka(result.amount, 'en')} off`,
    }
  }
  if (result.reason === 'min') {
    return {
      tone: 'warn',
      text: bn
        ? `সর্বনিম্ন ${formatTaka(result.min, lang)} অর্ডারে এই কোড প্রযোজ্য`
        : `This code applies on orders of at least ${formatTaka(result.min, 'en')}`,
    }
  }
  if (result.reason === 'expired') {
    return { tone: 'warn', text: bn ? 'এই প্রোমোকোডের মেয়াদ শেষ' : 'This promo code has expired' }
  }
  if (result.reason === 'empty') {
    return { tone: 'warn', text: bn ? 'প্রোমোকোড লিখুন' : 'Enter a promo code' }
  }
  if (result.reason === 'network') {
    return { tone: 'warn', text: bn ? 'প্রোমোকোড যাচাই করা যায়নি। আবার চেষ্টা করুন।' : 'Could not check that promo code. Try again.' }
  }
  return { tone: 'warn', text: bn ? 'প্রোমোকোডটি সঠিক নয় বা নিষ্ক্রিয়' : 'This promo code is invalid or inactive' }
}

export function PromoCodeBox() {
  const { applyPromo, clearPromo, promo, promoDiscount, promoQuote } = useCart()
  const { lang } = useLanguage()
  const bn = lang === 'bn'
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)

  const blocked = promo && promoQuote?.blocked
  const liveNotice = blocked
    ? feedback({ ok: false, reason: promoQuote.blocked, min: promoQuote.min }, lang)
    : (promo
      ? {
          tone: 'ok',
          text: bn
            ? `প্রোমোকোড সফলভাবে প্রয়োগ হয়েছে! ${formatTaka(promoDiscount, lang)} ছাড়`
            : `Promo code applied! ${formatTaka(promoDiscount, 'en')} off`,
        }
      : notice)

  async function submit(event) {
    event?.preventDefault()
    if (busy) return
    setBusy(true)
    const result = await applyPromo(code)
    setNotice(feedback(result, lang))
    if (result.ok) setCode('')
    setBusy(false)
  }

  return (
    <div className="min-w-0">
      <p className="text-xs font-bold text-slate-600">{bn ? 'কুপন / প্রোমোকোড লিখুন' : 'Enter Promo Code'}</p>
      <div className="mt-2 flex min-w-0 gap-2">
        <input
          value={promo ? promo.code : code}
          onChange={(event) => {
            if (promo) return
            setCode(event.target.value.toUpperCase())
            setNotice(null)
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || promo) return
            event.preventDefault()
            submit()
          }}
          readOnly={Boolean(promo)}
          placeholder={bn ? 'যেমন: SAVE200' : 'e.g. SAVE200'}
          autoCapitalize="characters"
          aria-describedby="promo-feedback"
          className={`h-11 min-w-0 flex-1 rounded-xl border bg-white px-3 text-sm font-bold uppercase outline-none focus:border-ink ${promo ? 'border-emerald-300 text-emerald-900' : 'border-slate-200'}`}
        />
        {promo ? (
          <button
            type="button"
            onClick={() => {
              clearPromo()
              setNotice(null)
              setCode('')
            }}
            className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 px-3 text-xs font-bold text-ink"
          >
            {bn ? 'সরান' : 'Remove'}
          </button>
        ) : (
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl bg-ink px-3 text-xs font-bold text-white disabled:bg-slate-400"
          >
            {busy ? '...' : (bn ? 'প্রয়োগ' : 'Apply')}
          </button>
        )}
      </div>
      <p
        id="promo-feedback"
        role="status"
        aria-live="polite"
        className={`text-xs font-semibold leading-snug break-words ${
          liveNotice ? `mt-2 ${liveNotice.tone === 'ok' ? 'text-emerald-700' : 'text-amber-800'}` : 'sr-only'
        }`}
      >
        {liveNotice?.text || ''}
      </p>
    </div>
  )
}
