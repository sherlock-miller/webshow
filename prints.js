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
    growth() {
      const y=x=>385-12*Math.exp(x/180)
      return rect(0,0,720,440,'#143e3a')+
        repeat(16,i=>line('M'+i*48+' 0V440M0 '+i*48+'H720','#295650',1))+
        repeat(13,i=>rect(39+i*48,y(48*i),36,390-y(48*i),'#62b59c',4))+
        line('M0 373'+repeat(72,i=>'L'+i*10+' '+y(i*10)),lime,6)+
        repeat(5,i=>dot(72+i*132,y(72+i*132),10,gold))+
        '<text x="105" y="238" font-family="serif" font-style="italic" font-size="232" fill="'+cream+'">e</text>'
    },
    dom() {
      return rect(0,0,720,440,'#dac8fa')+
        line('M360 86V142M200 218V142H520V218M110 354V287H290V354M430 354V287H610V354M200 219V287M520 219V287',ink,7)+
        rect(286,42,148,72,ink,36)+dot(200,218,51,blue)+dot(520,218,51,pink)+
        repeat(4,i=>rect([60,240,380,560][i],327,100,65,[cream,lime,gold,ink][i],10))+
        line('M341 61L323 78L341 95M379 61L397 78L379 95M367 55L353 101',cream,5)
    },
    calculus() {
      return rect(0,0,720,440,blue)+stars+
        group('translate(335 218) rotate(-15)',repeat(18,i=>group('rotate('+i*20+') translate(0 '+(-i*2)+')',
          '<path d="M0 0L-28 -159A161 161 0 0 1 28 -159Z" fill="'+[pink,cream,gold][i%3]+'" stroke="'+ink+'" stroke-width="2"/>')))+
        flash(105,92,1.4)+flash(614,302,1.8)
    },
    shell() {
      return rect(0,0,720,440,lime)+rect(103,72,540,329,blue,21)+rect(84,52,540,329,ink,21)+
        repeat(3,i=>dot(118+26*i,82,8,[pink,gold,lime][i]))+line('M85 110H622','#45455c')+
        line('M160 165L233 222L160 281M265 283H372',cream,16)+rect(406,158,56,132,lime)
    },
    practice() {
      return rect(0,0,720,440,'#ffb495')+
        repeat(10,i=>group('translate('+(33+i*66)+' '+(316-i*27)+')',
          rect(0,0,61,445,ink,5)+rect(0,0,54,445,[blue,cream,gold][i%3],5)+
          rect(9,14,36,5,ink)+rect(9,23,36,3,ink)+dot(27,61,11,pink)))+
        group('translate(129 103) rotate(-10)',dot(0,0,72,ink)+ring(0,0,60,cream,3)+line('M0 -42V0L29 18',lime,7))
    },
    tensor() {
      return rect(0,0,720,440,'#252047')+
        repeat(4,i=>group('translate('+(74+i*92)+' '+(132-i*16)+') skewY(-8)',
          rect(0,0,308,260,[pink,gold,blue,lime][i],14)+
          repeat(30,k=>ring(31+k%6*49,31+Math.floor(k/6)*49,13,ink,5))))
    },
    python() {
      return rect(0,0,720,440,'#a8d7ff')+
        repeat(6,i=>rect(120+[0,0,55,110,55,0][i],60+i*54,[320,450,287,362,185,266][i],29,
          [blue,ink,pink,cream,blue,ink][i],14))+
        line('M514 47L486 131M560 47L532 131M477 72H580M465 106H569',ink,10)
    },
    uri() {
      const chain = color=>'<rect x="-149" y="-66" width="298" height="132" rx="66" fill="none" stroke="'+color+'" stroke-width="46"/>'
      return rect(0,0,720,440,'#ea746b')+group('translate(360 220) rotate(-28)',
        group('translate(-112 0)',chain(ink))+group('translate(112 0)',chain(cream))+
        line('M-92 -66H-29',ink,46))+flash(145,105,1.5)+flash(580,342,1)
    },
    time() {
      return rect(0,0,720,440,'#eee0bb')+
        repeat(7,i=>line('M0 '+(40+i*62)+'H720','#cbbf98',2))+
        repeat(6,i=>rect(74,49+59*i,253,47,[blue,ink,pink,blue,pink,ink][i],9))+
        line('M360 0V440',ink,3)+rect(394,49,253,342,blue,15)+rect(394,188,253,47,gold,9)+
        dot(517,210,16,ink)+line('M517 198V210L525 216',cream,3)
    },
    now() {
      return rect(0,0,720,440,'#294739')+stars+
        repeat(11,i=>ring(360,220,48+i*25,i%2?lime:'#70b085',1.6))+
        dot(360,220,62,lime)+dot(360,220,24,ink)+dot(473,107,14,gold)+
        '<path d="M495 260l104 60 -53 9 -23 50z" fill="'+cream+'" stroke="'+ink+'" stroke-width="5"/>'
    },
    easier() {
      return rect(0,0,720,440,'#c6bcff')+
        line('M-5 220C190 -280 355 580 77 331S348 -36 245 190S72 67 260 93S284 345 404 286S455 220 555 220H726',ink,12)+
        dot(520,220,16,blue)+dot(620,220,16,pink)
    },
    ebooks() {
      const leaf='<path d="M0 0Q-98 -85 -240 -42V204Q-131 165 0 246Z" fill="'+cream+'" stroke="'+ink+'" stroke-width="4"/>'
      const side=rect(-260,-19,261,277,pink,8)+leaf+
        repeat(7,i=>line('M-202 '+(3+i*24)+'q79 -18 163 22',blue,4))
      return rect(0,0,720,440,'#3646a7')+stars+group('translate(360 114)',side+group('scale(-1 1)',side)+
        '<path d="M84 -44v144l26 -19 26 13V-56Z" fill="'+gold+'"/>')
    },
    resources() {
      const strip = rect(-60,105,840,230,ink) +
        repeat(23,i=>rect(i*36-40,114,18,12,cream,3)+rect(i*36-40,313,18,12,cream,3)) +
        repeat(3,i=>group('translate('+(i*245+2)+' 135)',
          rect(0,0,226,168,[pink,blue,lime][i],6)+
          dot(58+i*54,52,29,[gold,cream,pink][i])+
          '<path d="M0 135L64 87L130 128L180 66L226 103V168H0Z" fill="'+[blue,pink,blue][i]+'"/>'+
          rect(0,145,226,23,ink)))
      return rect(0,0,720,440,gold)+group('rotate(-12 360 220)',strip)
    },
    renewal() {
      const slip = (n, amount, color) =>
        rect(10,12,234,300,ink,10) + rect(0,0,234,300,cream,10) +
        repeat(9,i=>dot(21+24*i,0,7,ink)) +
        rect(24,31,89,9,ink,4) + rect(24,51,155,5,ink,2) +
        line('M22 164H212',ink,3,'stroke-dasharray="6 6"') +
        rect(20,188,194,84,color,6) +
        '<g fill="'+ink+'" text-anchor="middle" font-family="monospace" font-weight="bold">'+
        '<text x="117" y="140" font-size="85">'+n+'</text><text x="117" y="248" font-size="56">'+amount+'</text></g>'
      return rect(0,0,720,440,blue) +
        repeat(14,i=>line('M'+(i*68-180)+' 440l260 -440','#605ed3',2)) +
        group('translate(74 75) rotate(-8 117 150)',slip(337,'+400',lime)) +
        group('translate(412 59) rotate(8 117 150)',slip(338,'−400',pink)) +
        dot(360,220,40,ink) + line('M339 220H380m-16 -16l16 16 -16 16',gold,7)
    },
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
    astar() {
      return rect(0,0,720,440,'#232a52')+
        repeat(10,i=>line('M'+(60+i*60)+' 20V420M20 '+(40+i*40)+'H700','#39407a',1))+
        repeat(8,i=>rect([40,240,440,40,180,280,460,600][i],[60,60,40,220,140,330,300,220][i],120,80,'#4b5397',6))+
        line('M100 360L220 360L220 260L400 260L400 140L580 140L580 80',gold,9,'stroke-linecap="round" stroke-linejoin="round"')+
        dot(100,360,18,pink)+dot(100,360,7,ink)+
        line('M562 62L598 98M598 62L562 98',cream,9,'stroke-linecap="round"')
    },
    polygons() {
      const shape = (x,y,kind) => kind
        ? '<path d="M'+x+' '+(y+20)+'L'+(x+22)+' '+(y-18)+'L'+(x+44)+' '+(y+20)+'Z" fill="'+gold+'" stroke="'+ink+'" stroke-width="3"/>'
        : rect(x,y-18,44,36,blue,6)
      const kinds = [0,0,0,1,1,1,1,1,0,0,0,0,1,1,1,1,0,0,0,1,1,1,1,0,0,0,1,1,1,1,0,0]
      return rect(0,0,720,440,cream)+
        repeat(32,i=>shape(74+(i%8)*74+(Math.floor(i/8)%2)*12,86+Math.floor(i/8)*90,kinds[i]))
    },
    sound() {
      const wave = repeat(55,i=>'L'+(90+i*10)+' '+(352+26*Math.sin(i*.42)+9*Math.sin(i*1.3)).toFixed(1))
      return rect(0,0,720,440,'#153f3f')+
        line('M110 50H610V290H110Z',cream,4)+
        repeat(42,i=>dot(140+(i*53)%440,78+(i*37)%190,4.5,[lime,cream,gold,pink][i%4],'opacity=".85"'))+
        line('M90 352'+wave,lime,5)
    },
    eigen() {
      return rect(0,0,720,440,cream)+
        repeat(8,i=>line('M120 '+(80+i*40)+'H600M'+(180+i*60)+' 40V400','#e6d3a3',2))+
        line('M120 40V400M120 360H600',ink,4)+
        line('M120 360L600 80',pink,3,'stroke-dasharray="10 9"')+
        line('M120 360L270 240',blue,9,'stroke-linecap="round"')+dot(270,240,11,blue)+
        line('M120 360L330 320',lime,9,'stroke-linecap="round"')+dot(330,320,11,lime)+
        line('M120 360L450 167',pink,9,'stroke-linecap="round"')+dot(450,167,14,pink)+
        dot(570,97,13,gold)
    },
    desmos() {
      const curve = repeat(41,i=>{const x=-6+i*.3;return (i?'L':'M')+(360+x*50)+' '+(400-x*x*9).toFixed(1)})
      return rect(0,0,720,440,'#f7f3e8')+
        repeat(13,i=>line('M'+(60+i*50)+' 20V420M20 '+(40+i*30)+'H700','#e2dcc8',2))+
        line('M60 400H680M360 20V420',ink,3)+
        line(curve,pink,7,'stroke-linecap="round"')+
        dot(360,400,10,ink)
    },
    ripple() {
      return rect(0,0,720,440,'#0e5a61')+
        repeat(5,i=>ring(280,70,26+i*30,cream,2)+ring(440,70,26+i*30,cream,2))+
        rect(40,146,230,16,ink)+rect(310,146,100,16,ink)+rect(450,146,230,16,ink)+
        repeat(5,i=>ring(300,236,26+i*32,'#9be8dc',2)+ring(420,236,26+i*32,'#9be8dc',2))+
        dot(280,70,9,gold)+dot(440,70,9,gold)
    },
    coupons() {
      const stub = (x, y, w, c, label, val) =>
        rect(x+8,y+10,w,128,ink,12) + rect(x,y,w,128,c,12) +
        dot(x,y+64,14,'#efe5c8') + dot(x+w,y+64,14,'#efe5c8') +
        '<g fill="'+ink+'" text-anchor="middle" font-family="monospace" font-weight="bold">'+
        '<text x="'+(x+w/2)+'" y="'+(y+48)+'" font-size="22">'+label+'</text>'+
        '<text x="'+(x+w/2)+'" y="'+(y+98)+'" font-size="46">'+val+'</text></g>'
      return rect(0,0,720,440,'#efe5c8')+
        repeat(12,i=>line('M0 '+(36*i+18)+'H720','#e2d4ad',1))+
        stub(88,68,292,pink,'SHOP','15') + stub(396,68,236,blue,'PLAT','10') +
        line('M88 222H632',ink,3,'stroke-dasharray="8 8"')+
        stub(88,248,170,lime,'SHOP','5') + stub(274,248,358,gold,'PLAT','20')
    },
    feeshift() {
      return rect(0,0,720,440,'#1f2948')+
        repeat(9,i=>line('M'+(80+i*70)+' 36V396M60 '+(44+i*44)+'H660','#313e69',1))+
        line('M60 220H660',pink,4,'stroke-dasharray="10 8"')+
        rect(544,184,104,28,pink,6)+
        '<text x="596" y="204" fill="'+ink+'" text-anchor="middle" font-family="monospace" font-weight="bold" font-size="18">$10.00</text>'+
        line('M110 342H260V246H430V136H610',gold,8,'stroke-linejoin="round"')+
        dot(185,342,16,lime)+dot(345,246,16,gold)+dot(520,136,18,pink)+
        '<g fill="'+cream+'" font-family="monospace" font-weight="bold" font-size="26">'+
        '<text x="142" y="384">$9.99</text><text x="298" y="290">$10.70</text><text x="470" y="106">$10.99</text></g>'
    },
    ride() {
      const reel = x => dot(x,186,44,ink)+ring(x,186,28,cream,4)+
        repeat(6,i=>group('translate('+x+' 186) rotate('+(i*60)+')',rect(-3,-22,6,12,cream,2)))+
        dot(x,186,10,gold)
      return rect(0,0,720,440,'#191d36')+stars+
        rect(146,72,444,244,ink,20)+rect(134,60,444,244,cream,20)+
        rect(158,84,396,52,pink,8)+rect(180,102,126,16,ink,4)+rect(482,96,52,28,gold,4)+
        rect(180,148,352,76,'#2d3154',12)+reel(266)+reel(446)+
        rect(240,264,232,40,ink,8)+
        line('M120 384C230 384 260 338 360 338C460 338 490 384 600 384',lime,5)+
        line('M120 384C230 384 260 416 360 416C460 416 490 384 600 384',gold,5,'stroke-dasharray="9 7"')+
        dot(120,384,11,cream)+dot(600,384,13,pink)
    },
  }
  const reading = () => {
    const seed = [...id].reduce((n, c) => n + c.charCodeAt(0), 0)
    const colors = [cream, pink, gold, lime, '#a5c7ff', '#cab4ff']
    return rect(0,0,720,440,ink) + stars + group('rotate(' + (seed%25-12) + ' 360 220)',
      repeat(8, i => rect(145+i*9,56+i*7,350,262,colors[(seed+i)%6],9)) +
      dot(283,178,42,ink) + repeat(4,i=>rect(246,250+i*21, i===3?164:265,8,ink,4)) +
      rect(466,105,38,93,blue,2))
  }
  return '<svg viewBox="0 0 720 440" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">'+(art[id] || reading)()+'</svg>'
}
