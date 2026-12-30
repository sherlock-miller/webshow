'use strict'

// The first label is the entry page's main language. A translation is a
// second way to find the same site, never a second card in a round.
const siteLanguage = (() => {
  const codes = {
    zh:'中文', en:'英文', ja:'日文', de:'德文', ko:'韩文', fr:'法文',
    es:'西班牙文', pt:'葡萄牙文', ru:'俄文',
  }
  const names = Object.values(codes)
  const fromCode = value => {
    const code = typeof value==='string' && value.toLowerCase().split(/[-_]/)[0]
    return Object.hasOwn(codes,code) ? codes[code] : ''
  }
  const browser = fromCode(navigator.language)
  const filters = [...names,'多语言','其他','未标注']
  function read(raw) {
    const list = typeof raw === 'string' ? raw.split('、').filter(v=>names.includes(v)) : []
    return list.length ? [...new Set(list)] : [raw==='其他' ? '其他' : '未标注']
  }
  const of = row => row.languages || read(row.language)
  function matches(list, filter) {
    if (!filter) return true
    if (filter==='多语言') return list.length>1
    // Old #lang=其他 links used to cover all non-Chinese/non-English entries.
    if (filter==='其他') return !['中文','英文','未标注'].includes(list[0])
    return list.includes(filter)
  }
  function label(list, selected) {
    if (list.length===1) return list[0]
    if (list.includes(selected) && selected!==list[0]) return list[0]+'（可选'+selected+'）'
    return list.length===2 ? list.join('、') : list[0]+'等 '+list.length+' 种'
  }
  function options(select, rows, selected='', counts=false) {
    const totals = new Map()
    const add = name => totals.set(name,(totals.get(name)||0)+1)
    for (const row of rows) {
      const languages = of(row)
      for (const name of languages) add(name)
      if (languages.length>1) add('多语言')
    }
    if (selected==='其他') totals.set('其他',rows.filter(s=>matches(of(s),'其他')).length)
    const value = filters.includes(selected) ? selected : fromCode(selected)
    const choices = [new Option('全部语言','')]
    for (const name of filters) {
      const n = totals.get(name) || 0
      if (!n && value!==name) continue
      choices.push(new Option(name+(counts?' · '+n.toLocaleString('en-US'):''),name))
    }
    select.replaceChildren(...choices)
    select.value = value
  }

  // Use the browser only as a starting point. Split a signal across all
  // advertised languages, since we don't observe which translation was read.
  function profile(signals, mode='auto') {
    if (mode==='off') return null
    if (names.includes(mode)) return {name:mode, boost:0.75, reason:'优先推荐'}
    const weights = new Map()
    if (browser) weights.set(browser,1)
    for (const [list, weight] of signals) {
      for (const name of list) {
        if (names.includes(name)) weights.set(name,(weights.get(name)||0)+weight/list.length)
      }
    }
    const ranked = [...weights].sort((a,b)=>b[1]-a[1])
    if (!ranked.length) return null
    const [name,score] = ranked[0]
    const lead = score-Math.max(0,ranked[1]?.[1] || 0)
    if (lead<=0) return null
    const reason = name===browser && score===1 ? '浏览器语言' : '阅读偏好'
    return {name,boost:0.35+Math.min(0.25,lead*0.05),reason}
  }
  function draw(candidates, focus) {
    // Exploration keeps the whole eligible pool. Forcing a different language
    // here could actually demote a language that already dominates the pool.
    if (!focus || Math.random()>=focus.boost) return candidates
    const pool = candidates.filter(s=>of(s).includes(focus.name))
    return pool.length ? pool : candidates
  }
  return {names,filters,read,of,matches,label,options,profile,draw}
})()
