'use strict'

// Original cover prints. A host contributes only a number, never SVG text.
// The artwork extends beyond the viewBox to fill both wide and tall windows.
function coverFor(site, accent) {
  let seed=7
  for (const c of site.host) seed=(seed*31+c.charCodeAt(0))>>>0
  const repeat=(n,paint)=>Array.from({length:n},(_,i)=>paint(i)).join('')
  const ink='#171932', cream='#fff1cf', coral='#ff7865', lemon='#ffcf63', blue='#5453cb'
  const palettes=[
    ['#222354','#7771db',coral],['#143937','#4ba899',lemon],
    ['#30244e','#956ed6','#ff9b78'],['#182844','#457ec2','#ffb150'],
    ['#422043','#c56892','#ffbb68'],['#1c3045','#5697ab','#f67a78']
  ]
  const [paper,shade,bright]=palettes[(seed>>>8)%palettes.length]
  const angle=(seed%23)-11
  const group=(transform,body)=>'<g transform="'+transform+'">'+body+'</g>'
  const turn=(deg,body)=>group('rotate('+deg+')',body)
  const place=(x,y,body)=>group('translate('+x+' '+y+')',body)
  const rect=(x,y,w,h,c,r=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+c+'"/>'
  const dot=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'
  const ring=(x,y,r,c,w=2)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" stroke="'+c+'" stroke-width="'+w+'"/>'
  const path=(d,fill,stroke='none',width=2)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'"/>'
  const line=(d,c,w=2)=>path(d,'none',c,w)
  const oval=(rx,ry,c,w=2)=>'<ellipse rx="'+rx+'" ry="'+ry+'" stroke="'+c+'" stroke-width="'+w+'"/>'
  const spark=(x,y,n,c=cream)=>group('translate('+x+' '+y+') scale('+n+')',
    path('M0 -22Q1 -1 16 0Q1 1 0 22Q-1 1-16 0Q-1-1 0-22Z',c))
  const scatter=repeat(124,i=>dot((i*191+seed)%1129-564,(i*137+seed)%983-491,i%5===0?1.8:1,cream))
  const lattice=repeat(40,i=>line('M-800 '+(i*40-780)+'H800M'+(i*40-780)+' -800V800',shade,1))
  const field=[
    ()=>repeat(30,i=>ring(0,0,108+i*17,shade,1+i%4*.45)),
    ()=>turn(20+angle,lattice),
    ()=>turn(-22+angle,repeat(38,i=>line('M-800 '+(i*38-700)+'q100 -60 200 0t200 0 200 0 200 0 200 0 200 0 200 0 200 0',shade,3))),
    ()=>repeat(22,i=>turn(i*8+angle,oval(490,139+i*3,shade,1.4))),
    ()=>repeat(50,i=>turn(i*7.2+angle,path('M0 0L-35 -920H35Z',shade)))
  ]
  const backdrop=rect(-1200,-1200,2400,2400,paper)+
    '<g opacity=".47">'+field[(seed>>>3)%field.length]()+scatter+'</g>'

  function illusion() {
    const lens=repeat(13,i=>ring(0,0,85-i*5.3,[ink,bright,ink,lemon,cream][i%5],6))
    return repeat(6,i=>turn(i*60+angle,place(0,-156,dot(0,0,8,bright)+ring(0,0,15,accent))))+
      turn(-9,repeat(11,i=>turn(i*16-80,line('M0 -113V-137',cream,5)))+
        path('M-186 0Q0 -210 186 0Q0 210 -186 0Z',ink,ink,9)+
        path('M-173 0Q0 -185 173 0Q0 185 -173 0Z',accent)+
        lens+dot(0,0,35,ink)+spark(10,-12,1.05)+dot(-15,14,5,cream))
  }
  function gamepad() {
    const handle='M-131 -53Q-115 -100 -58 -74Q0 -56 58 -74Q115 -100 131 -53L161 65Q166 116 125 116Q99 116 61 62H-61Q-99 116 -125 116Q-166 116 -161 65Z'
    return turn(angle-13,place(0,13,path(handle,bright,ink,7))+path(handle,accent,ink,7)+
      rect(-110,-19,73,23,ink,6)+rect(-85,-44,23,73,ink,6)+
      dot(67,4,20,coral)+ring(67,4,20,ink,5)+dot(109,-25,20,lemon)+ring(109,-25,20,ink,5)+
      rect(-26,24,23,9,ink,5)+rect(6,24,23,9,ink,5))+
      path('M-2 -167L-38 -114H-9L-16 -79L27 -136H0L20 -167Z',lemon)
  }
  function swatches() {
    const colors=[cream,lemon,bright,'#ff6555','#cc62a9',blue,'#81a5ff','#72d8c0',accent]
    return place(0,94,turn(angle,repeat(9,i=>turn(-69+i*17,
      rect(-37,-248,74,284,ink,9)+rect(-34,-245,68,278,cream,6)+
      rect(-29,-240,58,121,colors[i],4)+rect(-29,-114,58,23,colors[(i+1)%9])+
      line('M-24 -76H24M-24 -65H5',ink,4))))+dot(0,0,14,ink)+dot(0,0,7,bright))
  }
  function globe() {
    return turn(angle-18,dot(0,0,127,blue)+
      repeat(4,i=>oval(30+i*28,126,accent,2))+
      repeat(7,i=>{
        const y=(i-3)*32,x=Math.sqrt(126**2-y*y)
        return line('M'+(-x)+' '+y+'H'+x,accent,2)
      })+ring(0,0,128,cream,5)+
      turn(-15,path('M-124 -22C-310 75 310 75 124 -22','none',cream,6)+
        path('M107 46L167 9L140 70L131 46Z',bright,ink,3)))+
      place(29,-40,path('M0 52C-90 -58 90 -58 0 52Z',coral,ink,5)+dot(0,-1,13,cream))
  }
  function atom() {
    return turn(angle,dot(0,0,58,bright)+dot(-12,-13,38,lemon)+
      repeat(3,i=>turn(60*i+15,oval(181,62,cream,3)+
        dot(i===1?-181:181,0,16,[accent,coral,lemon][i])+ring(i===1?-181:181,0,16,ink,3))))
  }
  function record() {
    return turn(angle-8,rect(-153,-133,306,266,ink,23)+rect(-153,-144,306,266,accent,23)+
      dot(-24,-9,112,ink)+repeat(10,i=>ring(-24,-9,55+i*5,shade,1.5))+
      dot(-24,-9,45,bright)+dot(-24,-9,11,cream)+dot(-24,-9,5,ink)+
      dot(111,-95,20,ink)+line('M111 -95V8L55 64',ink,14)+
      line('M111 -95V8L55 64',cream,6)+place(52,68,turn(45,rect(-11,-19,22,38,coral,5)))+
      dot(113,86,8,ink))
  }
  function tools() {
    const spanner='M-23 -57C-80 -80 -66 -142 -25 -157V-99L0 -80L25 -99V-157C66 -142 80 -80 23 -57V120A23 23 0 0 1-23 120Z'
    return turn(45+angle,path(spanner,accent,ink,6)+dot(0,116,10,ink))+
      turn(-45+angle,rect(-47,-151,94,296,lemon,8)+
        repeat(15,i=>line('M-46 '+(i*19-135)+'h'+(i%4?17:32),ink,4))+
        dot(20,115,8,ink))
  }
  function windowFrame(content) {
    return turn(angle,rect(-142,-90,302,216,bright,16)+
      rect(-157,-108,302,216,ink,16)+rect(-150,-101,288,202,accent,11)+
      line('M-150 -57H138',ink,5)+repeat(3,i=>dot(-126+i*22,-79,6,ink))+content)
  }
  function code() {
    return windowFrame(rect(-135,-39,258,124,ink,6)+
      line('M-64 -4L-96 24L-64 52M-18 64L6 -16M52 -4L84 24L52 52',accent,11))
  }
  function chip() {
    return turn(angle-12,repeat(4,i=>turn(i*90,repeat(7,j=>rect(-79+j*25,-150,11,60,cream,3))))+
      rect(-108,-108,216,216,ink,13)+rect(-98,-98,196,196,accent,9)+
      rect(-79,-79,158,158,ink,7)+repeat(4,i=>turn(90*i,rect(-56,-56,51,51,[bright,cream,blue,accent][i],3)))+
      dot(87,-87,5,ink))
  }
  function book() {
    const page=path('M0 -75Q-65 -124 -147 -102V84Q-64 64 0 116Z',cream,ink,4)+
      repeat(6,i=>line('M-117 '+(-65+i*20)+'q48 -6 92 17',i===0?coral:ink,i===0?9:4))
    return turn(angle,rect(-165,-86,330,206,accent,10)+page+group('scale(-1 1)',page)+
      path('M67 -101V19L87 3L106 19V-105Z',coral,ink,3)+spark(-62,-135,1.25,lemon))
  }
  function cup() {
    return dot(-22,0,150,bright)+repeat(3,i=>place(i*44-66,-105,line('M0 53C42 13 -35 9 4 -35',cream,7)))+
      ring(101,23,54,accent,21)+path('M-133 -32H101Q100 103 -18 103T-133 -32Z',accent,ink,5)+
      rect(-162,108,290,18,cream,9)+spark(-18,23,1.75,ink)
  }
  function journal() {
    return turn(angle-12,rect(-116,-124,239,276,accent,14)+rect(-125,-139,230,275,cream,12)+
      repeat(6,i=>rect(-145,-108+i*41,36,13,ink,6))+
      repeat(6,i=>rect(-85,-77+i*31,i%2?127:153,6,i===0?coral:blue,3)))+
      place(73,23,turn(31,rect(-20,-138,40,217,lemon,4)+rect(-19,-139,38,31,coral,5)+
        rect(-20,-109,40,12,ink)+path('M-20 77L0 125L20 77Z',cream)+path('M-7 108L0 126L7 108Z',ink)))
  }
  function profile() {
    return windowFrame(dot(-71,8,36,ink)+path('M-126 83C-120 19 -23 19 -17 83Z',ink)+
      repeat(3,i=>rect(5,-9+i*27,i===1?74:103,9,i===0?blue:ink,5)))
  }
  const designs={
    互动游戏:gamepad, 设计创作:swatches, 地图旅行:globe, 科学教育:atom, 实用工具:tools,
    音乐影像:record, 硬件工程:chip, 编程技术:code, 人文阅读:book, 生活随笔:cup, 独立博客:journal, 个人主页:profile
  }
  const motif=site.host==='optical.toys' ? illusion : designs[site.topic]
  return '<svg viewBox="-222 -214 444 428" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+
    backdrop+spark(-179,-139,1.15)+spark(154,159,.92,accent)+spark(241,-52,.86,lemon)+
    spark(-255,72,.9,accent)+spark(101,-214,.87)+motif()+'</svg>'
}
