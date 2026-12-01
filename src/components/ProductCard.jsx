import { memo, useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCart } from '../context/CartContext'
import { useLanguage } from '../context/LanguageContext'
import { fallbackImage } from '../lib/catalog'
import { QtyStepper } from './QtyStepper'
import { SellingPrice } from './SellingPrice'
import { availableUnits, isCasterWheel, minLotText, quantityPackLabel } from '../lib/productMeta'

export const ProductCard = memo(function ProductCard({ product, slug }) {
  const { addToCart } = useCart()
  const { lang, t } = useLanguage()
  const variants = product.product_variants || []
  const variant = variants[0] || null
  const wheel = isCasterWheel(product)
  const lotSize = wheel ? 1 : Math.max(1, Number(product.min_wholesale_qty) || 1)
  const [qty, setQty] = useState(lotSize)

  const stockQty = availableUnits(product, variant && variants.length ? variant : null)
  const inStock = stockQty > 0
  const image = product.image_url || fallbackImage(slug)

  const add = useCallback((amount = qty) => {
    addToCart(product, variant, amount)
  }, [addToCart, product, qty, variant])

  return (
    <article className="premium-card flex flex-col overflow-hidden rounded-2xl transition-all duration-150 transform-gpu active:scale-[0.99]">
      <Link to={`/product/${product.id}`} className="relative aspect-square overflow-hidden bg-slate-100 text-left">
        <img
          src={image}
          alt={product.name}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-all duration-150 ease-out transform-gpu hover:scale-[1.03]"
        />
        <div className="absolute left-2 top-2 flex max-w-[90%] flex-wrap gap-1">
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${inStock ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'}`}>
            {inStock
              ? (lang === 'bn' ? `স্টকে আছে · ${stockQty}` : `In Stock · ${stockQty}`)
              : (lang === 'bn' ? 'স্টক শেষ' : 'Out of Stock')}
          </span>
        </div>
      </Link>
      <div className="flex flex-1 flex-col p-2.5 sm:p-3">
        <Link to={`/product/${product.id}`} className="text-left">
          <h3 className="line-clamp-2 min-h-[2.5rem] text-[13px] font-bold leading-snug text-ink sm:text-sm">{product.name}</h3>
        </Link>
        <div className="mt-1">
          <SellingPrice product={product} variant={variant} lang={lang} />
        </div>
        <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
          {t.minLot}: {minLotText(product, lotSize, lang)}
        </p>
        <div className="mt-2 flex justify-center">
          <QtyStepper value={qty} min={1} max={inStock ? stockQty : 1} onChange={setQty} lang={lang} compact disabled={!inStock} />
        </div>
        {wheel && (
          <p className="mt-1 text-center text-[11px] font-bold leading-snug text-slate-600">{quantityPackLabel(product, qty, lang)}</p>
        )}
        <button
          type="button"
          onClick={() => add(qty)}
          disabled={!inStock}
          className="mt-2 inline-flex h-11 w-full items-center justify-center rounded-xl bg-ink px-2 text-xs font-bold text-white shadow-sm transition-all duration-150 ease-out transform-gpu active:scale-95 hover:bg-navy hover:shadow-md disabled:bg-slate-400"
        >
          {t.addToCart}
        </button>
      </div>
    </article>
  )
})
