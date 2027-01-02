// Load synchronously in <head>, after the CSP and before the first stylesheet.
;(() => {
  const entry = document.currentScript?.dataset.entry
  if (!['public', 'live', 'library', 'community'].includes(entry)) return

  // Resolve against the document URL, never a caller-supplied return URL or <base>.
  if (['http:', 'https:'].includes(location.protocol) && !location.search && !location.hash) {
    if (entry === 'public' && location.pathname.endsWith('/')) {
      location.replace(new URL('library/index.html#flow=1', location.href))
      return
    }
    if (entry === 'live' && location.pathname === '/') {
      location.replace(new URL('/showcase/library/index.html#flow=1', location.href))
      return
    }
  }

  const key = 'webshow.appearance'
  const system = window.matchMedia?.('(prefers-color-scheme: dark)')
  const normalize = value => value === 'light' || value === 'dark' ? value : 'system'
  let preference = 'system'
  let unsaved = false
  let controls = []

  function readPreference() {
    try { return normalize(localStorage.getItem(key)) }
    catch { return preference }
  }

  function setMeta(name, content) {
    let meta = document.head.querySelector('meta[name="' + name + '"]')
    if (!meta) {
      meta = document.createElement('meta')
      meta.name = name
      document.head.append(meta)
    }
    meta.content = content
  }

  function applyAppearance() {
    const dark = preference === 'system' ? system?.matches : preference === 'dark'
    const theme = dark ? 'dark' : 'light'
    document.documentElement.dataset.theme = theme
    setMeta('color-scheme', theme)
    setMeta('theme-color', dark ? '#191a17' : '#f5f2ea')
    for (const control of controls) control.value = preference
  }

  function bindControls() {
    controls = document.querySelectorAll('select[data-appearance]')
    for (const control of controls) {
      control.value = preference
      control.addEventListener('change', () => {
        const next = normalize(control.value)
        if (next === preference) return
        preference = next
        applyAppearance()
        try {
          localStorage.setItem(key, preference)
          unsaved = false
        } catch {
          // Keep the page override even when reads work but writes fail.
          unsaved = true
        }
      })
    }
  }

  preference = readPreference()
  applyAppearance()
  document.addEventListener('DOMContentLoaded', bindControls, { once: true })
  system?.addEventListener('change', () => {
    if (preference === 'system') applyAppearance()
  })
  window.addEventListener('storage', event => {
    if (event.key !== null && event.key !== key) return
    try { if (event.storageArea !== localStorage) return }
    catch { return }
    unsaved = false
    preference = readPreference()
    applyAppearance()
  })
  window.addEventListener('pageshow', () => {
    if (!unsaved) preference = readPreference()
    applyAppearance()
  })
})()
