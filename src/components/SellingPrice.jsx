import { formatTaka } from '../lib/format'
import { savingsLabel, resolvePrice } from '../lib/pricing'
import { priceUnitLabel } from '../lib/productMeta'

export function SellingPrice({ product, variant, lang, prominent = false }) {
  const quote = resolvePrice(product, variant)
  const unit = priceUnitLabel(product, lang)
  return (
    <div className="min-w-0">
      <p className={`flex max-w-full flex-wrap items-baseline gap-x-1.5 gap-y-0.5 font-extrabold text-ink ${prominent ? 'text-2xl sm:text-3xl' : 'text-sm sm:text-base'}`}>
        <span className="whitespace-nowrap">{formatTaka(quote.selling, lang)}</span>
        {quote.hasDiscount && (
          <span className={`whitespace-nowrap font-semibold text-gray-400 line-through ${prominent ? 'text-sm sm:text-base' : 'text-[11px] sm:text-xs'}`}>
            {formatTaka(quote.regular, lang)}
          </span>
        )}
        <span className={`font-semibold text-slate-500 ${prominent ? 'text-sm' : 'text-[11px]'}`}>{unit}</span>
      </p>
      {quote.hasDiscount && (
        <span className="mt-1 inline-flex max-w-full rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
          {savingsLabel(quote.regular, quote.selling, lang)}
        </span>
      )}
    </div>
  )
}
