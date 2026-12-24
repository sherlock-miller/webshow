// A local author page for the submission walkthrough. It is never loaded from a submitted URL.
export const samplingPage = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>采样观察室 · 林野</title>
  <style>
    * { box-sizing: border-box }
    body { margin: 0; color: #e5fff4; background: radial-gradient(ellipse at 40% 0%,#154743,transparent 75%), #092624; font: 15px system-ui,sans-serif }
    main { width: min(100%,1020px); margin: auto; min-height: 100svh; display: flex; flex-direction: column; justify-content: center; gap: clamp(15px,3.4vh,30px); padding: clamp(22px,5vmin,52px) }
    header,footer,.rates { display: flex; align-items: center; justify-content: space-between; gap: 10px }
    small,label { font-size: 12px; color: #99c5bb; letter-spacing: .07em }
    h1 { margin: 4px 0 0; font-size: clamp(24px,4vw,42px); letter-spacing: -.05em }
    .reading { text-align: right }
    output { display: block; color: #ffca78; font: bold clamp(24px,5vw,44px) ui-monospace,monospace }
    .graph { background: linear-gradient(#86e7c014 1px,transparent 1px),linear-gradient(90deg,#86e7c015 1px,transparent 1px), #031f20a6; background-size: 6.25% 25%; padding-inline: 4px; border: 1px solid #37605c; border-radius: 10px }
    svg { display: block; width: 100%; height: clamp(110px,33vh,310px); overflow: visible }
    path { stroke: #6df3c2; stroke-width: 2; fill: none; vector-effect: non-scaling-stroke }
    #alias { stroke: #ffca78; stroke-dasharray: 6 5 }
    circle { fill: #ffcb77; stroke: #153830; stroke-width: 1.4 }
    .rates { gap: 6px }
    button { font: 600 14px ui-monospace,monospace; padding: 11px 15px; color: #c8e9df; border: 1px solid #44746a; background: #153a35; border-radius: 7px; cursor: pointer }
    button[aria-pressed="true"] { background: #85f3c4; border-color: #85f3c4; color: #0b2d2b }
    button:focus-visible { outline: 2px solid white; outline-offset: 2px }
    p { font-size: 14px; margin: 0; color: #b5d6cd; line-height: 1.6 }
    .line,.dot { display: inline-block; vertical-align: middle; margin-right: 4px; background: #6df3c2; width: 16px; height: 2px }
    .dot { background: #ffca78; width: 7px; height: 7px; border-radius: 50%; margin-left: 12px }
    @media(max-width:510px) {
      footer { flex-direction: column; align-items: stretch; gap: 14px }
      button { flex: 1 }
    }
    @media(max-height:420px) {
      main { padding: clamp(12px,3.6vh,18px); gap: 10px }
      h1,output { font-size: 22px; margin: 0 }
      svg { height: clamp(85px,40vh,162px) }
      .eyebrow,p { display: none }
      footer { flex-direction: row; align-items: center; gap: 6px }
      button { font-size: 12px; padding: 9px 10px; white-space: nowrap }
      small,label { font-size: 11px; letter-spacing: 0 }
    }
    @media(max-width:390px) and (max-height:420px) {
      .dots { display: none }
      button { padding: 9px 6px }
    }
  </style>
</head>
<body>
  <main>
    <header>
      <div><small class="eyebrow">林野 · 信号与系统</small><h1>采样观察室</h1></div>
      <div class="reading"><label for="reading">观测频率</label><output id="reading">3 Hz</output></div>
    </header>
    <div class="graph">
      <svg role="img" aria-label="一秒内的正弦波、采样点及混叠波形" preserveAspectRatio="none">
        <path id="source"/><path id="alias"/><g id="points"></g>
      </svg>
    </div>
    <footer>
      <small><span class="line"></span>原信号 3 Hz<span class="dots"><span class="dot"></span>采样点</span></small>
      <div class="rates" role="group" aria-label="采样频率">
        <button aria-pressed="false">4 Hz</button><button aria-pressed="true">8 Hz</button><button aria-pressed="false">16 Hz</button>
      </div>
    </footer>
    <p id="explain"></p>
  </main>
  <script>
    const graph = document.querySelector('svg')
    const buttons = Array.from(document.querySelectorAll('button'))
    let rate = 8
    function draw() {
      const {width, height} = graph.getBoundingClientRect()
      const frequency = 3 - Math.round(3 / rate) * rate
      const x = t => 6 + t * (width - 12)
      const y = (t, f) => height * (.5 - .36 * Math.sin(2 * Math.PI * t * f))
      const curve = f => Array.from({length: 241}, (_, i) =>
        (i === 0 ? 'M' : 'L') + x(i/240) + ',' + y(i/240, f)).join(' ')
      document.getElementById('source').setAttribute('d', curve(3))
      document.getElementById('alias').setAttribute('d', frequency === 3 ? '' : curve(frequency))
      const points = document.getElementById('points')
      points.replaceChildren()
      for (let i = 0; i <= rate; i++) {
        const point = document.createElementNS(graph.namespaceURI, 'circle')
        point.setAttribute('cx', x(i/rate))
        point.setAttribute('cy', y(i/rate, 3))
        point.setAttribute('r', width < 450 ? 4 : 5.5)
        points.append(point)
      }
      document.getElementById('reading').value = Math.abs(frequency) + ' Hz'
      document.getElementById('explain').textContent = frequency === 3
        ? '采样频率高于原信号频率的两倍。试试 4 Hz，看看同一组采样点还能落在哪条曲线上。'
        : '发生了混叠。橙色虚线每秒只走一个周期，却通过了所有采样点。'
    }
    for (const button of buttons) button.onclick = () => {
      buttons.forEach(item => item.setAttribute('aria-pressed', String(item === button)))
      rate = parseInt(button.textContent, 10)
      draw()
    }
    window.addEventListener('resize', draw)
    draw()
    // Let the chart and the embedded frame paint before accepting input.
    buttons.forEach(button => { button.disabled = true })
    requestAnimationFrame(() => requestAnimationFrame(() => {
      buttons.forEach(button => { button.disabled = false })
    }))
  </script>
</body>
</html>`
