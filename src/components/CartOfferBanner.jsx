import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { formatTaka } from '../lib/format'
import { CART_OFFER_ID, normalizeCartOffer } from '../lib/pricing'

function useCartOffer(enabled) {
  const [offer, setOffer] = useState(null)

  useEffect(() => {
    if (!enabled) return undefined
    let live = true
    supabase
      .from('site_settings')
      .select('value')
      .eq('key', CART_OFFER_ID)
      .limit(1)
      .then(({ data }) => {
        if (live) setOffer(normalizeCartOffer(data?.[0]?.value))
      })
    return () => {
      live = false
    }
  }, [enabled])

  return offer
}

export function CartOfferBanner({ subtotal, lang, active = true }) {
  const offer = useCartOffer(active)
  if (!offer?.is_active || !(Number(offer.threshold_amount) > 0)) return null

  const threshold = Number(offer.threshold_amount)
  const spent = Math.max(0, Number(subtotal) || 0)
  const unlocked = spent >= threshold
  const remaining = Math.max(0, threshold - spent)
  const ratio = Math.min(100, Math.round((spent / threshold) * 100))
  const name = lang === 'bn' ? offer.offer_title_bn : offer.offer_title_en
  const message = unlocked
    ? (lang === 'bn'
      ? `অভিনন্দন! আপনি ${name} অফারটি আনলক করেছেন!`
      : `Congratulations! You've unlocked ${name}!`)
    : (lang === 'bn'
      ? `আর মাত্র ${formatTaka(remaining, lang)} টাকার পণ্য যুক্ত করলেই পাচ্ছেন ${name}!`
      : `Add ${formatTaka(remaining, 'en')} more to unlock ${name}!`)

  return (
    <section
      className={`mb-3 overflow-hidden rounded-2xl border px-3 py-3 ${
        unlocked
          ? 'border-emerald-300 bg-gradient-to-r from-emerald-50 to-amber-50'
          : 'border-amber-200 bg-gradient-to-r from-amber-50 to-white'
      }`}
    >
      <p className="text-sm font-extrabold leading-snug text-ink break-words">{message}</p>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/80" role="progressbar" aria-valuenow={ratio} aria-valuemin={0} aria-valuemax={100}>
        <div
          className={`h-full rounded-full transition-all duration-500 ${unlocked ? 'bg-emerald-500' : 'bg-amber-500'}`}
          style={{ width: `${ratio}%` }}
        />
      </div>
    </section>
  )
}
