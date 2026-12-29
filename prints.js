// Original geometric cover illustrations. They never use a remote image or website markup.
function printFor(id, prefix) {
  const repeat = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('')
  const dot = (x, y, r, fill, attr = '') => '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" '+attr+'/>'
  const rect = (x, y, w, h, fill, r=0) => '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'"/>'
  const line = (d, stroke, w = 2, extra = '') => '<path d="'+d+'" fill="none" stroke="'+stroke+'" stroke-width="'+w+'" '+extra+'/>'
  const group = (transform, inside) => '<g transform="'+transform+'">'+inside+'</g>'
  const ink = '#191929', cream = '#fff0cf', pink = '#ff8174', gold = '#ffcd68', lime = '#bdf881', blue = '#494ac2'
  const stars = repeat(120, i => dot((i*137.04)%720, ((i+71)*53.57)%440, i%9 === 0 ? 1.6 : .75, cream, 'opacity="'+(.28+i%7*.085)+'"'))
  const flash = (x,y,k) => group('translate('+x+' '+y+') scale('+k+')','<path fill="#fff5d8" d="M0 -23Q1 -2 16 0Q1 2 0 23Q-1 2 -16 0Q-1 -2 0 -23"/>')
  const ring = (x,y,r,c,w=1)=>dot(x,y,r,'none','stroke="'+c+'" stroke-width="'+w+'"')
  const art = {
    'moou-light'() {
      const bottle = (shade, light, label) =>
        rect(-29,97,58,48,shade,9) + rect(-34,85,68,38,'#464663',7) +
        rect(-70,137,140,191,shade,32) + rect(-57,151,14,159,light,7) +
        dot(0,228,38,label) + ring(0,228,26,shade,3)
      return rect(0,0,360,440,'#bcd8f9') + rect(360,0,360,440,ink) +
        rect(0,277,360,163,cream) + rect(360,277,360,163,blue) +
        '<ellipse cx="222" cy="328" rx="115" ry="20" fill="#aab7d2"/>' +
        '<path fill="#13132c" d="M475 310h124L426 390h-59z"/>' +
        group('translate(172 0)',bottle(pink,'#ffc9a3',cream)) +
        group('translate(548 0) scale(-1 1)',bottle('#cc4250',cream,cream)) +
        flash(66,84,1.35) + flash(654,84,1.35)
    },
    moon() {
      const disc = prefix+'disc'
      const sun = '<defs><linearGradient id="'+disc+'" x2="0" y2="1"><stop stop-color="#fff39d"/><stop offset=".4" stop-color="#ffad56"/><stop offset="1" stop-color="#fa5158"/></linearGradient></defs>'
      return rect(0,0,720,440,'#1c204b')+stars+sun+
        group('translate(202 254) rotate(-23)',
          repeat(6,i=>'<ellipse rx="'+(172+i*86)+'" ry="'+(144+i*26)+'" fill="none" stroke="#999ff3" stroke-opacity="'+(.68-.065*i)+'" stroke-width="1.4"/>')+
          repeat(15,i=>ring(0,0,125+2.55*i,'#ffab6f',1.4-i*.08))+
          dot(0,0,123,'url(#'+disc+')')+
          repeat(25,i=>{const y=i*4.6,x=Math.sqrt(123**2-y**2);return line('M'+(-x)+' '+y+' H'+x,'#431944',i*.112+.35)})+
          dot(241,-60,14,cream)+dot(248,-59,11,'#fb786e')+
          group('translate(426 174) rotate(8)',dot(0,0,48,'#9fe1f9')+'<path fill="#4257bd" d="M-18 -44 A48 48 0 1 1 -18 44 Q29 0 -18 -44"/>'+
          '<ellipse rx="79" ry="15" fill="none" stroke="#ede4f8" stroke-dasharray="91 152 91" stroke-width="2"/>')+
          dot(494,118,6,cream))+
        flash(382,95,.86)+flash(537,262,.53)+flash(603,68,.5)+flash(90,81,.48)+flash(417,367,1)+
        line('M552 158 h27 l29 -36 h63','#e2e8ff',1)+dot(552,158,2.6,'white')+
        '<text x="613" y="113" fill="#fff" font-size="18" font-family="monospace" letter-spacing="3">1 PX</text>'
    },
    wave() {
      return rect(0,0,720,440,'#153f3f')+repeat(26,i=>line('M'+i*30+' 0v440','#28615b',1))+repeat(15,i=>line('M0 '+i*30+'h720','#28615b',1))+
        repeat(12,i=>line('M -2 200 '+repeat(246,j=>{
          const x=j*3,t=x*.019, y=212+86*Math.sin(t+i*.14)+27*Math.sin(3*t+i*.14)+15*Math.sin(5*t+i*.14)+8*Math.sin(7*t+i*.14)+(i-6)*12
          return 'L'+x+' '+y.toFixed(1)
        }),[lime,cream,'#78d2af'][i%3],i===6?6:1.7))
    },
    dots() {
      const cell = (x,y,s,i,d) => d>0&&i%5!==4?repeat(4,k=>cell(x+s/2*(k%2),y+s/2*(k>>1),s/2,i*3+k+1,d-1)):dot(x+s/2,y+s/2,s*.478,[ink,'#5251bc',pink,cream,'#ff965c'][i%5])
      return rect(0,0,720,440,'#d5bafa')+group('rotate(-10 360 220)',cell(0,-140,720,0,4))
    },
    gradient() {
      return rect(0,0,720,440,'#352469')+repeat(52,i=>group('translate('+(80+i*11)+' '+(210+Math.sin(i*.115)*60)+') rotate('+(18+i*1.9)+')',
        '<ellipse rx="98" ry="201" fill="hsl('+(256+i*3.55)+' 96% '+(61+i*.27)+'%)" stroke="#ffffff55" stroke-width="1.2"/>'))
    },
    knot() {
      const d='M37 410 C201 199 222 383 390 191 S607 85 544 144 S183 313 168 151 S380 228 439 271 S620 278 690 417'
      return rect(0,0,720,440,'#f38269')+repeat(3,i=>line(d,[ink,cream,blue][i],[48,41,5][i],i===2?'stroke-dasharray="10 10"':''))+
        repeat(3,i=>line('M232 260 Q318 239 421 190',[ink,cream,blue][i],[48,41,5][i],i===2?'stroke-dasharray="10 10"':''))
    },
    gears() {
      const wheel=(x,y,k,c,a)=>group('translate('+x+' '+y+') rotate('+a+') scale('+k+')',repeat(18,i=>group('rotate('+i*20+')',rect(-13,-157,26,48,c,3)))+dot(0,0,132,c)+ring(0,0,103,ink,3)+dot(0,0,43,ink)+dot(0,0,18,c)+repeat(6,i=>group('rotate('+i*60+')',dot(0,-74,11,ink))))
      return rect(0,0,720,440,'#222735')+wheel(220,257,1.27,gold,0)+wheel(481,100,.83,'#85b2ea',10)+wheel(568,370,1.15,pink,10)
    },
    pond() {
      return rect(0,0,720,440,'#155261')+repeat(14,i=>'<ellipse cx="420" cy="210" rx="'+(28+i*34)+'" ry="'+(16+i*21)+'" stroke="#2d9396" stroke-width="2" fill="none"/>')+
        repeat(5,i=>group(['translate(180 180) rotate(34)','translate(489 290) rotate(159)','translate(662 47) rotate(18)','translate(34 412) rotate(213)','translate(378 70) scale(.5)'][i],'<path fill="'+[lime,'#69c58a',gold,'#75bb9c','#d8eb80'][i]+'" d="M0 0L96 -29A100 100 0 1 0 96 29Z"/>'))+repeat(6,i=>dot(286+i*25,181+Math.sin(i*.65)*-60+i*12,6,cream))
    },
    sort() {
      return rect(0,0,720,440,'#362854')+repeat(7,i=>{const h=[91,164,70,286,130,233,190][i];return rect(65+i*85,361-h,72,h,i===3?pink:'#c0aafc',36)+dot(101+i*85,327,19,ink)})+
        line('M356 47 H608 l-16 -15 m16 15 l-16 15',cream,4)
    },
    curve() {
      return rect(0,0,720,440,'#ffc99f')+repeat(17,i=>line('M70 358 C'+(70+i*25)+' -85 '+(210+i*28)+' 550 650 72',i===8?'#cf3e29':ink,i===8?9:1.6))+
        line('M70 358 L270 48 M650 72 L424 388',ink,2,'stroke-dasharray="6 6"')+dot(270,48,12,ink)+dot(424,388,12,ink)+dot(70,358,15,blue)+dot(650,72,15,blue)
    },
    hex() {
      return rect(0,0,720,440,'#24274a')+repeat(45,i=>group('translate('+(i%9*89)+' '+(Math.floor(i/9)*103+16+i%2*51)+')','<path d="M0 -55L48 -27V27L0 55L-48 27V-27Z" stroke="#24274a" stroke-width="5" fill="'+[lime,'#6f92e2','#6380bd','#9edfc4','#69c5ae'][i%5]+'"/>'))+
        line('M91 66L180 119L269 170L358 223L447 274L536 325',ink,6,'stroke-dasharray="6 9"')+dot(91,66,14,ink)+dot(536,325,14,ink)
    },
    dish() {
      return rect(0,0,720,440,pink)+repeat(20,i=>rect(36*i,0,16,440,'#fc9181'))+
        repeat(3,i=>group('translate('+(100+i*260)+' '+(i===1?260:130)+')',dot(8,10,120,ink)+dot(0,0,120,cream)+ring(0,0,106,blue,6)+ring(0,0,82,blue,3)+dot(0,0,39,i===1?'#9bc670':gold)))
    },
    grid() {
      return rect(0,0,720,440,'#ece6c6')+group('rotate(-12 360 220)',repeat(20,i=>rect(37+i%5*139,-44+Math.floor(i/5)*138,130,129,[blue,pink,ink,gold,'#559dc1',ink][i%6],4)))
    },
  }
  return '<svg viewBox="0 0 720 440" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">'+art[id]()+'</svg>'
}
