// A reusable landscape plate. Coordinates run from 1080 x 1350, with space
// above the horizon and below the near bank for live brand and action layers.
function directorLandscape(plan) {
  const night = plan.light === 'blue', dusk = plan.light === 'sunset';
  const urban = plan.architecture === 'urban', alpine = plan.architecture === 'alpine';
  const road = plan.path === 'road';
  let state = Number.isInteger(plan.seed) && plan.seed >= 1 && plan.seed <= 9999 ? plan.seed : 1;
  const rand = () => ((state = Math.imul(state, 1664525) + 1013904223 >>> 0) / 4294967296);
  const int = (a, b) => Math.floor(a + rand() * (b + 1 - a));
  const pick = items => items[int(0, items.length - 1)];
  // Keep all random draws independent of the lighting direction. A change
  // of hour can switch lamps on without resampling a single window or leaf.
  const swatch = (day, sunset, blue) => '#' + (night ? blue : dusk ? sunset : day);
  const accent = typeof plan.accent === 'string' && /^#[0-9a-f]{6}$/i.test(plan.accent)
    ? plan.accent : '#ff6541';
  const paper = swatch('fff9db','fff2bc','e3f9ff');
  const sky = swatch('087fc8','46377c','0b1048'), haze = swatch('56d7eb','fb7670','1846b2');
  const glow = swatch('ffefac','ffd063','36ddef'), sun = swatch('fffddf','fff4af','f5faff');
  const cloud = swatch('fff8df','ffb863','3587dc'), shade = swatch('a2e6ef','fb7661','213691');
  const far = swatch('68c2c6','da5960','3176c2'), mist = swatch('bbe2c0','ff9961','69ddee');
  const ridge = swatch('268fa6','a43d5e','214998'), slope = swatch('5cbab1','ee6555','247bbe');
  const shadow = swatch('10667e','663194','182069'), steel = swatch('167c9d','aa375b','144f9d');
  const glass = swatch('50bfd4','fc754d','2673d1'), ice = swatch('cffff2','ffcf75','62edff');
  const ink = swatch('082d4d','252049','080f3b'), deep = swatch('041f38','161635','050a27');
  const lagoon = swatch('008cb9','b44367','1751ad'), foam = swatch('b9f9ed','ffc884','98f8ff');
  const forest = swatch('005654','4b2452','092357'), hedge = swatch('088478','80405a','0d4175');
  const trees = swatch('38a876','be5a44','0e6386'), leaf = swatch('82c94f','ed8841','0984a0');
  const field = swatch('bedf55','ffb647','207b99'), straw = swatch('ffe67a','ffdc64','38c8bd');
  const red = swatch('f13f26','ed3927','c33155'), tile = swatch('ff7735','ff8527','fc6443');
  const timber = swatch('b44824','ab2433','492454'), wall = swatch('ffd56b','ffb13c','dc6b43');
  const lamp = swatch('ffd976','fff3a2','ffe678');
  const out = [];
  const emit = str => out.push(str);
  const group = (transform, opacity = 1) => emit('<g transform="' + transform + '" opacity="' + opacity + '">');
  const end = () => emit('</g>');
  const rect = (x,y,w,h,c,a=1) => emit(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" opacity="${a}"/>`);
  const dot = (x,y,r,c,a=1) => emit(`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity="${a}"/>`);
  const path = (d,c,a=1) => emit(`<path fill="${c}" opacity="${a}" d="${d}"/>`);
  const line = (d,c,w=1,a=1,dash='') =>
    emit(`<path fill="none" stroke="${c}" stroke-width="${w}" opacity="${a}" d="${d}"${dash?' stroke-dasharray="'+dash+'"':''}/>`);
  const grad = (id,stops) => {
    emit(`<linearGradient id="dl-${id}" x1="0" y1="0" x2="0" y2="1">`);
    for (const [offset, c] of stops) emit(`<stop offset="${offset}" stop-color="${c}"/>`);
    emit('</linearGradient>');
  };
  // A single closed ribbon owns both banks, mask and all clipped reflections.
  const ribbon = 'M253 788H964C913 819 846 818 760 824C664 829 526 821 490 845C443 874 810 861 806 927C798 997 417 1008 455 1067C488 1120 1010 1110 1055 1264L1120 1370H460C555 1227 112 1200 186 1071C247 964 725 956 698 916C671 875 347 904 419 844C441 827 543 822 579 820C441 820 300 813 253 788Z';
  emit('<defs>');
  grad('sky',[[0,sky],[.43,haze],[.83,glow],[1,mist]]);
  grad('river',[[0,foam],[.16,glass],[.45,lagoon],[.7,shadow],[1,ink]]);
  grad('land',[[0,trees],[.45,field],[1,forest]]);
  grad('facade',[[0,steel],[.4,ink],[1,shadow]]);
  grad('village',[[0,tile],[1,red]]);
  grad('foreground',[[0,forest],[1,deep]]);
  emit('<radialGradient id="dl-halo"><stop stop-color="'+sun+'"/><stop offset="1" stop-color="'+glow+'" stop-opacity="0"/></radialGradient>');
  emit('<pattern id="dl-speckle" width="84" height="74" patternUnits="userSpaceOnUse">');
  for (let i=0;i<2;i++) {
    let dust = '';
    for (let j=0;j<150;j++) dust+='M'+int(0,84)+' '+int(0,74)+'h'+int(1,2);
    line(dust,i?paper:deep,1,.15);
  }
  emit('</pattern><clipPath id="dl-course"><path d="'+ribbon+'"/></clipPath></defs>');
  group(plan.focal === 'left' ? 'translate(1080 0) scale(-1 1)' : 'translate(0 0)');
  rect(0,0,1080,845,'url(#dl-sky)');
  const sx = int(485,555), sy = int(614,654);
  dot(sx,sy,399,'url(#dl-halo)',.75);
  dot(sx,sy,175,sun,.17);
  dot(sx,sy,160,sun,.23);
  dot(sx,sy,148,sun);
  // Sparse pinpricks only in the margins of the logo clear space.
  group('translate(0 0)',night ? 1 : 0);
  for (let i=0;i<76;i++) {
    const x=int(0,1080), y=int(0,475);
    if (x>180 && x<900 && y>35 && y<423) continue;
    dot(x,y,i%5===0 ? 2 : 1,paper,.8);
    if (i%7===0) path(`M${x} ${y-9}l1 8 6 1-6 1-1 8-1-8-6-1 6-1Z`,paper);
  }
  end();
  // Cirrus and sculpted, backlit cumulus. Warm edges sit on cool bases.
  function cumulus(x,y,s) {
    group(`translate(${x} ${y}) scale(${s} ${Math.abs(s)})`);
    path('M-15 0V-197Q30-209 58-173C91-179 117-162 115-123C148-148 200-128 205-80C243-87 265-68 275-45Q322-48 339-21L490-17L383-9L584 0Z',night?ice:paper);
    path('M-15 0V-185Q32-202 53-155C87-166 114-137 96-101C135-134 196-116 194-64C227-82 257-54 267-31Q311-39 332-12L422-8L286-5L491 0Z',cloud);
    path('M-15-132Q34-139 43-105Q84-115 78-75C114-99 157-78 151-41Q201-48 217-25Q244-25 258-9H136L292-1H-15Z',shade);
    path('M-15-57Q26-82 71-39L128-34L56-22L113-18L-15-4Z',haze,.8);
    path('M32 18L240 7L324 11L93 19L393 25L204 30Z',cloud,.72);
    end();
  }
  cumulus(-35,int(294,346),.55);
  cumulus(1120,int(210,265),-.49);
  cumulus(-32,int(502,550),1.02);
  cumulus(1110,int(555,580),-.98);
  cumulus(-18,659,.72);
  for (let i=0;i<17;i++) {
    const x=int(-80,1010), y=int(554,693), w=int(55,280);
    path(`M${x} ${y}l${w} -3 -${Math.round(.75*w)} 7Z`,cloud,.54);
  }
  for (const [x,y,s] of [[209,421,1],[271,442,.68],[314,474,.43],[185,465,.54],[554,553,.47],[595,535,.8]]) {
    group(`translate(${x} ${y}) rotate(-15) scale(${s})`);
    path('M-32-8Q-9-9 0 2Q9-16 32-16Q9-9 0 11Q-15-6-32-8',ink,.89);
    end();
  }
  // Limestone escarpments, or snow lines above the alpine valley.
  path('M0 531L100 595L157 567L280 656L350 637L465 724L570 680L704 736L940 579L997 608L1080 559V834H0Z',far);
  path('M0 586L112 625L157 567L149 611L193 662L212 644L279 681L350 637L336 679L384 717L508 745L0 755Z',mist);
  path('M0 460L59 484L156 599L188 583L254 622L326 731L412 730L504 802H0Z',ridge);
  path('M0 460L59 484L156 599L115 586L61 528L97 587L57 564L0 570ZM188 583L254 622L326 731L294 709L219 632L215 649L177 614Z',slope);
  if (alpine) {
    path('M-20 662L150 464L242 594L265 560L430 746L156 687L-20 735Z',ridge);
    path('M33 601L150 464L242 594L265 560L361 669L272 594L295 641L207 579L218 609L153 535L124 558L141 508L67 612L80 570Z',paper);
    path('M150 464L242 594L265 560L372 680L282 622L252 656L179 541L193 574Z',mist);
  }
  path('M1080 465L1010 505L883 676L838 668L650 783H1080Z',ridge);
  path('M1080 465L1010 505L883 676L972 602L973 619L1016 548L1063 535L1030 554Z',slope);
  path('M0 660Q162 678 245 720L347 723L525 791L854 761L1080 603V839H0Z',mist,.51);
  path('M0 578L83 623L177 723L268 748L339 811H0ZM1080 556L997 625L829 803H1080Z',shadow);
  // Sun-struck cracks and striations on the shadow faces.
  path('M0 578L83 623L177 723L117 691L73 645L83 671L50 642L41 654ZM1080 556L997 625L874 751L1001 647L1008 664L1028 625L1021 658Z',ridge);
  path('M10 489L82 589L64 551ZM127 618L149 658L214 710L151 670L125 641L130 659L102 610ZM216 615L273 686L237 652L251 680L227 647Z',mist,.32);
  path('M998 596L1025 520L1008 549L961 612ZM1022 676L1043 618L1044 649L1080 600L1080 635Z',slope,.53);
  path('M0 700Q140 674 199 715L310 726H0ZM1080 661L921 700L1080 682Z',mist,.35);
  // Blocks of flats dissolve into the haze at the far end of the valley.
  for (let row=0;row<2;row++) {
    let x=int(183,220);
    while (x<1020) {
      const w=int(10,39), h=int(26,105) + Math.max(0,90-Math.round(Math.abs(720-x)/3)) - row*24;
      const y=801-h, face=row ? steel : far;
      rect(x,y,w,h,face);
      rect(x+4,y-6,w-6,7,face);
      rect(x,y,Math.round(w/4),h,row?glass:mist);
      line(`M${x+6} ${y+4}v${h-6}`,row ? ice : paper,w*.26,.44,'2 4');
      x+=w+int(0,6);
    }
  }
  // Glass, concrete and metal. Group tiny lit panes into one path per facade.
  function windows(x,y,w,h,step) {
    let lit='', dim='';
    for (let i=x;i<x+w-2;i+=step) for(let j=y;j<y+h-2;j+=step+2) {
      const d='M'+i+' '+j+'h'+(step-2);
      if (rand()<.32) lit+=d; else dim+=d;
    }
    if (lit) line(lit,night||dusk?lamp:paper,2,night ? .98 : .64);
    if (dim) line(dim,ice,2,.35);
  }
  function block(x,y,w) {
    const h=800-y, edge=Math.round(w*.33);
    rect(x,y,w,h,'url(#dl-facade)');
    rect(x+6,y-7,w-12,8,steel);
    rect(x,y,edge,h,glass);
    rect(x,y,2,h,paper);
    rect(x,y,w,2,ice);
    windows(x+edge+3,y+6,w-edge-2,h-5,6);
  }
  // A stepped shaft and tapered observation deck.
  group('translate(487 510)');
  path('M-14 281L-5 104H6L15 281Z',steel);
  path('M-14 281L-5 104H-1L-7 281Z',paper);
  rect(-2,0,4,90,ink);
  line('M0 0V56',red,4,1,'6 6');
  rect(-5,48,10,29,glass);
  path('M-24 79L-12 69H13L26 79L18 98L8 105L6 122H-6L-9 106L-20 98Z',ink);
  path('M-24 79L-12 69H3L-5 79L-3 118H-6L-9 106L-20 98Z',ice);
  rect(-25,78,52,5,steel);
  rect(-23,89,45,3,lamp);
  rect(-18,98,36,3,glass);
  dot(0,0,3,lamp);
  end();
  // Paired, fluted stainless-steel spires and their suspended walkway.
  function spire(x,y) {
    group(`translate(${x} ${y})`);
    rect(-1,0,3,80,ink);
    path('M0 17L9 76H-9Z',steel);
    path('M0 17V75H-8Z',ice);
    dot(0,0,3,night?lamp:red);
    const steps=[[61,6],[75,10],[92,16],[119,20],[151,24],[189,28],[235,32],[303,34]];
    for (let i=0;i<steps.length-1;i++) {
      const [top,w]=steps[i], h=steps[i+1][0]-top+1;
      rect(-w,top,w*2,h,'url(#dl-facade)');
      rect(-w,top,w,h,glass);
      rect(-w,top,Math.max(2,w*.34),h,ice);
      rect(w*.5,top,w*.25,h,steel);
      line(`M0 ${top}v${h}`,ice,2*w+4,.76,'2 4');
      rect(-w-2,top,2*w+4,2,paper);
      rect(-w*.38,top,2,h,paper,.86);
      rect(w*.27,top,2,h,ink,.9);
      line(`M${w*.7} ${top+2}v${h-2}`,lamp,4,night?1:.35,'2 10');
    }
    rect(-30,303,60,47,steel);
    end();
  }
  spire(669,456);
  spire(776,456);
  line('M687 676L720 633L759 676',steel,5);
  rect(690,620,67,14,ink);
  rect(690,620,67,3,paper);
  rect(690,627,67,4,lamp);
  // A faceted, knife-edge landmark.
  path('M824 784L834 574L873 529L884 756Z',ink);
  path('M824 784L834 574L873 529L851 714Z',glass);
  path('M834 574L873 529L850 645L841 586L828 732Z',ice);
  path('M873 529L884 756L861 642Z',steel);
  line('M875 503L873 529L834 574L828 655',paper,2);
  for (const p of [[394,706,37],[441,692,31],[511,653,53],[587,695,64],[735,710,44],[810,675,33],[866,655,59],[924,717,36]]) block(...p);
  for (let x=301;x<948;x+=int(27,46)) block(x,int(723,772),int(22,43));
  // Jagged canopy masses, cut in a single shape per tone.
  function copses(x0,x1,y,r,c) {
    let d='M'+x0+' '+y, x=x0;
    while(x<x1) {
      const w=int(4,r), h=int(5,r);
      d+=alpine ? 'l'+w+' -'+(h*3)+' '+w+' '+(h*3)
        : 'q'+w+' -'+(h*2)+' '+(w*2)+' 0';
      x+=2*w;
    }
    // A taper at both ends avoids the appearance of cut-off hedgerows.
    if (x0>0) d+='v'+r+'H'+(x0+r*2)+'Q'+(x0-r)+' '+(y+r)+' '+x0+' '+y;
    else d+='Q'+(x+r)+' '+(y+r)+' '+(x-r)+' '+(y+r)+'H'+x0;
    path(d+'Z',c);
  }
  copses(-12,1090,774,18,hedge);
  copses(-12,1090,787,19,forest);
  // Low elevated commuter line, with its own long, cast shadow.
  for (let i=254;i<950;i+=51) {
    rect(i,778,7,25,shadow);
    rect(i,778,2,22,ice);
  }
  rect(244,773,722,7,ink);
  rect(244,773,722,2,wall);
  path('M353 773L367 765H490L505 773Z',paper);
  line('M375 769h112',ink,3,1,'8 3');
  rect(370,772,119,2,red);
  rect(0,799,1080,555,'url(#dl-land)');
  // Curving contour bunds, paired with narrow wet strips of reflected sky.
  for (const [y,h,c] of [[812,12,leaf],[838,9,field],[862,13,straw],[890,22,leaf],[928,19,straw],[967,23,field],[1012,28,leaf],[1071,37,field],[1132,47,trees]]) {
    group(`translate(0 ${y})`);
    path(`M0 -${h}C230 0 202 ${h} 508 0S820 ${h} 1080 -${h}V180H0Z`,c);
    const arc=`M0 0C249 ${h} 287 ${h} 535 6S824 ${h} 1080 0`;
    line(arc,hedge,Math.round(h*.36));
    line(arc,straw,Math.round(h*.12));
    line(`M0 -${h*.3}Q258 ${h*.6} 459 1T1080 -${h*.4}`,foam,Math.round(h*.13),.8);
    end();
  }
  for (let i=0;i<98;i++) {
    const x=int(0,1080), y=int(833,1111);
    line(`M${x} ${y}h${int(12,78)}`,pick([forest,hedge,paper]),1,.35);
  }
  line(ribbon,trees,21);
  line(ribbon,straw,13);
  line(ribbon,forest,8);
  path(ribbon,road?shadow:'url(#dl-river)');
  emit('<g clip-path="url(#dl-course)">');
  if (road) {
    line(ribbon,ink,17);
    line(ribbon,wall,6);
    line('M703 804C606 821 425 818 451 854C470 877 729 878 749 917C781 985 313 993 319 1070C328 1166 888 1156 793 1358',paper,4,1,'22 15');
    path('M0 832L885 863V887L0 868ZM0 1001L1080 1110V1150L0 1025Z',ink,.44);
  } else {
    for (let x=402;x<870;x+=8) rect(x,800,int(3,8),int(8,39),pick([ink,steel,ice]),.48);
    for(let i=0;i<230;i++) {
      const y=int(805,1183), w=int(4,75);
      rect(int(160,878),y,w,int(1,3),pick([ice,foam,paper,ink]),.38);
    }
    for(let i=0;i<83;i++) {
      const y=int(803,1163), x=sx+int(-70,50);
      rect(x,y,int(12,68),int(1,6),i%2?sun:lamp,.81);
    }
    path('M421 842C473 871 647 856 750 893C609 863 470 894 421 842ZM799 936C781 990 391 1009 416 1075C344 1014 678 981 799 936Z',ice,.67);
    path('M255 1090Q271 1064 333 1040Q242 1057 255 1090ZM781 954Q713 1008 434 1033L457 1091L801 1030Z',shadow,.6);
    line('M153 1069C247 964 694 955 695 916C701 894 554 898 497 887',paper,4);
    line('M679 982Q292 1049 490 1100',foam,4);
  }
  end();
  function house(x,y,s,flip=false) {
    group(`translate(${x} ${y}) scale(${flip?-s:s} ${s})`);
    path('M-101 4L-75-19H78L135 3L19 10Z',forest,.68);
    if (urban) {
      rect(-72,-94,118,95,ink);
      rect(-80,-95,140,9,paper);
      rect(-72,-88,67,64,glass);
      rect(5,-82,38,38,steel);
      windows(9,-79,33,30,7);
      rect(-9,-103,44,8,tile);
      rect(-77,-45,151,44,wall);
      rect(-84,-48,163,6,red);
      rect(8,-41,60,41,shadow);
      rect(-70,-34,62,22,ink);
      line('M-66-23H-13',lamp,17,.85,'11 4');
      rect(-1,-40,6,40,paper);
      line('M-63-79H-10',ice,26,.95,'14 4');
    } else {
      line('M-68-22H80',ink,43,1,'7 23');
      rect(-76,-73,146,55,ink);
      rect(-76,-73,80,55,wall);
      rect(-76,-65,77,8,tile);
      rect(-65,-52,21,34,timber);
      for (let i=0;i<3;i++) {
        const u=-27+i*34;
        rect(u,-51,21,22,deep);
        rect(u+3,-49,15,17,night||dusk?lamp:ice);
        line(`M${u+10} -51v20m-10-13h20`,ink,3);
      }
      path('M-87-62L-37-112L11-62Z',timber);
      path('M-72-68L-37-103L-7-68Z',wall);
      line('M-45-79H-30M-41-84H-34',ink,3);
      path('M-39-109L39-109L93-62H4Z','url(#dl-village)');
      path('M-34-105H39L93-62H9Z','url(#dl-village)');
      path('M-34-105H39L93-62H9Z',accent,.23);
      for (let i=-20;i<39;i+=9) line(`M${i}-103l45 39`,tile,2);
      line('M-39-108H42L96-62',paper,3);
      line('M-91-61L-38-111L9-62H95',ink,7);
      line('M-91-65L-38-115L8-66H96',wall,3);
      if (!alpine) {
        path('M-56-129L-23-105L-16-95L-39-107ZM-15-128L-48-103L-58-89L-31-106Z',ink);
        path('M-85-42L-64-58H-9L17-42Z',red);
        rect(-86,-43,106,5,ink);
        line('M-78-39V-12M8-39V-11M-84-21H13',timber,5);
        line('M-74-25H3',paper,7,.9,'3 4');
        path('M-55-19H-33L-45 1H-71Z',timber);
        line('M-57-16L-69-1',wall,24,1,'2 3');
      }
      line('M-71-59H0M-71-55H0',timber,1,.4);
      line('M-70-65H0',paper,3,1,'4 3');
      line('M4-57H70',timber,2,.68,'4 2');
      line('M5-24H66',tile,1);
      rect(5,-20,72,5,red);
      path('M-86-16H80L68-10H-79Z',ink);
    }
    end();
  }
  function palm(x,y,s,flip=false) {
    group(`translate(${x} ${y}) scale(${flip?-s:s} ${s})`);
    if (alpine) {
      rect(-5,-110,10,110,timber);
      for(let k=0;k<4;k++) {
        const yy=-213+37*k, w=21+9*k;
        path(`M0 ${yy}l${-w} 89 22-7 -9 12 35 -14 ${w-6} 10Z`,forest);
        path(`M0 ${yy}l${-w} 89 20-13 -3 10 14-7Z`,trees);
      }
    } else {
      path('M-9 0Q31-102-8-199Q36-122 10 0Z',ink);
      line('M-6-1Q27-116-7-192',timber,4,1,'7 3');
      line('M-8-1Q26-116-7-192',wall,2,1,'6 4');
      group('translate(-5 -190)');
      for (const [angle,scale] of [[-38,1],[-5,.87],[34,.85],[78,.67],[143,.78],[178,1.1],[218,.89],[258,.64]]) {
        const sign=angle>100?-1:1;
        group(`rotate(${angle}) scale(${scale} ${scale*sign})`);
        path('M0 0Q54-55 100 10L82-1 85 8 69-3 71 2 57-5 57 1 43-5 39 3 30-1 24 3Z',angle===-38||angle===178?forest:ink);
        path('M0 0Q54-55 100 10Q51-35 0 0Z',leaf,.9);
        path('M13-1L41-15Q24-4 17 14L17 4L8 10ZM26 0L51-13L39-2L33 10L34 2L26 9ZM55-10L61 2L67 9L64-1L75 6L69-7Z',forest);
        line('M-1 1Q44-38 89-2',leaf,1,.87);
        end();
      }
      dot(0,-1,8,ink);
      end();
    }
    end();
  }
  path('M0 785Q241 766 649 786T1080 778V800H0Z',forest);
  line('M173 799H995',wall,3);
  line('M353 790H879',lamp,3,night || dusk ? .97 : .26,'4 19');
  // Distant footbridge visually joins the two villages.
  line('M365 836Q463 826 539 836',ink,6);
  line('M365 833Q463 822 539 833',red,3);
  line('M370 839H529',ink,14,.88,'4 39');
  copses(-12,348,834,25,trees);
  copses(-12,339,845,22,forest);
  copses(803,1080,854,29,forest);
  for (let i=0;i<5;i++) {
    const x=826+int(-8,8)+60*i, left=31+67*i;
    palm(x,854,[.34,.28,.36,.48,.32][i]);
    if(i!==2) house(x,872+i%3*4,[.30,.42,.21,.38,.35][i],i%2===1);
    if(i===3) palm(left-26,839,.31);
    house(left,844+i%3*5,[.29,.36,.40,.29,.37][i],i%3===1);
  }
  // A splash of motion in the bend. Keep the craft inside its bank.
  if (road) {
    group('translate(455 1020) rotate(-14) scale(.65)');
    rect(-46,-39,92,39,red);
    rect(-46,-41,92,6,paper);
    rect(-44,-32,88,17,ink);
    line('M-29-24H40',ice,14,.9,'12 4');
    dot(-28,0,8,ink); dot(28,0,8,ink);
    rect(-46,-11,8,6,lamp);
    end();
  } else {
    group('translate(400 1039) rotate(-9)');
    path('M-51 2Q-11 0 133-25Q39-3 2 4L130 0Q-12 18-51 2Z',foam);
    path('M-52-14L34-9L28 1L-29 3Z',ink);
    path('M-50-13H30L26-6H-38Z',red);
    line('M-49-14H33M-13-14V-29H20V-12',paper,3);
    path('M-21-28L-16-34H21L30-28Z',wall);
    dot(0,-22,4,ink);
    rect(-3,-20,9,8,tile);
    end();
  }
  copses(-10,230,966,30,forest);
  palm(120,928,.94);
  palm(47,934,.75,true);
  house(306,937,.62,true);
  house(196,965,.94);
  house(39,980,.7,true);
  copses(-12,220,985,21,hedge);
  copses(-8,162,1007,20,trees);
  path('M0 993Q86 1007 114 1025L242 1005L141 1042L0 1054Z',trees);
  copses(800,1080,996,39,hedge);
  palm(918,1023,1.13,true);
  palm(1040,1013,.88);
  house(1024,1027,.94,true);
  house(743,1048,.71,true);
  house(893,1085,1.29);
  copses(796,1080,1094,23,forest);
  copses(858,1080,1121,35,trees);
  // On the near plots, individual sunlit blades read against the shadow.
  for (const [x,y,n,s] of [[782,1087,21,1.2],[126,963,12,.9],[216,974,10,.75],[605,1051,17,.8],[53,1009,15,1.5],[219,942,15,.67],[809,893,13,.6],[110,876,9,.6]]) {
    group(`translate(${x} ${y}) scale(${s})`);
    let blades='', highlights='';
    for(let i=0;i<n;i++) {
      const p=i*8+int(-1,1), h=int(5,16), k=int(1,6);
      blades+=`M${p} 0l${-k} -${h} 8 ${h-4} 5 -9 -2 14Z`;
      highlights+=`M${p+1} 1l${-k} -${h} 5 ${h}Z`;
    }
    path(blades,hedge);
    path(highlights,straw);
    end();
  }
  // Lush silhouettes frame the clean field behind the action button.
  path('M0 1011C153 999 228 1175 471 1178C750 1198 903 1112 1080 1081V1350H0Z','url(#dl-foreground)');
  path('M0 1088C170 1010 197 1234 605 1228L1080 1172V1350H0Z',deep,.58);
  function frond(x,y,s,angle,c) {
    group(`translate(${x} ${y}) rotate(${angle}) scale(${s})`);
    path('M0 0Q-55-42-53-95L-35-83L-52-101Q-46-135-26-171Q4-140 9-109L-8-82L11-100Q18-85 12-63L-7-40L11-52Z',c);
    path('M0 0Q-35-97-26-171Q-22-91 0 0Z',deep,.68);
    line('M-26-135L-12-151M-22-122L-2-142M-19-106L-1-126M-19-85L6-111M-16-70L5-92M-11-54L6-76M-9-42L8-58M-26-120L-37-147M-22-110L-42-135M-21-100L-45-119M-14-59L-44-84M-10-40L-36-57',leaf,1.2,.25);
    end();
  }
  for (const side of [0,1]) {
    group(side?'translate(1080 85) scale(-1 1)':'translate(0 0)');
    for (let i=0;i<23;i++) {
      const x=int(-12,228);
      frond(x,1194+x*.51,int(66,133)/100,int(-42,69),pick([hedge,forest,alpine?forest:trees]));
    }
    if (!alpine) for(let i=0;i<7;i++) {
      const x=int(24,230), y=int(1030,1140)+Math.round(x*.52);
      group(`translate(${x} ${y}) rotate(${int(-20,45)}) scale(${int(58,116)/100})`);
      line('M0 0L-15 135',hedge,5);
      path('M-4 38L-25 7L-2 13L-14-16L3-9L7-32L12 4L27-4L14 17L21 13Z',red);
      path('M-3 36L-6 20L17 4L14 17L21 13Z',tile);
      path('M7-32L12 4L3 13Z',lamp);
      end();
    }
    for(let i=0;i<16;i++) {
      const x=int(0,298);
      frond(x,1295+x*.46,int(91,141)/100,int(-38,60),pick([ink,deep]));
    }
    end();
  }
  end();
  rect(0,0,1080,1350,'url(#dl-speckle)',.59);
  return out.join('');
}
