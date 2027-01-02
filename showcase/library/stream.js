'use strict'

// The directory owns filtering, bookmarks, comments and canonical share links.
// Each site belongs to one language combination and one topic, even for translations.
function createStream() {
  const key = 'webshow-stream-v1'
  const read = kind => {
    try { return JSON.parse(window[kind].getItem(key)) || {} }
    catch { return {} }
  }
  const prefs = read('localStorage'), tab = read('sessionStorage')
  // The number of hydrated sites is not a limit on saved preferences.
  const hosts = (values, limit=Infinity) => new Set(Array.isArray(values)
    ? values.filter(host => byHost.has(host)).slice(-limit) : [])
  const liked = hosts(prefs.liked), hidden = hosts(prefs.hidden)
  const viewed = hosts(tab.viewed, 160), opened = hosts(tab.opened, 40)
  let personal = prefs.personal !== false
  let language = [...siteLanguage.names,'off'].includes(prefs.language) ? prefs.language : 'auto'
  let guidedDone = prefs.guidedDone === true
  let focus
  let active = false, pending, undo, before = [], after = [], lastTopics = [], stepCount = 0
  let returnPoint = null
  let buckets, weights, left, total
  const remember = (set, host, max) => {
    set.delete(host)
    set.add(host)
    if (set.size > max) set.delete(set.values().next().value)
  }
  function persist(silent = false) {
    try { localStorage.setItem(key, JSON.stringify({liked:[...liked],hidden:[...hidden],personal,language,guidedDone})) }
    catch { if (!silent) notify('无法保存偏好，刷新前仍然有效。') }
  }
  const guideEl = document.createElement('div')
  guideEl.id = 'flowGuide'
  guideEl.className = 'flow-guide flow-only'
  guideEl.setAttribute('role', 'status')
  guideEl.hidden = true
  const guideText = document.createElement('span')
  const guideClose = document.createElement('button')
  guideClose.type = 'button'
  guideClose.className = 'flow-guide-close'
  guideClose.setAttribute('aria-label', '关闭提示')
  guideClose.textContent = '×'
  guideEl.append(guideText, guideClose)
  el('signals').after(guideEl)

  const helpBtn = document.createElement('button')
  helpBtn.type = 'button'
  helpBtn.id = 'flowHelp'
  helpBtn.setAttribute('aria-expanded', 'false')
  helpBtn.setAttribute('aria-controls', 'flowShortcuts')
  helpBtn.textContent = '操作说明'
  el('tune').before(helpBtn)

  const shortcutsEl = document.createElement('div')
  shortcutsEl.id = 'flowShortcuts'
  shortcutsEl.className = 'flow-shortcuts flow-only'
  shortcutsEl.setAttribute('role', 'region')
  shortcutsEl.setAttribute('aria-label', '连续逛操作说明')
  shortcutsEl.hidden = true
  const shortcutsTitle = document.createElement('p')
  shortcutsTitle.className = 'flow-shortcuts-title'
  shortcutsTitle.textContent = '快捷键与手势'
  const shortcutsList = document.createElement('ul')
  for (const [k, label] of [
    ['↓ / 滚轮 / 上滑', '下一站'],
    ['↑ / 下滑', '上一站'],
    ['?', '打开或关闭说明'],
    ['Esc', '关闭说明或退出连续逛']
  ]) {
    const li = document.createElement('li')
    const kbd = document.createElement('kbd')
    kbd.textContent = k
    const desc = document.createElement('span')
    desc.textContent = label
    li.append(kbd, desc)
    shortcutsList.append(li)
  }
  shortcutsEl.append(shortcutsTitle, shortcutsList)
  el('flowBar').after(shortcutsEl)

  function toggleHelp(force) {
    const open = typeof force === 'boolean' ? force : shortcutsEl.hidden
    shortcutsEl.hidden = !open
    helpBtn.setAttribute('aria-expanded', String(open))
  }
  helpBtn.onclick = () => toggleHelp()
  guideClose.onclick = () => {
    guidedDone = true
    guideEl.hidden = true
    persist(true)
  }
  function updateGuide() {
    if (!active || guidedDone || stepCount < 1 || stepCount > 3) {
      guideEl.hidden = true
      return
    }
    guideEl.hidden = false
    if (stepCount <= 2) {
      guideText.textContent = matchMedia('(pointer:coarse)').matches
        ? '上滑换站 · 点进原站试一步'
        : '滚轮或 ↓ 换下一站 · 点进原站试一步'
    } else {
      guideText.textContent = '已逛 3 站：遇到喜欢的点「收藏」，或在「偏好」里微调语言。'
      guidedDone = true
      persist(true)
    }
  }
  function keepTab() {
    const trail = active && featured ? {
      before:before.slice(-24).map(site=>site.host),current:featured.host,scope:scopeKey()
    } : undefined
    try { sessionStorage.setItem(key, JSON.stringify({viewed:[...viewed],opened:[...opened],trail})) }
    catch { /* Private browsing may allow only in-memory navigation. */ }
  }
  function scopeKey() {
    const params = new URLSearchParams(location.hash.slice(1))
    for (const key of ['site','page','flow']) params.delete(key)
    return [...params].sort(([a],[b])=>a.localeCompare(b))
      .map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&')
  }
  function weigh() {
    weights = new Map()
    const signals = []
    for (const [set, factor] of [[saved,2],[liked,3],[opened,1],[hidden,-3]]) {
      for (const host of set) {
        const site = byHost.get(host)
        if (!site || !fresh(site)) continue
        weights.set(site.topic, (weights.get(site.topic) || 0) + factor)
        // A skip says little about whether the reader understands the language.
        if (factor>0 && !hidden.has(host)) signals.push([site.languages,factor])
      }
    }
    focus = personal && !el('lang').value ? siteLanguage.profile(signals,language) : null
  }
  function build(skipRecent, extra) {
    if (!extra) {
      buckets = new Map()
      total = left = 0
    }
    for (const s of extra || items) {
      if (hidden.has(s.host) || !fresh(s)) continue
      total++
      if (skipRecent && viewed.has(s.host)) continue
      const key = s.languages.join('、')
      if (!buckets.has(key)) buckets.set(key,{languages:s.languages,topics:new Map(),left:0})
      const group = buckets.get(key)
      group.left++
      if (!group.topics.has(s.topic)) group.topics.set(s.topic,{guided:[],plain:[]})
      const bucket = group.topics.get(s.topic)
      const list = bucket[s.note ? 'guided' : 'plain']
      list.push(s)
      if (extra) {
        const j = Math.floor(Math.random()*list.length)
        list[list.length-1] = list[j]
        list[j] = s
      }
      left++
    }
    if (extra) return
    if (skipRecent && !left && total) return build(false)
    for (const {topics} of buckets.values()) {
      for (const bucket of topics.values()) {
        for (const group of Object.values(bucket)) {
          for (let i=group.length-1;i>0;i--) {
            const j=Math.floor(Math.random()*(i+1))
            ;[group[i],group[j]]=[group[j],group[i]]
          }
        }
      }
    }
  }
  function extend(extra) {
    // Keep depleted buckets depleted, even for a round longer than the recent-history cap.
    build(true,extra)
    // The next card is already prepared. Draw from the expanded pool on the next step.
  }
  function remove(site) {
    const bucket = buckets.get(site.languages.join('、'))
    const group = bucket?.topics.get(site.topic)?.[site.note ? 'guided' : 'plain']
    if (!group) return
    const i = group.lastIndexOf(site)
    if (i !== -1) {
      group[i] = group[group.length-1]
      group.pop()
      bucket.left--
      left--
    }
  }
  function pick() {
    // Draw the language first so that a large English catalogue can't drown
    // out a smaller language, even when most guided cards are in English.
    const groups = siteLanguage.draw([...buckets.values()].filter(group=>group.left),focus)
    // Combine references to shuffled lists, not copies of every remaining site.
    const topics = new Map()
    for (const group of groups) {
      for (const [name,{guided,plain}] of group.topics) {
        if (!guided.length && !plain.length) continue
        if (!topics.has(name)) topics.set(name,{guided:[],plain:[]})
        const bucket = topics.get(name)
        if (guided.length) bucket.guided.push(guided)
        else bucket.plain.push(plain)
      }
    }
    let best = -1, choice
    // Keep a stable topic order even when the first eligible language changes.
    for (const name of Object.keys(themes)) {
      const bucket = topics.get(name)
      if (!bucket) continue
      const value = personal ? weights.get(name) || 0 : 0
      const diversity = lastTopics.includes(name) ? 0.22 : 1
      const weight = diversity * (bucket.guided.length ? 2 : 1) * 2 ** Math.max(-2, Math.min(2, value/2))
      // Weighted sampling across topics, so large categories cannot crowd out small ones.
      const score = Math.random() ** (1 / weight)
      if (score > best) {
        best = score
        choice = bucket.guided.length ? bucket.guided : bucket.plain
      }
    }
    if (!choice) return
    let offset = Math.random()*choice.reduce((n,list)=>n+list.length,0)
    for (const list of choice) {
      offset -= list.length
      if (offset<0) return list.at(-1)
    }
  }
  function explain() {
    const lang = el('lang').value
    const reasons = []
    if (lang) reasons.push('只看'+lang)
    else if (focus && featured.languages.includes(focus.name)) reasons.push(focus.reason+' · '+focus.name)
    if (personal && weights.get(featured.topic)>0) reasons.push('你感兴趣的主题')
    el('reason').textContent = reasons.join(' · ') || (featured.note ? '有探索提示' : '探索新站')
  }
  function prepare(reweigh = true, initial = false) {
    if (!active) return
    if (reweigh) weigh()
    if (!left && pendingRows && items===catalogue) flushCatalogue()
    if (!left && total > 1) {
      build(false)
      remove(featured)
    }
    const site = after.at(-1) || pick()
    let resolvedCover = null
    if (site && typeof siteCover !== 'undefined' && siteCover) {
      resolvedCover = siteCover.resolve(site)
      // Only pre-warm strictly same-origin local covers. Never touch third-party hosts.
      if (resolvedCover && typeof Image !== 'undefined') {
        try {
          const resolvedUrl = new URL(resolvedCover, location.href)
          if (resolvedUrl.protocol === location.protocol && (location.protocol === 'file:' || resolvedUrl.origin === location.origin)) {
            new Image().src = resolvedCover
          }
        } catch {}
      }
    }
    // Only prepare first-party artwork when there is no same-origin cover.
    pending = site && {site, art: resolvedCover ? '' : localArt(site,true)}
    el('backSite').disabled = !before.length
    el('nextSite').disabled = !pending
    el('less').disabled = total < 2
    el('undoLess').hidden = !undo
    const count = summary && items===catalogue ? summary.total-hidden.size : total
    el('scope').textContent = [onlySaved ? '我的收藏' : circles.current?.name || topic || '连续逛',
      siteNetwork.labels[el('net').value],el('lang').value,format(count)].filter(Boolean).join(' · ')
    if (!initial) layout()
  }
  function layout() {
    if (!active) return
    const spot = el('spot')
    const scrollable = spot.scrollHeight > spot.clientHeight + 1
    spot.classList.toggle('scrollable',scrollable)
    el('hint').textContent = !pending ? '仅此一站' : !matchMedia('(pointer:coarse)').matches ?
      '滚轮或 ↑ ↓' : scrollable ? '在图上滑动' : '上滑换站'
  }
  function paint(site, art, direction = 0, initial = false) {
    if (!eligible(site)) { filter(); return }
    remove(site)
    remember(viewed,site.host,160)
    lastTopics = [site.topic,...lastTopics.slice(0,1)]
    stepCount++
    show(site,art)
    keepTab()
    updateAddress()
    explain()
    syncLike()
    updateGuide()
    prepare(false,initial)
    const spot = el('spot')
    if (!initial) spot.scrollTop = 0
    if (direction && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      spot.getAnimations().forEach(a=>a.cancel())
      spot.animate([{transform:'translateY('+(direction*28)+'px)',opacity:0.65},{transform:'none',opacity:1}],
        {duration:190,easing:'ease-out'})
    }
  }
  function syncLike() {
    const on = liked.has(featured.host)
    el('like').setAttribute('aria-pressed',on)
    el('like').textContent = on ? '♥ 已喜欢' : '♡ 喜欢'
  }
  function checkScope() {
    if (pendingRows && items===catalogue && items.every(s=>hidden.has(s.host))) flushCatalogue()
  }
  function enter(preferred, initial = false, fromList = false) {
    if (!active) returnPoint = fromList ? {
      page:Number(el('page').value)||1,scrollX,scrollY,
      url:location.pathname+location.search+location.hash
    } : null
    before = []
    after = []
    lastTopics = []
    stepCount = 0
    undo = null
    checkScope()
    weigh()
    build(true)
    if (!total) {
      leave()
      if (items.length) notify('这一组均已选过不感兴趣，可在偏好设置中恢复。')
      return
    }
    active = true
    document.body.classList.add('flow')
    const available = site=>site && items.includes(site) && fresh(site) && !hidden.has(site.host)
    const restoring = new URLSearchParams(location.hash.slice(1)).get('flow')==='1'
    const storedTrail = restoring ? read('sessionStorage').trail : null
    const trail = storedTrail?.scope===scopeKey() ? storedTrail : null
    const requested = preferred || (trail && byHost.get(trail.current))
    const first = available(requested) ? requested : pick()
    if (first?.host===trail?.current && Array.isArray(trail.before)) {
      const scope = new Set(items)
      before = trail.before.slice(-24).map(host=>byHost.get(host))
        .filter(site=>scope.has(site) && fresh(site) && !hidden.has(site.host))
    }
    paint(first,null,0,initial)
    const focusTitle = () => el('title').focus({preventScroll:true})
    if (!initial) focusTitle()
    else {
      // A fresh page starts at the top. Measure once before paint, after the
      // browser has a chance to batch DOM changes, and respect early input.
      requestAnimationFrame(()=>{
        if (!active || featured!==first) return
        layout()
        if (document.activeElement===document.body) focusTitle()
      })
    }
  }
  function leave(update = true) {
    if (!active) return
    active = false
    pending = null
    guideEl.hidden = true
    toggleHelp(false)
    document.body.classList.remove('flow')
    if (update) {
      if (listPending) filter(featured,page,false)
      updateAddress()
      el('enterFlow').focus({preventScroll:true})
      returnPoint=null
    } else if (returnPoint) {
      const point=returnPoint
      returnPoint=null
      requestAnimationFrame(()=>scrollTo(point.scrollX,point.scrollY))
    }
  }
  function step(delta) {
    if (!active || document.querySelector('dialog[open]')) return
    if (!fresh(featured)) { filter(); return }
    if (delta < 0 && before.length) {
      after.push(featured)
      paint(before.pop(),null,-1)
    } else if (delta > 0 && pending) {
      if (after.length) after.pop()
      before.push(featured)
      if (before.length>160) before.shift()
      paint(pending.site,pending.art,1)
    }
  }
  el('enterFlow').onclick = () => {
    checkScope()
    if (items.every(s=>hidden.has(s.host))) { settings(); return }
    try {
      history.pushState({...history.state,webshowFlowEntry:true,
        webshowReturn:{page:Number(el('page').value)||1,scrollX,scrollY,url:location.href}},'',location.href)
    } catch { /* file preview */ }
    enter(featured,false,true)
  }
  el('exitFlow').onclick = () => {
    if (returnPoint && history.state?.webshowFlowEntry) history.back()
    else leave()
  }
  el('backSite').onclick = () => step(-1)
  el('nextSite').onclick = () => step(1)
  el('like').onclick = () => {
    if (!liked.delete(featured.host)) liked.add(featured.host)
    persist()
    syncLike()
    prepare()
  }
  el('less').onclick = () => {
    if (total < 2 || !pending) return
    undo = {site:featured,liked:liked.delete(featured.host)}
    hidden.add(featured.host)
    persist()
    before = before.filter(s=>s!==featured)
    after = after.filter(s=>s!==featured)
    total--
    weigh()
    if (after.length) after.pop()
    else if (left) pending = {site:pick()}
    paint(pending.site,pending.art,1)
    notify(personal ? '已跳过这个站，减少同类推荐' : '已跳过这个站')
  }
  el('undoLess').onclick = () => {
    const {site,liked:restoreLike} = undo
    undo = null
    hidden.delete(site.host)
    if (restoreLike) liked.add(site.host)
    persist()
    total++
    weigh()
    after.push(featured)
    paint(site,null,-1)
    notify('已恢复推荐')
  }
  for (const name of siteLanguage.names) {
    if (language===name || (summary ? summary.counts.has(name) : catalogue.some(s=>s.languages.includes(name))))
      el('recommendLang').add(new Option('优先'+name,name))
  }
  function settingsHint() {
    const lang = el('lang').value
    el('recommendLang').disabled = !!lang || !personal
    el('languageHint').textContent = lang ? '本次只看'+lang+'。切回「全部语言」即可使用推荐语言。' :
      !personal ? '已关闭兴趣推荐，按主题轮换。' :
      language==='off' ? '只根据主题调整推荐比例。' :
      focus && !items.some(s=>s.languages.includes(focus.name) && !hidden.has(s.host) && fresh(s)) ?
        '当前范围没有'+focus.name+'站点，会继续推荐范围内的其他语言。' :
      language!=='auto' ? '从下一站起优先推荐'+language+'，也会穿插其他语言。' :
      '先参考浏览器语言，再根据喜欢、收藏和打开记录调整。'+(focus?'当前优先'+focus.name+'。':'')
  }
  function scopeOptions() {
    el('flowNetworkHint').textContent=siteNetwork.hint(el('net').value)
    const available = s=>fresh(s) && !hidden.has(s.host)
    siteNetwork.options(el('flowNet'),networkPool.filter(available),el('net').value)
    siteLanguage.options(el('flowLang'),languagePool.filter(available),el('lang').value,true)
  }
  function settings() {
    flushCatalogue()
    scopeOptions()
    el('personalize').checked = personal
    el('recommendLang').value = language
    el('stats').textContent = liked.size+' 个喜欢 · '+hidden.size+' 个不感兴趣'
    settingsHint()
    el('settings').showModal()
  }
  el('tune').onclick = settings
  el('flowNet').onchange = e => {
    el('net').value=e.target.value
    siteNetwork.remember(e.target.value)
    filter(featured)
    scopeOptions()
    settingsHint()
  }
  el('flowLang').onchange = e => {
    filter(featured,1,true,e.target.value)
    scopeOptions()
    settingsHint()
  }
  el('recommendLang').onchange = e => {
    language = e.target.value
    persist()
    prepare()
    if (active) explain()
    settingsHint()
  }
  el('personalize').onchange = e => {
    personal = e.target.checked
    persist()
    prepare()
    if (active) explain()
    settingsHint()
  }
  el('resetPrefs').onclick = () => {
    for (const set of [liked,hidden,viewed,opened]) set.clear()
    // Clear the trail before keepTab saves it for enter() to restore.
    before = []
    language = 'auto'
    persist()
    keepTab()
    el('settings').close()
    if (active) enter(featured)
    notify('已清除偏好与浏览记录，收藏仍保留')
  }
  document.addEventListener('keydown', e => {
    if (!active || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return
    if (e.key === '?' && !e.target.closest('input, textarea, select')) {
      e.preventDefault()
      toggleHelp()
      return
    }
    if (e.key==='Escape') {
      if (!shortcutsEl.hidden) { toggleHelp(false); return }
      leave()
    }
    if (['ArrowUp','ArrowDown'].includes(e.key)) {
      e.preventDefault()
      step(e.key==='ArrowDown'?1:-1)
    }
  })
  function syncBookmarks() {
    if (!active || !featured) return
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey))
      if (!Array.isArray(stored)) return
      if (pendingRows && stored.some(host=>!loaded.has(host))) flushCatalogue()
      saved = hosts(stored)
    } catch { return }
    const bookmark = el('bookmark')
    const savedHere = saved.has(featured.host)
    bookmark.textContent = savedHere ? '已收藏' : '收藏'
    bookmark.setAttribute('aria-pressed',savedHere)
    for (const button of el('grid').querySelectorAll('.star')) mark(button,byHost.get(button.dataset.host))
  }
  const spot = el('spot')
  window.addEventListener('pageshow',e=>{ if (e.persisted) syncBookmarks() })
  window.addEventListener('storage',e=>{ if (e.key===storageKey) syncBookmarks() })
  window.addEventListener('resize',layout)
  let touch, wheel = 0, lastWheel = 0, switched = false
  spot.addEventListener('touchstart',e=>{
    if (!active || e.touches.length!==1 || e.target.closest('button,a')) {
      touch = null
      return
    }
    const {identifier,clientX,clientY} = e.touches[0]
    const top = spot.scrollTop
    touch = {identifier,clientX,clientY,top,bottom:spot.scrollHeight-spot.clientHeight-top,
      art:!!e.target.closest('#art')}
  },{passive:true})
  spot.addEventListener('touchcancel',()=>{touch=null})
  spot.addEventListener('touchend',e=>{
    if (!touch || e.touches.length) return
    const start = touch
    touch = null
    const end = [...e.changedTouches].find(point=>point.identifier===start.identifier)
    if (!end) return
    const dx = end.clientX-start.clientX, dy = end.clientY-start.clientY
    if (Math.abs(dy)<44 || Math.abs(dy)<=1.3*Math.abs(dx)) return
    if (!start.art && (dy<0 ? start.bottom>2 : start.top>0)) return
    step(dy<0?1:-1)
  },{passive:true})
  document.addEventListener('wheel',e=>{
    if (!active || e.ctrlKey || document.querySelector('dialog[open]') || Math.abs(e.deltaY)<Math.abs(e.deltaX)) return
    if (spot.scrollHeight>spot.clientHeight+1 &&
        (e.deltaY<0 ? spot.scrollTop>0 : spot.scrollTop+spot.clientHeight<spot.scrollHeight-1)) return
    e.preventDefault()
    if (e.timeStamp-lastWheel>180 || Math.sign(wheel)!==Math.sign(e.deltaY)) {
      wheel=0
      switched=false
    }
    lastWheel=e.timeStamp
    wheel+=e.deltaY*(e.deltaMode===0?1:40)
    if (!switched && Math.abs(wheel)>=48) {
      switched=true
      step(Math.sign(wheel))
    }
  },{passive:false})
  return {
    get active(){return active}, enter, leave, prepare, extend,
    opened(s) { remember(opened,s.host,40); keepTab(); prepare() }
  }
}
