'use strict'

// Shared first-party cover renderer for picks, library, flow mode and live works.
const siteCover = (() => {
  const kinds = new Set(['og', 'logo', 'shot'])
  const filePattern = /^[a-f0-9]{16}\.webp$/
  const hexPattern = /^#[0-9a-f]{6}$/i
  const mediaCoverPattern = /^\/media\/covers\/[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*\.(?:webp|png)$/
  const basePattern = /^(?:\.\.\/|\/)?(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]*\/?$/
  const defaultBg = '#f5f2ea'

  function safeBg(value) {
    return typeof value === 'string' && hexPattern.test(value) ? value : defaultBg
  }

  function safeBase(value) {
    if (typeof value !== 'string') return ''
    const trimmed = value.trim()
    if (!trimmed || trimmed.startsWith('//') || trimmed.includes(':') || trimmed.includes('\\')) return ''
    if (trimmed.includes('?') || trimmed.includes('#') || trimmed.includes('..') && !trimmed.startsWith('../')) return ''
    if (!basePattern.test(trimmed)) return ''
    return trimmed.endsWith('/') ? trimmed : trimmed + '/'
  }

  function safeMediaUrl(value) {
    if (typeof value !== 'string') return ''
    if (value.includes('..')) return ''
    return mediaCoverPattern.test(value) ? value : ''
  }

  const index = new Map()
  const sources = [
    typeof coversPicks === 'undefined' ? null : coversPicks,
    typeof coversLibrary === 'undefined' ? null : coversLibrary,
  ]

  for (const source of sources) {
    if (!source || typeof source !== 'object' || !source.items || typeof source.items !== 'object') continue
    const base = safeBase(source.base)
    const extBase = safeBase(source.extBase)
    for (const [url, raw] of Object.entries(source.items)) {
      if (!raw || typeof raw !== 'object') continue
      const isTuple = Array.isArray(raw)
      const kind = isTuple ? raw[0] : raw.kind
      const file = isTuple ? raw[1] : raw.file
      const bg = isTuple ? raw[2] : raw.bg
      const captured = isTuple ? raw[3] : raw.captured
      const ext = isTuple ? raw[4] : raw.ext
      if (!kinds.has(kind)) continue
      if (typeof file !== 'string' || !filePattern.test(file)) continue
      index.set(url, {
        kind,
        file,
        bg: safeBg(bg),
        captured: typeof captured === 'string' ? captured : '',
        ext: ext === 1 ? 1 : 0,
        base,
        extBase,
      })
    }
  }

  function lookup(site) {
    if (!site || typeof site !== 'object') return null
    if (site.cover && typeof site.cover === 'object') {
      const url = safeMediaUrl(site.cover.url)
      if (url && kinds.has(site.cover.kind)) {
        return { kind: site.cover.kind, url, bg: safeBg(site.cover.bg) }
      }
    }
    const entry = typeof site.url === 'string' ? index.get(site.url) : null
    if (!entry) return null
    if (entry.ext === 1) {
      const override = typeof window !== 'undefined' ? window.webshowCoverExtBase : ''
      const resolvedBase = safeBase(override || entry.extBase)
      if (!resolvedBase) return null
      return { kind: entry.kind, url: resolvedBase + entry.file, bg: entry.bg }
    }
    if (!entry.base) return null
    return { kind: entry.kind, url: entry.base + entry.file, bg: entry.bg }
  }

  function resolve(site) {
    const entry = lookup(site)
    return entry ? entry.url : null
  }

  function has(site) {
    return lookup(site) !== null
  }

  function hostnameOf(site) {
    if (site && typeof site.host === 'string' && site.host.trim()) return site.host.trim()
    try {
      return new URL(site.url).hostname.replace(/^www\./, '')
    } catch {
      return ''
    }
  }

  function render(container, site, fallbackFn, options = {}) {
    if (!container) return false
    const eager = Boolean(options.eager)
    const compact = Boolean(options.compact)
    const allowPrintOverride = options.allowPrintOverride !== false
    const fallback = () => {
      if (typeof fallbackFn === 'function') fallbackFn(container)
    }

    if (allowPrintOverride && site && site.artMode === 'print') {
      fallback()
      return false
    }

    const entry = lookup(site)
    if (!entry) {
      fallback()
      return false
    }

    let failed = false
    const onError = () => {
      if (failed) return
      failed = true
      container.replaceChildren()
      fallback()
    }

    if (entry.kind === 'logo') {
      if (compact) {
        const img = document.createElement('img')
        img.className = 'site-logo-mini'
        img.alt = ''
        img.loading = 'lazy'
        img.decoding = 'async'
        img.addEventListener('error', onError, { once: true })
        img.src = entry.url
        container.replaceChildren(img)
        return true
      }

      const wrap = document.createElement('span')
      wrap.className = 'site-cover site-cover--logo'
      wrap.style.setProperty('--cover-bg', entry.bg)
      wrap.style.backgroundColor = entry.bg

      const badge = document.createElement('span')
      badge.className = 'site-logo-badge'
      const img = document.createElement('img')
      img.className = 'site-logo-img'
      img.alt = ''
      img.loading = eager ? 'eager' : 'lazy'
      img.decoding = 'async'
      img.addEventListener('error', onError, { once: true })
      img.src = entry.url
      badge.append(img)

      const hostWrap = document.createElement('span')
      hostWrap.className = 'site-logo-host'
      const bdi = document.createElement('bdi')
      bdi.textContent = hostnameOf(site)
      hostWrap.append(bdi)

      wrap.append(badge, hostWrap)
      container.replaceChildren(wrap)
      return true
    }

    const wrap = document.createElement('span')
    wrap.className = 'site-cover site-cover--' + entry.kind
    wrap.style.backgroundColor = entry.bg

    const img = document.createElement('img')
    img.className = 'site-cover-img'
    img.alt = ''
    img.loading = eager ? 'eager' : 'lazy'
    img.decoding = 'async'
    img.addEventListener('error', onError, { once: true })
    img.src = entry.url
    wrap.append(img)

    container.replaceChildren(wrap)
    return true
  }

  return { resolve, render, has }
})()
