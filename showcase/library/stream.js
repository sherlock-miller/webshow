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
  const historyLimit = 160
  const hosts = (values, limit) => new Set(Array.isArray(values)
    ? values.filter(host => byHost.has(host)).slice(-limit) : [])
  let liked = hosts(prefs.liked, byHost.size), hidden = hosts(prefs.hidden, byHost.size)
  const viewed = hosts(tab.viewed, historyLimit), opened = hosts(tab.opened, 40)
  let trail = tab.trail
  let personal = prefs.personal !== false
  let active = false, pending, undo, before = [], after = [], lastTopics = []
  let buckets, weights, left, total, recordView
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
    // The two stacks describe the order, including retracing a step. Neither
    // stack is part of a share link or of the preferences shared between tabs.
    const order = list => list.map(s=>s.host).filter(host=>viewed.has(host))
    trail = active && featured && viewed.has(featured.host) ?
      {at:featured.host,before:order(before),after:order(after)} : null
    try { sessionStorage.setItem(key, JSON.stringify({viewed:[...viewed],opened:[...opened],trail})) }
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
  function pick(skip) {
    let best = -1, choice
    // The last card of a completed round stays eligible for later draws.
    const candidate = group => group.at(-1)===skip ? group.at(-2) : group.at(-1)
    for (const [name, bucket] of buckets) {
      const guidedSite = candidate(bucket.guided)
      const site = guidedSite || candidate(bucket.plain)
      if (!site) continue
      const value = personal ? weights.get(name) || 0 : 0
      const diversity = lastTopics.includes(name) ? 0.22 : 1
      const weight = diversity * (guidedSite ? 2 : 1) * 2 ** Math.max(-2, Math.min(2, value/2))
      // Weighted sampling across topics, so large categories cannot crowd out small ones.
      const score = Math.random() ** (1 / weight)
      if (score > best) {
        best = score
        choice = site
      }
    }
    return choice
  }
  function prepare(reweigh = true) {
    if (!active) return
    if (reweigh) weigh()
    if (!left && total > 1) build(false)
    const site = after.at(-1) || pick(featured)
    // Only prepare first-party artwork. Never fetch a candidate URL or its favicon.
    pending = site && {site, art:localArt(site,true)}
    el('backSite').disabled = !before.length
    el('nextSite').disabled = !pending
    el('less').disabled = total < 2
    el('undoLess').hidden = !undo
    const label = onlySaved ? '我的收藏' : topic || (guided ? '有玩法提示' : el('lang').value) ||
      (el('clear').hidden ? '连续逛' : '筛选结果')
    el('scope').textContent = label + ' · ' + format(total)
    layout()
  }
  function layout() {
    if (!active) return
    const spot = el('spot')
    const scrollable = spot.scrollHeight > spot.clientHeight + 1
    spot.classList.toggle('scrollable',scrollable)
    el('hint').textContent = !pending ? '仅此一站' : !matchMedia('(pointer:coarse)').matches ?
      (innerWidth<540 ? '↑ 前 · ↓ 后' : '滚轮切换 · ↑ 上一个 · ↓ 下一个') : scrollable ? '在图上滑动' : '上滑换站'
  }
  function updateReason() {
    el('reason').textContent = !personal ? '按主题轮换' : weights.get(featured.topic)>0 ?
      '你感兴趣的主题' : featured.note ? '有玩法提示' : '探索新站'
  }
  function paint(site, art, direction = 0) {
    if (!fresh(site)) { filter(); return }
    remove(site)
    remember(viewed,site.host,historyLimit)
    lastTopics = [site.topic,...lastTopics.slice(0,1)]
    show(site,art)
    keepTab()
    updateAddress()
    updateReason()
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
    setAction(el('like'),'like',on ? '已喜欢' : '喜欢')
  }
  function clearTrail() {
    before = []
    after = []
    lastTopics = []
    undo = null
  }
  function enter(preferred, {resume=false}={}) {
    clearTrail()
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
    if (resume && trail?.at===first.host) {
      const eligible = new Set(items)
      const restore = list => Array.isArray(list) ? list.slice(-historyLimit)
        .filter(h=>viewed.has(h) && !hidden.has(h)).map(h=>byHost.get(h))
        .filter(s=>eligible.has(s) && fresh(s)) : []
      before = restore(trail.before)
      after = restore(trail.after)
      lastTopics = before.slice(-1).map(s=>s.topic)
    }
    paint(first)
    el('title').focus({preventScroll:true})
  }
  function leave(update = true) {
    if (!active) return
    active = false
    pending = null
    document.body.classList.remove('flow')
    revealTopic()
    highlight()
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
      if (before.length>historyLimit) before.shift()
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
    remove(featured)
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
  function revisit(site) {
    el('recents').close()
    if (!fresh(site)) { filter(); notify('这条收录已到期，等待复查。'); return }
    if (!items.includes(site) || hidden.has(site.host)) { notify('这条记录已不在当前范围内。'); return }
    if (!active) {
      show(site)
      updateAddress()
      focusSpot()
      return
    }
    if (site!==featured) {
      // Jump within the existing sequence so the next swipe retraces the route.
      const past = before.lastIndexOf(site), future = after.lastIndexOf(site)
      if (past>=0) {
        after.push(featured, ...before.splice(past+1).reverse())
        before.pop()
      } else if (future>=0) {
        before.push(featured, ...after.splice(future+1).reverse())
        after.pop()
      } else {
        before.push(featured)
        if (before.length>historyLimit) before.shift()
        after=[]
      }
      paint(site,null,past>=0?-1:1)
    }
    el('title').focus({preventScroll:true})
  }
  function restoreHidden(site) {
    hidden.delete(site.host)
    if (undo?.site===site) undo = null
    persist()
    if (active) {
      build(true)
      remove(featured)
      prepare()
    }
    records('已跳过')
    el('recordDescription').textContent='已恢复 '+site.host+' 的推荐。'
  }
  function refreshRecords() {
    if (el('recents').open) records(recordView)
  }
  const recordSearch=el('recordSearch')
  recordSearch.oninput=e=>{ if (!e.isComposing) refreshRecords() }
  recordSearch.oncompositionend=refreshRecords
  recordSearch.onkeydown=e=>{
    if (e.key!=='Escape' || e.isComposing || !recordSearch.value) return
    e.preventDefault()
    recordSearch.value=''
    refreshRecords()
  }
  function records(view='最近浏览') {
    recordView=view
    if (!el('recents').open) recordSearch.value=''
    const words=normalize(recordSearch.value).split(/\s+/).filter(Boolean)
    const scope = new Set(items)
    const list = set => [...set].reverse().map(host=>byHost.get(host))
      .filter(s=>scope.has(s) && fresh(s) && (set===hidden || !hidden.has(s.host)))
    const views = {最近浏览:list(viewed), 喜欢:list(liked), 已跳过:list(hidden)}
    el('recordFilter').hidden=!recordSearch.value && Object.values(views).every(sites=>sites.length<6)
    if (words.length) for (const [name,sites] of Object.entries(views)) {
      views[name]=sites.filter(site=>{
        const label=normalize(site.title+' '+site.host)
        return words.every(word=>label.includes(word))
      })
    }
    const data = views[view]
    const tabs = el('recordViews')
    const listBox=el('recordList')
    const refocus=tabs.contains(document.activeElement) || listBox.contains(document.activeElement)
    const actions = Object.entries(views).map(([name,sites])=>{
      const tab = button('',name+' '+format(sites.length),()=>records(name))
      tab.setAttribute('aria-pressed',name===view)
      return tab
    })
    tabs.replaceChildren(...actions)
    const note = {最近浏览:'只记录当前标签页连续逛过的网站。',喜欢:'喜欢的网站保存在这个浏览器里。',
      已跳过:'恢复后，这些网站可以再次出现在连续逛里。'}
    el('recordDescription').textContent = (el('clear').hidden?'':'仅显示当前筛选范围。')+
      (words.length ? view+'中找到 '+format(data.length)+' 个网站。' : note[view])
    listBox.replaceChildren()
    let shown=0
    function more() {
      const chunk = data.slice(shown,shown+24)
      for (const site of chunk) {
        const restore = view==='已跳过'
        const row=button('record','',()=>restore?restoreHidden(site):revisit(site))
        const icon=node('span','category')
        icon.innerHTML=localArt(site,false)
        const name=node('span','record-name')
        const title=node('strong','',site.title)
        title.dir='auto'
        name.append(title,node('span','',site.host))
        row.append(icon,name,node('span','record-action',restore?'恢复推荐':site===featured?'当前':'回看'))
        if (restore) row.setAttribute('aria-label','恢复推荐 '+site.title)
        listBox.append(row)
      }
      shown+=chunk.length
      if (shown<data.length) {
        const next=button('more-records','显示更多',()=>{
          next.remove()
          const start=shown
          more()
          listBox.children[start].focus()
        })
        listBox.append(next)
      }
    }
    if (data.length) more()
    else listBox.append(node('p','record-empty',words.length?'没有匹配的记录，试试其他关键词。':{最近浏览:'还没有记录，先去连续逛逛吧。',
      喜欢:'逛到合心意的网站时，点一下「喜欢」。', 已跳过:'没有跳过的网站。'}[view]))
    listBox.scrollTop=0
    if (!el('recents').open) el('recents').showModal()
    else if (refocus) tabs.querySelector('[aria-pressed=true]').focus()
  }
  el('records').disabled=false
  el('records').onclick=el('flowRecords').onclick=()=>records()
  el('recordPrefs').onclick=()=>{ el('recents').close(); settings() }
  function settings() {
    el('personalize').checked = personal
    el('stats').textContent = liked.size+' 个喜欢 · '+hidden.size+' 个不感兴趣'
    if (!el('settings').open) el('settings').showModal()
  }
  // Preferences follow the browser, while the two navigation stacks and
  // recent visits belong only to this tab.
  window.addEventListener('storage',event=>{
    if ((event.key!==key && event.key!==null) || event.storageArea!==localStorage) return
    const latest=read('localStorage')
    liked=hosts(latest.liked,byHost.size)
    personal=latest.personal!==false
    const skipped=hosts(latest.hidden,byHost.size)
    const changed=skipped.size!==hidden.size || [...skipped].some(host=>!hidden.has(host))
    hidden=skipped
    if (active) {
      if (changed) {
        before=before.filter(s=>!hidden.has(s.host))
        after=after.filter(s=>!hidden.has(s.host))
        if (undo && !hidden.has(undo.site.host)) undo=null
        build(true)
        remove(featured)
      }
      if (hidden.has(featured.host)) {
        if (total) {
          weigh()
          paint(after.pop() || pick())
        } else {
          leave()
          notify('这组网站都已跳过。可以在回看记录中恢复推荐。')
        }
      } else {
        if (changed) keepTab()
        syncLike()
        prepare()
        updateReason()
      }
    }
    if (el('settings').open) settings()
    refreshRecords()
  })
  el('tune').onclick = settings
  el('personalize').onchange = e => {
    personal = e.target.checked
    persist()
    prepare()
    if (active) updateReason()
  }
  function confirmClear(confirm) {
    el('resetPrefs').hidden=confirm
    el('resetConfirm').hidden=!confirm
    if (el('settings').open) el(confirm?'cancelReset':'resetPrefs').focus()
  }
  el('resetPrefs').onclick = () => confirmClear(true)
  el('cancelReset').onclick = () => confirmClear(false)
  el('settings').onclose = () => confirmClear(false)
  el('confirmReset').onclick = () => {
    for (const set of [liked,hidden,viewed,opened]) set.clear()
    persist()
    keepTab()
    el('settings').close()
    if (active) {
      // Rebuild without recording the current page as another visit.
      clearTrail()
      build(false)
      remove(featured)
      prepare()
      updateReason()
      syncLike()
    }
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
    get active(){return active}, enter, leave, prepare, refreshRecords,
    opened(s) { remember(opened,s.host,40); keepTab(); prepare() }
  }
}
