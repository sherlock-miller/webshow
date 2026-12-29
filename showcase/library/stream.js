'use strict'

// The directory owns filtering, bookmarks, comments and canonical share links.
// A round groups eligible sites by topic. Only the selected bucket changes per swipe.
function createStream() {
  const key = 'webshow-stream-v1'
  const read = kind => {
    try { return JSON.parse(window[kind].getItem(key)) || {} }
    catch { return {} }
  }
  const prefs = read('localStorage'), tab = read('sessionStorage')
  const hosts = (values, limit) => new Set(Array.isArray(values)
    ? values.filter(host => byHost.has(host)).slice(-limit) : [])
  const liked = hosts(prefs.liked, byHost.size), hidden = hosts(prefs.hidden, byHost.size)
  const viewed = hosts(tab.viewed, 160), opened = hosts(tab.opened, 40)
  let personal = prefs.personal !== false
  let active = false, pending, undo, before = [], after = [], lastTopics = []
  let buckets, weights, left, total
  const remember = (set, host, max) => {
    set.delete(host)
    set.add(host)
    if (set.size > max) set.delete(set.values().next().value)
  }
  function persist() {
    try { localStorage.setItem(key, JSON.stringify({liked:[...liked],hidden:[...hidden],personal})) }
    catch { notify('无法保存偏好，刷新前仍然有效。') }
  }
  function keepTab() {
    try { sessionStorage.setItem(key, JSON.stringify({viewed:[...viewed],opened:[...opened]})) }
    catch { /* Private browsing may allow only in-memory navigation. */ }
  }
  function weigh() {
    weights = new Map()
    for (const [set, factor] of [[saved,2],[liked,3],[opened,1],[hidden,-3]]) {
      for (const host of set) {
        const site = byHost.get(host)
        if (site && fresh(site)) weights.set(site.topic, (weights.get(site.topic) || 0) + factor)
      }
    }
  }
  function build(skipRecent) {
    buckets = new Map()
    total = left = 0
    for (const s of items) {
      if (hidden.has(s.host) || !fresh(s)) continue
      total++
      if (skipRecent && viewed.has(s.host)) continue
      if (!buckets.has(s.topic)) buckets.set(s.topic,{guided:[],plain:[]})
      const bucket = buckets.get(s.topic)
      bucket[s.note ? 'guided' : 'plain'].push(s)
      left++
    }
    if (skipRecent && !left && total) return build(false)
    for (const bucket of buckets.values()) {
      for (const group of Object.values(bucket)) {
        for (let i=group.length-1;i>0;i--) {
          const j=Math.floor(Math.random()*(i+1))
          ;[group[i],group[j]]=[group[j],group[i]]
        }
      }
    }
  }
  function remove(site) {
    const group = buckets.get(site.topic)?.[site.note ? 'guided' : 'plain']
    if (!group) return
    const i = group.lastIndexOf(site)
    if (i !== -1) {
      group[i] = group[group.length-1]
      group.pop()
      left--
    }
  }
  function pick() {
    let best = -1, choice
    for (const [name, bucket] of buckets) {
      if (!bucket.guided.length && !bucket.plain.length) continue
      const value = personal ? weights.get(name) || 0 : 0
      const diversity = lastTopics.includes(name) ? 0.22 : 1
      const weight = diversity * (bucket.guided.length ? 2 : 1) * 2 ** Math.max(-2, Math.min(2, value/2))
      // Weighted sampling across topics, so large categories cannot crowd out small ones.
      const score = Math.random() ** (1 / weight)
      if (score > best) {
        best = score
        choice = bucket.guided.at(-1) || bucket.plain.at(-1)
      }
    }
    return choice
  }
  function prepare(reweigh = true) {
    if (!active) return
    if (reweigh) weigh()
    if (!left && total > 1) {
      build(false)
      remove(featured)
    }
    const site = after.at(-1) || pick()
    // Only prepare first-party artwork. Never fetch a candidate URL or its favicon.
    pending = site && {site, art:localArt(site,true)}
    el('backSite').disabled = !before.length
    el('nextSite').disabled = !pending
    el('less').disabled = total < 2
    el('undoLess').hidden = !undo
    el('scope').textContent = (onlySaved ? '我的收藏' : circles.current?.name || topic || '连续逛') + ' · ' + format(total)
    layout()
  }
  function layout() {
    if (!active) return
    const spot = el('spot')
    const scrollable = spot.scrollHeight > spot.clientHeight + 1
    spot.classList.toggle('scrollable',scrollable)
    el('hint').textContent = !pending ? '仅此一站' : !matchMedia('(pointer:coarse)').matches ?
      '滚轮或 ↑ ↓' : scrollable ? '在图上滑动' : '上滑换站'
  }
  function paint(site, art, direction = 0) {
    if (!fresh(site)) { filter(); return }
    remove(site)
    remember(viewed,site.host,160)
    lastTopics = [site.topic,...lastTopics.slice(0,1)]
    keepTab()
    show(site,art)
    updateAddress()
    el('reason').textContent = personal && weights.get(site.topic)>0 ? '你感兴趣的主题' :
      site.note ? '有探索提示' : '探索新站'
    syncLike()
    prepare(false)
    const spot = el('spot')
    spot.scrollTop = 0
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
  function enter(preferred) {
    before = []
    after = []
    lastTopics = []
    undo = null
    weigh()
    build(true)
    if (!total) {
      leave()
      if (items.length) notify('这一组均已选过不感兴趣，可在偏好设置中恢复。')
      return
    }
    active = true
    document.body.classList.add('flow')
    const first = preferred && !hidden.has(preferred.host) ? preferred : pick()
    paint(first)
    el('title').focus({preventScroll:true})
  }
  function leave(update = true) {
    if (!active) return
    active = false
    pending = null
    document.body.classList.remove('flow')
    if (update) {
      updateAddress()
      el('enterFlow').focus({preventScroll:true})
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
    if (items.every(s=>hidden.has(s.host))) { settings(); return }
    try { history.pushState(null,'',location.href) } catch { /* file preview */ }
    enter(featured)
  }
  el('exitFlow').onclick = () => leave()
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
  function settings() {
    el('personalize').checked = personal
    el('stats').textContent = liked.size+' 个喜欢 · '+hidden.size+' 个不感兴趣'
    el('settings').showModal()
  }
  el('tune').onclick = settings
  el('personalize').onchange = e => {
    personal = e.target.checked
    persist()
    prepare()
    if (active) el('reason').textContent = personal ? '探索新站' : '按主题轮换'
  }
  el('resetPrefs').onclick = () => {
    for (const set of [liked,hidden,viewed,opened]) set.clear()
    persist()
    keepTab()
    el('settings').close()
    if (active) enter(featured)
    notify('已清除偏好与浏览记录，收藏仍保留')
  }
  document.addEventListener('keydown', e => {
    if (!active || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return
    if (e.key==='Escape') leave()
    if (['ArrowUp','ArrowDown'].includes(e.key)) {
      e.preventDefault()
      step(e.key==='ArrowDown'?1:-1)
    }
  })
  const spot = el('spot')
  window.addEventListener('resize',layout)
  let touch, wheel = 0, lastWheel = 0, switched = false
  spot.addEventListener('touchstart',e=>{
    touch = active && e.touches.length===1 && !e.target.closest('button,a') &&
      (!spot.classList.contains('scrollable') || e.target.closest('#art')) ? e.touches[0] : null
  },{passive:true})
  spot.addEventListener('touchcancel',()=>{touch=null})
  spot.addEventListener('touchend',e=>{
    if (!touch || e.touches.length) return
    const dx = e.changedTouches[0].clientX-touch.clientX, dy = e.changedTouches[0].clientY-touch.clientY
    touch = null
    if (Math.abs(dy)>48 && Math.abs(dy)>1.5*Math.abs(dx)) step(dy<0?1:-1)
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
    get active(){return active}, enter, leave, prepare,
    opened(s) { remember(opened,s.host,40); keepTab(); prepare() }
  }
}
