'use strict'

// Shared by the static pages and the copy served by the account application.
// Use text nodes for labels so the same controls work without a font or CDN.
const actionIcon = (() => {
  const paths = {
    open:'M7 17 17 7M7 7h10v10',
    bookmark:'M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z',
    share:'M12 14V3m-4 4 4-4 4 4M6 10H5a1 1 0 0 0-1 1v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a1 1 0 0 0-1-1h-1',
    comment:'M20.5 11.3a8.4 8.4 0 0 1-8.6 8.2 10 10 0 0 1-3.6-.7l-5 1.6 1.5-4.7A8.1 8.1 0 0 1 3.4 11 8.5 8.5 0 0 1 12 3a8.4 8.4 0 0 1 8.5 8.3ZM8.5 11.5h.1m3.3 0h.1m3.3 0h.1',
    shuffle:'M3 6h2c5 0 8 12 13 12h3m-3-3 3 3-3 3M3 18h2c2.6 0 3.4-1.8 5-3.7m4-4.8C15.2 7.7 16.2 6 18 6h3m-3-3 3 3-3 3',
    previous:'M20 12H4m7-7-7 7 7 7',
    next:'M4 12h16m-7-7 7 7-7 7',
    history:'M3 5v5h5M3.5 10a8.7 8.7 0 1 1 .9 7M12 7.5v5l3.5 2',
    play:'M5 6h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Zm2-3h10m-7 7 5 3.5-5 3.5Z',
    hint:'M7.5 13V4.5a1.7 1.7 0 0 1 3.4 0V11 9a1.7 1.7 0 0 1 3.4 0v2.5V10a1.7 1.7 0 0 1 3.4 0v2-1a1.7 1.7 0 0 1 3.4 0v3c0 3-1 5-3 7H9l-6-8a1.9 1.9 0 0 1 2.8-2.2L7.5 13Z',
    settings:'M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0Zm6 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z',
    like:'M20.1 5.6a5.3 5.3 0 0 0-7.5 0l-.6.7-.6-.7a5.3 5.3 0 0 0-7.5 7.5l8.1 7.5 8.1-7.5a5.3 5.3 0 0 0 0-7.5Z',
    less:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM8 12h8',
    list:'M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1',
    close:'M6 6l12 12M18 6 6 18'
  }
  return name => {
    const ns='http://www.w3.org/2000/svg'
    const svg=document.createElementNS(ns,'svg')
    svg.setAttribute('viewBox','0 0 24 24')
    svg.setAttribute('class','icon icon-'+name)
    svg.setAttribute('aria-hidden','true')
    const path=document.createElementNS(ns,'path')
    path.setAttribute('d',paths[name])
    svg.append(path)
    return svg
  }
})()

function setAction(control, icon, text) {
  const label=document.createElement('span')
  label.className='action-name'
  label.textContent=text
  control.dataset.icon=icon
  control.replaceChildren(actionIcon(icon),label)
  control.title=control.getAttribute('aria-label') || text
}
for (const control of document.querySelectorAll('[data-icon]'))
  setAction(control,control.dataset.icon,control.textContent.trim())

// A section link needs the fragment for scrolling. Keep the current selection
// on that history entry so Back and Reload restore the same search results.
function selectionHash() {
  return history.state?.selectionHash ?? location.hash
}
for (const link of document.querySelectorAll('a[href^="#"]')) {
  const section=document.getElementById(link.hash.slice(1))
  if (!section) continue
  link.addEventListener('click',event=>{
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    if (location.hash!==link.hash) {
      try { history.pushState({...history.state,selectionHash:selectionHash()},'',link.hash) }
      catch { return }
    }
    event.preventDefault()
    section.tabIndex=-1
    section.focus({preventScroll:true})
    section.scrollIntoView()
  })
}

// Only exclude the last pick for the first draw of a new round.
function randomUnseen(items, seen, current) {
  if (seen.size===items.length) seen.clear()
  const pool=items.filter(item=>item!==current && !seen.has(item))
  return pool[Math.floor(Math.random()*pool.length)]
}

// Re-read before saving: an inactive tab can still have a queued storage event.
// If storage is blocked or full, keep this page's changes in memory.
function localBookmarks(key, allowed, onChange) {
  const values = new Set()
  let memoryOnly = false
  function read() {
    if (memoryOnly) return
    let raw
    try { raw=localStorage.getItem(key) }
    catch { memoryOnly=true; return }
    let list
    try { list=JSON.parse(raw) } catch { /* Ignore corrupt entries. */ }
    values.clear()
    if (Array.isArray(list)) for (const id of list) if (allowed(id)) values.add(id)
  }
  read()
  window.addEventListener('storage', event=>{
    if (memoryOnly || (event.key!==key && event.key!==null) || event.storageArea!==localStorage) return
    read()
    onChange()
  })
  return {
    values,
    toggle(id) {
      const add=!values.has(id)
      read()
      if (add) values.add(id)
      else values.delete(id)
      if (!memoryOnly) {
        try { localStorage.setItem(key, JSON.stringify([...values])) }
        catch { memoryOnly=true }
      }
      return !memoryOnly
    }
  }
}
