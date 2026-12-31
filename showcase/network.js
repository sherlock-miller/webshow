'use strict'

// Only the operator's dated checks are used. No visitor-side probes.
const siteNetwork = (() => {
  const labels = {cn:'大陆直连', mixed:'直连不稳', proxy:'代理可达', unknown:'待确认'}
  const hints = {
    cn:'首次直连成功',
    mixed:'大陆直连重试后成功。',
    proxy:'大陆直连两次失败，通过代理打开了入口页面。',
    unknown:'暂无足够证据判断直连情况。',
    local:'由 Webshow 本站提供。'
  }
  const key = 'webshow-direct-only-v1'
  const index = new Map()
  const groups = [
    ...(typeof networkPicks==='undefined' ? [] : networkPicks),
    ...(typeof networkLibrary==='undefined' ? [] : networkLibrary)
  ]
  const lifetime = 30*86400000
  for (const [date,code,urls] of groups) {
    const start = Date.parse(date+'T00:00:00+08:00')
    if (!Object.hasOwn(labels,code) || !Number.isFinite(start)) continue
    const entry = {code,start,date}
    for (const url of urls) index.set(url,entry)
  }
  const day = () => Math.floor((Date.now()+8*3600000)/86400000)
  function status(site, now=Date.now()) {
    if (site.external===false) return 'local'
    const entry = index.get(site.url)
    return entry && now>=entry.start && now<entry.start+lifetime ? entry.code : 'unknown'
  }
  function label(site) {
    const code = status(site)
    return code==='local' ? '站内打开' : labels[code]
  }
  function detail(site) {
    const code = status(site)
    const date = code==='unknown' || code==='local' ? '' : index.get(site.url).date+' · '
    return date+hints[code]
  }
  function badge(site) {
    const tag = document.createElement('span')
    tag.className = 'network-badge '+status(site)
    tag.textContent = label(site)
    tag.title = detail(site)
    return tag
  }
  function hint(code) {
    if (code==='cn') return '只看大陆线路首次直连成功的入口，各地访问情况可能不同。'
    return hints[code] || '没有代理？选「大陆直连」，浏览器会记住你的选择。有代理可保留「不限网络」。'
  }
  function matches(site, filter, now) {
    if (!filter) return true
    const code = status(site,now)
    return code===filter || (code==='local' && filter==='cn')
  }
  function restore(params, shared=false) {
    if (params.has('net')) {
      const code = params.get('net')
      return Object.hasOwn(labels,code) ? code : ''
    }
    if (!shared) {
      try { if (localStorage.getItem(key)==='1') return 'cn' } catch {}
    }
    return ''
  }
  function remember(code) {
    try {
      if (code==='cn') localStorage.setItem(key,'1')
      else localStorage.removeItem(key)
    } catch {}
  }
  function options(select, rows, selected='', counts=true) {
    const totals = {cn:0,mixed:0,proxy:0,unknown:0}
    const now = Date.now()
    for (const site of rows) {
      const code = status(site,now)
      totals[code==='local' ? 'cn' : code]++
    }
    const choices = [new Option('不限网络','')]
    for (const [code,name] of Object.entries(labels)) {
      if (code!=='cn' && !totals[code] && selected!==code) continue
      choices.push(new Option(name+(counts?' · '+totals[code].toLocaleString('en-US'):''),code))
    }
    select.replaceChildren(...choices)
    select.value = selected
    select.title = hints[selected] || '无代理可选「大陆直连」，有代理可选「不限网络」。'
  }
  return {day,badge,hint,status,label,labels,detail,matches,restore,remember,options}
})()
