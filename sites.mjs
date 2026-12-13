const orbit = (broken) => `
  <div class="orbit-art">
    <div class="stars"></div><div class="ring r1"></div><div class="ring r2"></div>
    <div class="ring r3"></div><div class="ring r4"></div><div class="ring r5"></div>
    <div class="planet"></div><div class="satellite"><span></span></div>
    <span class="axis axis-x"></span><span class="axis axis-y"></span>
  </div>
  <section class="orbit-copy">
    <small>ORBIT STUDIO</small>
    <h1>轨道<br>实验室</h1>
    <p>观察运动中的行星</p>
  </section>
  <section class="orbit-control">
    <label for="speed">公转速度</label><output id="reading">1.0×</output>
    <input id="speed" type="range" min="0.2" max="2" step="0.1" value="1">
  </section>
  <script>
    const slider = document.querySelector('#speed')
    const reading = document.querySelector('#reading')
    ${broken ? '' : `slider.addEventListener('input', () => {
      reading.value = Number(slider.value).toFixed(1) + '×'
      document.querySelector('.satellite').style.animationDuration = (12 / Number(slider.value)) + 's'
    })`}
  </script>`

const notes = `
  <small>小窗笔记 · 课程资料</small><h1>信号与系统</h1>
  <div class="topics"><button>采样</button><button>卷积</button><button>傅里叶变换</button></div>
  <article><h2>从这里开始</h2><p>信号是描述变化的函数，系统对信号进行变换。选择一个章节继续阅读。</p></article>
  <script>
    const sections = {
      '采样': ['采样定理', '要从采样值恢复一个带限信号，采样频率需要高于最高频率的两倍。采样过慢可能发生混叠。'],
      '卷积': ['理解卷积', '把卷积看成滑动的加权和。改变输入后，权重决定系统对过去样本的响应。'],
      '傅里叶变换': ['进入频域', '把一个信号表示为不同频率分量的组合，可以更容易地观察周期结构。']
    }
    document.querySelectorAll('button').forEach((button) => button.onclick = () => {
      const [title, paragraph] = sections[button.textContent]
      document.querySelector('h2').textContent = title
      document.querySelector('article p').textContent = paragraph
    })
  </script>`

const palette = `
  <small>PALETTE WORKS</small><h1>色值工坊</h1>
  <div id="swatch"></div>
  <div class="color-entry"><label for="hex">HEX 色值</label><input id="hex" value="#A895F9" maxlength="7"><button>转换</button></div>
  <output id="color">rgb(168, 149, 249)</output>
  <script>
    document.querySelector('button').onclick = () => {
      const value = document.querySelector('#hex').value.trim()
      if (!/^#[0-9a-f]{6}$/i.test(value)) {
        document.querySelector('output').value = '请输入六位 HEX 色值'
        return
      }
      const channels = [1, 3, 5].map((index) => parseInt(value.slice(index, index + 2), 16))
      document.querySelector('#swatch').style.background = value
      document.querySelector('output').value = 'rgb(' + channels.join(', ') + ')'
    }
  </script>`

const lights = `
  <small>QUIET CANVAS</small><h1>深夜点灯</h1>
  <div class="windows">${Array.from({ length: 12 }, (_, index) =>
    `<button aria-label="第 ${index + 1} 扇窗" aria-pressed="false"></button>`).join('')}</div>
  <output>已点亮 0 扇窗</output>
  <script>
    const windows = [...document.querySelectorAll('button')]
    for (const button of windows) button.onclick = () => {
      button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') === 'false'))
      document.querySelector('output').value =
        '已点亮 ' + windows.filter((item) => item.getAttribute('aria-pressed') === 'true').length + ' 扇窗'
    }
  </script>`

const css = `
  * { box-sizing:border-box }
  html,body { margin:0; min-height:100%; font:15px system-ui,sans-serif }
  body { min-height:100vh; color:#edf1ff; background:#090f29 }
  main { position:relative; width:100%; min-height:100vh; overflow:hidden }
  small { font:600 11px/1.4 ui-monospace,monospace; letter-spacing:.19em }
  h1 { font-size:clamp(35px,8vw,64px); margin:.16em 0 .4em; line-height:1.05; letter-spacing:-.06em }
  p { line-height:1.7 }
  button,input { font:inherit }
  button { cursor:pointer }
  button:focus-visible,input:focus-visible { outline:2px solid #5b79ec; outline-offset:3px }
  .orbit { background:radial-gradient(ellipse at 65% 35%,#1d2d61 0%,#101936 49%,#090f23 100%) }
  .orbit-copy { position:absolute; z-index:1; margin:0; top:13%; left:7% }
  .orbit-copy small,.orbit-copy p { color:#b5c6fa }
  .orbit-copy p { font-size:clamp(11px,2.6vw,15px); margin:0 }
  .orbit-art { position:absolute; inset:0; overflow:hidden }
  .stars { position:absolute; inset:0; opacity:.72; background-image:radial-gradient(circle,#abc6fc 1px,transparent 1.6px),radial-gradient(circle,#c6d3fb 0.7px,transparent 1.4px),radial-gradient(circle,#718edf 1px,transparent 1.6px); background-size:91px 81px,69px 95px,137px 61px; background-position:14px 20px,51px 53px,25px 12px }
  .ring,.planet,.satellite { position:absolute; top:49%; left:65%; transform:translate(-50%,-50%) }
  .ring { border:1px solid #90acff45; border-radius:50%; width:var(--diameter); aspect-ratio:1; max-width:none }
  .r1 { --diameter:clamp(90px,20vw,128px) }.r2 { --diameter:clamp(134px,29vw,185px) }
  .r3 { --diameter:clamp(180px,39vw,251px); border-color:#aac4ff90 }
  .r4 { --diameter:clamp(239px,52vw,330px) }.r5 { --diameter:clamp(310px,68vw,430px); border-style:dashed }
  .planet { width:clamp(61px,14vw,94px); aspect-ratio:1; border-radius:50%; background:radial-gradient(circle at 32% 26%,#ecf7ff 1%,#97aaf5 33%,#6c6dda 59%,#252b6a 78%); box-shadow:0 0 45px #889dfc70,inset -8px -12px 24px #221a5bae; }
  .satellite { width:clamp(180px,39vw,251px); aspect-ratio:1; animation:orbits 12s linear infinite }
  .satellite span { display:block; width:14px; height:14px; border-radius:50%; position:absolute; top:50%; left:0; transform:translate(-50%,-50%); background:#c5ffaf; box-shadow:0 0 19px 4px #b2ff97a6 }
  @keyframes orbits { from { transform:translate(-50%,-50%) rotate(38deg) } to { transform:translate(-50%,-50%) rotate(398deg) } }
  .axis { position:absolute; opacity:.21; background:#7890dd }.axis-x { top:49%; left:0; right:0; height:1px }.axis-y { left:65%; top:0; bottom:0; width:1px }
  .orbit-control { position:absolute; display:grid; grid-template-columns:1fr auto; gap:7px; align-items:center; left:7%; right:7%; bottom:8%; max-width:240px; background:#0b132bc4; border:1px solid #9db4ff42; padding:10px 13px; border-radius:8px; color:#e4eaff; font-size:12px }
  .orbit-control input { grid-column:span 2; width:100%; margin:0; accent-color:#c5ffaf }
  .notes,.palette,.lights { min-height:100vh; padding:clamp(20px,7vw,65px) }
  .notes { background:#f5ead3; color:#332a27 }.notes article { border-top:1px solid #74615263; max-width:500px; margin-top:24px }
  .topics { display:flex; flex-wrap:wrap; gap:6px }.topics button,.color-entry button { border:1px solid currentColor; border-radius:6px; padding:6px 11px; background:transparent; color:inherit }
  .palette { background:#e8e4fa; color:#282043 }.palette output,.lights output { display:block; margin-top:10px; font-family:monospace }
  #swatch { width:min(100%,520px); height:clamp(58px,18vh,118px); border-radius:9px; background:#a895f9 }
  .color-entry { display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin-top:14px }.color-entry input { width:120px; max-width:100%; padding:5px; background:#fff; color:#241e36; border:1px solid #9284b4; border-radius:4px }
  .lights { background:linear-gradient(155deg,#252540,#100f19); color:#ffe3ae }
  .windows { display:grid; grid-template-columns:repeat(4,1fr); gap:8px; width:min(100%,290px) }.windows button { height:clamp(23px,9vh,53px); border:1px solid #807070; background:#373044; border-radius:2px }.windows button[aria-pressed=true] { background:#ffd17f; box-shadow:0 0 12px #ffd17f65 }
  @media (max-height: 300px) {
    .orbit-copy { top:10% }
    .orbit-copy h1 { font-size:clamp(30px,8vw,43px); margin-bottom:5px }
    .orbit-control { max-width:190px; bottom:8% }
  }
  @media (prefers-reduced-motion:reduce) { .satellite { animation:none } }
`

export function renderSite(site, state) {
  const pages = { orbit: () => orbit(state.broken), notes: () => notes, palette: () => palette, lights: () => lights }
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${site.name}</title><style>${css}</style></head>
    <body><main class="${site.id}">${pages[site.id]()}</main></body></html>`
}
