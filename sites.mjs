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

const aspect = (broken) => `
  <div class="sheet">
    <header><small>方格纸工作室</small><h1>画幅换算器</h1></header>
    <div class="drawing" aria-hidden="true">
      <div id="canvas" data-width="1920" data-height="1080"></div>
    </div>
    <div class="entry">
      <label for="width">宽度（像素）</label>
      <input id="width" type="text" inputmode="numeric" pattern="[0-9]{1,5}" required value="1920">
    </div>
    <div class="ratios" role="group" aria-label="宽高比">
      <button aria-pressed="true">16:9</button>
      <button aria-pressed="false">4:3</button>
      <button aria-pressed="false">1:1</button>
      <button aria-pressed="false">9:16</button>
    </div>
    <output id="dimensions" for="width">1920 × 1080 px</output>
  </div>
  <script>
    const input = document.querySelector('#width')
    const canvas = document.querySelector('#canvas')
    const result = document.querySelector('#dimensions')
    const ratios = document.querySelectorAll('.ratios button')
    function update() {
      if (${Boolean(broken)}) return
      const [x, y] = document.querySelector('.ratios [aria-pressed=true]').textContent.split(':').map(Number)
      const width = Number(input.value)
      const valid = input.validity.valid && width > 0
      input.setAttribute('aria-invalid', String(!valid))
      const height = Math.max(1, Math.round(width * y / x))
      canvas.style.setProperty('--ratio', x / y)
      canvas.dataset.width = valid ? width : '—'
      canvas.dataset.height = valid ? height : '—'
      result.value = valid ? width + ' × ' + height + ' px' : '请输入 1 到 99999 的整数'
    }
    input.oninput = update
    for (const button of ratios) button.onclick = () => {
      for (const option of ratios) option.setAttribute('aria-pressed', String(option === button))
      update()
    }
  </script>`

const aspectCss = `
  .aspect { display:grid; place-items:center; padding:clamp(12px,5vmin,48px); color:#412619; background:#fff2de; --ink:#ba3c17 }
  .sheet { width:min(100%,960px); display:grid; align-items:center; gap:clamp(12px,4vh,24px) 5%;
    grid-template-columns:minmax(218px,2fr) minmax(0,3fr);
    grid-template-areas:"name art" "entry art" "ratios art" "result art" }
  .aspect header { grid-area:name }
  .aspect small { color:var(--ink) }
  .aspect h1 { margin:7px 0 0; font-size:clamp(26px,5vw,48px) }
  .entry { grid-area:entry; font-size:13px }
  .entry input,.ratios button { width:100%; min-width:0; border:1px solid #d6b997; background:#fffaf1; color:inherit; border-radius:6px }
  .entry input { display:block; margin-top:5px; padding:9px 12px; font:600 18px ui-monospace,monospace }
  .ratios { grid-area:ratios; display:flex; gap:5px }
  .ratios button { padding:11px 0; font:600 13px ui-monospace,monospace }
  .ratios button[aria-pressed=true] { background:var(--ink); border-color:var(--ink); color:white }
  #dimensions { grid-area:result; font:700 clamp(17px,2.8vw,27px) ui-monospace,monospace; color:var(--ink) }
  .entry:has([aria-invalid=true]) ~ output { font:14px system-ui,sans-serif }
  .drawing { grid-area:art; align-self:stretch; display:grid; place-items:center; container-type:size;
    border:1px solid #e0c3a0; border-radius:8px; padding:33px 16px 16px 36px;
    background:radial-gradient(#d6b896 1px,transparent 1.2px) 50% 50%/13px 13px #f9e7cb }
  #canvas { --ratio:calc(16 / 9); aspect-ratio:var(--ratio); width:min(100cqw,calc(100cqh * var(--ratio)));
    position:relative; border:2px solid #e25422; color:#923411; font:600 12px ui-monospace,monospace;
    background:linear-gradient(90deg,#dc5d2b80 1px,transparent 1px),
      linear-gradient(#dc5d2b80 1px,transparent 1px),repeating-linear-gradient(135deg,#fcb57466 0 2px,transparent 2px 6px) #ffdbb2;
    background-size:calc(100% / 3) calc(100% / 3),calc(100% / 3) calc(100% / 3),auto }
  #canvas::before,#canvas::after { position:absolute; text-align:center; white-space:nowrap }
  #canvas::before { content:attr(data-width); inset:-23px 0 auto }
  #canvas::after { content:attr(data-height); inset:0 auto 0 -23px; writing-mode:vertical-rl; rotate:180deg }
  @media (max-width:510px) and (min-height:440px) {
    .sheet { grid-template-columns:1fr; grid-template-areas:"name" "art" "entry" "ratios" "result"; gap:clamp(10px,3vh,22px) }
    .drawing { height:clamp(150px,37vh,340px) }
  }
  @media (max-width:510px) and (max-height:439px) {
    .sheet { grid-template-columns:repeat(2,minmax(0,1fr)); grid-template-areas:"name art" "entry art" "result art" "ratios ratios"; gap:10px }
    .aspect h1 { font-size:clamp(20px,6vw,26px); margin:0 }
    .aspect small { display:none }
    .drawing { padding:24px 8px 8px 24px }
    #canvas { font-size:10px }
    #canvas::before { top:-19px }
    #canvas::after { left:-19px }
    #dimensions { font-size:clamp(11px,3.8vw,17px) }
  }
  @media (max-height:265px) {
    .aspect { padding:10px }
    .sheet { row-gap:8px }
    .aspect small { display:none }
    .aspect h1 { margin:0; font-size:clamp(20px,6vw,26px) }
    .entry input,.ratios button { padding-block:7px }
  }
`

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

export const siteStyles = { shared: css, aspect: aspectCss }

export function siteContent(site, state) {
  const pages = { orbit: () => orbit(state.broken), notes: () => notes, palette: () => palette, lights: () => lights,
    aspect: () => aspect(state.broken) }
  return pages[site.id]()
}

// The standalone file embeds this shell and the shared stylesheet only once.
export function siteDocument(site, content, styles) {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${site.name}</title><style>${styles.shared}${styles[site.id] ?? ''}</style></head>
    <body><main class="${site.id}">${content}</main></body></html>`
}

export function renderSite(site, state) {
  return siteDocument(site, siteContent(site, state), siteStyles)
}
