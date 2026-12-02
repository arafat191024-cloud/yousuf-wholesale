import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { fetchActiveHeroes, heroText } from '../lib/heroBanners'
import { useLanguage } from '../context/LanguageContext'
import { HEADER_SHELL } from '../lib/layout'

const SWIPE_THRESHOLD = 36
const INTERVAL_MS = 4500
const FRAME = 'h-[150px] sm:h-[180px] md:h-[230px] lg:h-[250px]'

function isInternal(link) {
  return String(link || '').startsWith('/') && !String(link).startsWith('//')
}

function BannerImage({ src, alt }) {
  const [cover, setCover] = useState(false)
  return (
    <img
      src={src}
      alt={alt}
      draggable="false"
      onLoad={(event) => {
        const { naturalWidth, naturalHeight } = event.currentTarget
        setCover(naturalHeight > 0 && naturalWidth / naturalHeight >= 3.8)
      }}
      className={`h-full w-full select-none object-center ${cover ? 'object-cover' : 'object-contain'}`}
    />
  )
}

function SlideFrame({ banner, lang }) {
  const title = heroText(banner, lang, 'title')
  const subtitle = heroText(banner, lang, 'subtitle')
  const badge = heroText(banner, lang, 'badge')
  const promo = String(banner.promo_code || '').trim()
  const image = String(banner.image_url || '').trim()

  if (image) {
    return (
      <div className={`relative ${FRAME} w-full overflow-hidden bg-[#f6f3ee]`}>
        <BannerImage src={image} alt={title || 'Offer'} />
        {promo && (
          <span className="absolute bottom-3 left-3 inline-flex max-w-[70%] truncate rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-extrabold text-ink shadow-sm">
            {promo}
          </span>
        )}
      </div>
    )
  }

  return (
    <div className={`relative ${FRAME} w-full overflow-hidden bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-[#1e3a5f] text-white`}>
      <div className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-amber-400/20 blur-2xl" />
      <div className="flex h-full min-w-0 flex-col justify-center px-12 sm:px-16">
        {badge && (
          <span className="inline-flex w-fit max-w-full truncate rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
            {badge}
          </span>
        )}
        <p className="mt-1 line-clamp-2 text-sm font-extrabold leading-tight sm:text-lg md:text-2xl">{title}</p>
        {subtitle && <p className="mt-1 line-clamp-1 text-[11px] text-slate-200 sm:text-sm">{subtitle}</p>}
        {promo && (
          <span className="mt-1.5 inline-flex w-fit max-w-full truncate rounded-full bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-ink">
            {promo}
          </span>
        )}
      </div>
    </div>
  )
}

function SlideLink({ href, children }) {
  const className = 'block h-full w-full min-w-0'
  if (!href) return <div className={className}>{children}</div>
  if (isInternal(href)) return <Link to={href} className={className}>{children}</Link>
  return <a href={href} className={className}>{children}</a>
}

export function HeroBanner() {
  const { lang } = useLanguage()
  const [banners, setBanners] = useState([])
  const [ready, setReady] = useState(false)
  const [index, setIndex] = useState(0)
  const [hovering, setHovering] = useState(false)
  const trackRef = useRef(null)
  const indexRef = useRef(0)
  const dragRef = useRef(null)
  const skipClick = useRef(false)
  indexRef.current = index
  const multiple = banners.length > 1

  useEffect(() => {
    let live = true
    fetchActiveHeroes().then(({ banners: rows }) => {
      if (!live) return
      setBanners(rows)
      setReady(true)
    })
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    if (index < banners.length) return
    setIndex(0)
  }, [banners.length, index])

  useEffect(() => {
    if (!multiple || hovering) return undefined
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) return undefined
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % banners.length)
    }, INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [multiple, hovering, banners.length])

  function placeTrack(offset, animate) {
    const track = trackRef.current
    if (!track) return
    track.style.transition = animate ? 'transform 500ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none'
    track.style.transform = `translate3d(calc(${-indexRef.current * 100}% + ${offset}px), 0, 0)`
  }

  useEffect(() => {
    placeTrack(0, true)
  }, [index, banners.length])

  function step(delta) {
    if (!multiple) return
    setIndex((current) => (current + delta + banners.length) % banners.length)
  }

  function onTouchStart(event) {
    if (!multiple) return
    const touch = event.changedTouches[0]
    dragRef.current = { x: touch.clientX, y: touch.clientY, axis: null }
    skipClick.current = false
  }

  function onTouchMove(event) {
    const drag = dragRef.current
    if (!drag) return
    const touch = event.changedTouches[0]
    const dx = touch.clientX - drag.x
    const dy = touch.clientY - drag.y
    if (!drag.axis) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return
      drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
    }
    if (drag.axis !== 'x') return
    skipClick.current = Math.abs(dx) > 8
    placeTrack(dx, false)
  }

  function onTouchEnd(event) {
    const drag = dragRef.current
    dragRef.current = null
    if (!drag || drag.axis !== 'x') {
      placeTrack(0, true)
      return
    }
    const dx = (event.changedTouches[0]?.clientX || drag.x) - drag.x
    if (dx > SWIPE_THRESHOLD) step(-1)
    else if (dx < -SWIPE_THRESHOLD) step(1)
    else placeTrack(0, true)
  }

  function onClickCapture(event) {
    if (!skipClick.current) return
    event.preventDefault()
    event.stopPropagation()
    skipClick.current = false
  }

  return (
    <section className={`${HEADER_SHELL} mt-2 mb-2 md:mt-3 md:mb-2.5`} aria-roledescription="carousel" aria-label={lang === 'bn' ? 'অফার ব্যানার' : 'Offer banners'}>
      {!ready ? (
        <div className={`${FRAME} animate-pulse rounded-xl bg-slate-100 md:rounded-2xl`} />
      ) : (
        <div
          className="relative"
          onMouseEnter={() => setHovering(true)}
          onMouseLeave={() => setHovering(false)}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          onTouchCancel={onTouchEnd}
          onClickCapture={onClickCapture}
        >
          <div className="overflow-hidden rounded-xl border border-slate-200/80 shadow-sm md:rounded-2xl">
            <div ref={trackRef} className="flex w-full will-change-transform">
              {banners.map((banner) => (
                <div key={banner.id} className="w-full min-w-full shrink-0">
                  <SlideLink href={String(banner.link_url || '').trim()}>
                    <SlideFrame banner={banner} lang={lang} />
                  </SlideLink>
                </div>
              ))}
            </div>
          </div>

          {multiple && (
            <>
              <button
                type="button"
                onClick={() => step(-1)}
                className="absolute left-2 top-1/2 z-10 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/80 bg-white/95 text-ink shadow-md sm:h-9 sm:w-9"
                aria-label={lang === 'bn' ? 'আগের ব্যানার' : 'Previous banner'}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => step(1)}
                className="absolute right-2 top-1/2 z-10 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/80 bg-white/95 text-ink shadow-md sm:h-9 sm:w-9"
                aria-label={lang === 'bn' ? 'পরের ব্যানার' : 'Next banner'}
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="absolute inset-x-0 bottom-2 z-10 flex items-center justify-center gap-1.5">
                {banners.map((banner, dot) => (
                  <button
                    key={banner.id}
                    type="button"
                    aria-label={heroText(banner, lang, 'title') || `Banner ${dot + 1}`}
                    aria-current={dot === index ? 'true' : undefined}
                    onClick={() => setIndex(dot)}
                    className={`h-2 rounded-full shadow ring-1 ring-black/30 transition-all ${dot === index ? 'w-5 bg-white' : 'w-2 bg-white/75'}`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  )
}
