// Corrida da Corujinha em 3D de verdade (Three.js, o mesmo motor do
// avatar). Arte toda nossa: pista de praia de Cabo Frio, corujinha,
// gatinho, coelhinha e cachorrinho modelados em polígono baixo, no
// espírito dos jogos de kart da geração do Nintendo 64 — câmera baixa
// atrás do kart, pista larga em perspectiva, cenário com profundidade.
// A simulação e o servidor não mudam: este arquivo só desenha o estado
// que a página manda a cada quadro.
(function () {
  "use strict";
  var LAP = 900;
  var ROAD_HALF = 17; // pista bem larga: 34 m, cabem 10 karts no grid e ultrapassagem folgada
  var GROUND_Y = -1.7;
  var SEA_Y = -2.6;

  function frac(s) { return (((s % LAP) + LAP) % LAP) / LAP; }
  function bridgeF(s) {
    // 1 fora da ponte, 0,58 sobre a ponte (ainda larga), com transição suave.
    var f = frac(s);
    var d = Math.min(Math.abs(f - 0.425), 1 - Math.abs(f - 0.425));
    var half = 0.045, soft = 0.02;
    if (d < half - soft) return 0.58;
    if (d > half + soft) return 1;
    var k = (d - (half - soft)) / (2 * soft);
    return 0.58 + 0.42 * (k * k * (3 - 2 * k));
  }
  function onBridge(s) { var f = frac(s); return f > 0.38 && f < 0.47; }
  var SC_ZONES={praia:[[0.62,0.71,-1],[0.15,0.23,1]],cidade:[[0.78,0.87,1],[0.24,0.32,-1]],fazenda:[[0.52,0.61,1],[0.12,0.20,-1]],floresta:[[0.70,0.79,-1],[0.28,0.36,1]],neve:[[0.56,0.65,1],[0.18,0.26,-1]],deserto:[[0.82,0.91,-1],[0.30,0.38,1]],tesouro:[[0.48,0.57,-1],[0.20,0.28,1]],vulcao:[[0.58,0.67,1],[0.22,0.30,-1]],gelo:[[0.74,0.83,-1],[0.14,0.22,1]],dino:[[0.66,0.75,1],[0.26,0.34,-1]],espaco:[[0.54,0.63,-1],[0.16,0.24,1]]};
  function scZones(){return SC_ZONES[currentTrack]||SC_ZONES.praia;}
  function onShortcut(s) { var f = frac(s); return scZones().some(function(z){return f>z[0]&&f<z[1];}); }

  // Quatro pistas (20/12/2026), cada uma com tracado proprio: a praia
  // de sempre, cidade a noite com curvas fechadas entre quarteiroes,
  // fazenda com subida e descida fortes e floresta bem ondulada.
  // Ponte e atalho ficam nas mesmas fracoes da volta em todas, para a
  // jogabilidade (caixinhas, banana, estrela) nao mudar. Arte nossa.
  // Formatos redesenhados e aprovados por Felipe em 21/12/2026.
  var currentTrack = "praia";
  var TRACK_SHAPE = {
    praia:    { r: 156, a1: 28.5, f1: 2, p1: 0.6, a2: 12,  f2: 3, p2: 2.0, squash: 0.82, baseY: 3.1, y1: 2.1, yf1: 2, yp1: 1.1, y2: 1.05, yf2: 4, yp2: 0.3, curve: [2, 0.72, 5, 1.3, 0.34], tension: 0.5, pts: [[-150,62],[-108,92],[-38,88],[28,52],[88,8],[140,-28],[162,-78],[108,-102],[32,-92],[-38,-68],[-102,-82],[-152,-48],[-166,8]] },
    cidade:   { r: 147,  a1: 36, f1: 3, p1: 0.2, a2: 15, f2: 5, p2: 1.4, squash: 0.88, baseY: 2.6, y1: 1.1, yf1: 3, yp1: 0.4, y2: 0.55, yf2: 6, yp2: 1.9, curve: [3, 0.85, 6, 0.6, 0.30], tension: 0.5, pts: [[-148,78],[-148,-28],[-126,-66],[-78,-66],[-62,-28],[-62,14],[-34,32],[34,32],[56,8],[56,-52],[78,-82],[132,-82],[154,-52],[154,66],[124,94],[-112,94]] },
    fazenda:  { r: 159, a1: 24, f1: 2, p1: 2.4, a2: 18, f2: 4, p2: 0.5, squash: 0.80, baseY: 4.6, y1: 2.6, elev: [[0.71, 8, 0.045]], yf1: 2, yp1: 2.2, y2: 1.7,  yf2: 5, yp2: 0.8, curve: [2, 0.60, 4, 2.1, 0.45], tension: 0.5, pts: [[-152,78],[-88,82],[-30,34],[18,-30],[72,-72],[140,-72],[162,-22],[132,42],[72,74],[18,34],[-34,-18],[-92,-48],[-146,-28],[-160,28]] },
    floresta: { r: 150, a1: 31.5, f1: 3, p1: 1.5, a2: 13.5,  f2: 6, p2: 2.6, squash: 0.85, baseY: 3.4, y1: 2.4, yf1: 3, yp1: 0.9, y2: 1.15, yf2: 7, yp2: 1.6, curve: [3, 0.70, 7, 1.0, 0.30], tension: 0.5, pts: [[-155,70],[-110,100],[-45,82],[10,48],[58,66],[118,92],[158,48],[150,-18],[92,-52],[28,-34],[-28,-66],[-92,-48],[-148,-72],[-166,-8]] },
    neve:     { r: 153, a1: 27, f1: 2, p1: 1.2, a2: 16.5, f2: 4, p2: 0.8, squash: 0.84, baseY: 4.0, y1: 2.9, yf1: 2, yp1: 0.4, y2: 1.3,  yf2: 5, yp2: 1.4, curve: [2, 0.68, 5, 0.4, 0.36], tension: 0.5, pts: [[-155,58],[-108,94],[-50,64],[4,92],[58,58],[116,86],[156,36],[142,-36],[84,-68],[26,-42],[-34,-74],[-96,-52],[-152,-76],[-166,-6]] },
    deserto:  { r: 162, a1: 33, f1: 3, p1: 2.8, a2: 10.5,  f2: 4, p2: 1.9, squash: 0.79, baseY: 3.6, y1: 2.4, yf1: 3, yp1: 1.8, y2: 0.9,  yf2: 6, yp2: 0.2, curve: [3, 0.78, 6, 1.6, 0.32], tension: 0.5, pts: [[-152,54],[-104,92],[-36,74],[28,92],[94,64],[148,76],[164,14],[120,-50],[54,-76],[-6,-48],[-64,-80],[-124,-56],[-158,-4]] },
    tesouro:  { r: 148.5,  a1: 30, f1: 2, p1: 0.1, a2: 19.5, f2: 5, p2: 2.9, squash: 0.86, baseY: 3.2, y1: 1.9, yf1: 2, yp1: 2.6, y2: 1.25, yf2: 7, yp2: 0.9, curve: [2, 0.66, 7, 0.8, 0.34], tension: 0.5, pts: [[-148,44],[-118,-34],[-48,-80],[38,-94],[118,-60],[158,16],[100,82],[4,102],[-88,96],[-142,88]] },
    // Pistas novas (21/12/2026): ladeiras bem mais ingremes que as 7
    // primeiras (y1/y2 maiores = sobe e desce de verdade).
    vulcao:   { r: 150, a1: 26, f1: 2, p1: 1.7, a2: 14,   f2: 5, p2: 0.6, squash: 0.83, baseY: 7.6, y1: 3.4, elev: [[0.945, 9, 0.055]], yf1: 2, yp1: 0.9, y2: 2.0,  yf2: 5, yp2: 2.1, curve: [2, 0.74, 5, 0.9, 0.38], tension: 0.5, pts: [[-158,84],[-138,104],[-70,110],[30,108],[125,78],[162,12],[132,-62],[42,-100],[-70,-96],[-152,-48],[-158,18],[-96,48],[-20,54],[52,34],[82,-10],[48,-52],[-20,-56],[-60,-24],[-66,18],[-96,40],[-135,48],[-152,62]] },
    gelo:     { r: 152, a1: 32, f1: 3, p1: 2.2, a2: 13,   f2: 6, p2: 1.1, squash: 0.87, baseY: 5.6, y1: 4.0, yf1: 3, yp1: 1.6, y2: 1.6,  yf2: 6, yp2: 0.5, curve: [3, 0.82, 6, 1.2, 0.34], tension: 0.5, pts: [[-150,68],[-114,-32],[-34,-78],[66,-88],[152,-44],[142,42],[58,90],[-52,100],[-128,94]] },
    dino:     { r: 158, a1: 25, f1: 2, p1: 0.4, a2: 19,   f2: 4, p2: 2.4, squash: 0.80, baseY: 6.2, y1: 4.8, yf1: 2, yp1: 2.8, y2: 1.9,  yf2: 4, yp2: 1.3, curve: [2, 0.64, 4, 1.7, 0.46], tension: 0.5, pts: [[-152,76],[-104,100],[-42,72],[16,94],[74,62],[130,82],[158,24],[124,-46],[62,-70],[2,-42],[-56,-74],[-116,-54],[-158,-4]] },
    espaco:   { r: 146, a1: 34, f1: 3, p1: 1.0, a2: 15,   f2: 5, p2: 2.0, squash: 0.89, baseY: 9.0, y1: 3.9, yf1: 3, yp1: 0.2, y2: 2.1,  yf2: 7, yp2: 1.8, curve: [3, 0.78, 7, 0.5, 0.32], tension: 0.5, pts: [[-154,52],[-116,-20],[-54,-36],[-20,-76],[50,-86],[122,-48],[158,28],[98,82],[10,76],[-40,100],[-110,90]] },
  };
  function shape() { return TRACK_SHAPE[currentTrack] || TRACK_SHAPE.praia; }
  // Linha central da pista: volta fechada com curvas variadas e sobe e
  // desce suaves. s é o progresso em metros (0 a 900 por volta).
  // Tracado proprio de cada pista (formatos aprovados por Felipe em
  // 21/12/2026): pontos de controle fechados com curva suave, medidos
  // pelo comprimento real para o kart andar em ritmo constante e o
  // minimapa mostrar exatamente o mesmo desenho da pista.
  var splineCache = {};
  function splineSamples() {
    if (splineCache[currentTrack]) return splineCache[currentTrack];
    var sh = shape(), pts = sh.pts, n = pts.length;
    // Curva B-spline cubica fechada: arredonda toda quina (inclusive
    // os cantos dos quarteiroes da cidade) sem criar laco nem dobra
    // na fita da pista, mesmo com trechos de tamanhos diferentes.
    var raw = [];
    for (var i = 0; i < n; i++) {
      var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      for (var j = 0; j < 40; j++) {
        var u = j / 40, u2 = u * u, u3 = u2 * u;
        var w0 = (1 - u) * (1 - u) * (1 - u), w1 = 3 * u3 - 6 * u2 + 4;
        var w2 = -3 * u3 + 3 * u2 + 3 * u + 1, w3 = u3;
        var pt = [0, 0, 0];
        for (var k = 0; k < 3; k++) {
          pt[k] = (w0 * (p0[k] || 0) + w1 * (p1[k] || 0) + w2 * (p2[k] || 0) + w3 * (p3[k] || 0)) / 6;
        }
        raw.push(pt);
      }
    }
    var total0 = 0;
    for (var r = 0; r < raw.length; r++) {
      var RA = raw[r], RB = raw[(r + 1) % raw.length];
      total0 += Math.hypot(RB[0] - RA[0], RB[1] - RA[1]);
    }
    // Escala suave: nao encolhe pista longa (espiral) a ponto de os
    // trechos vizinhos se encostarem, nem estica pista curta.
    var scaleF = Math.max(0.92, Math.min(1.08, 880 / (total0 || 880)));
    raw.forEach(function (pt) { pt[0] *= scaleF; pt[1] *= scaleF; });
    var cum = [0];
    for (var q = 1; q <= raw.length; q++) {
      var A = raw[q - 1], B = raw[q % raw.length];
      cum.push(cum[q - 1] + Math.hypot(B[0] - A[0], B[1] - A[1]));
    }
    var out = { raw: raw, cum: cum, total: cum[raw.length] };
    splineCache[currentTrack] = out;
    return out;
  }
  function centerAt(s) {
    var sh = shape(), sp = splineSamples();
    var target = frac(s) * sp.total;
    var lo = 0, hi = sp.raw.length;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (sp.cum[mid + 1] < target) lo = mid + 1; else hi = mid; }
    var A = sp.raw[lo % sp.raw.length], B = sp.raw[(lo + 1) % sp.raw.length];
    var seg = sp.cum[lo + 1] - sp.cum[lo] || 1, u = (target - sp.cum[lo]) / seg;
    var t = frac(s) * Math.PI * 2;
    var y = sh.baseY + sh.y1 * Math.sin(sh.yf1 * t + sh.yp1) + sh.y2 * 0.6 * Math.sin(sh.yf2 * t + sh.yp2) +
      (A[2] || 0) + ((B[2] || 0) - (A[2] || 0)) * u;
    // Ponte de verdade nos cruzamentos (laco da fazenda, saida da
    // espiral do vulcao): um trecho sobe e passa POR CIMA do outro,
    // com rampa suave, nunca por baixo nem no mesmo nivel.
    if (sh.elev) sh.elev.forEach(function (e) {
      var dd = Math.abs(frac(s) - e[0]); dd = Math.min(dd, 1 - dd);
      y += e[1] * Math.exp(-(dd * dd) / (e[2] * e[2]));
    });
    if (onBridge(s)) y += 1.6 * Math.sin((frac(s) - 0.38) / 0.09 * Math.PI);
    return { x: A[0] + (B[0] - A[0]) * u, y: y, z: A[1] + (B[1] - A[1]) * u };
  }
  function frameAt(s) {
    var a = centerAt(s - 1.5), b = centerAt(s + 1.5), c = centerAt(s);
    var fx = b.x - a.x, fy = b.y - a.y, fz = b.z - a.z;
    var fl = Math.hypot(fx, fy, fz) || 1;
    fx /= fl; fy /= fl; fz /= fl;
    var rx = -fz, rz = fx;
    var rl = Math.hypot(rx, rz) || 1;
    rx /= rl; rz /= rl;
    // Inclinacao lateral conforme a curva real do tracado.
    var a2 = centerAt(s - 14), b2 = centerAt(s + 14);
    var h1 = Math.atan2(c.z - a2.z, c.x - a2.x), h2 = Math.atan2(b2.z - c.z, b2.x - c.x);
    var dh = h2 - h1;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    var bank = Math.max(-0.11, Math.min(0.11, dh * 0.38));
    return { c: c, f: { x: fx, y: fy, z: fz }, r: { x: rx, z: rz }, bank: bank };
  }
  // Posição no mundo de quem está no progresso s, deslocado lateral
  // (em unidades do jogo: -1 a 1 é a pista, além disso é areia).
  function posAt(s, lateral) {
    var fr = frameAt(s);
    var w = ROAD_HALF * bridgeF(s);
    var lat = lateral * w;
    var y = fr.c.y + lat * fr.bank;
    var over = Math.abs(lat) - w;
    // No caminho do atalho (fora da pista) o kart fica no nivel da
    // pista, dentro do tunel/ponte, sem descer para o chao.
    var bf = frac(s), inBranch = false;
    scZones().forEach(function (z) {
      if (bf > z[0] - 0.045 && bf < z[1] + 0.045 && lateral * z[2] > 0.55) inBranch = true;
    });
    if (inBranch) y = fr.c.y + 0.12;
    else if (over > 0) {
      // Desce a rampa de areia até o chão da praia.
      var k = Math.min(1, over / 10);
      y = y + (GROUND_Y + 0.05 - y) * (k * k * (3 - 2 * k));
    }
    return {
      x: fr.c.x + fr.r.x * lat, y: y, z: fr.c.z + fr.r.z * lat,
      f: fr.f, r: fr.r, bank: fr.bank,
    };
  }
  // Mesmo tracado do minimapa da corrida, para a tela de selecao
  // mostrar exatamente o desenho real de cada pista.
  function trackOutline(trackId) {
    if (!TRACK_SHAPE[trackId]) return null;
    var keep = currentTrack;
    currentTrack = trackId;
    var pts = [];
    for (var i = 0; i < 72; i++) { var c = centerAt(i / 72 * LAP); pts.push([c.x, c.z]); }
    currentTrack = keep;
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    pts.forEach(function (p) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); });
    var sc = Math.min(84 / Math.max(1, maxX - minX), 64 / Math.max(1, maxY - minY));
    var ox = 50 - (minX + maxX) / 2 * sc, oy = 40 - (minY + maxY) / 2 * sc;
    return pts.map(function (p, i) {
      return (i === 0 ? "M" : "L") + (ox + p[0] * sc).toFixed(1) + " " + (oy + p[1] * sc).toFixed(1);
    }).join(" ") + " Z";
  }
  function mapPoint(progress, lateral) {
    if (lateral) { var p = posAt(progress, lateral); return { x: p.x, z: p.z }; }
    var c = centerAt(progress);
    return { x: c.x, z: c.z };
  }
  // O cenario nao pode nascer em cima de outro trecho da pista
  // (trechos vizinhos do laco, da espiral e dos quarteiroes).
  function clearOfTrack(x, z, sNear, margin) {
    var sp = splineSamples(), raw = sp.raw, total = sp.total;
    var near = frac(sNear) * total;
    for (var i = 0; i < raw.length; i += 3) {
      var arc = Math.abs(sp.cum[i] - near); arc = Math.min(arc, total - arc);
      if (arc < 80) continue;
      var dx = raw[i][0] - x, dz = raw[i][1] - z;
      if (dx * dx + dz * dz < margin * margin) return false;
    }
    return true;
  }

  var THREE = null, loading = null;
  var texAniso = 8; // televisão usa 1: textura leve no TV Box fraco
  function loadThree() {
    if (THREE) return Promise.resolve(THREE);
    if (!loading) loading = import("/vendor/three.module.js").then(function (m) { THREE = m; return m; });
    return loading;
  }

  function canvasTex(w, h, draw) {
    var cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    draw(cv.getContext("2d"), w, h);
    var tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = texAniso;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  function speckle(ctx, w, h, colors, n, size) {
    for (var i = 0; i < n; i++) {
      ctx.fillStyle = colors[i % colors.length];
      ctx.globalAlpha = 0.25 + ((i * 37) % 10) / 18;
      ctx.fillRect((i * 73) % w, (i * 149) % h, size, size);
    }
    ctx.globalAlpha = 1;
  }
  // Detalhe fino procedural (21/12/2026, "jogo de verdade"): grão,
  // lâminas e folhas desenhados no canvas, sem arquivo externo.
  function grain(ctx,w,h,colors,n,size,alpha){
    for(var i=0;i<n;i++){ctx.fillStyle=colors[i%colors.length];
      ctx.globalAlpha=alpha*(0.35+((i*53)%10)/14);
      var x=(i*197+((i*i)%89))%w,y=(i*311+((i*7)%67))%h;
      ctx.fillRect(x,y,size*(0.6+((i*29)%10)/12),size*0.7);}
    ctx.globalAlpha=1;
  }
  function blades(ctx,w,h,colors,n,len){
    ctx.lineCap="round";
    for(var i=0;i<n;i++){ctx.strokeStyle=colors[i%colors.length];
      ctx.globalAlpha=0.35+((i*41)%10)/16;ctx.lineWidth=1.4;
      var x=(i*173)%w,y=(i*269)%h,lean=((i*37)%11)-5;
      ctx.beginPath();ctx.moveTo(x,y);
      ctx.quadraticCurveTo(x+lean*0.4,y-len*0.6,x+lean,y-len);ctx.stroke();}
    ctx.globalAlpha=1;
  }
  var _leafTex=null,_barkTex=null,_rockTex=null;
  function leafTex(){
    if(_leafTex)return _leafTex;
    _leafTex=canvasTex(512,512,function(ctx,w,h){
      ctx.fillStyle="#d9e8d2";ctx.fillRect(0,0,w,h);
      for(var i=0;i<3200;i++){
        var x=(i*197)%w,y=(i*281)%h,r=4+((i*31)%9);
        ctx.fillStyle=["#ffffff","#b9cdb2","#8fae8c","#e6f0dd","#76916f"][i%5];
        ctx.globalAlpha=0.5+((i*43)%10)/22;
        ctx.beginPath();ctx.ellipse(x,y,r,r*0.55,(i%12)*0.52,0,7);ctx.fill();
      }
      ctx.globalAlpha=1;blades(ctx,w,h,["#5d7d58","#a9c39c"],1800,13);
    });
    _leafTex.repeat.set(3,2);return _leafTex;
  }
  function barkTex(){
    if(_barkTex)return _barkTex;
    _barkTex=canvasTex(256,512,function(ctx,w,h){
      ctx.fillStyle="#8a6844";ctx.fillRect(0,0,w,h);
      for(var i=0;i<70;i++){ctx.strokeStyle=i%3?"rgba(70,45,25,.55)":"rgba(180,140,95,.5)";
        ctx.lineWidth=2+(i%4);var x=(i*37)%w;ctx.beginPath();ctx.moveTo(x,0);
        ctx.bezierCurveTo(x+((i%9)-4),h*0.33,x-((i%7)-3),h*0.66,x+((i%5)-2),h);ctx.stroke();}
      grain(ctx,w,h,["#5e4028","#a87f52"],700,2,0.5);
    });
    return _barkTex;
  }
  function rockTex(){
    if(_rockTex)return _rockTex;
    _rockTex=canvasTex(512,512,function(ctx,w,h){
      ctx.fillStyle="#9aa0a4";ctx.fillRect(0,0,w,h);
      for(var i=0;i<46;i++){ctx.fillStyle=i%2?"rgba(90,98,104,.35)":"rgba(196,202,205,.32)";
        ctx.beginPath();var x=(i*167)%w,y=(i*239)%h;
        ctx.moveTo(x,y);ctx.lineTo(x+28+(i%5)*9,y+8);ctx.lineTo(x+16,y+30+(i%4)*8);
        ctx.lineTo(x-14,y+18);ctx.closePath();ctx.fill();}
      grain(ctx,w,h,["#6e767c","#c3c9cc","#838b90"],9000,2.6,0.55);
    });
    _rockTex.repeat.set(4,3);return _rockTex;
  }
  var useStandard = true;
  function lam(color, opts) {
    var o = { color: color };
    if (opts) for (var k in opts) o[k] = opts[k];
    if (useStandard && THREE.MeshStandardMaterial) {
      if (o.roughness == null) o.roughness = 0.66;
      if (o.metalness == null) o.metalness = 0.06;
      return new THREE.MeshStandardMaterial(o);
    }
    delete o.roughness; delete o.metalness;
    return new THREE.MeshLambertMaterial(o);
  }

  // Fita ao longo da pista entre dois deslocamentos laterais (em metros
  // a partir do centro, seguindo a largura da ponte quando pedido).
  function ribbon(latA, latB, opts) {
    opts = opts || {};
    var step = opts.step || 2;
    var s0 = opts.s0 || 0, s1 = opts.s1 != null ? opts.s1 : LAP;
    var closed = s1 - s0 >= LAP - 0.01;
    var n = Math.max(2, Math.round((s1 - s0) / step));
    var pos = [], uv = [], idx = [];
    for (var i = 0; i <= n; i++) {
      var s = s0 + (s1 - s0) * i / n;
      var fr = frameAt(s);
      var wScale = opts.followBridge ? bridgeF(s) : 1;
      [latA, latB].forEach(function (lat, j) {
        var L = lat * wScale;
        var y = fr.c.y + L * fr.bank + (opts.yOff || 0);
        if (opts.dropToGround && Math.abs(L) > ROAD_HALF * wScale) {
          var over = Math.abs(L) - ROAD_HALF * wScale;
          var k = Math.min(1, over / 10);
          y = y + (GROUND_Y - y) * (k * k * (3 - 2 * k));
        }
        pos.push(fr.c.x + fr.r.x * L, y, fr.c.z + fr.r.z * L);
        uv.push(j, s / (opts.uvScale || 12));
      });
      if (i < n) {
        var a = i * 2, b = a + 1, c2 = a + 2, d = a + 3;
        idx.push(a, b, c2, b, d, c2);
      }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    var mesh = new THREE.Mesh(g, opts.material);
    mesh.matrixAutoUpdate = false;
    return mesh;
  }

  function seededRand(seed) {
    var v = seed;
    return function () { v = (v * 16807) % 2147483647; return (v - 1) / 2147483646; };
  }

  var TRACK_THEMES = {
    praia:    { fog: 0xbfe6ff, fogNear: 190, fogFar: 640, sky: ["#2f9df0", "#7cccf7", "#cdeffb", "#eaf9ff"],
      sun: ["rgba(255,246,190,1)", "rgba(255,224,110,.95)", "rgba(255,214,80,0)"], cloud: 0xffffff, cloudOp: 1,
      sea: "#1298d8", sea2: "#0d84c4", ground: 0xffffff, meadow: 0xffffff, pond: 0x19b5e6, pondEm: 0x0a4a66,
      shoulder: 0xffffff, bridge: 0xffffff, rail: 0x8a5a36, bg: 0x8fd8ff,
      hemiSky: 0xcfeaff, hemiGround: 0xf6d488, hemiInt: 1.05, sunInt: 1.9, sunColor: 0xfff2d8 },
    cidade:   { fog: 0x1b2340, fogNear: 150, fogFar: 560, sky: ["#0b1026", "#1d2a52", "#3a3f74", "#6a5a8c"],
      sun: ["rgba(255,252,230,1)", "rgba(230,235,255,.9)", "rgba(200,210,255,0)"], cloud: 0x8d99c4, cloudOp: 0.55,
      sea: "#232a45", sea2: "#1a2038", ground: 0x9aa3b8, meadow: 0x5a6a8a, pond: 0x2a4a8c, pondEm: 0x16264d,
      shoulder: 0x8d99b0, bridge: 0xb8c4d8, rail: 0x546e7a, bg: 0x141b36,
      hemiSky: 0x8fa3d8, hemiGround: 0x3a4060, hemiInt: 0.85, sunInt: 1.05, sunColor: 0xdfe8ff },
    fazenda:  { fog: 0xd8f2c8, fogNear: 190, fogFar: 640, sky: ["#3aa0e8", "#8fd4f7", "#dff5d8", "#f4fbe8"],
      sun: ["rgba(255,248,200,1)", "rgba(255,228,120,.95)", "rgba(255,214,80,0)"], cloud: 0xffffff, cloudOp: 1,
      sea: "#7ec850", sea2: "#69b83e", ground: 0xcfe8a8, meadow: 0xffffff, pond: 0x2aa8d8, pondEm: 0x0a4a66,
      shoulder: 0xd8b078, bridge: 0xffffff, rail: 0x8a5a36, bg: 0xa8e0f0,
      hemiSky: 0xd8f2ff, hemiGround: 0xb8d888, hemiInt: 1.05, sunInt: 1.9, sunColor: 0xfff2d8 },
    floresta: { fog: 0xbfe8d8, fogNear: 150, fogFar: 560, sky: ["#2a9d8f", "#7fd8c8", "#d8f7e0", "#f2fbe8"],
      sun: ["rgba(255,250,200,1)", "rgba(255,236,150,.9)", "rgba(255,230,120,0)"], cloud: 0xeafff2, cloudOp: 0.8,
      sea: "#2e8c5a", sea2: "#25734a", ground: 0xa8d8a0, meadow: 0xd8f7c8, pond: 0x2ac8d8, pondEm: 0x0a5a66,
      shoulder: 0xb8d888, bridge: 0xd8b898, rail: 0x6a4a2e, bg: 0x9fe0cc,
      hemiSky: 0xd8ffe8, hemiGround: 0x7ab86a, hemiInt: 1.0, sunInt: 1.7, sunColor: 0xfff8d8 },
    neve:     { fog: 0xd8ecfa, fogNear: 170, fogFar: 600, sky: ["#6fb7e8", "#a8d8f7", "#e2f2ff", "#ffffff"],
      sun: ["rgba(255,250,225,1)", "rgba(255,240,190,.95)", "rgba(255,240,190,0)"], cloud: 0xffffff, cloudOp: 0.95,
      sea: "#bfe2f2", sea2: "#a5d2ec", ground: 0xffffff, meadow: 0xeaf6ff, pond: 0x9ad8f2, pondEm: 0x3a7ba8,
      shoulder: 0xffffff, bridge: 0xd8ecfa, rail: 0x5a7a94, bg: 0xcfeaff,
      hemiSky: 0xeaf6ff, hemiGround: 0xd8ecfa, hemiInt: 1.1, sunInt: 1.7, sunColor: 0xfff6e0 },
    deserto:  { fog: 0xf7d9ae, fogNear: 180, fogFar: 620, sky: ["#7a5aa8", "#e88a5a", "#ffb36b", "#ffe3ae"],
      sun: ["rgba(255,214,140,1)", "rgba(255,170,90,.95)", "rgba(255,150,80,0)"], cloud: 0xffd9b8, cloudOp: 0.85,
      sea: "#e8b878", sea2: "#dba45e", ground: 0xf2cf9a, meadow: 0xecc088, pond: 0x2ac8d8, pondEm: 0x0a5a66,
      shoulder: 0xecc088, bridge: 0xe8c898, rail: 0x8a5a36, bg: 0xf7c98e,
      hemiSky: 0xffe3c2, hemiGround: 0xd8a468, hemiInt: 1.05, sunInt: 1.9, sunColor: 0xffdfae },
    tesouro:  { fog: 0xbfeef2, fogNear: 180, fogFar: 620, sky: ["#1f9dc8", "#5fcbe8", "#b8f0f2", "#eafffb"],
      sun: ["rgba(255,248,200,1)", "rgba(255,230,130,.95)", "rgba(255,220,100,0)"], cloud: 0xffffff, cloudOp: 1,
      sea: "#12b5c8", sea2: "#0d9db4", ground: 0xffffff, meadow: 0xc8f2d8, pond: 0x19c8e6, pondEm: 0x0a5a66,
      shoulder: 0xffffff, bridge: 0xffffff, rail: 0x7c4f2e, bg: 0x8fe8f2,
      hemiSky: 0xd8fbff, hemiGround: 0xf6d488, hemiInt: 1.08, sunInt: 1.95, sunColor: 0xfff2d8 },
    vulcao:   { fog: 0x4a2c33, fogNear: 150, fogFar: 580, sky: ["#2b1a33", "#6a2c3f", "#c85a3a", "#ffb36b"],
      sun: ["rgba(255,214,150,1)", "rgba(255,150,80,.95)", "rgba(255,120,60,0)"], cloud: 0x8a6a72, cloudOp: 0.8,
      sea: "#3a2430", sea2: "#2e1c26", ground: 0x9a7a72, meadow: 0x7a5c52, pond: 0xff6a2a, pondEm: 0x8c2e00,
      shoulder: 0x8a6a5e, bridge: 0xc8a898, rail: 0x4a3230, bg: 0x5a3440,
      hemiSky: 0xd8a898, hemiGround: 0x5a3a34, hemiInt: 0.95, sunInt: 1.6, sunColor: 0xffd9b0 },
    gelo:     { fog: 0xcfe9f7, fogNear: 160, fogFar: 590, sky: ["#4a8fd8", "#8fc8f2", "#d8f2ff", "#ffffff"],
      sun: ["rgba(255,250,230,1)", "rgba(240,248,255,.95)", "rgba(220,240,255,0)"], cloud: 0xffffff, cloudOp: 0.95,
      sea: "#a8d8f2", sea2: "#8fc8ec", ground: 0xffffff, meadow: 0xeaf8ff, pond: 0x7fd0f2, pondEm: 0x2a6a9c,
      shoulder: 0xffffff, bridge: 0xcfeafc, rail: 0x4a7a9c, bg: 0xbfe6fa,
      hemiSky: 0xeaf8ff, hemiGround: 0xcfe9f7, hemiInt: 1.12, sunInt: 1.75, sunColor: 0xfff6e0 },
    dino:     { fog: 0xcdecc0, fogNear: 170, fogFar: 610, sky: ["#2f9dc8", "#7fd0e8", "#d8f2c8", "#f6fbe0"],
      sun: ["rgba(255,248,200,1)", "rgba(255,228,120,.95)", "rgba(255,214,80,0)"], cloud: 0xffffff, cloudOp: 1,
      sea: "#5aa84e", sea2: "#4a9440", ground: 0xd8c898, meadow: 0xffffff, pond: 0x2aa8d8, pondEm: 0x0a4a66,
      shoulder: 0xc8a878, bridge: 0xffffff, rail: 0x6a4a2e, bg: 0xa8e0c8,
      hemiSky: 0xd8f2ff, hemiGround: 0xa8c888, hemiInt: 1.05, sunInt: 1.9, sunColor: 0xfff2d8 },
    espaco:   { fog: 0x141433, fogNear: 160, fogFar: 640, sky: ["#05051c", "#141445", "#2c2c72", "#4a4a9c"],
      sun: ["rgba(255,255,255,1)", "rgba(200,215,255,.9)", "rgba(160,180,255,0)"], cloud: 0x9aa8e8, cloudOp: 0.4,
      sea: "#0d0d2e", sea2: "#0a0a26", ground: 0x8a90c8, meadow: 0x6a72b8, pond: 0x3a4ae8, pondEm: 0x14145e,
      shoulder: 0x7a82c0, bridge: 0xb8c0f0, rail: 0x9aa8ff, bg: 0x101038,
      hemiSky: 0xaab8ff, hemiGround: 0x2c2c5e, hemiInt: 0.9, sunInt: 1.5, sunColor: 0xe8eeff },
  };

  // Passagens secretas (21/12/2026): duas por pista, uma de cada lado,
  // com arte própria do tema — túnel/caverna/beco de um lado, ponte/
  // atalho do outro. A faixa dourada marca a entrada; placa com seta
  // antes, rampinha leve e caixinhas no meio. Arte toda nossa.
  var SECRET_STYLE = {
    praia:    { wall: 0x9a8a7a, roof: 0x7a6a58, accent: 0xffc531, lane: 0xf6d488 },
    cidade:   { wall: 0x3a4468, roof: 0x232a45, accent: 0x6fd3ff, lane: 0x546e7a },
    fazenda:  { wall: 0xb5452e, roof: 0x7c2e1e, accent: 0xffd93b, lane: 0xd8b078 },
    floresta: { wall: 0x6a4a2e, roof: 0x2e7d4f, accent: 0x8ed97a, lane: 0xa8d8a0 },
    neve:     { wall: 0xbfe2f2, roof: 0xeaf6ff, accent: 0x6fd3ff, lane: 0xffffff },
    deserto:  { wall: 0xc47b4a, roof: 0xa85f36, accent: 0xffb36b, lane: 0xecc088 },
    tesouro:  { wall: 0x8a7a68, roof: 0x5a4a3a, accent: 0xffd93b, lane: 0xf6d488 },
    vulcao:   { wall: 0x5a3a3a, roof: 0x3a2426, accent: 0xff8a3d, lane: 0xd8a878 },
    gelo:     { wall: 0xa8d8f2, roof: 0xeaf8ff, accent: 0x6fd3ff, lane: 0xffffff },
    dino:     { wall: 0x8a7a5e, roof: 0x5e7a3a, accent: 0xffd93b, lane: 0xd8c898 },
    espaco:   { wall: 0x3a3a72, roof: 0x22224e, accent: 0x9ad8ff, lane: 0xb8c0f0 },
  };
  function buildSecrets(scene, track) {
    var st = SECRET_STYLE[track] || SECRET_STYLE.praia;
    var wallMat = lam(st.wall), roofMat = lam(st.roof), accentMat = lam(st.accent, { emissive: 0x554400 });
var zones = scZones().map(function(z){return {f0:z[0],f1:z[1],side:z[2]};});
    // Atalho de verdade: caminho proprio FORA da pista principal.
    // Entrada visivel na beira, caminho estreito afastado da pista
    // (tunel/ponte/beco/caverna) e saida voltando mais a frente.
    function centerM(z, f) {
      var fork = 0.04, out = 26.9, edge = 10.5, k = 1;
      function smooth(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }
      if (f < z.f0) k = smooth((f - (z.f0 - fork)) / fork);
      else if (f > z.f1) k = 1 - smooth((f - z.f1) / fork);
      return z.side * (edge + (out - edge) * k);
    }
    var laneTex = canvasTex(128, 128, function (ctx, w, h) {
      ctx.fillStyle = "#4a4f5e"; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,197,49,.95)";
      ctx.fillRect(0, 0, 9, h); ctx.fillRect(w - 9, 0, 9, h);
      ctx.strokeStyle = "#fff3c4"; ctx.lineWidth = 12; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(w * 0.28, h * 0.8); ctx.lineTo(w * 0.5, h * 0.42); ctx.lineTo(w * 0.72, h * 0.8);
      ctx.stroke();
    });
    zones.forEach(function (z) {
      var s0 = LAP * (z.f0 - 0.04), s1 = LAP * (z.f1 + 0.04), halfW = 5.6;
      // Chao do caminho estreito, seguindo a curva de saida e volta.
      var pos = [], uv = [], idx = [], n = 60;
      for (var i = 0; i <= n; i++) {
        var s = s0 + (s1 - s0) * i / n, f = s / LAP;
        var fr = frameAt(s), cM = centerM(z, f);
        [-halfW, halfW].forEach(function (off, jj) {
          var L = cM + off;
          pos.push(fr.c.x + fr.r.x * L, fr.c.y + 0.16, fr.c.z + fr.r.z * L);
          uv.push(jj, s / 7);
        });
        if (i < n) { var a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      var lane = new THREE.Mesh(g, lam(0xffffff, { map: laneTex }));
      lane.matrixAutoUpdate = false; scene.add(lane);
      // Paredes do caminho: fora alta, dentro baixa, so no trecho
      // afastado; entrada e saida ficam abertas e visiveis.
      for (var s2 = LAP * z.f0; s2 < LAP * z.f1; s2 += 6) {
        var c2 = centerM(z, s2 / LAP);
        [[c2 + z.side * (halfW + 1.1), 5.2, 2.2], [c2 - z.side * (halfW + 0.8), 1.5, 1.2]].forEach(function (cfg) {
          var fr2 = frameAt(s2);
          var wall = new THREE.Mesh(new THREE.BoxGeometry(cfg[2], cfg[1], 6.4), wallMat);
          wall.position.set(fr2.c.x + fr2.r.x * cfg[0], fr2.c.y + cfg[1] / 2 - 0.4, fr2.c.z + fr2.r.z * cfg[0]);
          wall.rotation.y = Math.atan2(fr2.f.x, fr2.f.z);
          scene.add(wall);
        });
      }
      // Vigas do teto do tunel/ponte sobre o caminho, com vao entre
      // elas para a luz entrar e dar para ver o kart la dentro.
      for (var s3 = LAP * (z.f0 + 0.008); s3 < LAP * z.f1; s3 += 13) {
        var c3 = centerM(z, s3 / LAP), fr3 = frameAt(s3);
        var beam = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 4.5, 1.3, 2.6), roofMat);
        beam.position.set(fr3.c.x + fr3.r.x * c3, fr3.c.y + 6.4, fr3.c.z + fr3.r.z * c3);
        beam.rotation.y = Math.atan2(fr3.f.x, fr3.f.z) + Math.PI / 2;
        scene.add(beam);
      }
      // Portal de entrada e de saida sobre o caminho (nao sobre a
      // pista): pilares dos dois lados, viga e gema brilhando.
      [z.f0 - 0.028, z.f1 + 0.028].forEach(function (f2) {
        var sA = LAP * f2, cA = centerM(z, f2), frA = frameAt(sA);
        [-1, 1].forEach(function (sgn) {
          var L2 = cA + sgn * (halfW + 0.9);
          var pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 8.4, 8), wallMat);
          pillar.position.set(frA.c.x + frA.r.x * L2, frA.c.y + 3.6, frA.c.z + frA.r.z * L2);
          scene.add(pillar);
        });
        var beam2 = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 4.2, 1.6, 2.6), roofMat);
        beam2.position.set(frA.c.x + frA.r.x * cA, frA.c.y + 7.6, frA.c.z + frA.r.z * cA);
        beam2.rotation.y = Math.atan2(frA.f.x, frA.f.z) + Math.PI / 2;
        scene.add(beam2);
        var gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.95), accentMat);
        gem.position.set(frA.c.x + frA.r.x * cA, frA.c.y + 9.1, frA.c.z + frA.r.z * cA);
        scene.add(gem);
      });
      // Placa grande antes da entrada, na beira da pista, com seta
      // apontando para fora, para a entrada do atalho.
      var signS = LAP * (z.f0 - 0.055);
      var sp = posAt(signS, z.side * 1.08);
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 5.2, 6), lam(0x6a4a2e));
      pole.position.set(sp.x, sp.y + 2.0, sp.z);
      scene.add(pole);
      var signTex = canvasTex(160, 120, function (ctx, w, h) {
        ctx.fillStyle = "#fff8e6"; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "#e88a2e"; ctx.lineWidth = 10; ctx.strokeRect(5, 5, w - 10, h - 10);
        ctx.fillStyle = "#e88a2e";
        ctx.beginPath();
        if (z.side < 0) { ctx.moveTo(w * 0.82, h * 0.22); ctx.lineTo(w * 0.2, h * 0.5); ctx.lineTo(w * 0.82, h * 0.78); }
        else { ctx.moveTo(w * 0.18, h * 0.22); ctx.lineTo(w * 0.8, h * 0.5); ctx.lineTo(w * 0.18, h * 0.78); }
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#7c4f2e"; ctx.font = "900 34px sans-serif"; ctx.textAlign = "center";
        ctx.fillText("?", w / 2, h * 0.95);
      });
      var board = new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.2, 0.24), lam(0xffffff, { map: signTex, emissive: 0x664411 }));
      board.position.set(sp.x, sp.y + 6.2, sp.z);
      board.rotation.y = Math.atan2(sp.f.x, sp.f.z) + Math.PI;
      scene.add(board);
      // Sinalizacao forte do atalho: setas douradas no chao da beira,
      // gema grande flutuando na entrada e faixa dourada atravessando
      // a beira, visiveis de longe antes da bifurcacao.
      for (var ai = 0; ai < 4; ai++) {
        var ap = posAt(LAP * (z.f0 - 0.045 + ai * 0.011), z.side * 0.82);
        var arrow = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3.6, 4), accentMat);
        arrow.position.set(ap.x, ap.y + 0.35, ap.z);
        arrow.rotation.set(Math.PI / 2, 0, 0);
        arrow.rotateY(Math.atan2(ap.f.x, ap.f.z) + z.side * 0.7);
        scene.add(arrow);
      }
      var ep = posAt(LAP * (z.f0 - 0.01), z.side * 1.05);
      var beacon = new THREE.Mesh(new THREE.OctahedronGeometry(2.1), accentMat);
      beacon.position.set(ep.x, ep.y + 9.5, ep.z);
      scene.add(beacon);
      var stripe = new THREE.Mesh(new THREE.BoxGeometry(9, 0.25, 2.2), accentMat);
      stripe.position.set(ep.x, ep.y + 0.3, ep.z);
      stripe.rotation.y = Math.atan2(ep.f.x, ep.f.z) + Math.PI / 2;
      scene.add(stripe);
    });
    // Ponte principal com torres e cabos, no tema da pista.
    [0.392, 0.458].forEach(function (f) {
      [-0.68, 0.68].forEach(function (lat) {
        var tp = posAt(LAP * f, lat);
        var tower = new THREE.Mesh(new THREE.BoxGeometry(1.5, 13, 1.5), wallMat);
        tower.position.set(tp.x, tp.y + 5.2, tp.z);
        tower.rotation.y = Math.atan2(tp.f.x, tp.f.z);
        scene.add(tower);
        var top = new THREE.Mesh(new THREE.OctahedronGeometry(0.8), accentMat);
        top.position.set(tp.x, tp.y + 12.3, tp.z);
        scene.add(top);
      });
    });
    [-0.68, 0.68].forEach(function (lat) {
      var pts = [];
      for (var i = 0; i <= 10; i++) {
        var f = 0.38 + (0.47 - 0.38) * i / 10;
        var cp = posAt(LAP * f, lat);
        var sag = Math.sin(i / 10 * Math.PI) * -4.2;
        pts.push(new THREE.Vector3(cp.x, cp.y + 11.4 + sag, cp.z));
      }
      var cable = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.13, 6), accentMat);
      scene.add(cable);
    });
  }
  function buildWorld(scene, track) {
    var TH = TRACK_THEMES[track] || TRACK_THEMES.praia;
    // Identidade de verdade de cada pista: chao, pista, faixa e zebra
    // proprios (nao so o nome). [chao, grama/miolo, asfalto, faixa, zebra]
    var SURF = {
      praia:["#f2cf8b","#4da844","#454e5c","#ffd93b","#ef476f"],
      cidade:["#4a5268","#39415a","#2c3348","#6fd3ff","#7c4dff"],
      fazenda:["#d8b078","#63c25e","#8a6a4a","#fff3c4","#c0392b"],
      floresta:["#6a8a52","#2e8c4f","#4a5a48","#b8f27a","#2ec4a6"],
      neve:["#eef7ff","#dceefc","#9fc6de","#ffffff","#3aa0ff"],
      deserto:["#eec27e","#e0aa62","#b8824e","#ffe3ae","#e07a3f"],
      tesouro:["#f6d488","#57c98a","#6a7a72","#ffd93b","#d9a441"],
      vulcao:["#5a4038","#6a4a3a","#33262c","#ff8a3d","#ff6a2a"],
      gelo:["#dff2ff","#cfeafc","#a8d4ee","#ffffff","#4a8fd8"],
      dino:["#c8a878","#57a84e","#7a6248","#ffe3a1","#57b84c"],
      espaco:["#3a3a72","#4a4a9c","#26264e","#9ad8ff","#9b5de5"]
    }[track] || ["#f2cf8b","#4da844","#454e5c","#ffd93b","#ef476f"];
    // Céu em degradê, sol ou lua, nuvens, névoa de profundidade.
    scene.fog = new THREE.Fog(TH.fog, TH.fogNear, TH.fogFar);
    var skyTex = canvasTex(512, 256, function (ctx, w, h) {
      var gr = ctx.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, TH.sky[0]); gr.addColorStop(0.55, TH.sky[1]);
      gr.addColorStop(0.82, TH.sky[2]); gr.addColorStop(1, TH.sky[3]);
      ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
      // Brilho do horizonte e faixas suaves de atmosfera.
      var hg = ctx.createLinearGradient(0, h * 0.62, 0, h);
      hg.addColorStop(0, "rgba(255,255,255,0)");
      hg.addColorStop(1, "rgba(255,244,214,.38)");
      ctx.fillStyle = hg; ctx.fillRect(0, h * 0.62, w, h * 0.38);
      for (var bi = 0; bi < 26; bi++) {
        ctx.fillStyle = "rgba(255,255,255," + (0.025 + (bi % 4) * 0.012) + ")";
        ctx.fillRect(0, (bi * 47) % h, w, 5 + (bi % 3) * 5);
      }
    });
    var sky = new THREE.Mesh(
      new THREE.SphereGeometry(520, 20, 12),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }));
    scene.add(sky);

    var sunTex = canvasTex(128, 128, function (ctx) {
      var gr = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
      gr.addColorStop(0, TH.sun[0]);
      gr.addColorStop(0.35, TH.sun[1]);
      gr.addColorStop(1, TH.sun[2]);
      ctx.fillStyle = gr; ctx.fillRect(0, 0, 128, 128);
    });
    var sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, fog: false, depthWrite: false }));
    sun.position.set(300, 210, -380); sun.scale.set(150, 150, 1);
    scene.add(sun);

    var cloudMat = lam(TH.cloud, { transparent: true, opacity: TH.cloudOp, roughness: 1, flatShading: false });
    var cloudShadeMat = lam(new THREE.Color(TH.cloud).multiplyScalar(0.72), { transparent: true, opacity: TH.cloudOp, roughness: 1, flatShading: false });
    var clouds = new THREE.Group();
    var rnd = seededRand(12345);
    for (var ci = 0; ci < 16; ci++) {
      var cloud = new THREE.Group();
      var puffs = 9 + Math.floor(rnd() * 6);
      for (var pi = 0; pi < puffs; pi++) {
        var pr = 5 + rnd() * 8;
        var puff = new THREE.Mesh(new THREE.SphereGeometry(pr, 24, 18), cloudMat);
        var px = (pi - puffs / 2) * 6.2 + (rnd() - 0.5) * 5;
        var py = Math.sin(pi / puffs * Math.PI) * 5 + rnd() * 2.5;
        puff.position.set(px, py, (rnd() - 0.5) * 9);
        puff.scale.set(1.25, 0.62, 1);
        cloud.add(puff);
        var shade = new THREE.Mesh(new THREE.SphereGeometry(pr * 0.92, 20, 14), cloudShadeMat);
        shade.position.set(px, py - pr * 0.34, puff.position.z);
        shade.scale.set(1.2, 0.42, 0.95);
        cloud.add(shade);
      }
      var ang = rnd() * Math.PI * 2, dist = 260 + rnd() * 140;
      cloud.position.set(Math.cos(ang) * dist, 62 + rnd() * 55, Math.sin(ang) * dist);
      clouds.add(cloud);
      // Segunda camada, mais alta e menor, andando junto.
      var far = cloud.clone();
      far.position.set(Math.cos(ang + 0.7) * (dist + 90), 118 + rnd() * 40, Math.sin(ang + 0.7) * (dist + 90));
      far.scale.setScalar(0.62);
      clouds.add(far);
    }
    scene.add(clouds);

    // Mar ao redor da ilha, com brilho mexendo.
    var seaTex = canvasTex(512, 512, function (ctx, w, h) {
      ctx.fillStyle = TH.sea; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = TH.sea2;
      for (var i = 0; i < 130; i++){ctx.globalAlpha=.18+(i%5)*.07;ctx.beginPath();ctx.ellipse((i*167)%w,(i*239)%h,42+(i%4)*22,9+(i%3)*5,(i%7)*.2,0,7);ctx.fill();} ctx.globalAlpha=1;
      ctx.strokeStyle = "rgba(255,255,255,.65)"; ctx.lineWidth = 2; ctx.lineCap = "round";
      for (var j = 0; j < 520; j++) {
        var wx = (j * 83) % w, wy = (j * 57) % h;
        ctx.globalAlpha = 0.25 + (j % 5) * 0.11;
        ctx.beginPath(); ctx.moveTo(wx, wy);
        ctx.quadraticCurveTo(wx + 12, wy - 4, wx + 26, wy); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      grain(ctx, w, h, ["rgba(255,255,255,.9)", TH.sea2], 2600, 2.2, 0.4);
    });
    seaTex.repeat.set(17, 17);
    var sea = new THREE.Mesh(new THREE.CircleGeometry(520, 72),
      lam(0xffffff, { map: seaTex, bumpMap: seaTex, bumpScale: 0.6, roughness: 0.28, metalness: 0.18 }));
    sea.rotation.x = -Math.PI / 2; sea.position.y = SEA_Y;
    scene.add(sea);
    // Espuma branca na beira da ilha.
    var foam = new THREE.Mesh(new THREE.RingGeometry(188, 204, 72),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }));
    foam.rotation.x = -Math.PI / 2; foam.position.y = SEA_Y + 0.18; foam.scale.set(1, 0.86, 1);
    scene.add(foam);

    // Ilha de areia com miolo de grama.
    var sandTex = canvasTex(512, 512, function (ctx, w, h) {
      ctx.fillStyle = SURF[0]; ctx.fillRect(0, 0, w, h);
      for (var ri = 0; ri < 30; ri++) {
        ctx.strokeStyle = ri % 2 ? "rgba(205,160,84,.4)" : "rgba(255,238,190,.55)";
        ctx.lineWidth = 3; ctx.beginPath();
        for (var rx = 0; rx <= w; rx += 16)
          ctx.lineTo(rx, ri * 9 + Math.sin(rx * 0.055 + ri) * 3.4);
        ctx.stroke();
      }
      grain(ctx, w, h, ["rgba(255,255,255,.55)","rgba(0,0,0,.28)","rgba(255,240,200,.6)","rgba(120,90,50,.45)"], 18000, 2.3, 0.7);
      for (var sh2 = 0; sh2 < 26; sh2++) {
        ctx.fillStyle = sh2 % 2 ? "rgba(255,250,238,.9)" : "rgba(255,183,165,.85)";
        ctx.beginPath();
        ctx.ellipse((sh2 * 97) % w, (sh2 * 151) % h, 4, 2.6, sh2, 0, 7); ctx.fill();
      }
    });
    sandTex.repeat.set(19, 19);
    var island = new THREE.Mesh(new THREE.CircleGeometry(196, 72),
      lam(TH.ground, { map: sandTex, bumpMap: sandTex, bumpScale: 0.45, roughness: 0.96 }));
    island.rotation.x = -Math.PI / 2; island.position.y = GROUND_Y;
    island.scale.set(1, 0.86, 1);
    scene.add(island);

    var grassTex = canvasTex(512, 512, function (ctx, w, h) {
      ctx.fillStyle = SURF[1]; ctx.fillRect(0, 0, w, h);
      for (var pi2 = 0; pi2 < 34; pi2++) {
        ctx.fillStyle = pi2 % 3 ? "rgba(52,130,52,.34)" : "rgba(146,190,92,.3)";
        ctx.beginPath();
        ctx.ellipse((pi2 * 149) % w, (pi2 * 211) % h, 26 + (pi2 % 4) * 12, 15 + (pi2 % 3) * 8, pi2, 0, 7);
        ctx.fill();
      }
      blades(ctx, w, h, ["rgba(0,0,0,.35)","rgba(255,255,255,.38)","rgba(40,120,50,.7)","rgba(170,230,140,.65)"], 15000, 12);
      grain(ctx, w, h, ["#8a6a42", "#6d8f3f"], 260, 2.4, 0.4);
    });
    grassTex.repeat.set(13, 13);
    var meadow = new THREE.Mesh(new THREE.CircleGeometry(96, 64),
      lam(TH.meadow, { map: grassTex, bumpMap: grassTex, bumpScale: 0.5, roughness: 0.95 }));
    meadow.rotation.x = -Math.PI / 2; meadow.position.y = GROUND_Y + 0.06;
    meadow.scale.set(1, 0.8, 1);
    scene.add(meadow);

    // Lagoa azul sob a ponte.
    var bridgeMid = centerAt(LAP * 0.425);
    var pond = new THREE.Mesh(new THREE.CircleGeometry(46, 28),
      lam(TH.pond, { emissive: TH.pondEm }));
    pond.rotation.x = -Math.PI / 2;
    pond.position.set(bridgeMid.x, GROUND_Y + 0.12, bridgeMid.z);
    pond.scale.set(1.25, 0.8, 1);
    scene.add(pond);

    // Pista: asfalto com textura, zebra, acostamento de areia em rampa.
    var asphaltTex = canvasTex(1024, 512, function (ctx, w, h) {
      ctx.fillStyle = SURF[2]; ctx.fillRect(0, 0, w, h);
      grain(ctx, w, h, ["rgba(0,0,0,.4)","rgba(255,255,255,.32)","rgba(180,195,215,.4)","rgba(20,25,33,.5)"], 26000, 2.3, 0.85);
      // Manchas e remendos do asfalto.
      for (var i = 0; i < 26; i++) {
        ctx.fillStyle = i % 2 ? "rgba(38,44,54,.16)" : "rgba(130,140,158,.13)";
        ctx.beginPath();
        ctx.ellipse((i * 173) % w, (i * 229) % h, 26 + (i % 5) * 15, 13 + (i % 4) * 9, i, 0, 7);
        ctx.fill();
      }
      // Marcas escuras de pneu onde os karts costumam passar.
      [0.16, 0.34, 0.62, 0.8].forEach(function (fx) {
        var tg = ctx.createLinearGradient(w * (fx - 0.035), 0, w * (fx + 0.08), 0);
        tg.addColorStop(0, "rgba(20,25,33,0)");
        tg.addColorStop(0.5, "rgba(20,25,33,.34)");
        tg.addColorStop(1, "rgba(20,25,33,0)");
        ctx.fillStyle = tg; ctx.fillRect(w * (fx - 0.035), 0, w * 0.115, h);
      });
      // Remendos de piche com borda.
      for (var pm = 0; pm < 12; pm++) {
        ctx.fillStyle = "rgba(28,33,41,.42)";
        ctx.fillRect((pm * 281) % (w - 90), (pm * 173) % (h - 60), 54 + (pm % 3) * 26, 34 + (pm % 4) * 10);
        ctx.strokeStyle = "rgba(12,15,20,.5)"; ctx.lineWidth = 3;
        ctx.strokeRect((pm * 281) % (w - 90), (pm * 173) % (h - 60), 54 + (pm % 3) * 26, 34 + (pm % 4) * 10);
      }
      ctx.strokeStyle = "rgba(30,36,46,.28)"; ctx.lineWidth = 2;
      for (var c = 0; c < 9; c++) {
        ctx.beginPath();
        var cx = (c * 211) % w, cy = (c * 157) % h;
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + 24, cy + 38); ctx.lineTo(cx + 10, cy + 74); ctx.lineTo(cx + 36, cy + 108);
        ctx.stroke();
      }
      // Faixas: bordas cheias, duas faixas tracejadas e centro amarelo.
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(7, 0, 11, h); ctx.fillRect(w - 18, 0, 11, h);
      ctx.fillRect(w * 0.255, 26, 9, h * 0.4);
      ctx.fillRect(w * 0.725, 26, 9, h * 0.4);
      ctx.fillStyle = SURF[3];
      ctx.fillRect(w / 2 - 11, 0, 9, h * 0.34);
      ctx.fillRect(w / 2 + 3, 0, 9, h * 0.34);
      // Desgaste da pintura: asfalto aparecendo sobre as faixas.
      grain(ctx, w, h, [SURF[2], "rgba(0,0,0,.4)"], 1600, 2.6, 0.5);
    });
    scene.add(ribbon(-ROAD_HALF, ROAD_HALF, {
      followBridge: true, uvScale: 26,
      material: lam(0xffffff, { map: asphaltTex, bumpMap: asphaltTex, bumpScale: 0.55, roughness: 0.94 }),
    }));

    var zebraTex = canvasTex(64, 128, function (ctx, w, h) {
      ctx.fillStyle = SURF[4]; ctx.fillRect(0, 0, w, h / 2);
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, h / 2, w, h / 2);
    });
    [-1, 1].forEach(function (side) {
      var zA = side < 0 ? -(ROAD_HALF + 1.6) : ROAD_HALF;
      var zB = side < 0 ? -ROAD_HALF : ROAD_HALF + 1.6;
      scene.add(ribbon(zA, zB, {
        followBridge: true, uvScale: 6, yOff: 0.015,
        material: lam(0xffffff, { map: zebraTex, bumpMap: zebraTex, bumpScale: 0.35, roughness: 0.85 }),
      }));
      var sA = side < 0 ? -(ROAD_HALF + 9) : ROAD_HALF + 1.6;
      var sB = side < 0 ? -(ROAD_HALF + 1.6) : ROAD_HALF + 9;
      scene.add(ribbon(sA, sB, {
        followBridge: true, uvScale: 8, dropToGround: true,
        material: lam(TH.shoulder, { map: sandTex }),
      }));
    });

    // Linha de largada quadriculada.
    var checkTex = canvasTex(256, 64, function (ctx, w, h) {
      for (var y = 0; y < 4; y++) for (var x = 0; x < 16; x++) {
        ctx.fillStyle = (x + y) % 2 ? "#20242c" : "#ffffff";
        ctx.fillRect(x * w / 16, y * h / 4, w / 16, h / 4);
      }
    });
    scene.add(ribbon(-ROAD_HALF, ROAD_HALF, {
      s0: LAP - 2.2, s1: LAP + 2.2, step: 1.1, uvScale: 4.4, yOff: 0.03,
      material: lam(0xffffff, { map: checkTex }),
    }));

    // Atalho dourado por dentro, sinalizado.
    var goldTex = canvasTex(128, 128, function (ctx, w, h) {
      ctx.fillStyle = "rgba(255,197,49,.85)"; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#fff3c4"; ctx.lineWidth = 13; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(w * 0.22, h * 0.78); ctx.lineTo(w * 0.5, h * 0.4); ctx.lineTo(w * 0.78, h * 0.78);
      ctx.stroke();
    });
    scene.add(ribbon(-ROAD_HALF, -ROAD_HALF * 0.6, {
      s0: LAP * scZones()[0][0], s1: LAP * scZones()[0][1], step: 2, uvScale: 7, yOff: 0.025,
      material: lam(0xffffff, { map: goldTex, transparent: true, opacity: 0.55 }),
    }));

    // Ponte de madeira: tabuleiro, guarda-corpo e pilares na lagoa.
    var woodTex = canvasTex(256, 128, function (ctx, w, h) {
      ctx.fillStyle = "#a9744f"; ctx.fillRect(0, 0, w, h);
      for (var i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? "#9a653f" : "#b57f56";
        ctx.fillRect(0, i * h / 6, w, h / 6 - 3);
      }
      for (var gi = 0; gi < 90; gi++) {
        ctx.strokeStyle = gi % 2 ? "rgba(110,70,38,.5)" : "rgba(205,155,105,.45)";
        ctx.lineWidth = 1.6; var gy = (gi * 29) % h;
        ctx.beginPath(); ctx.moveTo(0, gy);
        ctx.bezierCurveTo(w * 0.3, gy + ((gi % 7) - 3), w * 0.7, gy - ((gi % 5) - 2), w, gy);
        ctx.stroke();
      }
      for (var kn = 0; kn < 14; kn++) {
        ctx.strokeStyle = "rgba(90,55,30,.65)"; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse((kn * 83) % w, (kn * 47) % h, 7, 4, 0.3, 0, 7); ctx.stroke();
      }
      grain(ctx, w, h, ["#8a5a36", "#c08a5c"], 700, 2, 0.5);
    });
    scene.add(ribbon(-ROAD_HALF * 0.64, ROAD_HALF * 0.64, {
      s0: LAP * 0.372, s1: LAP * 0.478, step: 2, uvScale: 6, yOff: -0.02,
      material: lam(TH.bridge, { map: woodTex, bumpMap: woodTex, bumpScale: 0.5, roughness: 0.9 }),
    }));
    var railMat = lam(TH.rail);
    var postGeo = new THREE.BoxGeometry(0.22, 1.15, 0.22);
    var railPosts = [];
    for (var bs = LAP * 0.378; bs < LAP * 0.474; bs += 4) {
      [-1, 1].forEach(function (side) {
        var p = posAt(bs, side * 0.62);
        railPosts.push({ x: p.x, y: p.y + 0.55, z: p.z, yaw: Math.atan2(p.f.x, p.f.z) });
      });
    }
    addInstances(scene, postGeo, railMat, railPosts);
    [-1, 1].forEach(function (side) {
      // Viga contínua do guarda-corpo, seguindo a ponte.
      var pts = [];
      for (var s2 = LAP * 0.378; s2 <= LAP * 0.474; s2 += 3) {
        var p2 = posAt(s2, side * 0.62);
        pts.push(new THREE.Vector3(p2.x, p2.y + 1.12, p2.z));
      }
      var tube = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.11, 6), railMat);
      scene.add(tube);
    });
    var pillarGeo = new THREE.CylinderGeometry(0.55, 0.7, 9, 8);
    var pillars = [];
    for (var ps = LAP * 0.39; ps < LAP * 0.468; ps += 9) {
      [-0.45, 0.45].forEach(function (lat) {
        var pp = posAt(ps, lat);
        pillars.push({ x: pp.x, y: pp.y - 4.95, z: pp.z });
      });
    }
    addInstances(scene, pillarGeo, lam(0x7c4f2e), pillars);

    // Pilares sob a ponte dos cruzamentos (fazenda e vulcao).
    if (shape().elev) shape().elev.forEach(function (e) {
      [-20, 20].forEach(function (ds) {
        [-0.55, 0.55].forEach(function (lat) {
          var pp2 = posAt(LAP * e[0] + ds, lat);
          var hgt = Math.max(2, pp2.y - GROUND_Y);
          var pil = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, hgt, 8), lam(TH.rail));
          pil.position.set(pp2.x, pp2.y - hgt / 2 - 0.2, pp2.z);
          scene.add(pil);
        });
      });
    });
    buildSecrets(scene, track || "praia");
    var extra = track === "praia" || !track
      ? buildScenery(scene, rnd)
      : buildThemeScenery(scene, rnd, track);
    buildRealism(scene, track || "praia", rnd);
    return { seaTex: seaTex, clouds: clouds, boats: extra.boats || [], beam: extra.beam || null,
      gantryLights: extra.gantryLights, spinners: extra.spinners || [], twinkles: extra.twinkles || [] };
  }

  function addInstances(scene, geo, mat, items) {
    if (!items.length) return null;
    var inst = new THREE.InstancedMesh(geo, mat, items.length);
    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(),
      e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    items.forEach(function (it, i) {
      e.set(it.rx || 0, it.yaw || 0, it.rz || 0, "YXZ");
      q.setFromEuler(e);
      v.set(it.x, it.y, it.z);
      var s = it.scale || 1;
      sc.set(it.sx || s, it.sy || s, it.sz || s);
      m4.compose(v, q, sc);
      inst.setMatrixAt(i, m4);
      if (it.color) inst.setColorAt(i, new THREE.Color(it.color));
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    scene.add(inst);
    return inst;
  }

  // Cenário das pistas novas (cidade, fazenda e floresta): pneus,
  // cones, placas de seta e pórtico iguais em espírito aos da praia,
  // com cenário próprio e detalhado dos dois lados. Objetos repetidos
  // são instanciados para não pesar no celular. Arte toda nossa.
  function buildCommonScenery(scene, rnd, accent) {
    var i, s, side, p;
    var cv = shape().curve;
    function curveAt(sv) {
      var t = frac(sv) * Math.PI * 2;
      return Math.sin(t * cv[0]) * cv[1] + Math.sin(t * cv[2] + cv[3]) * cv[4];
    }
    var tireGeo = new THREE.TorusGeometry(0.52, 0.24, 8, 14);
    tireGeo.rotateX(Math.PI / 2);
    var tires = [];
    for (i = 0; i < 90; i++) {
      s = (i / 90) * LAP + rnd() * 4;
      var curve = curveAt(s);
      if (Math.abs(curve) < 0.42 || onBridge(s)) continue;
      side = curve > 0 ? 1 : -1;
      p = posAt(s, side * 1.2);
      tires.push({ x: p.x, y: p.y + 0.26, z: p.z, color: i % 2 ? 0xffffff : accent });
      tires.push({ x: p.x, y: p.y + 0.74, z: p.z, color: i % 2 ? accent : 0xffffff });
    }
    addInstances(scene, tireGeo, lam(0xffffff, { flatShading: true }), tires);
    var coneGeo = new THREE.ConeGeometry(0.34, 0.85, 10);
    var cones = [];
    for (i = 0; i < 44; i++) {
      s = (i / 44) * LAP + 4;
      if (onBridge(s)) continue;
      side = i % 2 ? 1 : -1;
      p = posAt(s, side * 1.15);
      cones.push({ x: p.x, y: p.y + 0.42, z: p.z, color: i % 3 ? 0xff7a2e : 0xffc531 });
    }
    addInstances(scene, coneGeo, lam(0xffffff, { flatShading: true }), cones);
    var arrowTex = canvasTex(128, 96, function (ctx, w, h) {
      ctx.fillStyle = "#ffcf3f"; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#20242c"; ctx.lineWidth = 9;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = "#20242c";
      ctx.beginPath();
      ctx.moveTo(w * 0.28, h * 0.3); ctx.lineTo(w * 0.62, h * 0.3);
      ctx.lineTo(w * 0.62, h * 0.16); ctx.lineTo(w * 0.86, h * 0.5);
      ctx.lineTo(w * 0.62, h * 0.84); ctx.lineTo(w * 0.62, h * 0.7);
      ctx.lineTo(w * 0.28, h * 0.7); ctx.closePath(); ctx.fill();
    });
    var signMat = lam(0xffffff, { map: arrowTex, side: THREE.DoubleSide });
    for (i = 0; i < 12; i++) {
      s = (i / 12) * LAP + 14;
      var cvv = curveAt(s);
      if (Math.abs(cvv) < 0.35 || onBridge(s)) continue;
      side = cvv > 0 ? 1 : -1;
      p = posAt(s, side * 1.34);
      var sign = new THREE.Group();
      var board = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.7, 0.14), signMat);
      board.position.y = 2.3;
      if (side > 0) board.rotation.y = Math.PI;
      var post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.4, 6), lam(0x8a93a3));
      post.position.y = 1.1;
      sign.add(board); sign.add(post);
      sign.position.set(p.x, p.y - 0.7, p.z);
      sign.rotation.y = Math.atan2(p.f.x, p.f.z) + Math.PI;
      scene.add(sign);
    }
    // Pórtico de largada com faixa, bandeirinhas e semáforo.
    var start = frameAt(0);
    var gantry = new THREE.Group();
    var bannerTex = canvasTex(1024, 160, function (ctx, w, h) {
      var gr = ctx.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, "#7c4dff"); gr.addColorStop(0.5, "#ff5d8f"); gr.addColorStop(1, "#ff8a3d");
      ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
      for (var x = 0; x < 32; x++) for (var y = 0; y < 2; y++) {
        ctx.fillStyle = (x + y) % 2 ? "#20242c" : "#ffffff";
        ctx.fillRect(x * w / 32, y * 18, w / 32, 18);
        ctx.fillStyle = (x + y + 1) % 2 ? "#20242c" : "#ffffff";
        ctx.fillRect(x * w / 32, h - 36 + y * 18, w / 32, 18);
      }
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 74px sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("CORRIDA DA CORUJINHA", w / 2, h / 2 + 4);
    });
    [-1, 1].forEach(function (sd) {
      var post2 = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 8.6, 10),
        lam(sd < 0 ? 0xff5d8f : 0x3aa0ff, { flatShading: true }));
      post2.position.set(sd * (ROAD_HALF + 2.2), 4.3, 0);
      gantry.add(post2);
      var ball = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), lam(0xffc531));
      ball.position.set(sd * (ROAD_HALF + 2.2), 8.9, 0);
      gantry.add(ball);
    });
    [0.09, -0.09].forEach(function (bz) {
      var banner = new THREE.Mesh(new THREE.PlaneGeometry((ROAD_HALF + 1.4) * 2, 2.2),
        lam(0xffffff, { map: bannerTex }));
      banner.position.set(0, 7.7, bz);
      if (bz < 0) banner.rotation.y = Math.PI;
      gantry.add(banner);
    });
    var bannerCore = new THREE.Mesh(new THREE.BoxGeometry((ROAD_HALF + 1.4) * 2, 2.2, 0.14),
      lam(0x7c4dff));
    bannerCore.position.y = 7.7;
    gantry.add(bannerCore);
    var flagColors = [0xff5d8f, 0xffc531, 0x2ec4a6, 0x3aa0ff, 0x9b5de5, 0xff7a59];
    for (i = 0; i < 15; i++) {
      var flag = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.8, 4),
        lam(flagColors[i % flagColors.length], { flatShading: true }));
      flag.position.set(-ROAD_HALF - 1.6 + i * ((ROAD_HALF + 1.6) * 2 / 14), 6.2, 0);
      flag.rotation.x = Math.PI;
      gantry.add(flag);
    }
    var lightBox = new THREE.Mesh(new THREE.BoxGeometry(0.72, 2.25, 0.34),
      lam(0x7c4dff, { roughness: 0.4, metalness: 0.25 }));
    lightBox.position.set(0, 5.15, 0);
    gantry.add(lightBox);
    var lightTrim = new THREE.Mesh(new THREE.BoxGeometry(0.86, 2.39, 0.2), lam(0xffc531));
    lightTrim.position.set(0, 5.15, 0);
    gantry.add(lightTrim);
    var gantryLights = [];
    [0xff3b30, 0xffcc00, 0x2ee66b].forEach(function (col, li) {
      [0.24, -0.24].forEach(function (bz) {
        var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 14),
          new THREE.MeshBasicMaterial({ color: 0x3a3f47 }));
        bulb.position.set(0, 5.85 - li * 0.72, bz);
        bulb.userData.onColor = col;
        gantry.add(bulb);
        gantryLights.push(bulb);
      });
    });
    gantry.position.set(start.c.x, start.c.y, start.c.z);
    gantry.rotation.y = Math.atan2(start.f.x, start.f.z);
    scene.add(gantry);
    return gantryLights;
  }

  function textSignTex(text, bg, fg) {
    var tex = canvasTex(1024, 256, function (ctx, w, h) {
      var gr = ctx.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, bg); gr.addColorStop(1, "rgba(0,0,0,.28)");
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = fg; ctx.lineWidth = 16; ctx.strokeRect(14, 14, w - 28, h - 28);
      ctx.fillStyle = fg;
      var fs = 118;
      ctx.font = "900 " + fs + "px sans-serif";
      while (ctx.measureText(text).width > w - 90 && fs > 40) {
        fs -= 6; ctx.font = "900 " + fs + "px sans-serif";
      }
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 6; ctx.shadowOffsetY = 4;
      ctx.fillText(text, w / 2, h / 2 + 4);
    });
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }


  // Camada "jogo de verdade" (21/12/2026): guard-rail metálico dos
  // dois lados (abrindo no atalho e na ponte), arquibancada na
  // largada, outdoors nossos, vegetação/pedras perto da pista e
  // montanhas ao fundo. Tudo instanciado, arte nossa, por tema.
  function buildRealism(scene, track, rnd) {
    var palettes = {
      praia:   { bush: [0x2e9d5a, 0x57b84c, 0x7ed36e], rock: 0xb8a88e, flower: [0xff5d8f, 0xffc531, 0xffffff], hill: 0x7ab86a, board: ["PRAIA DE CABO FRIO", "#0d84c4"], board2: ["CORRIDA DA CORUJINHA", "#ff5d8f"] },
      cidade:  { bush: [0x2e7d4f, 0x3d9970, 0x57b84c], rock: 0x8a93a3, flower: [0xffd93b, 0xff5d8f, 0x9ad8ff], hill: 0x2c3860, board: ["CIDADE DA CORUJINHA", "#7c4dff"], board2: ["PIZZA E SORVETE", "#ef476f"] },
      fazenda: { bush: [0x57b84c, 0x7ed36e, 0x3d9440], rock: 0xa89880, flower: [0xffc531, 0xff8a3d, 0xffffff], hill: 0x63b85e, board: ["FAZENDA FELIZ", "#e07a3f"], board2: ["LEITE E QUEIJO", "#c0392b"] },
      floresta:{ bush: [0x2e9d5a, 0x35b56a, 0x7fd8a8], rock: 0x8a9a8c, flower: [0xff5d8f, 0x9b5de5, 0xffd93b], hill: 0x3d9970, board: ["FLORESTA ENCANTADA", "#2e7d4f"], board2: ["CUIDE DAS ARVORES", "#2ec4a6"] },
      neve:    { bush: [0x1f6a4a, 0x277a55, 0xd8ecfa], rock: 0xc8d8e4, flower: [0xffffff, 0xbfe6ff, 0xffc9d4], hill: 0xd8ecfa, board: ["MONTANHA DE NEVE", "#3aa0ff"], board2: ["CHOCOLATE QUENTE", "#8a5a36"] },
      deserto: { bush: [0x5a9d4f, 0x7ab86a, 0x3d8c4f], rock: 0xc47b4a, flower: [0xff8a3d, 0xffd93b, 0xff5d8f], hill: 0xdba45e, board: ["DESERTO DOURADO", "#e07a3f"], board2: ["AGUA GELADINHA", "#2ac8d8"] },
      tesouro: { bush: [0x2ec4a6, 0x57b84c, 0x7ed36e], rock: 0xb8a888, flower: [0xffd93b, 0xff5d8f, 0xffffff], hill: 0x6ab88a, board: ["ILHA DO TESOURO", "#d9a441"], board2: ["MAPA DO TESOURO", "#8a5a36"] },
      vulcao:  { bush: [0x6a4a3a, 0x8a5a3a, 0x4a3430], rock: 0x5a4440, flower: [0xff8a3d, 0xff6a2a, 0xffd93b], hill: 0x6a4440, board: ["MONTANHA DO VULCAO", "#c85a3a"], board2: ["CUIDADO, QUENTE!", "#ff6a2a"] },
      gelo:    { bush: [0xa8d8f2, 0xd8f2ff, 0x6fd3ff], rock: 0xbfe2f2, flower: [0xffffff, 0x9ad8ff, 0xffc9d4], hill: 0xcfe9f7, board: ["CIDADE DE GELO", "#4a8fd8"], board2: ["PATINS E SORVETE", "#6fd3ff"] },
      dino:    { bush: [0x57b84c, 0x3d9440, 0x8ed97a], rock: 0xa89878, flower: [0xff8a3d, 0xffd93b, 0xff5d8f], hill: 0x6ab85e, board: ["VALE DOS DINOSSAUROS", "#57b84c"], board2: ["PEGADAS GIGANTES", "#8a7a5e"] },
      espaco:  { bush: [0x9b5de5, 0x6fd3ff, 0xff5d8f], rock: 0x7a82c0, flower: [0xffd93b, 0x9ad8ff, 0xffffff], hill: 0x3a3a72, board: ["ESPACO ESTRELADO", "#5a4ae8"], board2: ["FOGUETE DA CORUJINHA", "#9b5de5"] },
    };
    var pal = palettes[track] || palettes.praia;
    var i, s, side, p;
    // Guard-rail: viga metálica contínua em trechos + postes.
    var railSegs = [], railPosts2 = [], railCaps = [];
    for (i = 0; i < 150; i++) {
      s = (i / 150) * LAP + 3;
      if (onBridge(s)) continue;
      [-1, 1].forEach(function (sd) {
        var inSc = scZones().some(function (z) {
          var f = frac(s); return sd === z[2] && f > z[0] - 0.035 && f < z[1] + 0.035;
        });
        if (inSc) return;
        var fr = frameAt(s), lat = sd * (ROAD_HALF + 2.6);
        var x = fr.c.x + fr.r.x * lat, z = fr.c.z + fr.r.z * lat;
        var y = fr.c.y + lat * fr.bank;
        var yaw = Math.atan2(fr.f.x, fr.f.z);
        railSegs.push({ x: x, y: y + 0.62, z: z, yaw: yaw });
        railCaps.push({ x: x, y: y + 1.02, z: z, yaw: yaw, color: i % 2 ? pal.flower[0] : 0xffffff });
        if (i % 2 === 0) railPosts2.push({ x: x, y: y + 0.3, z: z, yaw: yaw });
      });
    }
    addInstances(scene, new THREE.BoxGeometry(0.16, 0.52, 6.3),
      lam(0xc8d2dc, { roughness: 0.32, metalness: 0.72 }), railSegs);
    addInstances(scene, new THREE.BoxGeometry(0.2, 0.16, 6.3),
      lam(0xffffff, { roughness: 0.5, metalness: 0.3 }), railCaps);
    addInstances(scene, new THREE.BoxGeometry(0.22, 1.15, 0.22),
      lam(0x6d7787, { roughness: 0.45, metalness: 0.6 }), railPosts2);
    // Vegetação, flores e pedras perto da pista (sem nascer em outro trecho).
    var bushes = [], tufts = [], flowers = [], rocks = [];
    for (i = 0; i < 260; i++) {
      s = (i / 260) * LAP + rnd() * 5;
      side = i % 2 ? 1 : -1;
      p = posAt(s, side * (1.42 + rnd() * 0.85));
      if (Math.hypot(p.x, p.z) > 196) continue;
      if (!clearOfTrack(p.x, p.z, s, ROAD_HALF + 7)) continue;
      var sc = 0.7 + rnd() * 1.1;
      if (i % 3 === 0) bushes.push({ x: p.x, y: GROUND_Y + 0.75 * sc, z: p.z, scale: sc, yaw: rnd() * 3, color: pal.bush[i % 3] });
      else tufts.push({ x: p.x, y: GROUND_Y + 0.42 * sc, z: p.z, scale: sc, yaw: rnd() * 3, color: pal.bush[(i + 1) % 3] });
      if (i % 4 === 0) flowers.push({ x: p.x + (rnd() - 0.5) * 3, y: GROUND_Y + 0.55, z: p.z + (rnd() - 0.5) * 3, scale: 0.8 + rnd() * 0.7, color: pal.flower[i % 3] });
      if (i % 5 === 0) rocks.push({ x: p.x + (rnd() - 0.5) * 4, y: GROUND_Y + 0.4, z: p.z + (rnd() - 0.5) * 4, scale: 0.6 + rnd() * 1.3, yaw: rnd() * 3, rx: rnd() * 0.6 });
    }
    addInstances(scene, new THREE.SphereGeometry(1.15, 16, 12),
      lam(0xffffff, { map: leafTex(), bumpMap: leafTex(), bumpScale: 0.7, roughness: 0.95 }), bushes);
    addInstances(scene, new THREE.ConeGeometry(0.62, 1.15, 9),
      lam(0xffffff, { map: leafTex(), bumpMap: leafTex(), bumpScale: 0.5, roughness: 0.95 }), tufts);
    addInstances(scene, new THREE.SphereGeometry(0.3, 10, 8),
      lam(0xffffff, { roughness: 0.6 }), flowers);
    addInstances(scene, new THREE.DodecahedronGeometry(0.85, 0),
      lam(pal.rock, { map: rockTex(), bumpMap: rockTex(), bumpScale: 0.6, flatShading: true, roughness: 0.95 }), rocks);
    // Outdoors nossos ao longo da pista.
    for (i = 0; i < 8; i++) {
      s = (i / 8) * LAP + 55;
      side = i % 2 ? 1 : -1;
      p = posAt(s, side * 1.95);
      if (onBridge(s) || !clearOfTrack(p.x, p.z, s, ROAD_HALF + 12)) continue;
      var bd = i % 2 ? pal.board2 : pal.board;
      var board = new THREE.Group();
      [-3.4, 3.4].forEach(function (px) {
        var post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 6.4, 9),
          lam(0x6d7787, { roughness: 0.4, metalness: 0.65 }));
        post.position.set(px, 3.2, 0); board.add(post);
      });
      var frame = new THREE.Mesh(new THREE.BoxGeometry(11.5, 3.9, 0.22),
        lam(0x39424f, { roughness: 0.45, metalness: 0.5 }));
      frame.position.set(0, 7.4, 0); board.add(frame);
      var bdTex = textSignTex(bd[0], bd[1], "#ffffff");
      [0.14, -0.14].forEach(function (bz) {
        var panel = new THREE.Mesh(new THREE.PlaneGeometry(11, 3.4),
          lam(0xffffff, { map: bdTex, roughness: 0.5 }));
        panel.position.set(0, 7.4, bz);
        if (bz < 0) panel.rotation.y = Math.PI;
        board.add(panel);
      });
      board.position.set(p.x, GROUND_Y, p.z);
      board.rotation.y = Math.atan2(-side * p.r.x, -side * p.r.z);
      scene.add(board);
    }
    // Arquibancada na largada, com torcida colorida e cobertura.
    var crowdTex = canvasTex(512, 128, function (ctx, w, h) {
      ctx.fillStyle = "#39424f"; ctx.fillRect(0, 0, w, h);
      var cols = ["#ff5d8f", "#ffc531", "#2ec4a6", "#3aa0ff", "#ffffff", "#ff8a3d", "#9b5de5"];
      for (var r2 = 0; r2 < 6; r2++) for (var c2 = 0; c2 < 64; c2++) {
        ctx.fillStyle = cols[(c2 * 3 + r2 * 5) % cols.length];
        ctx.beginPath();
        ctx.arc(6 + c2 * 8 + (r2 % 2) * 3, 14 + r2 * 19, 4.4, 0, 7); ctx.fill();
        ctx.fillStyle = "#f2c49b";
        ctx.beginPath();
        ctx.arc(6 + c2 * 8 + (r2 % 2) * 3, 8 + r2 * 19, 2.7, 0, 7); ctx.fill();
      }
    });
    crowdTex.wrapS = crowdTex.wrapT = THREE.ClampToEdgeWrapping;
    var gsAt = posAt(LAP - 26, -2.15);
    if (clearOfTrack(gsAt.x, gsAt.z, LAP - 26, ROAD_HALF + 10)) {
      var gs = new THREE.Group();
      for (var tier = 0; tier < 4; tier++) {
        var step = new THREE.Mesh(new THREE.BoxGeometry(30, 1.5, 3.2),
          lam(0x8a93a3, { roughness: 0.8 }));
        step.position.set(0, 0.75 + tier * 1.5, -tier * 2.7);
        gs.add(step);
        var crowd = new THREE.Mesh(new THREE.PlaneGeometry(29.4, 1.45),
          lam(0xffffff, { map: crowdTex, roughness: 0.9 }));
        crowd.position.set(0, 1.55 + tier * 1.5, 1.62 - tier * 2.7);
        gs.add(crowd);
      }
      var roof = new THREE.Mesh(new THREE.BoxGeometry(32, 0.4, 13),
        lam(pal.flower[0], { roughness: 0.5, metalness: 0.25 }));
      roof.position.set(0, 10.6, -4.4); roof.rotation.x = 0.16;
      gs.add(roof);
      [-14.5, 14.5].forEach(function (px) {
        var post = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 10.4, 10),
          lam(0x6d7787, { roughness: 0.4, metalness: 0.65 }));
        post.position.set(px, 5.2, 1.2); gs.add(post);
      });
      var gsSign = new THREE.Mesh(new THREE.BoxGeometry(18, 2.1, 0.3),
        lam(0xffffff, { map: textSignTex("TORCIDA DA CORUJINHA", "#7c4dff", "#ffffff") }));
      gsSign.position.set(0, 8.9, 1.5);
      gs.add(gsSign);
      gs.position.set(gsAt.x, GROUND_Y, gsAt.z);
      gs.rotation.y = Math.atan2(gsAt.r.x, gsAt.r.z);
      scene.add(gs);
    }
    // Objeto-assinatura de cada pista ao longo do traçado.
    var SIG = {
      praia:[0xff5d8f,"cone"], cidade:[0x6fd3ff,"box"], fazenda:[0xe8c95a,"cyl"],
      floresta:[0xff5d8f,"sphere"], neve:[0xffffff,"sphere"], deserto:[0x2e9d5a,"cyl"],
      tesouro:[0xffc531,"box"], vulcao:[0xff6a2a,"cone"], gelo:[0x6fd3ff,"cone"],
      dino:[0x8ed97a,"sphere"], espaco:[0x9ad8ff,"sphere"]
    }[track] || [0xff5d8f,"cone"];
    var sigItems = [];
    for (i = 0; i < 46; i++) {
      s = (i / 46) * LAP + 9; side = i % 2 ? 1 : -1;
      p = posAt(s, side * (1.58 + (i % 3) * 0.22));
      if (!clearOfTrack(p.x, p.z, s, ROAD_HALF + 8)) continue;
      sigItems.push({ x:p.x, y:GROUND_Y + 1.1, z:p.z, yaw:rnd()*3,
        scale:0.9 + rnd()*0.9, color: i % 3 ? SIG[0] : pal.flower[i % 3] });
    }
    var sigGeo = SIG[1] === "box" ? new THREE.BoxGeometry(1.5,2.2,1.5)
      : SIG[1] === "cyl" ? new THREE.CylinderGeometry(0.55,0.7,2.6,18)
      : SIG[1] === "sphere" ? new THREE.SphereGeometry(1.15,24,18)
      : new THREE.ConeGeometry(1.25,2.6,24);
    addInstances(scene, sigGeo, lam(0xffffff,{roughness:0.55,flatShading:false}), sigItems);
    // Montanhas ao fundo fechando o horizonte (névoa mistura).
    var hills = [];
    for (i = 0; i < 14; i++) {
      var ang = (i / 14) * Math.PI * 2 + rnd() * 0.24;
      var dist = 360 + rnd() * 85;
      hills.push({ x: Math.cos(ang) * dist, y: GROUND_Y + 26 + rnd() * 16,
        z: Math.sin(ang) * dist, sx: 1.5 + rnd() * 1.3, sy: 0.75 + rnd() * 0.65,
        sz: 1.5 + rnd() * 1.3, yaw: rnd() * 3 });
    }
    var hillGeo = new THREE.ConeGeometry(62, 78, 56, 7);
    (function () {
      var posA = hillGeo.attributes.position;
      for (var vi = 0; vi < posA.count; vi++) {
        var vx = posA.getX(vi), vy = posA.getY(vi), vz = posA.getZ(vi);
        var ang2 = Math.atan2(vz, vx);
        var bump = 1 + Math.sin(ang2 * 5 + vy * 0.05) * 0.1 + Math.sin(ang2 * 11 - vy * 0.09) * 0.06;
        posA.setX(vi, vx * bump); posA.setZ(vi, vz * bump);
      }
      hillGeo.computeVertexNormals();
    })();
    addInstances(scene, hillGeo,
      lam(pal.hill, { map: rockTex(), bumpMap: rockTex(), bumpScale: 1.1, flatShading: false, roughness: 1 }), hills);
  }

  function buildThemeScenery(scene, rnd, track) {
    var accent = track === "cidade" ? 0x7c4dff : track === "fazenda" ? 0xef476f : track === "neve" ? 0x3aa0ff : track === "deserto" ? 0xff8a3d : track === "tesouro" ? 0xffc531 : track === "vulcao" ? 0xff6a2a : track === "gelo" ? 0x6fd3ff : track === "dino" ? 0x57b84c : track === "espaco" ? 0x9b5de5 : 0x2ec4a6;
    var gantryLights = buildCommonScenery(scene, rnd, accent);
    var spinners = [], twinkles = [];
    var i, s, side, p;
    function spot(i2, total, latMin, latMax) {
      var sv = (i2 / total) * LAP + rnd() * 7;
      var sd = i2 % 2 ? 1 : -1;
      for (var tryN = 0; tryN < 9; tryN++) {
        var p = posAt(sv, sd * (latMin + rnd() * (latMax - latMin)));
        if (clearOfTrack(p.x, p.z, sv, ROAD_HALF + 9)) return { s: sv, side: sd, p: p, ok: true };
        sv += 23; sd = -sd;
      }
      return { s: sv, side: sd, p: posAt(sv, sd * latMax), ok: false };
    }
    if (track === "cidade") {
      // Estrelas no céu.
      var starGeo = new THREE.BufferGeometry();
      var starPos = [];
      for (i = 0; i < 420; i++) {
        var ang = rnd() * Math.PI * 2, el = 0.25 + rnd() * 1.1, dist = 470;
        starPos.push(Math.cos(ang) * dist * Math.cos(el), Math.sin(el) * dist * 0.62 + 30,
          Math.sin(ang) * dist * Math.cos(el));
      }
      starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
      var stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
        color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.9 }));
      scene.add(stars);
      twinkles.push({ mat: stars.material, base: 0.9, amp: 0.25, speed: 1.7 });
      // Prédios acesos dos dois lados, com janelinhas e telhado.
      var facadeCols = ["#3a4470", "#4a3a6a", "#2e4a6a", "#5a3a5a", "#33415e", "#6a4a3a", "#2e5a5a", "#54426e"];
      var facades = facadeCols.map(function (bg, fi) {
        return canvasTex(384, 768, function (ctx, w, h) {
          ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
          grain(ctx, w, h, ["rgba(255,255,255,.16)", "rgba(0,0,0,.22)"], 1600, 2.4, 0.5);
          var cols = 3 + (fi % 3), rows = 8 + (fi % 4);
          var cellW = w / cols, cellH = h / rows;
          for (var y = 0; y < rows; y++) {
            ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.fillRect(0, 8 + y * cellH, w, 5);
            ctx.fillStyle = "rgba(255,255,255,.13)"; ctx.fillRect(0, 13 + y * cellH, w, 3);
            if (fi % 3 === 1) { ctx.fillStyle = "rgba(255,255,255,.07)"; ctx.fillRect(0, y * cellH, w, cellH * 0.42); }
            for (var x = 0; x < cols; x++) {
              var lit = ((x * 7 + y * 13 + fi * 5) % 10) < 6;
              var wx = 14 + x * cellW, wy = 16 + y * cellH;
              var ww = cellW - 30, wh = cellH - 34;
              ctx.fillStyle = "#161c30"; ctx.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
              var wg = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
              if (lit) { wg.addColorStop(0, "#fff3c4"); wg.addColorStop(0.55, y % 3 ? "#ffd98a" : "#bfe6ff"); wg.addColorStop(1, "#e8a85c"); }
              else { wg.addColorStop(0, "#3d4c74"); wg.addColorStop(0.5, "#232f52"); wg.addColorStop(1, "#141c36"); }
              ctx.fillStyle = wg; ctx.fillRect(wx, wy, ww, wh);
              ctx.fillStyle = "rgba(255,255,255,.5)";
              ctx.beginPath(); ctx.moveTo(wx + 5, wy + wh); ctx.lineTo(wx + ww * 0.5, wy);
              ctx.lineTo(wx + ww * 0.72, wy); ctx.lineTo(wx + ww * 0.3, wy + wh); ctx.fill();
              ctx.fillStyle = "#161c30";
              ctx.fillRect(wx + ww / 2 - 2, wy, 4, wh); ctx.fillRect(wx, wy + wh / 2 - 2, ww, 4);
              if (fi % 2 === 0) { ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(wx - 7, wy + wh + 7, ww + 14, 7); }
              if ((x + y + fi) % 4 === 0) {
                ctx.fillStyle = "#aeb8c6"; ctx.fillRect(wx + ww - 18, wy + wh + 8, 22, 14);
                ctx.fillStyle = "#77828f"; ctx.fillRect(wx + ww - 15, wy + wh + 12, 16, 3);
                ctx.fillRect(wx + ww - 15, wy + wh + 17, 16, 3);
              }
            }
          }
          ctx.fillStyle = "rgba(0,0,0,.34)"; ctx.fillRect(0, h - 26, w, 26);
        });
      });
      facades.forEach(function (t) { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; });
      var roofMat = lam(0x232a45, { flatShading: true });
      for (i = 0; i < 64; i++) {
        var sp = spot(i, 64, 1.85, 3.1);
        if (!sp.ok) continue;
        if (onBridge(sp.s) && Math.abs(sp.side) < 2) continue;
        var bw = 9 + rnd() * 8, bh = 13 + rnd() * 24, bd = 9 + rnd() * 7;
        var fTex = facades[i % facades.length];
        var fMat = lam(0xffffff, { map: fTex, bumpMap: fTex, bumpScale: 0.35, roughness: 0.78, emissive: 0xffffff, emissiveMap: fTex, emissiveIntensity: 0.16 });
        var bld = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd),
          [fMat, fMat, roofMat, roofMat, fMat, fMat]);
        bld.position.set(sp.p.x, GROUND_Y + bh / 2, sp.p.z);
        bld.rotation.y = Math.atan2(sp.p.f.x, sp.p.f.z) + (rnd() - 0.5) * 0.35;
        scene.add(bld);
        var roof = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.7, 0.8, bd + 0.7), roofMat);
        roof.position.set(sp.p.x, GROUND_Y + bh + 0.4, sp.p.z);
        roof.rotation.y = bld.rotation.y;
        scene.add(roof);
        if (i % 4 === 0) {
          var tank = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 2.4, 10), lam(0x8a93a3));
          tank.position.set(sp.p.x + 2, GROUND_Y + bh + 1.9, sp.p.z);
          scene.add(tank);
        }
      }
      // Postes de luz com brilho, semáforos e placas de lojinha.
      var poleGeo = new THREE.CylinderGeometry(0.09, 0.13, 5.6, 7);
      poleGeo.translate(0, 2.8, 0);
      var lampPoles = [], lampGlow = [];
      for (i = 0; i < 52; i++) {
        s = (i / 52) * LAP + 3;
        if (onBridge(s)) continue;
        side = i % 2 ? 1 : -1;
        p = posAt(s, side * 1.28);
        lampPoles.push({ x: p.x, y: p.y - 0.6, z: p.z });
        lampGlow.push({ x: p.x - side * p.r.x * 1.1, y: p.y + 4.9, z: p.z - side * p.r.z * 1.1,
          color: i % 3 ? 0xffd98a : 0xbfe6ff });
      }
      addInstances(scene, poleGeo, lam(0x3a4458), lampPoles);
      addInstances(scene, new THREE.SphereGeometry(0.34, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xffffff }), lampGlow);
      var shopNames = [["PIZZA", "#ef476f"], ["SORVETE", "#3aa0ff"], ["LIVROS", "#2ec4a6"],
        ["BRINQUEDOS", "#9b5de5"], ["DOCES", "#ff8a3d"], ["FLORES", "#ff5d8f"]];
      for (i = 0; i < 12; i++) {
        var ssp = spot(i, 12, 1.55, 1.8);
        if (!ssp.ok) continue;
        var shop = new THREE.Group();
        var sbox = new THREE.Mesh(new THREE.BoxGeometry(8.5, 5.2, 6),
          lam([0x4a4470, 0x5a4a6a, 0x3a5a72][i % 3], { flatShading: true }));
        sbox.position.y = 2.6;
        shop.add(sbox);
        var vitrine = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.4, 0.25),
          new THREE.MeshBasicMaterial({ color: 0xffe9a8 }));
        vitrine.position.set(0, 1.7, 3.05);
        shop.add(vitrine);
        var signM = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.7, 0.3),
          lam(0xffffff, { map: textSignTex(shopNames[i % shopNames.length][0],
            shopNames[i % shopNames.length][1], "#ffffff") }));
        signM.position.set(0, 4.6, 3.1);
        shop.add(signM);
        var awn = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.18, 2.2),
          lam([0xff5d8f, 0xffc531, 0x2ec4a6][i % 3], { flatShading: true }));
        awn.position.set(0, 3.15, 3.9);
        awn.rotation.x = 0.42;
        shop.add(awn);
        shop.position.set(ssp.p.x, GROUND_Y, ssp.p.z);
        shop.rotation.y = Math.atan2(-ssp.side * ssp.p.r.x, -ssp.side * ssp.p.r.z);
        scene.add(shop);
      }
      for (i = 0; i < 8; i++) {
        var tsp = spot(i, 8, 1.3, 1.42);
        var tl = new THREE.Group();
        var tpole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 4.6, 7), lam(0x263238));
        tpole.position.y = 2.3;
        tl.add(tpole);
        var tbox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.7, 0.5), lam(0x1c242c));
        tbox.position.y = 4.9;
        tl.add(tbox);
        [0xff3b30, 0xffcc00, 0x2ee66b].forEach(function (col, li) {
          var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8),
            new THREE.MeshBasicMaterial({ color: li === i % 3 ? col : 0x3a3f47 }));
          bulb.position.set(0, 5.45 - li * 0.55, 0.28);
          tl.add(bulb);
        });
        tl.position.set(tsp.p.x, tsp.p.y - 0.6, tsp.p.z);
        tl.rotation.y = Math.atan2(-tsp.side * tsp.p.r.x, -tsp.side * tsp.p.r.z);
        scene.add(tl);
      }
      // Faixas de pedestre perto da largada e da ponte.
      [26, LAP * 0.34, LAP * 0.55, LAP * 0.8].forEach(function (cs) {
        for (var st = -3; st <= 3; st++) {
          var cp = posAt(cs, st * 0.24);
          var stripe = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.05, 3.4),
            lam(0xffffff));
          stripe.position.set(cp.x, cp.y + 0.04, cp.z);
          stripe.rotation.y = Math.atan2(cp.f.x, cp.f.z);
          scene.add(stripe);
        }
      });
    } else if (track === "fazenda") {
      // Morros verdes ao fundo.
      var hillTex = canvasTex(128, 128, function (ctx, w, h) {
        ctx.fillStyle = "#4da84c"; ctx.fillRect(0, 0, w, h);
        speckle(ctx, w, h, ["#3d8c3e", "#63c25e", "#8ed97a"], 800, 3);
      });
      var hillMat = lam(0xffffff, { map: hillTex, flatShading: true });
      [[-360, -210, 150, 62], [375, -150, 165, 70], [340, 255, 145, 58],
       [-375, 200, 170, 66], [55, -420, 185, 76], [-105, 415, 175, 64]].forEach(function (hs) {
        var hill = new THREE.Mesh(new THREE.ConeGeometry(hs[2], hs[3], 12), hillMat);
        hill.position.set(hs[0], GROUND_Y + hs[3] / 2 - 4, hs[1]);
        scene.add(hill);
      });
      // Árvores redondas e pinheiros dos dois lados.
      var trunkGeo = new THREE.CylinderGeometry(0.24, 0.4, 3.4, 7);
      trunkGeo.translate(0, 1.7, 0);
      var trunks = [], canopies = [], pines = [];
      for (i = 0; i < 84; i++) {
        var tsp2 = spot(i, 84, 1.5, 3.0);
        var sc = 0.8 + rnd() * 0.9;
        trunks.push({ x: tsp2.p.x, y: GROUND_Y, z: tsp2.p.z, scale: sc });
        if (i % 3 === 0) pines.push({ x: tsp2.p.x, y: GROUND_Y + 5.4 * sc, z: tsp2.p.z, scale: sc,
          color: [0x2e7d3f, 0x35914a, 0x27703a][i % 3] });
        else canopies.push({ x: tsp2.p.x, y: GROUND_Y + 4.6 * sc, z: tsp2.p.z, scale: sc,
          color: [0x57b84c, 0x6cc95e, 0x479e3e, 0x8ed97a][i % 4] });
      }
      addInstances(scene, trunkGeo, lam(0x8a5a36, { flatShading: true }), trunks);
      addInstances(scene, new THREE.SphereGeometry(2.5, 18, 14),
        lam(0xffffff, { map: leafTex(), bumpMap: leafTex(), bumpScale: 0.7, roughness: 0.95 }), canopies);
      addInstances(scene, new THREE.ConeGeometry(2.1, 5.6, 9),
        lam(0xffffff, { map: leafTex(), bumpMap: leafTex(), bumpScale: 0.6, roughness: 0.95 }), pines);
      // Cercas de madeira acompanhando a estrada.
      var fencePostGeo = new THREE.BoxGeometry(0.18, 1.25, 0.18);
      fencePostGeo.translate(0, 0.62, 0);
      var fencePosts = [], fenceRails = [];
      for (i = 0; i < 150; i++) {
        s = (i / 150) * LAP;
        if (onBridge(s)) continue;
        side = i % 2 ? 1 : -1;
        p = posAt(s, side * 1.38);
        var yaw = Math.atan2(p.f.x, p.f.z);
        fencePosts.push({ x: p.x, y: p.y - 0.75, z: p.z, yaw: yaw });
        fenceRails.push({ x: p.x, y: p.y - 0.18, z: p.z, yaw: yaw });
        fenceRails.push({ x: p.x, y: p.y - 0.62, z: p.z, yaw: yaw });
      }
      addInstances(scene, fencePostGeo, lam(0xa9744f, { flatShading: true }), fencePosts);
      addInstances(scene, new THREE.BoxGeometry(0.09, 0.14, 8.2),
        lam(0xb57f56, { flatShading: true }), fenceRails);
      // Fardos de feno e girassóis.
      var hayGeo = new THREE.CylinderGeometry(1.05, 1.05, 1.5, 12);
      hayGeo.rotateZ(Math.PI / 2);
      var hays = [];
      for (i = 0; i < 26; i++) {
        var hsp = spot(i, 26, 1.55, 2.6);
        hays.push({ x: hsp.p.x, y: GROUND_Y + 1.05, z: hsp.p.z, yaw: rnd() * 3, scale: 0.8 + rnd() * 0.6 });
      }
      addInstances(scene, hayGeo, lam(0xe8c95a, { flatShading: true }), hays);
      var sunStems = [], sunHeads = [];
      for (i = 0; i < 90; i++) {
        var usp = spot(i, 90, 1.42, 2.2);
        sunStems.push({ x: usp.p.x, y: GROUND_Y + 0.8, z: usp.p.z });
        sunHeads.push({ x: usp.p.x, y: GROUND_Y + 1.75, z: usp.p.z, yaw: rnd() * 3 });
      }
      addInstances(scene, new THREE.CylinderGeometry(0.05, 0.07, 1.7, 6), lam(0x3d8c3e), sunStems);
      addInstances(scene, new THREE.CylinderGeometry(0.42, 0.42, 0.14, 12),
        lam(0xffc531, { flatShading: true }), sunHeads);
      // Celeiro vermelho com silo, casinha e moinho girando.
      var barnAt = posAt(LAP * 0.16, -2.6);
      var barn = new THREE.Group();
      var barnBody = new THREE.Mesh(new THREE.BoxGeometry(13, 8, 10), lam(0xc0392b, { flatShading: true }));
      barnBody.position.y = 4;
      barn.add(barnBody);
      var barnRoof = new THREE.Mesh(new THREE.ConeGeometry(9.4, 5, 4), lam(0x7c4f2e, { flatShading: true }));
      barnRoof.position.y = 10.4;
      barnRoof.rotation.y = Math.PI / 4;
      barnRoof.scale.set(1.05, 1, 0.82);
      barn.add(barnRoof);
      var barnDoor = new THREE.Mesh(new THREE.BoxGeometry(4.6, 5.4, 0.3),
        lam(0xffffff, { map: textSignTex("X", "#a93226", "#ffffff") }));
      barnDoor.position.set(0, 2.7, 5.1);
      barn.add(barnDoor);
      var barnSign = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.9, 0.3),
        lam(0xffffff, { map: textSignTex("FAZENDA", "#7c4f2e", "#fff3c4") }));
      barnSign.position.set(0, 7.4, 5.15);
      barn.add(barnSign);
      var silo = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 12, 14), lam(0xc8d2dc, { flatShading: true }));
      silo.position.set(9.5, 6, -1);
      barn.add(silo);
      var siloTop = new THREE.Mesh(new THREE.SphereGeometry(2.2, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        lam(0xef476f, { flatShading: true }));
      siloTop.position.set(9.5, 12, -1);
      barn.add(siloTop);
      barn.position.set(barnAt.x, GROUND_Y, barnAt.z);
      barn.rotation.y = Math.atan2(barnAt.r.x, barnAt.r.z);
      scene.add(barn);
      var houseAt = posAt(LAP * 0.78, 2.5);
      var house = new THREE.Group();
      var houseBody = new THREE.Mesh(new THREE.BoxGeometry(9, 6, 8), lam(0xfff3d8, { flatShading: true }));
      houseBody.position.y = 3;
      house.add(houseBody);
      var houseRoof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 4.2, 4), lam(0xe07a3f, { flatShading: true }));
      houseRoof.position.y = 8;
      houseRoof.rotation.y = Math.PI / 4;
      house.add(houseRoof);
      [-2.4, 2.4].forEach(function (wx) {
        var win = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.7, 0.25),
          new THREE.MeshBasicMaterial({ color: 0xbfe6ff }));
        win.position.set(wx, 3.6, 4.05);
        house.add(win);
      });
      var hdoor = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.4, 0.25), lam(0x8a5a36));
      hdoor.position.set(0, 1.7, 4.05);
      house.add(hdoor);
      house.position.set(houseAt.x, GROUND_Y, houseAt.z);
      house.rotation.y = Math.atan2(-houseAt.r.x, -houseAt.r.z);
      scene.add(house);
      var millAt = posAt(LAP * 0.58, -2.4);
      var mill = new THREE.Group();
      var tower = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.5, 13, 8), lam(0x9aa7b4, { flatShading: true }));
      tower.position.y = 6.5;
      mill.add(tower);
      var blades = new THREE.Group();
      for (i = 0; i < 8; i++) {
        var blade = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.6, 0.08), lam(0xe8eef4, { flatShading: true }));
        blade.position.y = 2.5;
        var holder = new THREE.Group();
        holder.rotation.z = i * Math.PI / 4;
        holder.add(blade);
        blades.add(holder);
      }
      var hub = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), lam(0xef476f));
      blades.add(hub);
      blades.position.set(0, 12.6, 1.1);
      mill.add(blades);
      spinners.push({ obj: blades, axis: "z", speed: 0.9 });
      mill.position.set(millAt.x, GROUND_Y, millAt.z);
      mill.rotation.y = Math.atan2(millAt.r.x, millAt.r.z);
      scene.add(mill);
      // Vaquinhas e cavalinhos ao longe, simples e fofos.
      function farmAnimal(bodyColor, spotColor, isHorse) {
        var a = new THREE.Group();
        var bd = new THREE.Mesh(new THREE.SphereGeometry(1.25, 12, 10), lam(bodyColor, { flatShading: true }));
        bd.scale.set(1.35, 0.95, 0.85);
        bd.position.y = 1.55;
        a.add(bd);
        if (spotColor) [[-0.6, 1.9, 0.75], [0.7, 1.5, -0.8], [0.1, 2.2, 0.4]].forEach(function (sp2) {
          var patch = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), lam(spotColor));
          patch.scale.set(1, 0.8, 0.35);
          patch.position.set(sp2[0], sp2[1], sp2[2]);
          a.add(patch);
        });
        var hd = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), lam(bodyColor, { flatShading: true }));
        hd.scale.set(1.25, 0.9, 0.8);
        hd.position.set(1.85, isHorse ? 2.5 : 1.95, 0);
        a.add(hd);
        var muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), lam(0xffc9d4));
        muzzle.scale.set(1.1, 0.75, 0.9);
        muzzle.position.set(2.45, isHorse ? 2.3 : 1.75, 0);
        a.add(muzzle);
        [-1, 1].forEach(function (sd) {
          var ear = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.55, 7), lam(bodyColor, { flatShading: true }));
          ear.position.set(1.6, (isHorse ? 3.15 : 2.55), sd * 0.42);
          ear.rotation.x = sd * 0.5;
          a.add(ear);
          [-0.95, 0.95].forEach(function (lx) {
            var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 1.5, 8), lam(bodyColor));
            leg.position.set(lx, 0.75, sd * 0.55);
            a.add(leg);
          });
        });
        if (isHorse) {
          var mane = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.5, 0.28), lam(0x5a3a22, { flatShading: true }));
          mane.position.set(1.35, 2.75, 0);
          mane.rotation.z = -0.5;
          a.add(mane);
        }
        var tail = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 1.3, 7),
          lam(isHorse ? 0x5a3a22 : bodyColor));
        tail.position.set(-1.75, 1.7, 0);
        tail.rotation.z = 0.55;
        a.add(tail);
        return a;
      }
      for (i = 0; i < 14; i++) {
        var asp = spot(i, 14, 2.0, 3.4);
        var animal = i % 3 === 2
          ? farmAnimal([0xa9744f, 0x8a5a36, 0xd8c8b8][i % 3], null, true)
          : farmAnimal(0xffffff, [0x3a3a3a, 0xa9744f][i % 2], false);
        animal.position.set(asp.p.x, GROUND_Y, asp.p.z);
        animal.rotation.y = rnd() * Math.PI * 2;
        animal.scale.setScalar(0.95 + rnd() * 0.5);
        scene.add(animal);
      }

    } else if (track === "neve" || track === "deserto" || track === "tesouro") {
      // Pistas novas: neve e montanha, deserto e cânion, ilha do
      // tesouro. Cenário próprio e detalhado dos dois lados, objetos
      // repetidos instanciados. Arte toda nossa.
      var trunkG = new THREE.CylinderGeometry(0.24, 0.42, 3.6, 7); trunkG.translate(0, 1.8, 0);
      if (track === "neve") {
        [[-350,-220,160,88],[370,-160,175,96],[345,260,155,80],[-380,205,180,92],[40,-430,195,104],[-90,425,185,88]].forEach(function(hs){
          var mt = new THREE.Mesh(new THREE.ConeGeometry(hs[2], hs[3], 11), lam(0xeaf6ff,{flatShading:true}));
          mt.position.set(hs[0], GROUND_Y + hs[3]/2 - 4, hs[1]); scene.add(mt);
          var capTop = new THREE.Mesh(new THREE.ConeGeometry(hs[2]*0.42, hs[3]*0.42, 11), lam(0xffffff,{flatShading:true}));
          capTop.position.set(hs[0], GROUND_Y + hs[3]*0.79 - 4, hs[1]); scene.add(capTop);
        });
        var trunks=[], pines=[], snowCaps=[], snowBalls=[];
        for (i=0;i<96;i++){ var nsp=spot(i,96,1.5,3.2); var nsc=0.85+rnd()*1.0;
          trunks.push({x:nsp.p.x,y:GROUND_Y,z:nsp.p.z,scale:nsc});
          pines.push({x:nsp.p.x,y:GROUND_Y+5.6*nsc,z:nsp.p.z,scale:nsc,color:[0x1f6a4a,0x277a55,0x1a5c40][i%3]});
          snowCaps.push({x:nsp.p.x,y:GROUND_Y+8.1*nsc,z:nsp.p.z,scale:nsc});
        }
        addInstances(scene,trunkG,lam(0x6a4a2e,{flatShading:true}),trunks);
        addInstances(scene,new THREE.ConeGeometry(2.3,6.2,9),lam(0xffffff,{map:leafTex(),bumpMap:leafTex(),bumpScale:0.6,roughness:0.95}),pines);
        addInstances(scene,new THREE.ConeGeometry(1.15,2.4,9),lam(0xffffff,{flatShading:true}),snowCaps);
        for (i=0;i<16;i++){ var ssp2=spot(i,16,1.45,2.3); var sm=new THREE.Group();
          [[1.05,0.95],[0.78,2.35],[0.55,3.5]].forEach(function(b){ var ball=new THREE.Mesh(new THREE.SphereGeometry(b[0],12,10),lam(0xffffff)); ball.position.y=b[1]; sm.add(ball); });
          var carrot=new THREE.Mesh(new THREE.ConeGeometry(0.16,0.75,8),lam(0xff7a2e)); carrot.rotation.x=Math.PI/2; carrot.position.set(0,3.5,0.72); sm.add(carrot);
          [-1,1].forEach(function(sd){ var eye=new THREE.Mesh(new THREE.SphereGeometry(0.09,8,6),lam(0x20242c)); eye.position.set(sd*0.2,3.72,0.48); sm.add(eye);
            var arm=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.07,1.5,6),lam(0x6a4a2e)); arm.position.set(sd*1.05,2.6,0); arm.rotation.z=sd*1.05; sm.add(arm); });
          var scarf2=new THREE.Mesh(new THREE.TorusGeometry(0.55,0.16,8,16),lam([0xff5d8f,0x3aa0ff,0x2ec4a6][i%3])); scarf2.rotation.x=Math.PI/2; scarf2.position.y=3.02; sm.add(scarf2);
          sm.position.set(ssp2.p.x,GROUND_Y,ssp2.p.z); sm.rotation.y=Math.atan2(-ssp2.side*ssp2.p.r.x,-ssp2.side*ssp2.p.r.z); sm.scale.setScalar(0.85+rnd()*0.5); scene.add(sm);
        }
        for (i=0;i<7;i++){ var isp=spot(i*2+1,15,2.0,2.7); var ig=new THREE.Group();
          var dome=new THREE.Mesh(new THREE.SphereGeometry(3.4,16,10,0,Math.PI*2,0,Math.PI/2),lam(0xf4fbff,{flatShading:true})); ig.add(dome);
          var door=new THREE.Mesh(new THREE.BoxGeometry(1.5,1.7,1.8),lam(0xd8ecfa)); door.position.set(0,0.85,3.1); ig.add(door);
          var hole=new THREE.Mesh(new THREE.CircleGeometry(0.62,14),lam(0x2a4a66)); hole.position.set(0,0.85,4.02); ig.add(hole);
          ig.position.set(isp.p.x,GROUND_Y,isp.p.z); ig.rotation.y=Math.atan2(-isp.side*isp.p.r.x,-isp.side*isp.p.r.z); scene.add(ig);
        }
        var flakes=[]; for(i=0;i<240;i++){ var fsp3=spot(i,240,1.25,3.4); flakes.push(fsp3.p.x,GROUND_Y+1+rnd()*9,fsp3.p.z); }
        var flakeGeo=new THREE.BufferGeometry(); flakeGeo.setAttribute("position",new THREE.Float32BufferAttribute(flakes,3));
        var snowPts=new THREE.Points(flakeGeo,new THREE.PointsMaterial({color:0xffffff,size:0.5,transparent:true,opacity:0.95,depthWrite:false}));
        scene.add(snowPts); twinkles.push({mat:snowPts.material,base:0.9,amp:0.3,speed:1.4});
        [["NEVE","#3a7bd8"],["LAGO GELADO","#2a9dc8"],["ATALHO","#7c4dff"]].forEach(function(nm,ni){
          var nsp2=spot(ni*3+1,11,1.42,1.55); var nsign=new THREE.Group();
          var npost=new THREE.Mesh(new THREE.CylinderGeometry(0.12,0.15,3.2,7),lam(0x6a4a2e)); npost.position.y=1.6; nsign.add(npost);
          var nboard=new THREE.Mesh(new THREE.BoxGeometry(4.8,1.35,0.22),lam(0xffffff,{map:textSignTex(nm[0],nm[1],"#ffffff")})); nboard.position.y=3.3; nsign.add(nboard);
          nsign.position.set(nsp2.p.x,nsp2.p.y-0.7,nsp2.p.z); nsign.rotation.y=Math.atan2(-nsp2.side*nsp2.p.r.x,-nsp2.side*nsp2.p.r.z); scene.add(nsign);
        });
      } else if (track === "deserto") {
        [[-360,-215,170,72],[380,-155,185,82],[350,260,160,66],[-385,205,190,78],[45,-435,200,88],[-95,430,190,74]].forEach(function(hs,hi){
          var mesa=new THREE.Mesh(new THREE.CylinderGeometry(hs[2]*0.62,hs[2],hs[3],9),lam([0xc96f3f,0xb85c34,0xd9824e][hi%3],{flatShading:true}));
          mesa.position.set(hs[0],GROUND_Y+hs[3]/2-4,hs[1]); scene.add(mesa);
          var mesaTop=new THREE.Mesh(new THREE.CylinderGeometry(hs[2]*0.66,hs[2]*0.66,4,9),lam(0xe89a5a,{flatShading:true}));
          mesaTop.position.set(hs[0],GROUND_Y+hs[3]-2,hs[1]); scene.add(mesaTop);
        });
        var cactusTrunks=[], cactusArms=[], rocks=[], bones=[];
        for (i=0;i<80;i++){ var dsp=spot(i,80,1.45,3.1); var dsc=0.8+rnd()*1.1;
          cactusTrunks.push({x:dsp.p.x,y:GROUND_Y+2.1*dsc,z:dsp.p.z,scale:dsc,color:[0x2e9d5a,0x35b56a,0x27854e][i%3]});
          cactusArms.push({x:dsp.p.x+0.95*dsc,y:GROUND_Y+2.5*dsc,z:dsp.p.z,scale:dsc,color:[0x2e9d5a,0x35b56a][i%2]});
          cactusArms.push({x:dsp.p.x-0.95*dsc,y:GROUND_Y+1.9*dsc,z:dsp.p.z,scale:dsc*0.85,color:[0x35b56a,0x27854e][i%2]});
        }
        addInstances(scene,new THREE.CapsuleGeometry(0.55,3.2,4,10),lam(0xffffff,{flatShading:true}),cactusTrunks);
        addInstances(scene,new THREE.CapsuleGeometry(0.34,1.4,4,9),lam(0xffffff,{flatShading:true}),cactusArms);
        for (i=0;i<90;i++){ var rsp=spot(i,90,1.35,3.2); rocks.push({x:rsp.p.x,y:GROUND_Y+0.5,z:rsp.p.z,yaw:rnd()*3,scale:0.5+rnd()*1.5,color:[0xc96f3f,0xa85a36,0xe0a06a,0x8a6a52][i%4]}); }
        addInstances(scene,new THREE.DodecahedronGeometry(1.05,0),lam(0xffffff,{flatShading:true}),rocks);
        for (i=0;i<12;i++){ var osp=spot(i,12,1.9,2.6); var oasis=new THREE.Group();
          var pool=new THREE.Mesh(new THREE.CircleGeometry(4.6,20),lam(0x2ac8d8,{emissive:0x0a4a66})); pool.rotation.x=-Math.PI/2; pool.position.y=0.14; oasis.add(pool);
          for(var pi2=0;pi2<4;pi2++){ var pa=pi2/4*Math.PI*2+rnd(); var palm=new THREE.Group();
            var ptrunk=new THREE.Mesh(new THREE.CylinderGeometry(0.2,0.34,5.6,7),lam(0x8a5a36)); ptrunk.position.y=2.8; ptrunk.rotation.z=0.16; palm.add(ptrunk);
            for(var lf=0;lf<6;lf++){ var leaf=new THREE.Mesh(new THREE.ConeGeometry(0.5,3.6,6),lam(0x2e9d5a,{flatShading:true}));
              leaf.position.set(Math.cos(lf)*1.3,5.9,Math.sin(lf)*1.3); leaf.rotation.set(Math.sin(lf)*1.15,0,-Math.cos(lf)*1.15); palm.add(leaf); }
            palm.position.set(Math.cos(pa)*5.2,0,Math.sin(pa)*5.2); oasis.add(palm); }
          oasis.position.set(osp.p.x,GROUND_Y,osp.p.z); scene.add(oasis);
        }
        [["DESERTO","#c96f3f"],["CÂNION","#a85a36"],["OÁSIS","#2a9dc8"]].forEach(function(nm,ni){
          var nsp3=spot(ni*3+2,11,1.42,1.55); var nsign2=new THREE.Group();
          var npost2=new THREE.Mesh(new THREE.CylinderGeometry(0.12,0.15,3.2,7),lam(0x6a4a2e)); npost2.position.y=1.6; nsign2.add(npost2);
          var nboard2=new THREE.Mesh(new THREE.BoxGeometry(4.8,1.35,0.22),lam(0xffffff,{map:textSignTex(nm[0],nm[1],"#fff8e0")})); nboard2.position.y=3.3; nsign2.add(nboard2);
          nsign2.position.set(nsp3.p.x,nsp3.p.y-0.7,nsp3.p.z); nsign2.rotation.y=Math.atan2(-nsp3.side*nsp3.p.r.x,-nsp3.side*nsp3.p.r.z); scene.add(nsign2);
        });
      } else {
        // Ilha do tesouro: corais, conchas, palmeiras, barco pirata nosso,
        // baú do tesouro, moedas douradas e cachoeira.
        var corals=[], shells=[], coins=[];
        for (i=0;i<90;i++){ var tsp3=spot(i,90,1.4,3.0); corals.push({x:tsp3.p.x,y:GROUND_Y+0.9,z:tsp3.p.z,rz:(rnd()-0.5)*0.6,scale:0.7+rnd()*1.2,color:[0xff7a9c,0xff8a3d,0x9b5de5,0x2ec4a6][i%4]}); }
        addInstances(scene,new THREE.ConeGeometry(0.55,2.2,7),lam(0xffffff,{flatShading:true}),corals);
        for (i=0;i<80;i++){ var ssp3=spot(i,80,1.32,2.5); shells.push({x:ssp3.p.x,y:GROUND_Y+0.32,z:ssp3.p.z,yaw:rnd()*3,scale:0.6+rnd(),color:[0xffe3ec,0xfff1c8,0xd8f4ff][i%3]}); }
        addInstances(scene,new THREE.SphereGeometry(0.62,10,7,0,Math.PI*2,0,Math.PI/2),lam(0xffffff,{flatShading:true}),shells);
        for (i=0;i<70;i++){ var csp2=spot(i,70,1.38,2.2); coins.push({x:csp2.p.x,y:GROUND_Y+0.55,z:csp2.p.z,yaw:rnd()*3,scale:0.7+rnd()*0.7}); }
        addInstances(scene,new THREE.CylinderGeometry(0.5,0.5,0.12,14),lam(0xffc531,{flatShading:true,emissive:0x664d00}),coins);
        var ptrunks=[], pleaves=[];
        for (i=0;i<64;i++){ var psp=spot(i,64,1.55,3.1); var psc=0.85+rnd()*0.8;
          ptrunks.push({x:psp.p.x,y:GROUND_Y,z:psp.p.z,rz:0.14,scale:psc});
          for(var lf2=0;lf2<5;lf2++) pleaves.push({x:psp.p.x+Math.cos(lf2*1.26)*1.5*psc,y:GROUND_Y+6.1*psc,z:psp.p.z+Math.sin(lf2*1.26)*1.5*psc,rz:Math.cos(lf2*1.26)*1.1,rx:-Math.sin(lf2*1.26)*1.1,scale:psc,color:[0x2e9d5a,0x35b56a][lf2%2]});
        }
        var palmTrunkG=new THREE.CylinderGeometry(0.2,0.36,6.2,7); palmTrunkG.translate(0,3.1,0);
        addInstances(scene,palmTrunkG,lam(0x8a5a36,{flatShading:true}),ptrunks);
        addInstances(scene,new THREE.ConeGeometry(0.55,3.8,6),lam(0xffffff,{flatShading:true}),pleaves);
        // Barco pirata nosso, ancorado ao fundo.
        var ship=new THREE.Group();
        var hull=new THREE.Mesh(new THREE.BoxGeometry(20,5.5,7),lam(0x7c4f2e,{flatShading:true})); hull.position.y=2.6; ship.add(hull);
        var bow=new THREE.Mesh(new THREE.ConeGeometry(3.6,9,4),lam(0x8a5a36,{flatShading:true})); bow.rotation.z=-Math.PI/2; bow.rotation.y=Math.PI/4; bow.position.set(13.5,2.6,0); ship.add(bow);
        [-5,3].forEach(function(mx){ var mast=new THREE.Mesh(new THREE.CylinderGeometry(0.32,0.42,17,8),lam(0x6a4a2e)); mast.position.set(mx,12,0); ship.add(mast);
          var sail=new THREE.Mesh(new THREE.PlaneGeometry(7.5,8.5),lam(0xfff6e8,{side:THREE.DoubleSide})); sail.position.set(mx,13.5,0.4); ship.add(sail);
          var flag2=new THREE.Mesh(new THREE.BoxGeometry(3.4,2,0.12),lam(0x263238)); flag2.position.set(mx+1.8,20.6,0); ship.add(flag2); });
        var cabin=new THREE.Mesh(new THREE.BoxGeometry(5.5,4.2,6.2),lam(0x9a653f,{flatShading:true})); cabin.position.set(-8.5,7.4,0); ship.add(cabin);
        ship.position.set(-285,GROUND_Y+0.5,-235); ship.rotation.y=0.7; scene.add(ship);
        // Baús do tesouro abertos com moedas.
        for (i=0;i<10;i++){ var bsp=spot(i,10,1.6,2.3); var chest=new THREE.Group();
          var cbox=new THREE.Mesh(new THREE.BoxGeometry(2.5,1.4,1.7),lam(0x7c4f2e,{flatShading:true})); cbox.position.y=0.7; chest.add(cbox);
          var lid=new THREE.Mesh(new THREE.CylinderGeometry(0.88,0.88,2.5,10,1,false,0,Math.PI),lam(0x8a5a36,{flatShading:true}));
          lid.rotation.z=Math.PI/2; lid.rotation.y=Math.PI/2; lid.position.set(0,1.45,-0.85); lid.rotation.x=-0.9; chest.add(lid);
          var gold=new THREE.Mesh(new THREE.SphereGeometry(0.95,12,8),lam(0xffc531,{emissive:0x664d00,flatShading:true}));
          gold.scale.set(1.15,0.5,0.75); gold.position.y=1.5; chest.add(gold);
          chest.position.set(bsp.p.x,GROUND_Y,bsp.p.z); chest.rotation.y=Math.atan2(-bsp.side*bsp.p.r.x,-bsp.side*bsp.p.r.z); scene.add(chest);
        }
        [["TESOURO","#c98a1e"],["CORAL","#ff7a9c"],["ATALHO","#2a9dc8"]].forEach(function(nm,ni){
          var nsp4=spot(ni*3+1,11,1.42,1.55); var nsign3=new THREE.Group();
          var npost3=new THREE.Mesh(new THREE.CylinderGeometry(0.12,0.15,3.2,7),lam(0x6a4a2e)); npost3.position.y=1.6; nsign3.add(npost3);
          var nboard3=new THREE.Mesh(new THREE.BoxGeometry(4.8,1.35,0.22),lam(0xffffff,{map:textSignTex(nm[0],nm[1],"#ffffff")})); nboard3.position.y=3.3; nsign3.add(nboard3);
          nsign3.position.set(nsp4.p.x,nsp4.p.y-0.7,nsp4.p.z); nsign3.rotation.y=Math.atan2(-nsp4.side*nsp4.p.r.x,-nsp4.side*nsp4.p.r.z); scene.add(nsign3);
        });
      }
    } else if (track === "vulcao" || track === "gelo" || track === "dino" || track === "espaco") {
      // Pistas novas (21/12/2026): vulcao, cidade de gelo, vale dos
      // dinossauros e espaco estrelado. Arte toda nossa, objetos
      // repetidos instanciados para nao pesar no celular.
      function signRow(names, bg, fg) {
        names.forEach(function (nm, ni) {
          var sp2 = spot(ni * 3 + 1, 11, 1.42, 1.55);
          var sg = new THREE.Group();
          var post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 3.2, 7), lam(0x6a4a2e));
          post.position.y = 1.6; sg.add(post);
          var board = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.35, 0.22),
            lam(0xffffff, { map: textSignTex(nm, bg, fg) }));
          board.position.y = 3.3; sg.add(board);
          sg.position.set(sp2.p.x, sp2.p.y - 0.7, sp2.p.z);
          sg.rotation.y = Math.atan2(-sp2.side * sp2.p.r.x, -sp2.side * sp2.p.r.z);
          scene.add(sg);
        });
      }
      function starField(n, size, col) {
        var pos = [];
        for (var si = 0; si < n; si++) {
          var ang = rnd() * Math.PI * 2, el = 0.18 + rnd() * 1.2, dist = 470;
          pos.push(Math.cos(ang) * dist * Math.cos(el), Math.sin(el) * dist * 0.62 + 26,
            Math.sin(ang) * dist * Math.cos(el));
        }
        var g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        var pts = new THREE.Points(g, new THREE.PointsMaterial({
          color: col, size: size, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.95 }));
        scene.add(pts);
        twinkles.push({ mat: pts.material, base: 0.92, amp: 0.3, speed: 1.9 });
      }
      if (track === "vulcao") {
        // Vulcao gigante no meio, com lava de mentirinha brilhando.
        var cone = new THREE.Mesh(new THREE.ConeGeometry(88, 118, 13), lam(0x6a4442, { flatShading: true }));
        cone.position.set(0, GROUND_Y + 55, 0); scene.add(cone);
        var crater = new THREE.Mesh(new THREE.CylinderGeometry(17, 24, 9, 13),
          lam(0xff6a2a, { emissive: 0xa83a00, flatShading: true }));
        crater.position.set(0, GROUND_Y + 112, 0); scene.add(crater);
        var lavaFall = new THREE.Mesh(new THREE.BoxGeometry(7, 62, 2.2),
          lam(0xff7a2e, { emissive: 0xb84a00, flatShading: true }));
        lavaFall.position.set(34, GROUND_Y + 72, 30); lavaFall.rotation.z = 0.62; lavaFall.rotation.y = 0.7;
        scene.add(lavaFall);
        twinkles.push({ mat: crater.material, base: 1, amp: 0.15, speed: 1.2 });
        var vrocks = [], vcrystals = [], vtrees = [];
        for (i = 0; i < 110; i++) { var vsp = spot(i, 110, 1.38, 3.2);
          vrocks.push({ x: vsp.p.x, y: GROUND_Y + 0.6, z: vsp.p.z, yaw: rnd() * 3, scale: 0.6 + rnd() * 1.8,
            color: [0x5a3a3a, 0x7a4a42, 0x4a3236, 0x8a5a4a][i % 4] }); }
        addInstances(scene, new THREE.DodecahedronGeometry(1.15, 0), lam(0xffffff, { flatShading: true }), vrocks);
        for (i = 0; i < 46; i++) { var vcsp = spot(i, 46, 1.4, 2.6);
          vcrystals.push({ x: vcsp.p.x, y: GROUND_Y + 1.0, z: vcsp.p.z, rz: (rnd() - 0.5) * 0.7,
            scale: 0.7 + rnd() * 1.2, color: [0xff8a3d, 0xffc531, 0xff6a5e][i % 3] }); }
        addInstances(scene, new THREE.ConeGeometry(0.55, 2.4, 6),
          lam(0xffffff, { flatShading: true, emissive: 0x552200 }), vcrystals);
        for (i = 0; i < 54; i++) { var vtsp = spot(i, 54, 1.6, 3.1);
          vtrees.push({ x: vtsp.p.x, y: GROUND_Y + 3.4, z: vtsp.p.z, scale: 0.8 + rnd() * 0.9,
            color: [0x3a2c2c, 0x4a3434][i % 2] }); }
        addInstances(scene, new THREE.ConeGeometry(1.7, 7, 7), lam(0xffffff, { flatShading: true }), vtrees);
        // Fagulhas subindo perto da pista.
        var sparks = [];
        for (i = 0; i < 200; i++) { var ssp4 = spot(i, 200, 1.3, 3.2);
          sparks.push(ssp4.p.x, GROUND_Y + 1 + rnd() * 10, ssp4.p.z); }
        var sparkGeo = new THREE.BufferGeometry();
        sparkGeo.setAttribute("position", new THREE.Float32BufferAttribute(sparks, 3));
        var sparkPts = new THREE.Points(sparkGeo, new THREE.PointsMaterial({
          color: 0xffb36b, size: 0.55, transparent: true, opacity: 0.95, depthWrite: false }));
        scene.add(sparkPts);
        twinkles.push({ mat: sparkPts.material, base: 0.9, amp: 0.45, speed: 2.8 });
        signRow(["VULCÃO", "LAVA", "SUBIDA"], "#7a2e1e", "#ffe3c2");
      } else if (track === "gelo") {
        // Predios de gelo acesos, cristais e pinheiros nevados.
        var gfacades = ["#bfe6fa", "#a8d8f2", "#d8f2ff"].map(function (bg, fi) {
          return canvasTex(128, 256, function (ctx, w, h) {
            ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
            for (var y = 0; y < 10; y++) for (var x = 0; x < 4; x++) {
              var lit = ((x * 7 + y * 11 + fi * 3) % 10) < 6;
              ctx.fillStyle = lit ? (y % 3 ? "#ffd98a" : "#ffffff") : "#7fb8dc";
              ctx.fillRect(12 + x * 28, 14 + y * 24, 17, 14);
            }
          });
        });
        gfacades.forEach(function (tx) { tx.wrapS = tx.wrapT = THREE.ClampToEdgeWrapping; });
        for (i = 0; i < 56; i++) {
          var gsp = spot(i, 56, 1.95, 3.2);
          var gw = 9 + rnd() * 8, gh = 14 + rnd() * 26, gd = 9 + rnd() * 7;
          var gb = new THREE.Mesh(new THREE.BoxGeometry(gw, gh, gd),
            lam(0xffffff, { map: gfacades[i % gfacades.length] }));
          gb.position.set(gsp.p.x, GROUND_Y + gh / 2, gsp.p.z);
          gb.rotation.y = Math.atan2(gsp.p.f.x, gsp.p.f.z) + (rnd() - 0.5) * 0.35;
          scene.add(gb);
          var groof = new THREE.Mesh(new THREE.ConeGeometry(gw * 0.72, 4.5, 4), lam(0xffffff, { flatShading: true }));
          groof.position.set(gsp.p.x, GROUND_Y + gh + 2.2, gsp.p.z);
          groof.rotation.y = gb.rotation.y + Math.PI / 4;
          scene.add(groof);
        }
        var gcrystals = [], gpines = [], gtrunks = [];
        for (i = 0; i < 70; i++) { var gcsp = spot(i, 70, 1.38, 2.7);
          gcrystals.push({ x: gcsp.p.x, y: GROUND_Y + 1.1, z: gcsp.p.z, rz: (rnd() - 0.5) * 0.65,
            scale: 0.7 + rnd() * 1.4, color: [0x9ad8ff, 0xc8f2ff, 0x6fd3ff][i % 3] }); }
        addInstances(scene, new THREE.ConeGeometry(0.6, 2.8, 6),
          lam(0xffffff, { flatShading: true, emissive: 0x224a66 }), gcrystals);
        for (i = 0; i < 72; i++) { var gpsp = spot(i, 72, 1.55, 3.1); var gsc = 0.8 + rnd() * 0.9;
          gtrunks.push({ x: gpsp.p.x, y: GROUND_Y, z: gpsp.p.z, scale: gsc });
          gpines.push({ x: gpsp.p.x, y: GROUND_Y + 5.4 * gsc, z: gpsp.p.z, scale: gsc,
            color: [0x2a7a8c, 0x3590a5, 0xeaf8ff][i % 3] }); }
        var gtrunkG = new THREE.CylinderGeometry(0.24, 0.42, 3.6, 7); gtrunkG.translate(0, 1.8, 0);
        addInstances(scene, gtrunkG, lam(0x5a7a94, { flatShading: true }), gtrunks);
        addInstances(scene, new THREE.ConeGeometry(2.3, 6.2, 9), lam(0xffffff, { map: leafTex(), bumpMap: leafTex(), bumpScale: 0.6, roughness: 0.95 }), gpines);
        // Faixa de gelo brilhante sobre a pista: e onde escorrega.
        var iceTex = canvasTex(128, 128, function (ctx, w, h) {
          ctx.fillStyle = "rgba(190,232,255,.85)"; ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 3;
          for (var j = 0; j < 9; j++) { ctx.beginPath();
            ctx.moveTo((j * 47) % w, (j * 31) % h); ctx.lineTo((j * 47 + 44) % w, (j * 31 + 58) % h); ctx.stroke(); }
        });
        scene.add(ribbon(-ROAD_HALF, ROAD_HALF, {
          followBridge: true, uvScale: 9, yOff: 0.022,
          material: lam(0xffffff, { map: iceTex, transparent: true, opacity: 0.5 }),
        }));
        var gflakes = [];
        for (i = 0; i < 220; i++) { var gfsp = spot(i, 220, 1.25, 3.4);
          gflakes.push(gfsp.p.x, GROUND_Y + 1 + rnd() * 9, gfsp.p.z); }
        var gflakeGeo = new THREE.BufferGeometry();
        gflakeGeo.setAttribute("position", new THREE.Float32BufferAttribute(gflakes, 3));
        var gflakePts = new THREE.Points(gflakeGeo, new THREE.PointsMaterial({
          color: 0xffffff, size: 0.5, transparent: true, opacity: 0.95, depthWrite: false }));
        scene.add(gflakePts);
        twinkles.push({ mat: gflakePts.material, base: 0.9, amp: 0.3, speed: 1.4 });
        signRow(["GELO", "ESCORREGA", "CRISTAL"], "#2a7ab8", "#ffffff");
      } else if (track === "dino") {
        // Dinossauros de enfeite olhando a corrida, arte nossa.
        function dino(bodyCol, bellyCol, big) {
          var g = new THREE.Group();
          var body = new THREE.Mesh(new THREE.SphereGeometry(3.1, 13, 10), lam(bodyCol, { flatShading: true }));
          body.scale.set(1.45, 1, 0.95); body.position.y = 4.4; g.add(body);
          var belly = new THREE.Mesh(new THREE.SphereGeometry(2.5, 12, 9), lam(bellyCol, { flatShading: true }));
          belly.scale.set(1.35, 0.85, 0.8); belly.position.set(0.4, 3.8, 0); g.add(belly);
          var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.25, 6.4, 9), lam(bodyCol, { flatShading: true }));
          neck.position.set(4.6, 7.6, 0); neck.rotation.z = -0.5; g.add(neck);
          var head = new THREE.Mesh(new THREE.SphereGeometry(1.35, 12, 9), lam(bodyCol, { flatShading: true }));
          head.scale.set(1.35, 0.9, 0.9); head.position.set(6.6, 10.4, 0); g.add(head);
          [-1, 1].forEach(function (sd) {
            var eye = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), lam(0x20242c));
            eye.position.set(7.3, 10.8, sd * 0.85); g.add(eye);
            var cheek = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), lam(0xffb3c8));
            cheek.position.set(6.9, 10.1, sd * 1.05); g.add(cheek);
          });
          var tail = new THREE.Mesh(new THREE.ConeGeometry(1.5, 8.5, 9), lam(bodyCol, { flatShading: true }));
          tail.position.set(-6.4, 4.6, 0); tail.rotation.z = 1.85; g.add(tail);
          [[2.6, 1.5], [2.6, -1.5], [-2.6, 1.5], [-2.6, -1.5]].forEach(function (lg) {
            var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 4.2, 9), lam(bodyCol, { flatShading: true }));
            leg.position.set(lg[0], 2.1, lg[1]); g.add(leg);
          });
          for (var pi = 0; pi < 6; pi++) {
            var plate = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.9, 6), lam(0xffd93b, { flatShading: true }));
            plate.position.set(3.4 - pi * 1.5, 7.3 - Math.abs(pi - 2.5) * 0.35, 0);
            g.add(plate);
          }
          g.scale.setScalar(big);
          return g;
        }
        var dinoCols = [[0x57b84c, 0xd8f2c8], [0xff9f45, 0xffe3c2], [0x4da3ff, 0xd8ecff],
                        [0xff7a9c, 0xffe3ec], [0x9b5de5, 0xe8dcff], [0x2ec4a6, 0xd8f7ee]];
        for (i = 0; i < 12; i++) {
          var dsp2 = spot(i, 12, 2.3, 3.3);
          var dn = dino(dinoCols[i % 6][0], dinoCols[i % 6][1], 0.75 + rnd() * 0.65);
          dn.position.set(dsp2.p.x, GROUND_Y, dsp2.p.z);
          dn.rotation.y = Math.atan2(-dsp2.side * dsp2.p.r.x, -dsp2.side * dsp2.p.r.z) + Math.PI / 2;
          scene.add(dn);
        }
        // Ovos de dinossauro e samambaias gigantes.
        var eggs = [], ferns = [], dtrunks = [];
        for (i = 0; i < 60; i++) { var esp = spot(i, 60, 1.42, 2.5);
          eggs.push({ x: esp.p.x, y: GROUND_Y + 0.85, z: esp.p.z, scale: 0.7 + rnd() * 0.7,
            color: [0xfff1c8, 0xd8f2c8, 0xffe3ec][i % 3] }); }
        addInstances(scene, new THREE.SphereGeometry(0.95, 11, 9), lam(0xffffff, { flatShading: true }), eggs);
        for (i = 0; i < 96; i++) { var fsp3 = spot(i, 96, 1.5, 3.2); var fsc = 0.9 + rnd() * 1.2;
          dtrunks.push({ x: fsp3.p.x, y: GROUND_Y, z: fsp3.p.z, scale: fsc });
          ferns.push({ x: fsp3.p.x, y: GROUND_Y + 5.6 * fsc, z: fsp3.p.z, scale: fsc,
            color: [0x2e9d5a, 0x57b84c, 0x35b56a][i % 3] }); }
        var dtrunkG = new THREE.CylinderGeometry(0.3, 0.55, 5.2, 8); dtrunkG.translate(0, 2.6, 0);
        addInstances(scene, dtrunkG, lam(0x7a5a3a, { flatShading: true }), dtrunks);
        addInstances(scene, new THREE.SphereGeometry(3.0, 11, 8), lam(0xffffff, { map: leafTex(), bumpMap: leafTex(), bumpScale: 0.7, roughness: 0.95 }), ferns);
        signRow(["DINOS", "VALE", "OVOS"], "#3a7a2e", "#f6fbe0");
      } else {
        // Espaco estrelado: estrelas, planetas com anel, foguetes e
        // tuneis de luz sobre a pista flutuante.
        starField(650, 2.6, 0xffffff);
        starField(220, 3.6, 0xffe9a8);
        var planetCols = [0xff8a5e, 0x6fd3ff, 0xff7a9c, 0x9b5de5, 0x57e6a8, 0xffc531];
        [[-320, 120, -300, 46], [340, 150, -260, 36], [300, 95, 320, 52],
         [-340, 140, 280, 34], [40, 185, -430, 58], [-80, 165, 440, 40]].forEach(function (pl, pi3) {
          var planet = new THREE.Mesh(new THREE.SphereGeometry(pl[3], 20, 15),
            lam(planetCols[pi3 % 6], { flatShading: true, emissive: 0x222244 }));
          planet.position.set(pl[0], pl[1], pl[2]); scene.add(planet);
          var band = new THREE.Mesh(new THREE.TorusGeometry(pl[3] * 1.45, pl[3] * 0.14, 8, 36),
            lam(0xffe9a8, { flatShading: true, transparent: true, opacity: 0.85 }));
          band.position.copy(planet.position);
          band.rotation.x = Math.PI / 2.4; band.rotation.y = pi3 * 0.5;
          scene.add(band);
          spinners.push({ obj: band, axis: "y", speed: 0.12 + pi3 * 0.03 });
        });
        // Foguetes de enfeite voando ao redor.
        for (i = 0; i < 9; i++) {
          var rsp2 = spot(i, 9, 2.4, 3.4);
          var rocket = new THREE.Group();
          var rbody = new THREE.Mesh(new THREE.CapsuleGeometry(1.15, 3.6, 5, 11), lam(0xf2f4ff, { flatShading: true }));
          rocket.add(rbody);
          var rnose = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.2, 11), lam(0xef476f, { flatShading: true }));
          rnose.position.y = 3.6; rocket.add(rnose);
          var rwin = new THREE.Mesh(new THREE.CircleGeometry(0.55, 14), lam(0x3aa0ff, { emissive: 0x114466 }));
          rwin.position.set(0, 1.1, 1.14); rocket.add(rwin);
          [-1, 1].forEach(function (sd) {
            var fin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.9, 1.3), lam(0xef476f, { flatShading: true }));
            fin.position.set(sd * 1.35, -2.1, 0); fin.rotation.z = sd * 0.4; rocket.add(fin);
          });
          var flame = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2.6, 9),
            lam(0xffb36b, { emissive: 0xa84a00, flatShading: true }));
          flame.position.y = -3.9; flame.rotation.x = Math.PI; rocket.add(flame);
          rocket.position.set(rsp2.p.x, GROUND_Y + 14 + rnd() * 12, rsp2.p.z);
          rocket.rotation.z = 0.5; rocket.rotation.y = rnd() * Math.PI * 2;
          scene.add(rocket);
          spinners.push({ obj: rocket, axis: "y", speed: 0.35 + rnd() * 0.3 });
        }
        // Cristais flutuantes e arcos de luz (tunel de luz).
        var ecrystals = [];
        for (i = 0; i < 64; i++) { var ecsp = spot(i, 64, 1.45, 2.9);
          ecrystals.push({ x: ecsp.p.x, y: GROUND_Y + 3 + rnd() * 7, z: ecsp.p.z,
            rz: (rnd() - 0.5) * 0.8, scale: 0.7 + rnd() * 1.2,
            color: [0x9ad8ff, 0xc8a8ff, 0x8affd8, 0xffb3e0][i % 4] }); }
        addInstances(scene, new THREE.OctahedronGeometry(1.0),
          lam(0xffffff, { flatShading: true, emissive: 0x333366 }), ecrystals);
        for (i = 0; i < 8; i++) {
          var asp2 = LAP * (0.3 + i * 0.024);
          var ap2 = posAt(asp2, 0);
          var arch2 = new THREE.Mesh(new THREE.TorusGeometry(ROAD_HALF + 2.4, 0.42, 8, 26, Math.PI),
            new THREE.MeshBasicMaterial({ color: [0x6fd3ff, 0x9b5de5, 0xff7ac8, 0x8affd8][i % 4],
              transparent: true, opacity: 0.8 }));
          arch2.position.set(ap2.x, ap2.y - 0.3, ap2.z);
          arch2.rotation.y = Math.atan2(ap2.f.x, ap2.f.z);
          scene.add(arch2);
        }
        signRow(["ESPAÇO", "PLANETAS", "ESTRELAS"], "#2c2c72", "#e8eeff");
      }
    } else {
      // Floresta encantada: árvores grandes, cogumelos, flores,
      // cachoeira, túnel de árvores, luzinhas e vaga-lumes.
      var trunkGeo2 = new THREE.CylinderGeometry(0.5, 0.95, 7.5, 8);
      trunkGeo2.translate(0, 3.75, 0);
      var trunks2 = [], canopies2 = [], canopies3 = [];
      for (i = 0; i < 96; i++) {
        var fsp = spot(i, 96, 1.55, 3.3);
        var sc2 = 0.85 + rnd() * 1.15;
        trunks2.push({ x: fsp.p.x, y: GROUND_Y, z: fsp.p.z, scale: sc2 });
        canopies2.push({ x: fsp.p.x, y: GROUND_Y + 8.6 * sc2, z: fsp.p.z, scale: sc2,
          color: [0x2e9d5a, 0x35b56a, 0x27854e, 0x57c98a][i % 4] });
        canopies3.push({ x: fsp.p.x + (rnd() - 0.5) * 3, y: GROUND_Y + 10.6 * sc2,
          z: fsp.p.z + (rnd() - 0.5) * 3, scale: sc2 * 0.72,
          color: [0x7fd8a8, 0x57c98a, 0xa8e8b8][i % 3] });
      }
      addInstances(scene, trunkGeo2, lam(0x6a4a2e, { flatShading: true }), trunks2);
      addInstances(scene, new THREE.SphereGeometry(3.6, 20, 15),
        lam(0xffffff, { map: leafTex(), bumpMap: leafTex(), bumpScale: 0.8, roughness: 0.95 }), canopies2);
      addInstances(scene, new THREE.SphereGeometry(2.7, 18, 14),
        lam(0xffffff, { map: leafTex(), bumpMap: leafTex(), bumpScale: 0.8, roughness: 0.95 }), canopies3);
      var mushStems = [], mushCaps = [];
      for (i = 0; i < 80; i++) {
        var msp = spot(i, 80, 1.36, 2.4);
        var ms = 0.6 + rnd() * 1.5;
        mushStems.push({ x: msp.p.x, y: GROUND_Y + 0.55 * ms, z: msp.p.z, scale: ms });
        mushCaps.push({ x: msp.p.x, y: GROUND_Y + 1.15 * ms, z: msp.p.z, scale: ms,
          color: [0xef476f, 0xff8a3d, 0x9b5de5, 0x3aa0ff, 0xff5d8f][i % 5] });
      }
      addInstances(scene, new THREE.CylinderGeometry(0.3, 0.42, 1.1, 9), lam(0xfff6e8), mushStems);
      addInstances(scene, new THREE.SphereGeometry(0.85, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        lam(0xffffff, { flatShading: true }), mushCaps);
      var flowerStems = [], flowerHeads = [];
      for (i = 0; i < 160; i++) {
        var flsp = spot(i, 160, 1.3, 2.6);
        flowerStems.push({ x: flsp.p.x, y: GROUND_Y + 0.4, z: flsp.p.z });
        flowerHeads.push({ x: flsp.p.x, y: GROUND_Y + 0.88, z: flsp.p.z,
          color: [0xff5d8f, 0xffc531, 0x9b5de5, 0xff8a3d, 0xffffff, 0x6fd3ff][i % 6] });
      }
      addInstances(scene, new THREE.CylinderGeometry(0.035, 0.05, 0.85, 5), lam(0x2e9d5a), flowerStems);
      addInstances(scene, new THREE.SphereGeometry(0.24, 8, 6),
        lam(0xffffff, { flatShading: true }), flowerHeads);
      // Cristais brilhantes.
      var crystals = [];
      for (i = 0; i < 34; i++) {
        var csp = spot(i, 34, 1.45, 2.7);
        crystals.push({ x: csp.p.x, y: GROUND_Y + 0.9, z: csp.p.z, rz: (rnd() - 0.5) * 0.7,
          scale: 0.7 + rnd() * 1.1, color: [0x6fd3ff, 0xc8a8ff, 0x8affd8][i % 3] });
      }
      addInstances(scene, new THREE.ConeGeometry(0.5, 2.1, 6),
        lam(0xffffff, { flatShading: true, emissive: 0x224455 }), crystals);
      // Cachoeira caindo da pedra para a lagoa da ponte.
      var fallAt = posAt(LAP * 0.425, -2.9);
      var cliff = new THREE.Group();
      for (i = 0; i < 7; i++) {
        var rock = new THREE.Mesh(new THREE.SphereGeometry(4.5 - i * 0.35, 9, 7),
          lam([0x7a8a7a, 0x6a7a6e, 0x8a9a84][i % 3], { flatShading: true }));
        rock.scale.set(1.25, 0.95, 1);
        rock.position.set((i % 3 - 1) * 4.4, 3 + Math.floor(i / 3) * 4.6, (i % 2) * 2.5);
        cliff.add(rock);
      }
      var fallTex = canvasTex(128, 256, function (ctx, w, h) {
        ctx.fillStyle = "rgba(140,225,255,.55)"; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "rgba(255,255,255,.8)";
        for (var j = 0; j < 26; j++) ctx.fillRect((j * 37) % w, (j * 61) % h, 5, 42);
      });
      var fall = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 13.5),
        new THREE.MeshBasicMaterial({ map: fallTex, transparent: true, opacity: 0.85,
          side: THREE.DoubleSide, depthWrite: false }));
      fall.position.set(0, 6.2, 4.6);
      fall.rotation.x = 0.16;
      cliff.add(fall);
      spinners.push({ tex: fallTex, speed: 0.85 });
      var foam = new THREE.Mesh(new THREE.CircleGeometry(4.6, 18),
        new THREE.MeshBasicMaterial({ color: 0xeaffff, transparent: true, opacity: 0.75 }));
      foam.rotation.x = -Math.PI / 2;
      foam.position.set(0, 0.25, 6.4);
      cliff.add(foam);
      cliff.position.set(fallAt.x, GROUND_Y, fallAt.z);
      cliff.rotation.y = Math.atan2(fallAt.r.x, fallAt.r.z);
      scene.add(cliff);
      // Arco-íris ao fundo.
      [0xff5d8f, 0xffc531, 0x57b84c, 0x3aa0ff].forEach(function (col, ri) {
        var arc = new THREE.Mesh(new THREE.TorusGeometry(150 - ri * 7, 3.4, 8, 40, Math.PI),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, fog: false }));
        arc.position.set(-40, 6, -330);
        scene.add(arc);
      });
      // Túnel de árvores com luzinhas sobre a pista.
      var archMat = lam(0x6a4a2e, { flatShading: true });
      var bulbItems = [];
      for (i = 0; i < 7; i++) {
        var as = LAP * (0.08 + i * 0.022);
        var ap = posAt(as, 0);
        var arch = new THREE.Mesh(new THREE.TorusGeometry(ROAD_HALF + 2.6, 0.55, 8, 22, Math.PI), archMat);
        arch.position.set(ap.x, ap.y - 0.4, ap.z);
        arch.rotation.y = Math.atan2(ap.f.x, ap.f.z);
        scene.add(arch);
        var canopyTop = new THREE.Mesh(new THREE.SphereGeometry(4.6, 10, 8),
          lam([0x2e9d5a, 0x35b56a][i % 2], { flatShading: true }));
        canopyTop.scale.set(1.9, 0.62, 1);
        canopyTop.position.set(ap.x, ap.y + ROAD_HALF + 2.4, ap.z);
        canopyTop.rotation.y = arch.rotation.y;
        scene.add(canopyTop);
        for (var bi = 0; bi <= 8; bi++) {
          var ba = bi / 8 * Math.PI;
          var blat = Math.cos(ba) * (ROAD_HALF + 2.6) / ROAD_HALF;
          var bp = posAt(as, blat);
          bulbItems.push({ x: bp.x, y: ap.y - 0.4 + Math.sin(ba) * (ROAD_HALF + 2.6), z: bp.z,
            color: [0xffd93b, 0xff8ac2, 0x8affd8, 0x9ad8ff][bi % 4] });
        }
      }
      var bulbMesh = addInstances(scene, new THREE.SphereGeometry(0.3, 9, 7),
        new THREE.MeshBasicMaterial({ color: 0xffffff }), bulbItems);
      if (bulbMesh) twinkles.push({ mat: bulbMesh.material, base: 1, amp: 0.18, speed: 2.6 });
      // Vaga-lumes piscando entre as árvores.
      var flyGeo = new THREE.BufferGeometry();
      var flyPos = [];
      for (i = 0; i < 130; i++) {
        var fsp2 = spot(i, 130, 1.35, 3.0);
        flyPos.push(fsp2.p.x, GROUND_Y + 1 + rnd() * 4.5, fsp2.p.z);
      }
      flyGeo.setAttribute("position", new THREE.Float32BufferAttribute(flyPos, 3));
      var flies = new THREE.Points(flyGeo, new THREE.PointsMaterial({
        color: 0xffe66d, size: 0.55, transparent: true, opacity: 0.9, depthWrite: false }));
      scene.add(flies);
      twinkles.push({ mat: flies.material, base: 0.85, amp: 0.45, speed: 2.2 });
      // Placas de madeira nossas na floresta.
      [["FLORESTA", "#6a4a2e"], ["CACHOEIRA", "#2a7d8f"], ["ATALHO", "#2e9d5a"]].forEach(function (nm, ni) {
        var nsp = spot(ni * 3 + 1, 11, 1.42, 1.55);
        var nsign = new THREE.Group();
        var npost = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 3.2, 7), archMat);
        npost.position.y = 1.6;
        nsign.add(npost);
        var nboard = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.35, 0.22),
          lam(0xffffff, { map: textSignTex(nm[0], nm[1], "#fff8e0") }));
        nboard.position.y = 3.3;
        nsign.add(nboard);
        nsign.position.set(nsp.p.x, nsp.p.y - 0.7, nsp.p.z);
        nsign.rotation.y = Math.atan2(-nsp.side * nsp.p.r.x, -nsp.side * nsp.p.r.z);
        scene.add(nsign);
      });
    }
    return { gantryLights: gantryLights, spinners: spinners, twinkles: twinkles };
  }

  function buildScenery(scene, rnd) {
    var i, s, side, p;
    // Coqueiros dos dois lados, passando perto da câmera.
    var trunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 6.4, 7);
    trunkGeo.translate(0, 3.2, 0);
    var frondGeo = new THREE.PlaneGeometry(1.3, 4.4, 1, 5);
    var fp = frondGeo.attributes.position;
    for (var fi = 0; fi < fp.count; fi++) {
      var fy = fp.getY(fi);
      var k = (fy + 2.3) / 4.6;
      fp.setZ(fi, -Math.pow(k, 2) * 1.25);
      fp.setX(fi, fp.getX(fi) * (1 - k * 0.75));
    }
    frondGeo.translate(0, 2.3, 0);
    frondGeo.computeVertexNormals();
    var trunks = [], fronds = [], coconuts = [];
    var palmSpots = [];
    for (i = 0; i < 74; i++) {
      s = (i / 74) * LAP + rnd() * 6;
      side = i % 2 ? 1 : -1;
      var lat = side * (1.42 + rnd() * 1.15);
      p = posAt(s, lat);
      if (Math.hypot(p.x, p.z) > 205) continue;
      var tilt = (rnd() - 0.5) * 0.24, yaw = rnd() * Math.PI * 2;
      var hScale = 0.85 + rnd() * 0.55;
      palmSpots.push({ x: p.x, y: p.y - 0.4, z: p.z, tilt: tilt, yaw: yaw, h: hScale });
      trunks.push({ x: p.x, y: p.y - 0.4, z: p.z, rx: tilt, yaw: yaw, scale: hScale });
    }
    // Alguns coqueiros no miolo de grama.
    for (i = 0; i < 16; i++) {
      var ang = rnd() * Math.PI * 2, dist = 18 + rnd() * 52;
      var px = Math.cos(ang) * dist, pz = Math.sin(ang) * dist * 0.8;
      var tilt2 = (rnd() - 0.5) * 0.22, yaw2 = rnd() * Math.PI * 2, h2 = 0.9 + rnd() * 0.5;
      palmSpots.push({ x: px, y: GROUND_Y, z: pz, tilt: tilt2, yaw: yaw2, h: h2 });
      trunks.push({ x: px, y: GROUND_Y, z: pz, rx: tilt2, yaw: yaw2, scale: h2 });
    }
    palmSpots.forEach(function (spot) {
      var topY = spot.y + 6.4 * spot.h * Math.cos(spot.tilt);
      var lean = 6.4 * spot.h * Math.sin(spot.tilt);
      var topX = spot.x + Math.sin(spot.yaw) * lean;
      var topZ = spot.z + Math.cos(spot.yaw) * lean;
      for (var f = 0; f < 7; f++) {
        fronds.push({
          x: topX, y: topY, z: topZ,
          rx: -0.84 - (f % 3) * 0.17, yaw: (f / 7) * Math.PI * 2 + spot.yaw,
          scale: spot.h,
        });
      }
      coconuts.push({ x: topX + 0.3, y: topY - 0.25, z: topZ, scale: spot.h });
      coconuts.push({ x: topX - 0.32, y: topY - 0.3, z: topZ + 0.18, scale: spot.h });
    });
    addInstances(scene, trunkGeo, lam(0x9a6b45, { flatShading: true }), trunks);
    addInstances(scene, frondGeo,
      lam(0x2fae4e, { side: THREE.DoubleSide, flatShading: true }), fronds);
    addInstances(scene, new THREE.SphereGeometry(0.34, 8, 6), lam(0x7a5230), coconuts);

    // Guarda-sóis coloridos na areia.
    var umbGeo = new THREE.ConeGeometry(2.5, 1.15, 10);
    var poleGeo = new THREE.CylinderGeometry(0.07, 0.07, 2.9, 6);
    var umbs = [], poles = [];
    var umbColors = [0xff5d8f, 0x3aa0ff, 0xffc531, 0x2ec4a6, 0xff7a59, 0x9b5de5];
    for (i = 0; i < 26; i++) {
      s = (i / 26) * LAP + 9 + rnd() * 8;
      side = i % 2 ? -1 : 1;
      p = posAt(s, side * (1.62 + rnd() * 0.7));
      if (Math.hypot(p.x, p.z) > 202) continue;
      umbs.push({ x: p.x, y: p.y + 2.5, z: p.z, rz: (rnd() - 0.5) * 0.3, color: umbColors[i % umbColors.length] });
      poles.push({ x: p.x, y: p.y + 1.1, z: p.z });
    }
    addInstances(scene, umbGeo, lam(0xffffff, { flatShading: true }), umbs);
    addInstances(scene, poleGeo, lam(0xf2ead8), poles);

    // Pilhas de pneus nas curvas e cones na beira.
    var tireGeo = new THREE.TorusGeometry(0.52, 0.24, 8, 14);
    tireGeo.rotateX(Math.PI / 2);
    var tires = [];
    for (i = 0; i < 90; i++) {
      s = (i / 90) * LAP + rnd() * 4;
      var t = frac(s) * Math.PI * 2;
      var curve = Math.sin(t * 2) * 0.72 + Math.sin(t * 5 + 1.3) * 0.34;
      if (Math.abs(curve) < 0.42 || onBridge(s)) continue;
      side = curve > 0 ? 1 : -1;
      p = posAt(s, side * 1.2);
      var col = i % 2 ? 0xffffff : 0xef476f;
      tires.push({ x: p.x, y: p.y + 0.26, z: p.z, color: col });
      tires.push({ x: p.x, y: p.y + 0.74, z: p.z, color: i % 2 ? 0xef476f : 0xffffff });
    }
    addInstances(scene, tireGeo, lam(0xffffff, { flatShading: true }), tires);

    var coneGeo = new THREE.ConeGeometry(0.34, 0.85, 10);
    var cones = [];
    for (i = 0; i < 44; i++) {
      s = (i / 44) * LAP + 4;
      if (onBridge(s)) continue;
      side = i % 2 ? 1 : -1;
      p = posAt(s, side * 1.15);
      cones.push({ x: p.x, y: p.y + 0.42, z: p.z, color: i % 3 ? 0xff7a2e : 0xffc531 });
    }
    addInstances(scene, coneGeo, lam(0xffffff, { flatShading: true }), cones);

    // Placas de seta nas curvas fortes.
    var arrowTex = canvasTex(128, 96, function (ctx, w, h) {
      ctx.fillStyle = "#ffcf3f"; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#20242c"; ctx.lineWidth = 9;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = "#20242c";
      ctx.beginPath();
      ctx.moveTo(w * 0.28, h * 0.3); ctx.lineTo(w * 0.62, h * 0.3);
      ctx.lineTo(w * 0.62, h * 0.16); ctx.lineTo(w * 0.86, h * 0.5);
      ctx.lineTo(w * 0.62, h * 0.84); ctx.lineTo(w * 0.62, h * 0.7);
      ctx.lineTo(w * 0.28, h * 0.7); ctx.closePath(); ctx.fill();
    });
    var signMat = lam(0xffffff, { map: arrowTex, side: THREE.DoubleSide });
    for (i = 0; i < 12; i++) {
      s = (i / 12) * LAP + 14;
      var tt = frac(s) * Math.PI * 2;
      var cv = Math.sin(tt * 2) * 0.72 + Math.sin(tt * 5 + 1.3) * 0.34;
      if (Math.abs(cv) < 0.35 || onBridge(s)) continue;
      side = cv > 0 ? 1 : -1;
      p = posAt(s, side * 1.34);
      var sign = new THREE.Group();
      var board = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.7, 0.14), signMat);
      board.position.y = 2.3;
      if (side > 0) board.rotation.y = Math.PI;
      var post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.4, 6), lam(0x8a93a3));
      post.position.y = 1.1;
      sign.add(board); sign.add(post);
      sign.position.set(p.x, p.y - 0.7, p.z);
      sign.rotation.y = Math.atan2(p.f.x, p.f.z) + Math.PI;
      scene.add(sign);
    }

    // Pórtico de largada com faixa e bandeirinhas.
    var start = frameAt(0);
    var gantry = new THREE.Group();
    var bannerTex = canvasTex(1024, 160, function (ctx, w, h) {
      var gr = ctx.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, "#7c4dff"); gr.addColorStop(0.5, "#ff5d8f"); gr.addColorStop(1, "#ff8a3d");
      ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
      for (var x = 0; x < 32; x++) for (var y = 0; y < 2; y++) {
        ctx.fillStyle = (x + y) % 2 ? "#20242c" : "#ffffff";
        ctx.fillRect(x * w / 32, y * 18, w / 32, 18);
        ctx.fillStyle = (x + y + 1) % 2 ? "#20242c" : "#ffffff";
        ctx.fillRect(x * w / 32, h - 36 + y * 18, w / 32, 18);
      }
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 74px sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("CORRIDA DA CORUJINHA", w / 2, h / 2 + 4);
    });
    [-1, 1].forEach(function (sd) {
      var post2 = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 8.6, 10),
        lam(sd < 0 ? 0xff5d8f : 0x3aa0ff, { flatShading: true }));
      post2.position.set(sd * (ROAD_HALF + 2.2), 4.3, 0);
      gantry.add(post2);
      var ball = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), lam(0xffc531));
      ball.position.set(sd * (ROAD_HALF + 2.2), 8.9, 0);
      gantry.add(ball);
    });
    [0.09, -0.09].forEach(function (bz) {
      var banner = new THREE.Mesh(new THREE.PlaneGeometry((ROAD_HALF + 1.4) * 2, 2.2),
        lam(0xffffff, { map: bannerTex }));
      banner.position.set(0, 7.7, bz);
      if (bz < 0) banner.rotation.y = Math.PI;
      gantry.add(banner);
    });
    var bannerCore = new THREE.Mesh(new THREE.BoxGeometry((ROAD_HALF + 1.4) * 2, 2.2, 0.14),
      lam(0x7c4dff));
    bannerCore.position.y = 7.7;
    gantry.add(bannerCore);
    var flagColors = [0xff5d8f, 0xffc531, 0x2ec4a6, 0x3aa0ff, 0x9b5de5, 0xff7a59];
    for (i = 0; i < 15; i++) {
      var flag = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.8, 4),
        lam(flagColors[i % flagColors.length], { flatShading: true }));
      flag.position.set(-ROAD_HALF - 1.6 + i * ((ROAD_HALF + 1.6) * 2 / 14), 6.2, 0);
      flag.rotation.x = Math.PI;
      gantry.add(flag);
    }
    // Semáforo da largada pendurado no meio do pórtico.
    var lightBox = new THREE.Mesh(new THREE.BoxGeometry(0.72, 2.25, 0.34),
      lam(0x7c4dff, { roughness: 0.4, metalness: 0.25 }));
    lightBox.position.set(0, 5.15, 0);
    gantry.add(lightBox);
    var lightTrim = new THREE.Mesh(new THREE.BoxGeometry(0.86, 2.39, 0.2), lam(0xffc531));
    lightTrim.position.set(0, 5.15, 0);
    gantry.add(lightTrim);
    var gantryLights = [];
    [0xff3b30, 0xffcc00, 0x2ee66b].forEach(function (col, li) {
      [0.24, -0.24].forEach(function (bz) {
        var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 14),
          new THREE.MeshBasicMaterial({ color: 0x3a3f47 }));
        bulb.position.set(0, 5.85 - li * 0.72, bz);
        bulb.userData.onColor = col;
        gantry.add(bulb);
        gantryLights.push(bulb);
      });
    });
    gantry.position.set(start.c.x, start.c.y, start.c.z);
    gantry.rotation.y = Math.atan2(start.f.x, start.f.z);
    scene.add(gantry);

    // Farol nosso num morro, barraquinhas de praia e morros ao fundo.
    var hillTex = canvasTex(128, 128, function (ctx, w, h) {
      ctx.fillStyle = "#2e7d3f"; ctx.fillRect(0, 0, w, h);
      for (var i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? "rgba(255,255,255,.10)" : "rgba(20,70,30,.16)";
        ctx.fillRect(0, i * h / 6, w, h / 12);
      }
      speckle(ctx, w, h, ["#256b34", "#3d9950", "#55b368"], 700, 3);
    });
    var hillMat = lam(0xffffff, { map: hillTex, flatShading: true });
    var hillSpots = [[-355, -200, 135, 46], [370, -145, 150, 52], [335, 250, 130, 44],
      [-370, 195, 155, 50], [50, -410, 170, 58], [-100, 405, 160, 48]];
    hillSpots.forEach(function (hs) {
      var hill = new THREE.Mesh(new THREE.ConeGeometry(hs[2], hs[3], 12), hillMat);
      hill.position.set(hs[0], SEA_Y + hs[3] / 2 - 2, hs[1]);
      scene.add(hill);
    });
    var lightBase = posAt(LAP * 0.13, -2.7);
    var lighthouse = new THREE.Group();
    var lhHill = new THREE.Mesh(new THREE.ConeGeometry(17, 9, 10), hillMat);
    lhHill.position.y = 2.6;
    lighthouse.add(lhHill);
    for (i = 0; i < 4; i++) {
      var seg = new THREE.Mesh(
        new THREE.CylinderGeometry(2.5 - i * 0.34, 2.85 - i * 0.34, 4.6, 12),
        lam(i % 2 ? 0xef476f : 0xffffff, { flatShading: true }));
      seg.position.y = 7 + i * 4.6;
      lighthouse.add(seg);
    }
    var lampRoom = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 2.1, 10),
      lam(0xffe66d, { emissive: 0xcc9900 }));
    lampRoom.position.y = 24.15;
    lighthouse.add(lampRoom);
    var lhRoof = new THREE.Mesh(new THREE.ConeGeometry(2.3, 2.2, 10), lam(0x263238));
    lhRoof.position.y = 26.3;
    lighthouse.add(lhRoof);
    // Janelinhas, porta, varanda com grade e feixe de luz girando.
    for (i = 0; i < 3; i++) {
      var win = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.25, 0.18), lam(0x1d3557));
      win.position.set(0, 9.5 + i * 4.6, 2.62 - i * 0.34);
      lighthouse.add(win);
    }
    var lhDoor = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.4, 0.2), lam(0x6d4c41));
    lhDoor.position.set(0, 6.2, 2.95);
    lighthouse.add(lhDoor);
    var gallery = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.35, 0.32, 14), lam(0x37474f));
    gallery.position.y = 22.95;
    lighthouse.add(gallery);
    for (i = 0; i < 10; i++) {
      var railPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.95, 5), lam(0x37474f));
      railPost.position.set(Math.cos(i / 10 * Math.PI * 2) * 2.2, 23.55, Math.sin(i / 10 * Math.PI * 2) * 2.2);
      lighthouse.add(railPost);
    }
    var beamPivot = new THREE.Group();
    beamPivot.position.y = 24.15;
    var beam = new THREE.Mesh(new THREE.ConeGeometry(4.6, 42, 14, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.16,
        side: THREE.DoubleSide, depthWrite: false, fog: false }));
    beam.rotation.z = Math.PI / 2;
    beam.position.x = 21;
    beamPivot.add(beam);
    lighthouse.add(beamPivot);
    lighthouse.position.set(lightBase.x, GROUND_Y, lightBase.z);
    lighthouse.scale.setScalar(0.82);
    scene.add(lighthouse);

    var hutColors = [0xff8fab, 0xffd166, 0x7bd3f7, 0x95d5b2, 0xcdb4f6, 0xffb703];
    for (i = 0; i < 8; i++) {
      s = (i / 8) * LAP + 30 + rnd() * 20;
      side = i % 2 ? 1 : -1;
      p = posAt(s, side * (2.15 + rnd() * 0.55));
      if (Math.hypot(p.x, p.z) > 200) continue;
      var hut = new THREE.Group();
      var walls = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.1, 4.4),
        lam(hutColors[i % hutColors.length], { flatShading: true }));
      walls.position.y = 1.55;
      var roof = new THREE.Mesh(new THREE.ConeGeometry(4.3, 2.0, 4),
        lam(0xc97b4a, { flatShading: true }));
      roof.position.y = 4.1; roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.15, 1, 0.95);
      var door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.0, 0.1), lam(0x6d4c41));
      door.position.set(0, 1.0, 2.24);
      hut.add(walls); hut.add(roof); hut.add(door);
      hut.position.set(p.x, GROUND_Y, p.z);
      hut.rotation.y = Math.atan2(p.f.x, p.f.z) + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
      scene.add(hut);
    }

    // ----- Detalhamento fundo da praia -----
    // Cercas brancas dos dois lados, com postes e duas travessas.
    var fencePosts = [], fenceBars = [];
    for (i = 0; i < 100; i++) {
      s = (i / 100) * LAP;
      if (onBridge(s)) continue;
      [-1, 1].forEach(function (sd) {
        if ((i + (sd > 0 ? 0 : 1)) % 2) return;
        p = posAt(s, sd * 1.3);
        fencePosts.push({ x: p.x, y: p.y - 0.15, z: p.z, yaw: Math.atan2(p.f.x, p.f.z) });
        var pNext = posAt(s + 6, sd * 1.3);
        [0.32, 0.78].forEach(function (hh) {
          fenceBars.push({
            x: (p.x + pNext.x) / 2, y: (p.y + pNext.y) / 2 + hh - 0.15, z: (p.z + pNext.z) / 2,
            yaw: Math.atan2(pNext.x - p.x, pNext.z - p.z),
          });
        });
      });
    }
    var fpGeo = new THREE.BoxGeometry(0.16, 1.15, 0.16); fpGeo.translate(0, 0.57, 0);
    addInstances(scene, fpGeo, lam(0xffffff), fencePosts);
    var fbGeo = new THREE.BoxGeometry(0.09, 0.14, 6.15);
    addInstances(scene, fbGeo, lam(0xf4f1e6), fenceBars);

    // Postes de luz com globo, alternando os lados.
    var lampPoles = [], lampGlobes = [], lampArms = [];
    for (i = 0; i < 22; i++) {
      s = (i / 22) * LAP + 12;
      if (onBridge(s)) continue;
      side = i % 2 ? 1 : -1;
      p = posAt(s, side * 1.38);
      lampPoles.push({ x: p.x, y: p.y - 0.5, z: p.z });
      lampGlobes.push({ x: p.x - p.r.x * side * 1.1, y: p.y + 4.6, z: p.z - p.r.z * side * 1.1 });
      lampArms.push({ x: p.x - p.r.x * side * 0.55, y: p.y + 4.75, z: p.z - p.r.z * side * 0.55,
        yaw: Math.atan2(p.r.x * side, p.r.z * side) });
    }
    var lpGeo = new THREE.CylinderGeometry(0.09, 0.13, 5.4, 7); lpGeo.translate(0, 2.7, 0);
    addInstances(scene, lpGeo, lam(0x546e7a), lampPoles);
    addInstances(scene, new THREE.SphereGeometry(0.34, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff6c9 }), lampGlobes);
    addInstances(scene, new THREE.BoxGeometry(0.1, 0.1, 1.25), lam(0x546e7a), lampArms);

    // Árvores redondas variadas, arbustos, flores e pedras.
    var treeTrunks = [], treeTops = [], bushes = [], flowers = [], rocks = [];
    var flowerColors = [0xff5d8f, 0xffc531, 0xff7a59, 0xffffff, 0x9b5de5, 0xef476f];
    for (i = 0; i < 46; i++) {
      s = (i / 46) * LAP + rnd() * 9;
      side = i % 2 ? 1 : -1;
      p = posAt(s, side * (1.7 + rnd() * 1.2));
      if (Math.hypot(p.x, p.z) > 205) continue;
      var ts = 0.8 + rnd() * 0.7;
      treeTrunks.push({ x: p.x, y: p.y - 0.5, z: p.z, scale: ts });
      treeTops.push({ x: p.x, y: p.y + 2.6 * ts, z: p.z, scale: ts, color: i % 3 ? 0x2fae4e : 0x43c465 });
      treeTops.push({ x: p.x + 0.9 * ts, y: p.y + 2.0 * ts, z: p.z + 0.4, scale: ts * 0.72, color: 0x37b657 });
      treeTops.push({ x: p.x - 0.85 * ts, y: p.y + 2.15 * ts, z: p.z - 0.3, scale: ts * 0.66, color: 0x27964a });
    }
    for (i = 0; i < 90; i++) {
      s = (i / 90) * LAP + rnd() * 6;
      side = i % 2 ? -1 : 1;
      p = posAt(s, side * (1.36 + rnd() * 0.85));
      if (Math.hypot(p.x, p.z) > 205) continue;
      bushes.push({ x: p.x, y: p.y - 0.05, z: p.z, scale: 0.55 + rnd() * 0.8,
        color: i % 4 ? 0x35a852 : 0x57b84c });
      if (i % 2 === 0) flowers.push({ x: p.x + (rnd() - 0.5), y: p.y + 0.42, z: p.z + (rnd() - 0.5),
        color: flowerColors[i % flowerColors.length], scale: 0.8 + rnd() * 0.6 });
      if (i % 3 === 0) rocks.push({ x: p.x + 1.2, y: p.y - 0.25, z: p.z - 0.8,
        yaw: rnd() * 3, scale: 0.5 + rnd() * 0.9 });
    }
    var ttGeo = new THREE.CylinderGeometry(0.24, 0.4, 2.6, 7); ttGeo.translate(0, 1.3, 0);
    addInstances(scene, ttGeo, lam(0x7c4f2e, { flatShading: true }), treeTrunks);
    addInstances(scene, new THREE.SphereGeometry(1.65, 10, 8),
      lam(0xffffff, { flatShading: true }), treeTops);
    addInstances(scene, new THREE.SphereGeometry(0.72, 9, 7),
      lam(0xffffff, { flatShading: true }), bushes);
    addInstances(scene, new THREE.SphereGeometry(0.17, 8, 6),
      lam(0xffffff, { flatShading: true }), flowers);
    addInstances(scene, new THREE.DodecahedronGeometry(0.62),
      lam(0x9aa5b1, { flatShading: true }), rocks);

    // Placas de publicidade nossas da praia.
    var ads = [
      ["SORVETE", "da Corujinha", "#ff5d8f"], ["PASSEIO", "de barco", "#118ab2"],
      ["PRAIA DE", "Cabo Frio", "#06a77d"], ["ÁGUA DE", "coco gelada", "#f59e0b"],
      ["FAROL", "da praia", "#7c4dff"], ["BARRACA", "do Sol", "#ef476f"],
    ];
    ads.forEach(function (ad, ai) {
      var as = (ai / ads.length) * LAP + 42;
      var aside = ai % 2 ? 1 : -1;
      var ap = posAt(as, aside * 1.62);
      var adTex = canvasTex(512, 256, function (ctx, w, h) {
        ctx.fillStyle = ad[2]; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 14; ctx.strokeRect(12, 12, w - 24, h - 24);
        ctx.fillStyle = "#ffffff"; ctx.textAlign = "center";
        ctx.font = "900 92px sans-serif"; ctx.fillText(ad[0], w / 2, 118);
        ctx.font = "900 64px sans-serif"; ctx.fillText(ad[1], w / 2, 198);
      });
      adTex.wrapS = adTex.wrapT = THREE.ClampToEdgeWrapping;
      var boardG = new THREE.Group();
      var board = new THREE.Mesh(new THREE.BoxGeometry(7.4, 3.7, 0.24),
        lam(0xffffff, { map: adTex }));
      board.position.y = 4.1;
      boardG.add(board);
      [-2.6, 2.6].forEach(function (lx) {
        var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 2.6, 7), lam(0x6d4c41));
        leg.position.set(lx, 1.15, 0);
        boardG.add(leg);
      });
      boardG.position.set(ap.x, ap.y - 0.7, ap.z);
      boardG.rotation.y = Math.atan2(ap.f.x, ap.f.z) + Math.PI + (aside > 0 ? 0.22 : -0.22);
      scene.add(boardG);
    });

    // Barquinhos de vela no mar, balançando.
    var boats = [];
    var sailColors = [0xffffff, 0xffd166, 0xff8fab, 0x7bd3f7, 0x95d5b2];
    for (i = 0; i < 6; i++) {
      var boat = new THREE.Group();
      var hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 6.4),
        lam([0xef476f, 0x118ab2, 0xffc531, 0x06a77d, 0x7c4dff, 0xff7a59][i], { flatShading: true }));
      hull.position.y = 0.5;
      boat.add(hull);
      var bow = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.4, 4), hull.material);
      bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4;
      bow.position.set(0, 0.5, 4.3);
      boat.add(bow);
      var mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 6.4, 6), lam(0x6d4c41));
      mast.position.y = 3.9;
      boat.add(mast);
      var sailShape = new THREE.Shape();
      sailShape.moveTo(0, 0); sailShape.lineTo(0, 5.4); sailShape.lineTo(3.1, 0.4); sailShape.closePath();
      var sail = new THREE.Mesh(new THREE.ShapeGeometry(sailShape),
        lam(sailColors[i % sailColors.length], { side: THREE.DoubleSide, flatShading: true }));
      sail.position.set(0.12, 1.5, 0);
      sail.rotation.y = Math.PI / 2;
      boat.add(sail);
      var bang = i / 6 * Math.PI * 2 + 0.5;
      var bdist = 238 + (i % 3) * 26;
      boat.position.set(Math.cos(bang) * bdist, SEA_Y + 0.25, Math.sin(bang) * bdist * 0.9);
      boat.rotation.y = bang + 1.2;
      boat.userData.phase = i * 1.37;
      scene.add(boat);
      boats.push(boat);
    }
    return { boats: boats, beam: beamPivot, gantryLights: gantryLights };
  }

  // ---------- Kart modelado com o bichinho sentado ----------
  function animalOf(emoji) {
    if (emoji === "🦉") return "coruja";
    if (emoji === "🐰") return "coelha";
    if (emoji === "🐶") return "cachorro";
    if (emoji === "🐦") return "passarinho";
    if (emoji === "🐢") return "tartaruga";
    if (emoji === "🐹") return "hamster";
    return "gato";
  }
  var ANIMAL = {
    coruja: { fur: 0xa9744f, belly: 0xf3e2c7, outfit: 0xff5d8f },
    gato: { fur: 0xf2a65a, belly: 0xfff1dd, outfit: 0x3aa0ff },
    coelha: { fur: 0xf6e7f4, belly: 0xffffff, outfit: 0x9b5de5 },
    cachorro: { fur: 0xc98d5e, belly: 0xf7e3c8, outfit: 0x2ec4a6 },
    passarinho: { fur: 0x4da3ff, belly: 0xeaf6ff, outfit: 0xffc531 },
    tartaruga: { fur: 0x7ec850, belly: 0xf7f3c8, outfit: 0x2e9d5a },
    hamster: { fur: 0xf2c078, belly: 0xfff6e8, outfit: 0xff8a3d },
  };
  // Boneca do avatar ("Eu mesma") e boneco simples do pai ou da mae:
  // mesmas cores do avatar 3D dela, para ela se reconhecer no kart.
  var DOLL_SKINS = [0xffe0bd, 0xf7cfa5, 0xe8b088, 0xc68642, 0x8d5524];
  var DOLL_HAIR = { castanho: 0x6a4126, preto: 0x2a2320, loiro: 0xf2d06b,
    ruivo: 0xc65a2e, rosa: 0xff8ac2, azul: 0x4da3ff };
  var DOLL_OUTFIT = { rosa: 0xff5d8f, roxo: 0x7c4dff, azul: 0x3aa0ff,
    menta: 0x2ec4a6, coral: 0xff7a59, dourado: 0xf5a623, arcoiris: 0xff5d8f };
  var DOLL_SHOES = { rosa: 0xff5d8f, branco: 0xffffff, roxo: 0x7c4dff,
    vermelho: 0xe63946, dourado: 0xf5a623, azul: 0x3aa0ff };
  var PET_COLORS = { gato: 0xf2a65a, cachorro: 0xc98d5e, coelho: 0xf6e7f4,
    passarinho: 0x4da3ff, tartaruga: 0x57b84c, hamster: 0xf2c078 };

  function buildKart(racer) {
    var color = new THREE.Color(racer.color || "#ff7a59");
    var dark = color.clone().multiplyScalar(0.68);
    var light = color.clone().lerp(new THREE.Color(0xffffff), 0.35);
    var character = racer.character || animalOf(racer.emoji);
    var doll = character === "eu" || character === "boneco" || character === "pai";
    var av = racer.avatar || {};
    var animal = ANIMAL[character] ? character : "gato";
    var skin = doll
      ? { fur: DOLL_SKINS[Math.max(0, Math.min(4, av.skin == null ? 1 : av.skin))],
          belly: DOLL_SKINS[Math.max(0, Math.min(4, av.skin == null ? 1 : av.skin))],
          outfit: DOLL_OUTFIT[av.outfitColor] || 0xff5d8f }
      : ANIMAL[animal];
    if (character === "boneco") skin = { fur: 0xf7cfa5, belly: 0xf7cfa5, outfit: 0x3aa0ff };
    if (character === "pai") skin.outfit = DOLL_OUTFIT[av.outfitColor] || 0x3aa0ff;
    var g = new THREE.Group();
    var body = new THREE.Group();
    g.add(body);

    function box(w, h, d, mat, x, y, z, rx, ry, rz) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      if (rx) m.rotation.x = rx;
      if (ry) m.rotation.y = ry;
      if (rz) m.rotation.z = rz;
      body.add(m);
      return m;
    }
    // Corpo arredondado (21/12/2026): elipsoides, nada de caixa.
    function blob(sx, sy, sz, mat, x, y, z, rx, ry, rz) {
      var m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), mat);
      m.scale.set(sx * 2, sy * 2, sz * 2); m.position.set(x, y, z);
      if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz;
      body.add(m); return m;
    }
    function tube(r, len, mat, x, y, z, rx) {
      var m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 14), mat);
      m.position.set(x, y, z); if (rx) m.rotation.x = rx;
      body.add(m); return m;
    }
    var vehicle = ["kart","quad","moto"].includes(racer.vehicle) ? racer.vehicle : "kart";
    var paint = lam(color.getHex(), { roughness: 0.26, metalness: 0.18 });
    var paintDark = lam(dark.getHex(), { roughness: 0.34, metalness: 0.14 });
    var paintLight = lam(light.getHex(), { roughness: 0.3, metalness: 0.12 });
    var chrome = lam(0xd7dee6, { roughness: 0.22, metalness: 0.65 });
    var blackTrim = lam(0x232a33, { roughness: 0.55, metalness: 0.1 });
    var seatMat = lam(0x2b3442, { roughness: 0.8 });
    steering = new THREE.Group();
    var wheels = [], frontPivots = [];
    function makeWheel(x, z, radius, width, front, knobby) {
      var pivot = new THREE.Group(); pivot.position.set(x, radius, z);
      var spin = new THREE.Group();
      var tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 24), lam(0x1a2029, { roughness: 0.9 }));
      tire.rotation.z = Math.PI / 2; spin.add(tire);
      var tread = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.02, width * 0.34, 12, 28), lam(0x28313d, { roughness: 0.9 }));
      tread.rotation.y = Math.PI / 2; spin.add(tread);
      if (knobby) for (var kb = 0; kb < 12; kb++) {
        var ka = kb * Math.PI / 6;
        var knob = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, radius * 0.2, radius * 0.24), lam(0x141a22, { roughness: 0.95 }));
        knob.position.set(0, Math.cos(ka) * radius, Math.sin(ka) * radius);
        knob.rotation.x = -ka; spin.add(knob);
      }
      [-1, 1].forEach(function (sd) {
        var hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.54, radius * 0.54, 0.07, 18), paintLight);
        hub.rotation.z = Math.PI / 2; hub.position.x = sd * (width / 2 + 0.015); spin.add(hub);
        var lip = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.56, radius * 0.07, 10, 28), paint);
        lip.rotation.y = Math.PI / 2; lip.position.x = sd * (width / 2 + 0.045); spin.add(lip);
        var disc = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.4, radius * 0.4, 0.04, 20), chrome);
        disc.rotation.z = Math.PI / 2; disc.position.x = sd * (width / 2 + 0.02); spin.add(disc);
        var cap2 = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.2, 12, 10), chrome);
        cap2.position.x = sd * (width / 2 + 0.06); spin.add(cap2);
        for (var sp = 0; sp < 3; sp++) {
          var spoke = new THREE.Mesh(new THREE.BoxGeometry(0.055, radius * 0.94, radius * 0.22), lam(0xffffff, { roughness: 0.35, metalness: 0.3 }));
          spoke.position.x = sd * (width / 2 + 0.05); spoke.rotation.x = sp * Math.PI / 3; spin.add(spoke);
        }
      });
      pivot.add(spin); body.add(pivot);
      wheels.push({ spin: spin, radius: radius });
      if (front) frontPivots.push(pivot);
    }
    function bar(x1, y1, z1, x2, y2, z2, r, mat) {
      var a = new THREE.Vector3(x1, y1, z1), b = new THREE.Vector3(x2, y2, z2);
      var len = a.distanceTo(b);
      var m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), mat || blackTrim);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      body.add(m); return m;
    }
    var ledMat = lam(0xeaf7ff, { roughness: 0.1, metalness: 0.1, emissive: 0x9fd8ff, emissiveIntensity: 1.6 });
    function headlight(x, y, z, r) {
      blob(r * 1.18, r * 1.02, r * 0.42, blackTrim, x, y, z - 0.03);
      var ring = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.22, 10, 26), chrome);
      ring.position.set(x, y, z + 0.03); body.add(ring);
      var drl = new THREE.Mesh(new THREE.TorusGeometry(r * 0.82, r * 0.11, 8, 26, Math.PI * 1.25), ledMat);
      drl.position.set(x, y, z + 0.07); drl.rotation.z = Math.PI * 0.87; body.add(drl);
      [-0.42, 0, 0.42].forEach(function (o) {
        blob(r * 0.24, r * 0.24, r * 0.18, ledMat, x + o * r, y - r * 0.08, z + 0.08);
      });
    }
    function ledBar(x, y, z, len, rz) {
      var housing = blob(len / 2, 0.09, 0.09, blackTrim, x, y, z, 0, 0, rz || 0);
      for (var i = 0; i < 5; i++) {
        var t = -0.8 + i * 0.4;
        blob(0.055, 0.055, 0.05, ledMat, x + Math.cos(rz || 0) * t * len / 2, y + Math.sin(rz || 0) * t * len / 2, z + 0.08);
      }
      return housing;
    }
    function plateFront(y, z) {
      var tex = canvasTex(128, 128, function (ctx, w, h) {
        ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "#" + color.getHexString(); ctx.lineWidth = 12; ctx.strokeRect(7, 7, w - 14, h - 14);
        ctx.fillStyle = "#263238"; ctx.font = "900 72px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        var seedN = 0; String((racer.name || "") + (racer.emoji || "")).split("").forEach(function (ch) { seedN += ch.charCodeAt(0); });
        ctx.fillText(String(1 + (seedN % 9)), w / 2, h / 2 + 4);
      });
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      var pl = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.06), lam(0xffffff, { map: tex, roughness: 0.4 }));
      pl.position.set(0, y, z); pl.rotation.x = -0.12; body.add(pl);
    }
    if (vehicle === "kart") {
    blob(0.82, 0.24, 1.32, paint, 0, 0.44, 0.05);
    blob(0.62, 0.2, 0.62, paintLight, 0, 0.52, 1.32, 0.18);
    blob(0.3, 0.26, 0.72, paintDark, -0.82, 0.48, 0.12);
    blob(0.3, 0.26, 0.72, paintDark, 0.82, 0.48, 0.12);
    blob(0.5, 0.1, 0.36, lam(0xffffff), 0, 0.66, 1.28, 0.18);
    blob(0.17, 0.045, 1.12, lam(0xffffff), 0, 0.66, 0.3, 0.03);
    blob(0.92, 0.07, 0.26, paint, 0, 1.22, -1.32, -0.2);
    blob(0.06, 0.2, 0.28, lam(dark.getHex()), -0.88, 1.24, -1.32);
    blob(0.06, 0.2, 0.28, lam(dark.getHex()), 0.88, 1.24, -1.32);
    tube(0.07, 0.52, lam(0x37474f), -0.55, 0.92, -1.26, 0.25);
    tube(0.07, 0.52, lam(0x37474f), 0.55, 0.92, -1.26, 0.25);
    blob(0.58, 0.16, 0.52, lam(0x37474f), 0, 0.62, -0.42);
    blob(0.6, 0.48, 0.16, lam(0x455a64), 0, 0.98, -0.92, -0.14);
    blob(0.36, 0.2, 0.12, lam(dark.getHex()), 0, 1.44, -0.98, -0.14);
    blob(0.14, 0.34, 0.42, lam(0x546e7a), -0.56, 0.82, -0.62);
    blob(0.14, 0.34, 0.42, lam(0x546e7a), 0.56, 0.82, -0.62);
    [-1, 1].forEach(function (sd) {
      var fb = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.11, 10, 20, Math.PI), lam(0x37474f));
      fb.rotation.set(Math.PI / 2, 0, sd > 0 ? 0 : Math.PI);
      fb.scale.set(1.25, 0.55, 1); fb.position.set(0, 0.36, sd > 0 ? 1.62 : -1.38);
      body.add(fb);
    });
    [-0.42, 0.42].forEach(function (x) { blob(0.13, 0.13, 0.07, lam(0xfff3b0), x, 0.58, 1.82); });
    // Plaquinha traseira com o número do kart.
    var plateTex = canvasTex(128, 128, function (ctx, w, h) {
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#263238"; ctx.lineWidth = 10; ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = "#263238"; ctx.font = "900 78px sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      var seedN = 0; String((racer.name || "") + (racer.emoji || "")).split("").forEach(function (ch) { seedN += ch.charCodeAt(0); });
      ctx.fillText(String(1 + (seedN % 9)), w / 2, h / 2 + 4);
    });
    plateTex.wrapS = plateTex.wrapT = THREE.ClampToEdgeWrapping;
    var plate = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.72, 0.07),
      lam(0xffffff, { map: plateTex }));
    plate.position.set(0, 0.82, -1.52);
    body.add(plate);
    // Adesivo proprio de cada boneco no bico do kart (emoji dele num
    // selo redondo), para o kart nao ser igualzinho para todos.
    var emblemTex = canvasTex(128, 128, function (ctx, w, h) {
      ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(64, 64, 60, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#" + color.getHexString(); ctx.lineWidth = 10;
      ctx.beginPath(); ctx.arc(64, 64, 54, 0, Math.PI * 2); ctx.stroke();
      ctx.font = "64px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(racer.emoji || "🦉", 64, 70);
    });
    emblemTex.wrapS = emblemTex.wrapT = THREE.ClampToEdgeWrapping;
    var emblem = new THREE.Mesh(new THREE.CircleGeometry(0.34, 20),
      lam(0xffffff, { map: emblemTex, transparent: true }));
    emblem.position.set(0, 0.78, 1.78); emblem.rotation.x = -0.35;
    body.add(emblem);
    // Para-lamas sobre as rodas traseiras.
    [-1, 1].forEach(function (sd) {
      var fen = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.13, 10, 18, Math.PI), lam(color.getHex()));
      fen.rotation.y = Math.PI / 2; fen.scale.set(1, 1, 1.9);
      fen.position.set(sd * 0.98, 0.56, -0.92); body.add(fen);
      var fenF = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.11, 10, 18, Math.PI), lam(light.getHex()));
      fenF.rotation.y = Math.PI / 2; fenF.scale.set(1, 1, 1.7);
      fenF.position.set(sd * 0.92, 0.44, 1.02); body.add(fenF);
    });
    // Escapamentos.
    [-0.42, 0.42].forEach(function (x) {
      var ex = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.62, 14), lam(0xb0bec5));
      ex.rotation.x = Math.PI / 2 - 0.12;
      ex.position.set(x, 0.5, -1.42);
      body.add(ex);
      var hole = new THREE.Mesh(new THREE.CircleGeometry(0.075, 10), lam(0x1c242c));
      hole.position.set(x, 0.53, -1.71);
      hole.rotation.y = Math.PI;
      body.add(hole);
    });
    // Volante.
    var wheelCol = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.7, 8), lam(0x37474f));
    wheelCol.position.set(0, 0.88, 0.62); wheelCol.rotation.x = 0.7;
    body.add(wheelCol);
    var steering = new THREE.Group();
    var rim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.07, 8, 18), lam(0x263238));
    steering.add(rim);
    [0, Math.PI / 2].forEach(function (rz) {
      var spoke = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.06), lam(0x546e7a));
      spoke.rotation.z = rz;
      steering.add(spoke);
    });
    var hubCap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), lam(0xffc531));
    steering.add(hubCap);
    steering.position.set(0, 1.08, 0.48); steering.rotation.x = -0.55;
    body.add(steering);

    makeWheel(-0.92, 1.02, 0.4, 0.34, true);
    makeWheel(0.92, 1.02, 0.4, 0.34, true);
    makeWheel(-0.98, -0.92, 0.52, 0.44, false);
    makeWheel(0.98, -0.92, 0.52, 0.44, false);
      // Linhas esportivas modernas do kart: LED, splitter, saias, difusor.
      ledBar(-0.44, 0.62, 1.86, 0.5, 0.18); ledBar(0.44, 0.62, 1.86, 0.5, -0.18);
      blob(0.86, 0.06, 0.3, blackTrim, 0, 0.24, 1.62, 0.1);
      [-1, 1].forEach(function (sd) {
        blob(0.1, 0.14, 0.95, paintDark, sd * 0.94, 0.34, 0.05);
        blob(0.045, 0.05, 0.8, ledMat, sd * 1.0, 0.46, 0.05);
        blob(0.05, 0.22, 0.3, paint, sd * 0.92, 1.28, -1.32);
      });
      [-0.45, -0.15, 0.15, 0.45].forEach(function (x) { blob(0.045, 0.2, 0.24, blackTrim, x, 0.34, -1.48, 0.25); });
      blob(0.5, 0.05, 0.06, lam(0xff2d55, { emissive: 0xaa0033, emissiveIntensity: 1.2 }), 0, 0.92, -1.56);
    } else if (vehicle === "quad") {
      // Quadriciclo de verdade: alto, rodas grandes com cravos, para-lamas
      // largos na cor escolhida, racks, guidão e banco comprido.
      makeWheel(-1.02, 1.08, 0.56, 0.44, true, true);
      makeWheel(1.02, 1.08, 0.56, 0.44, true, true);
      makeWheel(-1.04, -1.02, 0.6, 0.48, false, true);
      makeWheel(1.04, -1.02, 0.6, 0.48, false, true);
      blob(0.62, 0.3, 1.25, blackTrim, 0, 0.72, 0);                       // chassi
      blob(0.58, 0.34, 0.78, paint, 0, 0.98, 0.78, 0.28);                // bico dianteiro inclinado
      blob(0.4, 0.16, 0.5, paintLight, 0, 1.16, 0.62, 0.28);             // capô claro
      blob(0.13, 0.05, 0.62, lam(0xffffff, { roughness: 0.35 }), 0, 1.24, 0.66, 0.28); // faixa
      blob(0.52, 0.3, 0.62, paint, 0, 0.94, -0.72, -0.1);                // rabeta
      [-1, 1].forEach(function (sd) {
        var fenF = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.17, 12, 22, Math.PI), paint);
        fenF.rotation.y = Math.PI / 2; fenF.scale.set(1, 1, 1.55); fenF.position.set(sd * 1.02, 0.62, 1.08); body.add(fenF);
        var fenR = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.19, 12, 22, Math.PI), paint);
        fenR.rotation.y = Math.PI / 2; fenR.scale.set(1, 1, 1.6); fenR.position.set(sd * 1.04, 0.66, -1.02); body.add(fenR);
        blob(0.3, 0.07, 0.62, blackTrim, sd * 0.88, 0.52, -0.05);        // estribo
        bar(sd * 0.35, 0.72, 0.95, sd * 0.95, 0.56, 1.08, 0.055, chrome); // suspensão
        bar(sd * 0.35, 0.72, -0.9, sd * 0.97, 0.6, -1.02, 0.055, chrome);
        blob(0.1, 0.16, 0.3, paintDark, sd * 0.6, 0.86, 0.25);           // lateral do tanque
      });
      blob(0.46, 0.17, 0.85, seatMat, 0, 1.14, -0.42, -0.06);            // banco comprido
      blob(0.4, 0.13, 0.4, seatMat, 0, 1.2, -0.95, -0.18);
      // Rack dianteiro e traseiro de tubos.
      [-0.42, 0, 0.42].forEach(function (x) {
        bar(x, 1.32, 1.18, x, 1.32, 1.62, 0.035);
        bar(x, 1.42, -1.62, x, 1.42, -1.14, 0.035);
      });
      bar(-0.5, 1.32, 1.4, 0.5, 1.32, 1.4, 0.035); bar(-0.5, 1.42, -1.38, 0.5, 1.42, -1.38, 0.035);
      bar(-0.62, 0.62, 1.72, 0.62, 0.62, 1.72, 0.06, chrome);            // para-choque
      bar(-0.62, 0.62, 1.72, -0.45, 0.95, 1.5, 0.05, chrome);
      bar(0.62, 0.62, 1.72, 0.45, 0.95, 1.5, 0.05, chrome);
      headlight(-0.34, 1.08, 1.5, 0.15); headlight(0.34, 1.08, 1.5, 0.15);
      plateFront(0.86, 1.66);
      // Guidão largo com manoplas e espelhos.
      bar(0, 1.12, 0.42, 0, 1.52, 0.3, 0.055, chrome);
      bar(-0.72, 1.56, 0.28, 0.72, 1.56, 0.28, 0.05, blackTrim);
      [-1, 1].forEach(function (sd) {
        bar(sd * 0.58, 1.56, 0.28, sd * 0.82, 1.56, 0.28, 0.075, seatMat);
        bar(sd * 0.45, 1.58, 0.28, sd * 0.62, 1.82, 0.24, 0.03, chrome);
        blob(0.13, 0.1, 0.04, chrome, sd * 0.66, 1.86, 0.24);
      });
      var qex = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.85, 16), chrome);
      qex.rotation.x = Math.PI / 2 - 0.15; qex.position.set(0.52, 0.78, -1.42); body.add(qex);
      ledBar(0, 1.46, 1.58, 0.95, 0);
      blob(0.5, 0.06, 0.42, chrome, 0, 0.42, 1.42, 0.5);
      [-1, 1].forEach(function (sd) {
        blob(0.05, 0.09, 0.72, paintLight, sd * 0.64, 1.02, 0.1, 0.12);
        blob(0.04, 0.045, 0.55, ledMat, sd * 0.66, 0.88, 0.42, 0.12);
      });
      blob(0.42, 0.05, 0.06, lam(0xff2d55, { emissive: 0xaa0033, emissiveIntensity: 1.2 }), 0, 1.12, -1.34);
      steering.visible = false;
    } else {
      // Moto de verdade: duas rodas grandes, garfo inclinado, tanque na
      // cor escolhida, carenagem, banco comprido e escapamento lateral.
      makeWheel(0, 1.32, 0.62, 0.3, true);
      makeWheel(0, -1.28, 0.62, 0.34, false);
      frontPivots[0].position.set(0, 0.62, 1.32);
      blob(0.27, 0.28, 0.62, blackTrim, 0, 0.66, -0.12);                 // motor
      blob(0.3, 0.26, 0.72, paint, 0, 1.04, 0.3, 0.3);                   // tanque esguio
      blob(0.11, 0.045, 0.55, lam(0xffffff, { roughness: 0.35 }), 0, 1.27, 0.32, 0.3); // faixa do tanque
      blob(0.26, 0.38, 0.3, paintLight, 0, 1.08, 1.04, 0.45);            // carenagem frontal
      blob(0.22, 0.2, 0.55, paint, 0, 1.02, -0.85, -0.3);                // rabeta subindo
      blob(0.24, 0.11, 0.9, seatMat, 0, 1.1, -0.48, -0.1);              // banco
      [-1, 1].forEach(function (sd) {
        blob(0.07, 0.24, 0.58, paintDark, sd * 0.3, 0.84, 0.16, 0.18);    // carenagem lateral
        bar(sd * 0.17, 1.52, 0.78, sd * 0.17, 0.62, 1.32, 0.055, chrome); // garfo
        bar(sd * 0.2, 0.72, -0.35, sd * 0.2, 0.62, -1.28, 0.05, blackTrim); // balança
        bar(sd * 0.3, 0.58, -0.28, sd * 0.58, 0.58, -0.28, 0.045, chrome);  // pedaleira
        bar(sd * 0.34, 1.5, 0.66, sd * 0.56, 1.5, 0.66, 0.07, seatMat);    // manopla
        bar(sd * 0.3, 1.52, 0.66, sd * 0.44, 1.72, 0.6, 0.025, chrome);
        blob(0.1, 0.07, 0.035, chrome, sd * 0.47, 1.75, 0.6);           // espelho
      });
      var fenM = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.07, 12, 24, Math.PI * 0.7), paint);
      fenM.rotation.y = Math.PI / 2; fenM.rotation.x = 0.35; fenM.scale.set(1, 1, 1.25);
      fenM.position.set(0, 0.68, 1.32); body.add(fenM);
      var fenMR = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.06, 12, 24, Math.PI * 0.55), paintDark);
      fenMR.rotation.y = Math.PI / 2; fenMR.rotation.x = -0.5; fenMR.scale.set(1, 1, 1.5);
      fenMR.position.set(0, 0.68, -1.28); body.add(fenMR);
      headlight(0, 1.18, 1.3, 0.16);
      var shield = blob(0.24, 0.28, 0.04, lam(0xbfe6ff, { roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.55 }), 0, 1.58, 1.06, 0.42);
      shield.position.set(0, 1.42, 1.08); shield.castShadow = false;
      bar(-0.56, 1.5, 0.66, 0.56, 1.5, 0.66, 0.045, blackTrim);         // guidão
      bar(0, 1.26, 0.74, 0, 1.5, 0.66, 0.05, chrome);
      // sem plaquinha na frente da moto (parecia um rosto)
      var mex = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 1.25, 18), chrome);
      mex.rotation.x = Math.PI / 2 - 0.14; mex.position.set(0.42, 0.62, -0.95); body.add(mex);
      var mexTip = new THREE.Mesh(new THREE.CircleGeometry(0.1, 14), lam(0x1c242c));
      mexTip.position.set(0.42, 0.71, -1.58); mexTip.rotation.y = Math.PI; body.add(mexTip);
      ledBar(-0.16, 1.32, 1.28, 0.34, 0.5); ledBar(0.16, 1.32, 1.28, 0.34, -0.5);
      blob(0.3, 0.16, 0.72, paintDark, 0, 0.48, 0.05, 0.08);
      [-1, 1].forEach(function (sd) { blob(0.04, 0.07, 0.66, paintLight, sd * 0.42, 0.98, 0.12, 0.18); });
      blob(0.26, 0.05, 0.06, lam(0xff2d55, { emissive: 0xaa0033, emissiveIntensity: 1.4 }), 0, 1.16, -1.18, -0.25);
      steering.visible = false;
    }

    // Bichinho sentado: corpinho, bracinhos no volante, cabeça grande.
    var driver = new THREE.Group();
    driver.position.set(0, vehicle === "quad" ? 1.0 : vehicle === "moto" ? 0.94 : 0.66,
      vehicle === "moto" ? -0.48 : -0.44);
    if (vehicle !== "kart") driver.rotation.x = vehicle === "moto" ? 0.16 : 0.08; // inclinado para o guidão
    body.add(driver);
    var torso = new THREE.Mesh(new THREE.SphereGeometry(0.52, 28, 24),
      lam(skin.outfit, { flatShading: false }));
    torso.scale.set(vehicle === "kart" ? 1 : 0.86, 1.12, 0.88);
    torso.position.y = 0.52;
    driver.add(torso);
    var belly = new THREE.Mesh(new THREE.SphereGeometry(0.4, 24, 20), lam(skin.belly));
    belly.scale.set(vehicle === "kart" ? 0.85 : 0.6, vehicle === "kart" ? 1 : 0.8, 0.45);
    belly.position.set(0, 0.46, 0.34);
    driver.add(belly);
    if (doll && character === "eu" && av.outfit !== "macacao" && vehicle === "kart") {
      // Saia do vestido rodando sobre o banco do kart.
      var skirt = new THREE.Mesh(new THREE.ConeGeometry(0.78, 0.85, 16, 1, true),
        lam(skin.outfit, { flatShading: false, side: THREE.DoubleSide }));
      skirt.position.y = 0.28;
      driver.add(skirt);
      var skirtTrim = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.06, 8, 20), lam(0xffffff));
      skirtTrim.rotation.x = Math.PI / 2;
      skirtTrim.position.y = -0.12;
      driver.add(skirtTrim);
    }
    var arms = [];
    [-1, 1].forEach(function (sd) {
      var armPivot = new THREE.Group();
      armPivot.position.set(sd * 0.5, 0.88, 0.12);
      var arm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.62, 20),
        lam(skin.outfit, { flatShading: false }));
      arm.position.set(sd * 0.02, -0.04, 0.3);
      arm.rotation.set(vehicle === "kart" ? 1.28 : 1.05, 0, sd * (vehicle === "kart" ? 0.32 : 0.55));
      armPivot.add(arm);
      driver.add(armPivot);
      arms.push(armPivot);
      var paw = new THREE.Mesh(new THREE.SphereGeometry(0.135, 24, 18), lam(skin.fur));
      paw.position.set(sd * (vehicle === "moto" ? 0.45 : vehicle === "quad" ? 0.68 : 0.27), vehicle === "kart" ? 0.38 : 0.56, vehicle === "moto" ? 1.12 : vehicle === "quad" ? 0.72 : 0.8);
      driver.add(paw);
      var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.8, 18),
        lam(skin.outfit, { flatShading: false }));
      leg.position.set(sd * (vehicle === "kart" ? 0.34 : 0.42), vehicle === "kart" ? 0.08 : -0.12, vehicle === "kart" ? 0.52 : 0.3);
      leg.rotation.x = vehicle === "kart" ? Math.PI / 2 - 0.18 : 0.55; leg.rotation.z = sd * (vehicle === "kart" ? 0 : 0.28);
      driver.add(leg);
      var shoe = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.46),
        lam(doll ? (DOLL_SHOES[av.shoes] || 0xff5d8f) : 0xffffff, { flatShading: false }));
      shoe.position.set(sd * (vehicle === "kart" ? 0.34 : 0.55), vehicle === "kart" ? 0.02 : -0.38, vehicle === "kart" ? 0.98 : 0.22);
      driver.add(shoe);
    });
    // Cachecol colorido voando atrás do pescoço.
    var scarf = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, vehicle === "kart" ? 0.95 : 0.55),
      lam(skin.outfit === 0xff5d8f ? 0xffc531 : 0xff5d8f, { flatShading: false }));
    scarf.position.set(0.14, 1.02, vehicle === "kart" ? -0.72 : -0.55);
    scarf.rotation.x = 0.5;
    driver.add(scarf);
    var head = new THREE.Group();
    head.position.y = 1.38;
    driver.add(head);
    var skull = new THREE.Mesh(new THREE.SphereGeometry(0.56, 32, 28),
      lam(skin.fur, { flatShading: false }));
    skull.scale.set(!doll && animal === "coruja" ? 1.1 : 1, 0.94, 0.94);
    head.add(skull);
    // Rostinho (aparece quando ultrapassa e olha para trás nas curvas).
    var face = new THREE.Mesh(new THREE.SphereGeometry(0.44, 28, 24), lam(skin.belly));
    face.scale.set(0.92, 0.82, 0.6);
    face.position.set(0, -0.06, 0.3);
    head.add(face);
    [-1, 1].forEach(function (sd) {
      var eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 18), lam(0x20242c));
      eye.position.set(sd * 0.2, 0.1, 0.52);
      head.add(eye);
      var shine = new THREE.Mesh(new THREE.SphereGeometry(0.03, 24, 18),
        new THREE.MeshBasicMaterial({ color: 0xffffff }));
      shine.position.set(sd * 0.17, 0.15, 0.59);
      head.add(shine);
      var cheek = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 18), lam(0xffb3c6));
      cheek.scale.set(1, 0.7, 0.4);
      cheek.position.set(sd * 0.36, -0.14, 0.42);
      head.add(cheek);
    });
    var nose = new THREE.Mesh(new THREE.SphereGeometry(0.09, 24, 18),
      lam(doll ? 0xe8a088 : animal === "coruja" || animal === "passarinho" ? 0xffa726 : 0xe56b8c));
    nose.scale.set(1.15, 0.75, 0.7);
    nose.position.set(0, -0.08, 0.56);
    head.add(nose);
    if (doll) {
      // Cabelo da boneca visto de tras (a camera fica atras do kart):
      // volume cobrindo topo, laterais e costas ate a nuca, igual ao
      // avatar dela. Trocar cabelo ou roupa no avatar muda aqui.
      var hairColor = character === "boneco" ? 0x4a3220 : (DOLL_HAIR[av.hairColor] || 0x6a4126);
      var hairMat = lam(hairColor, { flatShading: false });
      var hairStyle = character === "boneco" ? "curto" : (av.hair || "solto");
      var cap = new THREE.Mesh(new THREE.SphereGeometry(0.6, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
      cap.position.set(0, 0.1, -0.06);
      cap.rotation.x = -0.35;
      head.add(cap);
      if (hairStyle === "cacheado") {
        // Cachos em camadas: topo, laterais e costas com volume.
        for (var ci2 = 0; ci2 < 26; ci2++) {
          var ca = ci2 / 26 * Math.PI * 2;
          var cy = 0.42 - (ci2 % 3) * 0.3;
          if (Math.sin(ca) > 0.72 && cy < 0.15) continue; // nao cobre o rosto
          var curl = new THREE.Mesh(new THREE.SphereGeometry(0.21, 24, 18), hairMat);
          curl.position.set(Math.cos(ca) * 0.52, cy, Math.sin(ca) * 0.52 - 0.05);
          head.add(curl);
        }
        for (var cj = 0; cj < 9; cj++) {
          var backCurl = new THREE.Mesh(new THREE.SphereGeometry(0.23, 24, 18), hairMat);
          backCurl.position.set((cj % 3 - 1) * 0.34, -0.18 - Math.floor(cj / 3) * 0.3, -0.5);
          head.add(backCurl);
        }
      } else if (hairStyle === "coque") {
        var bun = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 20), hairMat);
        bun.position.set(0, 0.68, -0.28);
        head.add(bun);
        var backHair = new THREE.Mesh(new THREE.SphereGeometry(0.56, 28, 20), hairMat);
        backHair.scale.set(0.98, 0.95, 0.55);
        backHair.position.set(0, -0.05, -0.34);
        head.add(backHair);
      } else if (hairStyle === "trancinhas") {
        var backHair2 = new THREE.Mesh(new THREE.SphereGeometry(0.56, 28, 20), hairMat);
        backHair2.scale.set(0.98, 0.9, 0.55);
        backHair2.position.set(0, -0.02, -0.34);
        head.add(backHair2);
        [-1, 1].forEach(function (sd) {
          for (var bi2 = 0; bi2 < 4; bi2++) {
            var bead = new THREE.Mesh(new THREE.SphereGeometry(0.17 - bi2 * 0.015, 24, 18), hairMat);
            bead.position.set(sd * (0.58 + bi2 * 0.05), -0.15 - bi2 * 0.3, -0.18 - bi2 * 0.05);
            head.add(bead);
          }
          var tie = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 18), lam(0xff5d8f));
          tie.position.set(sd * 0.76, -1.32, -0.4);
          head.add(tie);
        });
      } else if (hairStyle === "solto") {
        var backPanel = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.5, 0.34), hairMat);
        backPanel.position.set(0, -0.55, -0.5);
        backPanel.rotation.x = 0.1;
        head.add(backPanel);
        [-1, 1].forEach(function (sd) {
          var sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.15, 0.62), hairMat);
          sidePanel.position.set(sd * 0.55, -0.4, -0.12);
          head.add(sidePanel);
        });
      }
      if (character === "pai" && av.beard) {
        var beard = new THREE.Mesh(new THREE.SphereGeometry(0.46, 26, 20), hairMat);
        beard.scale.set(0.95, 0.85, 0.62);
        beard.position.set(0, -0.34, 0.3);
        head.add(beard);
        var moustache = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 18), hairMat);
        moustache.scale.set(1.5, 0.5, 0.6);
        moustache.position.set(0, -0.16, 0.54);
        head.add(moustache);
      }
      // Acessorio que ela escolheu no avatar, ou o do papai/mamae.
      var acc = (character === "eu" || character === "pai") ? (av.accessory || "") : "";
      if (acc === "laco") {
        var bow2 = new THREE.Group();
        [-1, 1].forEach(function (sd) {
          var loop2 = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.4, 8), lam(0xff5d8f));
          loop2.position.x = sd * 0.21;
          loop2.rotation.z = sd * Math.PI / 2;
          bow2.add(loop2);
        });
        bow2.add(new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 18), lam(0xffc531)));
        bow2.position.set(0.36, 0.62, 0.1);
        head.add(bow2);
      } else if (acc === "tiara" || acc === "coroa") {
        var band = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.07, 8, 20, Math.PI),
          lam(0xffc531, { flatShading: false }));
        band.position.set(0, 0.28, 0.08);
        band.rotation.z = 0;
        head.add(band);
        if (acc === "coroa") [-0.35, 0, 0.35].forEach(function (cx) {
          var spike = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.42, 7), lam(0xffc531, { flatShading: false }));
          spike.position.set(cx, 0.82, 0.08);
          head.add(spike);
        });
      } else if (acc === "chapeu") {
        var brim2 = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.9, 0.09, 36), lam(0xff8ac2));
        brim2.position.y = 0.42;
        head.add(brim2);
        var top = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.5, 32), lam(0xff5d8f));
        top.position.y = 0.68;
        head.add(top);
      } else if (acc === "bone") {
        var capTop2 = new THREE.Mesh(new THREE.SphereGeometry(0.6, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.52), lam(0x3aa0ff, { flatShading: false }));
        capTop2.position.set(0, 0.16, -0.02); head.add(capTop2);
        var brim3 = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.09, 0.62), lam(0x1c6fc4, { flatShading: false }));
        brim3.position.set(0, 0.3, 0.72); head.add(brim3);
      } else if (acc === "oculos") {
        [-1, 1].forEach(function (sd) {
          var ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 8, 18), lam(0x7c4dff));
          ring.position.set(sd * 0.22, 0.1, 0.56);
          head.add(ring);
        });
      } else if (acc === "fones") {
        var fband = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.07, 8, 20, Math.PI), lam(0x37474f));
        fband.position.y = 0.12;
        head.add(fband);
        [-1, 1].forEach(function (sd) {
          var cup = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 28), lam(0xff5d8f));
          cup.rotation.z = Math.PI / 2;
          cup.position.set(sd * 0.6, 0.02, 0);
          head.add(cup);
        });
      } else if (acc === "varinha") {
        var wand = new THREE.Group();
        var stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.95, 18), lam(0xffc531));
        wand.add(stick);
        var wstar = new THREE.Mesh(new THREE.OctahedronGeometry(0.2),
          lam(0xffe66d, { emissive: 0x997700, flatShading: false }));
        wstar.scale.set(1, 1.25, 0.45);
        wstar.position.y = 0.62;
        wand.add(wstar);
        wand.position.set(0.42, 0.75, 0.95);
        wand.rotation.z = -0.5;
        driver.add(wand);
      }
      if (character === "eu" && av.pet && PET_COLORS[av.pet]) {
        // Bichinho companheiro dela, sentadinho atras no kart.
        var pet = new THREE.Group();
        var petColor = PET_COLORS[av.pet];
        var petBody = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 18), lam(petColor, { flatShading: false }));
        petBody.scale.set(1, 0.95, 1.1);
        pet.add(petBody);
        var petHead = new THREE.Mesh(new THREE.SphereGeometry(0.26, 24, 18), lam(petColor, { flatShading: false }));
        petHead.position.set(0, 0.42, 0.16);
        pet.add(petHead);
        [-1, 1].forEach(function (sd) {
          var petEar = new THREE.Mesh(
            av.pet === "coelho" ? new THREE.CapsuleGeometry(0.08, 0.3, 8, 18)
              : new THREE.ConeGeometry(0.11, 0.26, 7),
            lam(petColor, { flatShading: false }));
          petEar.position.set(sd * 0.15, av.pet === "coelho" ? 0.82 : 0.68, 0.12);
          pet.add(petEar);
          var petEye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 24, 18), lam(0x20242c));
          petEye.position.set(sd * 0.1, 0.46, 0.4);
          pet.add(petEye);
        });
        if (av.pet === "tartaruga") {
          var shellTop = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 18, 0, Math.PI * 2, 0, Math.PI / 2),
            lam(0x2e7d3f, { flatShading: false }));
          shellTop.position.y = 0.08;
          pet.add(shellTop);
        }
        pet.position.set(-0.62, 0.32, -0.78);
        driver.add(pet);
      }
    } else if (animal === "coruja") {
      [-1, 1].forEach(function (sd) {
        var tuft = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.38, 8),
          lam(skin.fur, { flatShading: false }));
        tuft.position.set(sd * 0.46, 0.46, 0);
        tuft.rotation.z = sd * -0.35;
        head.add(tuft);
        var wing = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 18),
          lam(0x8a5a36, { flatShading: false }));
        wing.scale.set(0.4, 1.15, 0.8);
        wing.position.set(sd * 0.56, 0.5, -0.12);
        driver.add(wing);
      });
      var bow = new THREE.Group();
      [-1, 1].forEach(function (sd) {
        var loop = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.34, 8), lam(0xff5d8f));
        loop.position.x = sd * 0.18;
        loop.rotation.z = sd * Math.PI / 2;
        bow.add(loop);
      });
      var knot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 18), lam(0xffc531));
      bow.add(knot);
      bow.position.set(0.34, 0.52, 0.18);
      head.add(bow);
    } else if (animal === "gato") {
      [-1, 1].forEach(function (sd) {
        var ear = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.46, 4),
          lam(skin.fur, { flatShading: false }));
        ear.position.set(sd * 0.34, 0.52, 0);
        ear.rotation.z = sd * -0.18;
        head.add(ear);
        var inner = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.28, 4), lam(0xffb3c6));
        inner.position.set(sd * 0.34, 0.5, 0.1);
        head.add(inner);
      });
      var tail = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 1.0, 18),
        lam(skin.fur, { flatShading: false }));
      tail.position.set(0.42, 0.35, -0.62);
      tail.rotation.set(-0.7, 0, -0.5);
      driver.add(tail);
    } else if (animal === "coelha") {
      [-1, 1].forEach(function (sd) {
        var ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.62, 8, 20),
          lam(skin.fur, { flatShading: false }));
        ear.position.set(sd * 0.26, 0.82, -0.04);
        ear.rotation.z = sd * -0.14;
        head.add(ear);
        var inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.44, 8, 18), lam(0xffb3c6));
        inner.position.set(sd * 0.26, 0.8, 0.07);
        inner.rotation.z = sd * -0.14;
        head.add(inner);
      });
      var puffTail = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 18), lam(0xffffff));
      puffTail.position.set(0, 0.22, -0.62);
      driver.add(puffTail);
    } else if (animal === "passarinho") {
      var beak = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 9), lam(0xffa726, { flatShading: false }));
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, -0.1, 0.72);
      head.add(beak);
      [-0.22, 0, 0.22].forEach(function (cx, ci3) {
        var crest = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.55, 7), lam(0xff5d8f, { flatShading: false }));
        crest.position.set(cx, 0.62, -0.05);
        crest.rotation.z = -cx * 1.4;
        crest.rotation.x = -0.3;
        head.add(crest);
      });
      [-1, 1].forEach(function (sd) {
        var wing2 = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 18), lam(0x2f7fd0, { flatShading: false }));
        wing2.scale.set(0.38, 1.15, 0.85);
        wing2.position.set(sd * 0.57, 0.5, -0.1);
        driver.add(wing2);
      });
      [-0.3, 0, 0.3].forEach(function (tx) {
        var feather = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 0.85), lam(0x2f7fd0, { flatShading: false }));
        feather.position.set(tx, 0.32, -0.85);
        feather.rotation.x = -0.45;
        feather.rotation.y = tx * 0.8;
        driver.add(feather);
      });
    } else if (animal === "tartaruga") {
      var shellBack = new THREE.Mesh(new THREE.SphereGeometry(0.68, 28, 20, 0, Math.PI * 2, 0, Math.PI / 2),
        lam(0x2e7d3f, { flatShading: false }));
      shellBack.scale.set(1, 1.05, 0.9);
      shellBack.position.set(0, 0.42, -0.3);
      shellBack.rotation.x = -0.5;
      driver.add(shellBack);
      [[0, 1.02, -0.52], [-0.34, 0.82, -0.62], [0.34, 0.82, -0.62], [0, 0.6, -0.78]].forEach(function (sp3) {
        var patch2 = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 18), lam(0x57b84c));
        patch2.scale.set(1, 0.55, 1);
        patch2.position.set(sp3[0], sp3[1], sp3[2]);
        driver.add(patch2);
      });
      var leaf = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 18), lam(0x57b84c, { flatShading: false }));
      leaf.scale.set(1.3, 0.3, 0.8);
      leaf.position.set(0.18, 0.58, 0.05);
      leaf.rotation.z = -0.4;
      head.add(leaf);
    } else if (animal === "hamster") {
      [-1, 1].forEach(function (sd) {
        var earH = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 18), lam(skin.fur, { flatShading: false }));
        earH.scale.set(1, 1, 0.55);
        earH.position.set(sd * 0.4, 0.48, 0);
        head.add(earH);
        var innerH = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 18), lam(0xffb3c6));
        innerH.scale.set(1, 1, 0.4);
        innerH.position.set(sd * 0.4, 0.48, 0.12);
        head.add(innerH);
        var pouch = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 18), lam(skin.belly));
        pouch.scale.set(1, 0.85, 0.7);
        pouch.position.set(sd * 0.42, -0.26, 0.36);
        head.add(pouch);
      });
      var tooth = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.06), lam(0xffffff));
      tooth.position.set(0, -0.34, 0.56);
      head.add(tooth);
      var seed = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 18), lam(0x8a5a36, { flatShading: false }));
      seed.scale.set(0.75, 1.15, 0.75);
      seed.position.set(0.3, 0.98, -0.5);
      driver.add(seed);
    } else {
      [-1, 1].forEach(function (sd) {
        var ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.5, 8, 20),
          lam(0x8a5a36, { flatShading: false }));
        ear.position.set(sd * 0.55, 0.08, 0);
        ear.rotation.z = sd * 0.35;
        head.add(ear);
      });
      var tail2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.8, 18),
        lam(skin.fur, { flatShading: false }));
      tail2.position.set(-0.4, 0.4, -0.6);
      tail2.rotation.set(-0.9, 0, 0.55);
      driver.add(tail2);
      var cap = new THREE.Mesh(new THREE.SphereGeometry(0.58, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2.4),
        lam(0x2ec4a6, { flatShading: false }));
      cap.position.y = 0.1;
      head.add(cap);
      var brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.07, 24), lam(0x25a58c));
      brim.scale.set(1, 1, 0.75);
      brim.position.set(0, 0.34, 0.52);
      head.add(brim);
    }

    // Sombra redonda no chão (leve, sem shadow map).
    var shadow = new THREE.Mesh(new THREE.CircleGeometry(1.38, 20),
      new THREE.MeshBasicMaterial({ color: 0x2a1e08, transparent: true, opacity: 0.26, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(1, 1.45, 1);

    // Chamas da turbinha e brilho da estrela.
    var flames = [];
    [-0.42, 0.42].forEach(function (x) {
      var flame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.5, 10),
        new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.9 }));
      flame.rotation.x = -Math.PI / 2 - 0.1;
      flame.position.set(x, 0.52, -2.35);
      flame.visible = false;
      body.add(flame);
      flames.push(flame);
      var core = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.0, 8),
        new THREE.MeshBasicMaterial({ color: 0xffe66d, transparent: true, opacity: 0.95 }));
      core.rotation.x = -Math.PI / 2 - 0.1;
      core.position.set(x, 0.52, -2.2);
      core.visible = false;
      body.add(core);
      flames.push(core);
    });
    var starGlow = new THREE.Mesh(new THREE.SphereGeometry(1.9, 28, 20),
      new THREE.MeshBasicMaterial({ color: 0xffd93b, transparent: true, opacity: 0.18, depthWrite: false }));
    starGlow.position.y = 1.0;
    starGlow.visible = false;
    body.add(starGlow);


    g.scale.setScalar(1.18);
    return {
      group: g, body: body, driver: driver, head: head, wheels: wheels,
      frontPivots: frontPivots, steering: steering, shadow: shadow, arms: arms, scarf: scarf,
      flames: flames, starGlow: starGlow, animal: animal,
    };
  }

  function nameSprite(name, colorHex) {
    var cv = document.createElement("canvas");
    cv.width = 256; cv.height = 72;
    var ctx = cv.getContext("2d");
    ctx.fillStyle = "rgba(10,35,66,.78)";
    ctx.beginPath();
    ctx.roundRect(28, 10, 200, 52, 26);
    ctx.fill();
    ctx.strokeStyle = colorHex || "#ffffff";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 34px sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(name, 128, 38);
    var tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
    sp.scale.set(2.35, 0.66, 1);
    return sp;
  }

  // Itens caprichados (20/12/2026, pedido de Felipe): banana curva de
  // verdade, casquinha lisa com pintinhas, estrela e raio recortados
  // com relevo, foguete com chama e caixinha colorida — formas curvas,
  // brilho e sombra, sem bloco. Arte nossa.
  function shiny(color, opts) {
    if (useStandard && THREE.MeshPhysicalMaterial) {
      var o2 = { color: color, roughness: 0.24, metalness: 0.12,
        clearcoat: 0.85, clearcoatRoughness: 0.22 };
      if (opts) for (var k2 in opts) o2[k2] = opts[k2];
      delete o2.shininess; delete o2.specular;
      return new THREE.MeshPhysicalMaterial(o2);
    }
    var o = { color: color, shininess: 75, specular: 0x888888 };
    if (opts) for (var k in opts) o[k] = opts[k];
    return new THREE.MeshPhongMaterial(o);
  }
  function blobShadow(r, opacity) {
    var m = new THREE.Mesh(new THREE.CircleGeometry(r, 24),
      new THREE.MeshBasicMaterial({ color: 0x10233f, transparent: true,
        opacity: opacity == null ? 0.3 : opacity, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.03;
    m.scale.set(1, 0.72, 1);
    return m;
  }
  function glowSprite(rgba, size) {
    var tex = canvasTex(128, 128, function (ctx) {
      var gr = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
      gr.addColorStop(0, rgba);
      gr.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gr; ctx.fillRect(0, 0, 128, 128);
    });
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(size, size, 1);
    return sp;
  }
  function tubeAlong(points, radius, material, segments) {
    var curve = new THREE.CatmullRomCurve3(points.map(function (p) {
      return new THREE.Vector3(p[0], p[1], p[2]);
    }));
    return new THREE.Mesh(
      new THREE.TubeGeometry(curve, segments || 20, radius, 12, false), material);
  }

  function buildItemBox() {
    var g = new THREE.Group();
    var faceTex = canvasTex(256, 256, function (ctx, w, h) {
      var gr = ctx.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, "#ffe259"); gr.addColorStop(0.45, "#ffa751");
      gr.addColorStop(0.75, "#ff5d8f"); gr.addColorStop(1, "#7c4dff");
      ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,.28)";
      ctx.beginPath(); ctx.ellipse(70, 52, 88, 34, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 14;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.font = "900 168px sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.lineWidth = 20; ctx.strokeStyle = "#5a32c4";
      ctx.strokeText("?", w / 2, h / 2 + 8);
      ctx.fillStyle = "#ffffff";
      ctx.fillText("?", w / 2, h / 2 + 8);
    });
    var cube = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 1.3),
      shiny(0xffffff, { map: faceTex, transparent: true, opacity: 0.96,
        emissive: 0x553300 }));
    var edges = new THREE.LineSegments(new THREE.EdgesGeometry(cube.geometry),
      new THREE.LineBasicMaterial({ color: 0xffffff }));
    cube.add(edges);
    var band = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.055, 10, 40),
      shiny(0xffd93b, { emissive: 0x775500 }));
    band.rotation.x = Math.PI / 2;
    cube.add(band);
    g.add(cube);
    g.add(glowSprite("rgba(255,214,90,.8)", 3.6));
    var boxShadow = blobShadow(0.95, 0.22);
    boxShadow.position.y = -1.16;
    g.add(boxShadow);
    return { group: g, cube: cube };
  }

  function buildBanana(withShadow) {
    var g = new THREE.Group();
    var peelMat = shiny(0xffc61a);
    var innerMat = shiny(0xfff3b0);
    var fruitMat = shiny(0xffd93b);
    // Quatro cascas curvas abertas, como banana descascada na pista.
    for (var i = 0; i < 4; i++) {
      var a = i * Math.PI / 2 + 0.45;
      var dx = Math.cos(a), dz = Math.sin(a);
      var strip = tubeAlong([
        [0, 0.1, 0], [dx * 0.3, 0.4, dz * 0.3],
        [dx * 0.58, 0.46, dz * 0.58], [dx * 0.82, 0.24, dz * 0.82],
      ], 0.115, peelMat);
      strip.scale.y = 0.78;
      g.add(strip);
      var inner = tubeAlong([
        [dx * 0.08, 0.2, dz * 0.08], [dx * 0.34, 0.46, dz * 0.34],
        [dx * 0.6, 0.5, dz * 0.6], [dx * 0.8, 0.3, dz * 0.8],
      ], 0.055, innerMat);
      inner.scale.y = 0.78;
      g.add(inner);
      var tip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 24, 18),
        shiny(0x8a5a2b));
      tip.position.set(dx * 0.84, 0.2, dz * 0.84);
      g.add(tip);
    }
    // A fruta curva no meio, com risquinho claro e pontinha marrom.
    var fruit = tubeAlong([
      [-0.05, 0.12, 0], [0.02, 0.46, 0.02],
      [0.18, 0.74, 0.04], [0.42, 0.9, 0.04],
    ], 0.155, fruitMat, 24);
    g.add(fruit);
    var stripe = tubeAlong([
      [-0.02, 0.2, 0.13], [0.06, 0.5, 0.15],
      [0.22, 0.76, 0.16], [0.42, 0.9, 0.14],
    ], 0.045, innerMat, 24);
    g.add(stripe);
    var fruitTip = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8),
      shiny(0x6b4423));
    fruitTip.position.set(0.46, 0.92, 0.04);
    g.add(fruitTip);
    var stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.34, 10),
      shiny(0x7a9a3d));
    stem.position.set(-0.12, 0.2, 0);
    stem.rotation.z = 0.55;
    g.add(stem);
    if (withShadow) g.add(blobShadow(0.85));
    g.scale.setScalar(1.3);
    return g;
  }

  function starShape(R, r) {
    var shape = new THREE.Shape();
    for (var i = 0; i < 10; i++) {
      var rad = i % 2 === 0 ? R : r;
      var a = Math.PI / 2 + i * Math.PI / 5;
      var x = Math.cos(a) * rad, y = Math.sin(a) * rad;
      if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
    shape.closePath();
    return shape;
  }
  function extruded(shape, depth, material) {
    var geo = new THREE.ExtrudeGeometry(shape, {
      depth: depth, bevelEnabled: true, bevelThickness: 0.05,
      bevelSize: 0.045, bevelSegments: 3, curveSegments: 8 });
    geo.translate(0, 0, -depth / 2);
    return new THREE.Mesh(geo, material);
  }

  function buildHeldItem(kind, withShadow) {
    var g = new THREE.Group();
    if (kind === "banana") {
      var b = buildBanana(false);
      b.scale.setScalar(0.95);
      b.position.y = -0.35;
      g.add(b);
    } else if (kind === "casquinha") {
      var dome = new THREE.Mesh(new THREE.SphereGeometry(0.47, 28, 20),
        shiny(0x2f9df4));
      dome.scale.set(1, 0.8, 1.12);
      dome.position.y = 0.08;
      g.add(dome);
      var belly = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16),
        shiny(0xffffff));
      belly.scale.set(0.92, 0.5, 1.02);
      belly.position.y = -0.14;
      g.add(belly);
      var rim = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.075, 12, 32),
        shiny(0xffffff));
      rim.rotation.x = Math.PI / 2;
      rim.scale.set(1, 1.12, 1);
      rim.position.y = -0.16;
      g.add(rim);
      // Pintinhas brancas lisas sobre a casquinha.
      [[0.24, 0.34, 0.3], [-0.28, 0.3, 0.26], [0.02, 0.44, -0.28],
       [-0.34, 0.18, -0.24], [0.36, 0.16, -0.2]].forEach(function (p) {
        var spot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10),
          shiny(0xffffff));
        spot.scale.set(1, 0.45, 1);
        spot.position.set(p[0], p[1], p[2]);
        g.add(spot);
      });
      var knob = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12),
        shiny(0xffffff));
      knob.position.y = 0.48;
      g.add(knob);
      if (withShadow) { var sh = blobShadow(0.62); sh.position.y = -0.5; g.add(sh); }
    } else if (kind === "estrela") {
      var star = extruded(starShape(0.56, 0.27), 0.2,
        shiny(0xffc61a, { emissive: 0x8a5f00 }));
      g.add(star);
      var face = extruded(starShape(0.4, 0.2), 0.06,
        shiny(0xffe66d, { emissive: 0x997700 }));
      face.position.z = 0.13;
      g.add(face);
      [-0.13, 0.13].forEach(function (x) {
        var eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8),
          shiny(0x33244d));
        eye.position.set(x, 0.05, 0.24);
        g.add(eye);
      });
      var smile = new THREE.Mesh(
        new THREE.TorusGeometry(0.11, 0.022, 8, 20, Math.PI),
        shiny(0x33244d));
      smile.rotation.z = Math.PI;
      smile.position.set(0, -0.04, 0.24);
      g.add(smile);
      g.add(glowSprite("rgba(255,220,90,.85)", 2.1));
    } else if (kind === "turbo") {
      var body = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.82, 24),
        shiny(0xef476f));
      body.rotation.x = Math.PI / 2;
      g.add(body);
      var nose = new THREE.Mesh(new THREE.SphereGeometry(0.25, 24, 16),
        shiny(0xffffff));
      nose.scale.set(1, 1, 1.7);
      nose.position.z = 0.5;
      g.add(nose);
      var bandR = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.045, 10, 28),
        shiny(0xffd93b, { emissive: 0x775500 }));
      bandR.position.z = -0.28;
      g.add(bandR);
      var win = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 12),
        shiny(0x8fd8ff, { emissive: 0x225577 }));
      win.scale.set(1, 1, 0.45);
      win.position.set(0, 0.14, 0.3);
      g.add(win);
      for (var fi = 0; fi < 3; fi++) {
        var fa = fi * Math.PI * 2 / 3 + 0.5;
        var fin = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.44, 12),
          shiny(0x7c4dff));
        fin.scale.set(1, 1, 0.4);
        fin.position.set(Math.cos(fa) * 0.3, Math.sin(fa) * 0.3, -0.42);
        fin.rotation.z = fa - Math.PI / 2;
        g.add(fin);
      }
      var flame = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.62, 18),
        shiny(0xff7b1c, { emissive: 0xaa4400, transparent: true, opacity: 0.92 }));
      flame.rotation.x = -Math.PI / 2;
      flame.position.z = -0.72;
      g.add(flame);
      var flameIn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42, 14),
        shiny(0xffe66d, { emissive: 0xaa8800, transparent: true, opacity: 0.95 }));
      flameIn.rotation.x = -Math.PI / 2;
      flameIn.position.z = -0.66;
      g.add(flameIn);
      g.add(glowSprite("rgba(255,150,70,.55)", 1.7));
    } else if (kind === "raio") {
      var boltShape = new THREE.Shape();
      boltShape.moveTo(0.16, 0.62);
      boltShape.lineTo(-0.3, -0.02);
      boltShape.lineTo(-0.02, -0.02);
      boltShape.lineTo(-0.18, -0.62);
      boltShape.lineTo(0.34, 0.1);
      boltShape.lineTo(0.04, 0.1);
      boltShape.closePath();
      var back = extruded(boltShape, 0.1,
        shiny(0xff7b1c, { emissive: 0x883300 }));
      back.scale.set(1.18, 1.12, 1);
      back.position.z = -0.05;
      g.add(back);
      var bolt = extruded(boltShape, 0.16,
        shiny(0xffe14d, { emissive: 0xa37c00 }));
      g.add(bolt);
      g.add(glowSprite("rgba(255,230,110,.8)", 1.9));
    }
    return g;
  }

  // ---------- Cena da corrida ----------
  var view = null;
  function ensureView(canvas, track, quality) {
    track = TRACK_SHAPE[track] ? track : "praia";
    quality = quality === "tv" ? "tv" : "normal";
    useStandard = quality !== "tv";
    if (view && view.canvas === canvas && view.track === track && view.quality === quality) return view;
    currentTrack = track;
    disposeView();
    // Televisão/TV Box fraco: sem antialias e resolução interna baixa
    // (a imagem estica para preencher); celular mantém o capricho.
    texAniso = quality === "tv" ? 1 : 8;
    useStandard = quality !== "tv";
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: quality !== "tv" });
    renderer.setPixelRatio(quality === "tv" ? 0.5 : Math.min(2, window.devicePixelRatio || 1));
    if (quality !== "tv" && THREE.ACESFilmicToneMapping) { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.18; }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    var scene = new THREE.Scene();
    var TH = TRACK_THEMES[track];
    scene.background = new THREE.Color(TH.bg);
    var camera = new THREE.PerspectiveCamera(67, 0.6, 0.1, quality === "tv" ? 520 : 900);
    scene.add(new THREE.HemisphereLight(TH.hemiSky, TH.hemiGround, TH.hemiInt * 0.92));
    var sunLight = new THREE.DirectionalLight(TH.sunColor, TH.sunInt * 1.42);
    sunLight.position.set(120, 180, -80);
    if (quality !== "tv") {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(2048, 2048);
      sunLight.shadow.camera.left = -72; sunLight.shadow.camera.right = 72;
      sunLight.shadow.camera.top = 72; sunLight.shadow.camera.bottom = -72;
      sunLight.shadow.normalBias = 0.03; sunLight.shadow.radius = 4;
      sunLight.shadow.camera.near = 10; sunLight.shadow.camera.far = 420;
      sunLight.shadow.bias = -0.0006;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    scene.add(sunLight); scene.add(sunLight.target);
    var fill = new THREE.DirectionalLight(0xbfe3ff, 0.35);
    fill.position.set(-90, 70, 110); scene.add(fill);
    var world = buildWorld(scene, track);
    if (quality !== "tv") scene.traverse(function (o) {
      if (o.isMesh && o.material && !o.material.transparent) {
        o.receiveShadow = true;
        // Cenário projeta sombra também (árvore, prédio, guard-rail);
        // chão/mar/céu gigantes ficam de fora para não pesar.
        if (o.geometry) {
          if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
          var br = o.geometry.boundingSphere ? o.geometry.boundingSphere.radius : 0;
          if (br > 2.0 && br < 46) o.castShadow = true;
        }
      }
    });
    view = {
      canvas: canvas, track: track, quality: quality, renderer: renderer, scene: scene, camera: camera,
      world: world, karts: {}, boxes: [], bananas: [], held: {},
      camPos: null, camTarget: null, fov: 67, smoke: [], lastT: 0, sun: sunLight,
    };
    // Enfeites do cenário guardados para a televisão esconder os que
    // estão longe dos karts (menos desenho por quadro no TV Box).
    view.decor = [];
    if (quality === "tv") {
      var keepRoots = [];
      if (world.clouds) keepRoots.push(world.clouds);
      (world.boats || []).forEach(function (b) { keepRoots.push(b); });
      (world.spinners || []).forEach(function (sp) { if (sp.obj) keepRoots.push(sp.obj); });
      scene.updateMatrixWorld(true);
      scene.traverse(function (o) {
        if (!o.isMesh && !o.isSprite) return;
        var node = o, keep = false;
        while (node) { if (keepRoots.indexOf(node) >= 0) { keep = true; break; } node = node.parent; }
        if (keep) return;
        if (o.geometry) {
          if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
          if (o.geometry.boundingSphere && o.geometry.boundingSphere.radius > 45) return;
        }
        var wp = new THREE.Vector3();
        o.getWorldPosition(wp);
        var rad = o.geometry && o.geometry.boundingSphere ? o.geometry.boundingSphere.radius : 3;
        view.decor.push({ o: o, x: wp.x, z: wp.z, base: o.visible, r: rad });
      });
    }
    view.cullKey = "";
    for (var i = 0; i < 6; i++) {
      var row = [];
      for (var bx = 0; bx < 6; bx++) {
        var box = buildItemBox();
        scene.add(box.group);
        row.push(box);
      }
      view.boxes.push(row);
    }
    // Casquinha lançada, girando pela pista.
    view.shell = buildHeldItem("casquinha", true);
    view.shell.visible = false;
    view.shell.scale.setScalar(1.5);
    scene.add(view.shell);
    // Banana tacada voando em arco (ou soltinha para trás).
    view.flyBanana = buildBanana();
    view.flyBanana.visible = false;
    scene.add(view.flyBanana);
    for (var j = 0; j < 10; j++) {
      var ban = buildBanana(true);
      ban.visible = false;
      scene.add(ban);
      view.bananas.push(ban);
    }
    // Fumaçinha da derrapada: sprites reaproveitados.
    var smokeTex = canvasTex(64, 64, function (ctx) {
      var gr = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
      gr.addColorStop(0, "rgba(255,255,255,.85)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gr; ctx.fillRect(0, 0, 64, 64);
    });
    smokeTex.wrapS = smokeTex.wrapT = THREE.ClampToEdgeWrapping;
    for (var k = 0; k < 42; k++) {
      var sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: smokeTex, transparent: true, opacity: 0, depthWrite: false }));
      sp.visible = false;
      scene.add(sp);
      view.smoke.push({ sp: sp, life: 0, vx: 0, vy: 0, vz: 0 });
    }
    view.smokeIdx = 0;
    // Linhas de vento nas bordas quando corre de verdade.
    view.streaks = null;
    if (quality !== "tv") {
      var sGeo = new THREE.BufferGeometry();
      sGeo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(90 * 6), 3));
      var sMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
      view.streaks = new THREE.LineSegments(sGeo, sMat);
      view.streaks.frustumCulled = false;
      view.streakSeed = [];
      for (var si = 0; si < 90; si++)
        view.streakSeed.push({ a: Math.random() * Math.PI * 2, r: 4.5 + Math.random() * 7, d: Math.random() * 42 });
      scene.add(view.streaks);
    }
    return view;
  }
  function disposeView() {
    if (!view) return;
    try {
      view.scene.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          var mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach(function (m) { if (m.map) m.map.dispose(); m.dispose(); });
        }
      });
      view.renderer.dispose();
      // Libera o contexto WebGL de verdade: sem isso, abrir e fechar
      // jogos acumula contextos e o iPhone derruba a página.
      if (view.renderer.forceContextLoss) view.renderer.forceContextLoss();
    } catch (e) { /* cena já descartada */ }
    view = null;
  }

  function kartFor(racer, isMe) {
    var entry = view.karts[racer.id];
    var key = (racer.vehicle || "kart") + "|" + (racer.character || "") + "|" + (racer.color || "") + "|" +
      (racer.avatar ? JSON.stringify(racer.avatar) : "");
    if (entry && entry.key !== key) {
      view.scene.remove(entry.built.group);
      view.scene.remove(entry.built.shadow);
      if (entry.label) view.scene.remove(entry.label);
      delete view.karts[racer.id];
      entry = null;
    }
    if (!entry) {
      var built = buildKart(racer);
      if (view.quality !== "tv") built.group.traverse(function (o) {
        if (o.isMesh && o.material && !o.material.transparent) o.castShadow = true;
      });
      view.scene.add(built.group);
      view.scene.add(built.shadow);
      var label = null;
      if (!isMe) {
        label = nameSprite(String(racer.name || "").split(",")[0], racer.color);
        view.scene.add(label);
      }
      entry = { built: built, label: label, key: key, wheelAngle: 0, smoothX: racer.x, smoothP: racer.progress };
      view.karts[racer.id] = entry;
    }
    return entry;
  }

  function placeKart(entry, racer, dt, time, opts) {
    opts = opts || {};
    // Suaviza o progresso dos outros (vem do servidor a cada 250 ms).
    if (!opts.isMe && !opts.exact && dt > 0) {
      var target = racer.progress;
      var diff = target - entry.smoothP;
      if (Math.abs(diff) > 60) entry.smoothP = target;
      else entry.smoothP += diff * Math.min(1, dt * 7) + (racer.speed || 0) * dt * 0.55;
      entry.smoothX += (racer.x - entry.smoothX) * Math.min(1, dt * 8);
    } else {
      entry.smoothP = racer.progress;
      entry.smoothX = racer.x;
    }
    var p = posAt(entry.smoothP, entry.smoothX);
    var built = entry.built;
    // Desempenho com 10 karts: quem esta muito longe nao desenha.
    var farKart = !opts.isMe && Math.abs(entry.smoothP - (opts.myProgress || 0)) > 240;
    built.group.visible = !farKart;
    built.shadow.visible = !farKart;
    if (farKart) { if (entry.label) entry.label.visible = false; return p; }
    var jumpH = Math.min(1.8, Math.max(0, racer.jump || 0));
    built.group.position.set(p.x, p.y + 0.06 + jumpH * 1.7, p.z);
    var f = p.f;
    var up = { x: -p.bank * p.r.x, y: 1, z: -p.bank * p.r.z };
    var right = {
      x: up.y * f.z - up.z * f.y,
      y: up.z * f.x - up.x * f.z,
      z: up.x * f.y - up.y * f.x,
    };
    var rl = Math.hypot(right.x, right.y, right.z) || 1;
    right.x /= rl; right.y /= rl; right.z /= rl;
    var up2 = {
      x: f.y * right.z - f.z * right.y,
      y: f.z * right.x - f.x * right.z,
      z: f.x * right.y - f.y * right.x,
    };
    if (!placeKart._m4) {
      placeKart._m4 = new THREE.Matrix4();
      placeKart._vr = new THREE.Vector3();
      placeKart._vu = new THREE.Vector3();
      placeKart._vf = new THREE.Vector3();
    }
    var m4 = placeKart._m4.makeBasis(
      placeKart._vr.set(right.x, right.y, right.z),
      placeKart._vu.set(up2.x, up2.y, up2.z),
      placeKart._vf.set(f.x, f.y, f.z));
    built.group.quaternion.setFromRotationMatrix(m4);
    // Inclina nas curvas, derrapa de lado, roda quando escorrega.
    var steer = opts.steer || 0;
    var leanAmt = racer.vehicle === "moto" ? 0.42 : racer.vehicle === "quad" ? 0.16 : 0.1;
    var roll = steer * leanAmt - p.bank * 0.8; // esquerda inclina esquerda, direita inclina direita (eixo local espelhado)
    // Derrapada de verdade: a frente aponta para dentro da curva e a
    // traseira escorrega para fora (slip), o kart andando de lado.
    // Sem derrapar, yaw do corpo é zero: kart alinhado com a pista,
    // só as rodas da frente viram. Corpo de lado é só derrapada.
    var yawExtra = opts.drifting
      ? (typeof opts.slip === "number" ? opts.slip : steer * 0.42)
      : 0;
    if (racer.spinning) yawExtra += Math.sin(time * 14) * 1.4;
    built.body.rotation.set(0, yawExtra, roll);
    // Raio encolhe o kart por um tempo; estrela e turbinha tremem leve.
    var targetScale = racer.small ? 0.7 : 1;
    var curScale = built.body.scale.x || 1;
    built.body.scale.setScalar(curScale + (targetScale - curScale) * Math.min(1, dt * 7));
    var bounce = Math.abs(racer.speed || 0) > 2
      ? Math.sin(time * 26 + entry.smoothP) * 0.022 * Math.min(1, racer.speed / 20) : 0;
    built.body.position.y = bounce;
    built.driver.rotation.z = steer * (racer.vehicle === "moto" ? 0.18 : opts.drifting ? 0.38 : 0.22);
    built.driver.rotation.y = steer * 0.3;
    built.head.rotation.y = steer * 0.45 + Math.sin(time * 1.7 + entry.smoothP * 0.05) * 0.08;
    built.steering.rotation.z = steer * 0.9;
    if (built.arms) built.arms.forEach(function (a, ai) {
      a.rotation.y = steer * 0.38;
      a.rotation.x = -steer * (ai === 0 ? 0.22 : -0.22);
    });
    if (built.scarf) {
      built.scarf.rotation.x = 0.45 + Math.min(0.55, Math.abs(racer.speed || 0) / 46) +
        Math.sin(time * 11 + entry.smoothP) * 0.13;
      built.scarf.rotation.y = -steer * 0.4 + Math.sin(time * 7.3) * 0.12;
    }
    entry.wheelAngle += ((racer.speed || 0) * dt) / 0.46;
    built.wheels.forEach(function (w) { w.spin.rotation.x = entry.wheelAngle * (0.46 / w.radius); });
    built.frontPivots.forEach(function (pv) { pv.rotation.y = -steer * 0.42; });
    var turbo = Boolean(racer.turbo);
    built.flames.forEach(function (fl, i) {
      fl.visible = turbo;
      if (turbo) fl.scale.set(1.7, 1.45 + Math.sin(time * 42 + i * 2) * 0.5, 1.7);
    });
    built.starGlow.visible = Boolean(racer.star);
    if (racer.star) built.starGlow.scale.setScalar(1.25 + Math.sin(time * 9) * 0.16);
    built.shadow.position.set(p.x, p.y + 0.045, p.z);
    built.shadow.scale.setScalar(1 - jumpH * 0.35);
    built.shadow.rotation.z = -Math.atan2(f.x, f.z);
    if (entry.label) {
      var showLabel = Math.abs(entry.smoothP - (opts.myProgress || 0)) < 130;
      entry.label.visible = showLabel;
      entry.label.position.set(p.x, p.y + 2.95, p.z);
    }
    // Item guardado: casquinha/banana giram em volta do kart
    // protegendo (3 na volta); os outros flutuam atras do kart.
    var heldKey = racer.id;
    var held = view.held[heldKey];
    var orbiting = (racer.item === "banana" || racer.item === "casquinha") && (racer.guard || 0) > 0;
    if (racer.item) {
      if (!held || held.kind !== racer.item || held.orbiting !== orbiting) {
        if (held) view.scene.remove(held.group);
        var hg = new THREE.Group();
        if (orbiting) {
          for (var oi = 0; oi < 3; oi++) {
            var piece = buildHeldItem(racer.item);
            piece.scale.setScalar(0.82);
            piece.userData.a = oi * Math.PI * 2 / 3;
            hg.add(piece);
          }
        } else {
          hg.add(buildHeldItem(racer.item));
        }
        held = { kind: racer.item, orbiting: orbiting, group: hg };
        view.scene.add(held.group);
        view.held[heldKey] = held;
      }
      held.group.visible = true;
      if (orbiting) {
        held.group.position.set(p.x, p.y + 0.85 + jumpH * 1.7, p.z);
        held.group.rotation.y = Math.atan2(f.x, f.z);
        held.group.children.forEach(function (piece, pi) {
          var a = time * 3.4 + piece.userData.a;
          piece.visible = pi < (racer.guard || 0);
          piece.position.set(Math.sin(a) * 2.55, Math.sin(time * 6 + pi * 2) * 0.14, Math.cos(a) * 2.55);
          piece.rotation.y = a + Math.PI / 2;
        });
        held.group.scale.setScalar(1);
      } else {
        var back = 2.7;
        held.group.position.set(
          p.x - f.x * back, p.y + 1.05 + Math.sin(time * 5) * 0.12, p.z - f.z * back);
        held.group.rotation.y = time * 3.2;
        held.group.scale.setScalar(0.95);
      }
    } else if (held) {
      held.group.visible = false;
    }

    // Efeitos de acerto (pedido de Felipe): raio de verdade caindo,
    // estrelinhas girando no impacto, fumacinha. Leve: poucos objetos
    // por kart, criados uma vez e reutilizados.
    if (!entry.fx) {
      var boltShape = new THREE.Shape();
      boltShape.moveTo(0.35, 3.4); boltShape.lineTo(-0.55, 0.7); boltShape.lineTo(-0.05, 0.7);
      boltShape.lineTo(-0.4, -0.9); boltShape.lineTo(0.75, 1.15); boltShape.lineTo(0.18, 1.15);
      boltShape.lineTo(0.85, 3.4); boltShape.closePath();
      var bolt = extruded(boltShape, 0.16, lam(0xffd21f, { emissive: 0xffaa00, emissiveIntensity: 0.9 }));
      bolt.visible = false; view.scene.add(bolt);
      var stars = new THREE.Group();
      for (var si = 0; si < 3; si++) {
        var st = extruded(starShape(0.34, 0.16), 0.08, lam(0xffd21f, { emissive: 0xcc8800, emissiveIntensity: 0.7 }));
        st.userData.a = si * Math.PI * 2 / 3; stars.add(st);
      }
      stars.visible = false; view.scene.add(stars);
      entry.fx = { bolt: bolt, stars: stars, boltUntil: 0, starsUntil: 0, wasSmall: false, wasSpinning: false };
    }
    var fx = entry.fx;
    if (racer.small && !fx.wasSmall) {
      fx.boltUntil = time + 1.15;
      for (var bi = 0; bi < 5; bi++) puffSmoke(p.x, p.y + 1.2, p.z, 1.6, 0xffe27a);
    }
    if (racer.spinning && !fx.wasSpinning) {
      fx.starsUntil = time + 1.6;
      for (var hi = 0; hi < 6; hi++) puffSmoke(p.x, p.y + 0.7, p.z, 2.0, 0xffffff);
    }
    fx.wasSmall = Boolean(racer.small); fx.wasSpinning = Boolean(racer.spinning);
    if (time < fx.boltUntil) {
      var bk = 1 - (fx.boltUntil - time) / 1.15;
      fx.bolt.visible = true;
      fx.bolt.position.set(p.x, p.y + 1.6 + Math.max(0, 1 - bk * 4) * 2.2, p.z);
      fx.bolt.rotation.y = Math.atan2(f.x, f.z);
      fx.bolt.scale.set(2.0, 2.0 * (0.6 + Math.min(1, bk * 4) * 0.4), 2.0);
    } else fx.bolt.visible = false;
    if (time < fx.starsUntil || racer.spinning) {
      fx.stars.visible = true;
      fx.stars.children.forEach(function (st) {
        var a = time * 7 + st.userData.a;
        st.position.set(p.x + Math.cos(a) * 0.95, p.y + 2.35 + Math.sin(time * 9 + st.userData.a) * 0.14, p.z + Math.sin(a) * 0.95);
        st.rotation.y = -a;
      });
    } else fx.stars.visible = false;
    if (racer.small && Math.random() < 0.35) puffSmoke(p.x, p.y + 1.0, p.z, 1.2, 0xfff2a8);
    return p;
  }

  function puffSpark(x, y, z, color) {
    var s = view.smoke[view.smokeIdx++ % view.smoke.length];
    s.spark = true;
    s.sp.material.color.setHex(color);
    s.sp.material.blending = THREE.AdditiveBlending;
    s.life = 0.75;
    s.sp.visible = true;
    s.sp.position.set(x, y, z);
    s.vx = (Math.random() - 0.5) * 7; s.vy = 2.2 + Math.random() * 3.4;
    s.vz = (Math.random() - 0.5) * 7;
    s.sp.scale.setScalar(0.95 + Math.random() * 0.7);
    s.sp.material.opacity = 0.95;
  }
  function puffSmoke(x, y, z, spread, color) {
    var _s0 = view.smoke[view.smokeIdx % view.smoke.length];
    if (_s0) { _s0.spark = false; _s0.sp.material.blending = THREE.NormalBlending; }
    // Na televisão em qualidade baixa, metade das partículas.
    if (view.quality === "tv" && view.tvLevel >= 2 && ((view.smokeSkip = (view.smokeSkip || 0) + 1) % 2)) return;
    var s = view.smoke[view.smokeIdx++ % view.smoke.length];
    s.sp.material.color.setHex(color || 0xffffff);
    s.life = 0.55;
    s.sp.visible = true;
    s.sp.position.set(x + (Math.random() - 0.5) * spread, y, z + (Math.random() - 0.5) * spread);
    s.vx = (Math.random() - 0.5) * 1.6;
    s.vy = 1.1 + Math.random() * 0.9;
    s.vz = (Math.random() - 0.5) * 1.6;
    s.sp.scale.setScalar(0.34 + Math.random() * 0.26);
  }

  // Desenha um quadro. state: { me, others, bananas, status, time }
  function draw(canvas, state) {
    if (!THREE) { loadThree(); return false; }
    var v = ensureView(canvas, state.track, state.quality);
    v.tvLevel = state.tvLevel || (v.quality === "tv" ? 1 : 0);
    if (state.renderScale && Math.abs(v.renderer.getPixelRatio() - state.renderScale) > 0.01)
      v.renderer.setPixelRatio(state.renderScale);
    if (v.quality === "tv") {
      var farByLevel = [520, 520, 400, 320];
      var wantFar = farByLevel[Math.min(3, v.tvLevel)] || 520;
      if (v.camera.far !== wantFar) { v.camera.far = wantFar; v.camera.updateProjectionMatrix(); }
    }
    var w = canvas.clientWidth || 390, h = canvas.clientHeight || 700;
    if (canvas.width !== Math.round(w * v.renderer.getPixelRatio()) ||
        canvas.height !== Math.round(h * v.renderer.getPixelRatio())) {
      v.renderer.setSize(w, h, false);
    }
    // Tela dividida da televisão: cada metade desenha com sua câmera.
    var vp = state.viewport;
    if (vp) {
      v.renderer.setScissorTest(true);
      v.renderer.setViewport(vp.x, vp.y, vp.w, vp.h);
      v.renderer.setScissor(vp.x, vp.y, vp.w, vp.h);
      v.renderer.autoClear = !vp.keep;
      v.camera.aspect = vp.w / vp.h;
    } else {
      v.renderer.setScissorTest(false);
      v.renderer.setViewport(0, 0, w, h);
      v.renderer.autoClear = true;
      v.camera.aspect = w / h;
    }
    v.camera.updateProjectionMatrix();
    var now = performance.now() / 1000;
    // Tela dividida: as duas metades recebem o MESMO dt do quadro.
    // Antes a segunda metade media o dt desde a primeira (quase zero),
    // a câmera dela quase não andava e depois pulava de uma vez.
    var dt = typeof state.dt === "number" ? Math.min(0.05, Math.max(0.001, state.dt))
      : v.lastT ? Math.min(0.05, now - v.lastT) : 0.016;
    v.lastT = now;
    var time = state.time;
    var me = state.me;

    // Tela dividida: os karts são posicionados nas DUAS metades, na
    // posição exata que a televisão interpolou (sem segunda suavização
    // atrasando o modelo em relação à câmera). skipSim só pula o
    // trabalho pesado (caixinhas, fumaça, cenário) na segunda metade.
    var exact = state.quality === "tv";
    var myPos = placeKart(kartFor(me, true), me, dt, time, {
      isMe: true, exact: exact, steer: me.steer, drifting: me.drifting, slip: me.slip, myProgress: me.progress,
    });
    state.others.forEach(function (r, ri) {
      var entry = kartFor(r, false);
      var curveSteer = Math.max(-1, Math.min(1,
        Math.sin(frac(r.progress) * Math.PI * 4) * 0.8));
      placeKart(entry, r, dt, time, { steer: curveSteer, exact: exact, myProgress: me.progress });
    });
    // Some com kart de quem saiu da corrida.
    Object.keys(v.karts).forEach(function (id) {
      if (id !== me.id && !state.others.some(function (r) { return r.id === id; })) {
        v.scene.remove(v.karts[id].built.group);
        v.scene.remove(v.karts[id].built.shadow);
        if (v.karts[id].label) v.scene.remove(v.karts[id].label);
        delete v.karts[id];
      }
    });

    if (!state.skipSim) {
    // Fileiras de caixinhas de item girando e brilhando sobre a pista.
    var lanes = [-0.8, -0.48, -0.16, 0.16, 0.48, 0.8];
    var firstBox = Math.max(0, Math.floor((me.progress - 120) / 150));
    v.boxes.forEach(function (row, i) {
      var idx = firstBox + i;
      var bp = 120 + idx * 150;
      row.forEach(function (box, bx) {
        var p = posAt(bp, lanes[bx]);
        box.group.position.set(p.x, p.y + 1.35 + Math.sin(time * 3.4 + idx + bx * 0.8) * 0.22, p.z);
        box.group.rotation.y = time * 2.6 + idx + bx;
        box.cube.rotation.x = Math.sin(time * 2.2 + idx + bx) * 0.35;
        box.group.visible = bp - me.progress > 3 && bp - me.progress < 280;
      });
    });
    // Casquinha que eu lancei, girando e quicando para frente ou para trás.
    if (state.shellT != null && state.shellT < 1.6 && v.shell) {
      var shellSign = state.shellDir === "back" ? -1 : 1;
      var sp2 = posAt(me.progress + shellSign * (4 + state.shellT * 46), me.x * 0.7);
      v.shell.visible = true;
      v.shell.position.set(sp2.x, sp2.y + 0.55 + Math.abs(Math.sin(state.shellT * 9)) * 0.35, sp2.z);
      v.shell.rotation.y = time * 16;
    } else if (v.shell) v.shell.visible = false;
    // Banana que eu taquei: voa em arco por cima do kart e cai à
    // frente; soltinha para trás, cai logo atrás com um pulinho.
    if (state.bananaT != null && state.bananaT < 0.85 && v.flyBanana) {
      var bSign = state.bananaDir === "front" ? 1 : -1;
      var bDist = state.bananaDir === "front" ? 4 + state.bananaT * 40 : 2 + state.bananaT * 7;
      var bp2 = posAt(me.progress + bSign * bDist, me.x);
      v.flyBanana.visible = true;
      v.flyBanana.position.set(bp2.x, bp2.y + 0.4 + Math.sin(Math.min(1, state.bananaT / 0.85) * Math.PI) * (state.bananaDir === "front" ? 3.2 : 1.1), bp2.z);
      v.flyBanana.rotation.y = time * 14;
      v.flyBanana.rotation.x = time * 9;
    } else if (v.flyBanana) v.flyBanana.visible = false;
    // Item de bichinho vindo para mim: casquinha/banana voando ate
    // bater, raio caindo. Nenhum acerto invisivel.
    if (state.fx && state.fx.t < 0.85) {
      var fxT = state.fx.t, fxK = Math.min(1, fxT / 0.5);
      if (state.fx.type === "casquinha" && v.shell) {
        var fromP = me.progress + (state.fx.dir === "back" ? -34 : 34);
        var ip = posAt(fromP + (me.progress - fromP) * fxK, me.x);
        v.shell.visible = true;
        v.shell.position.set(ip.x, ip.y + 0.7 + Math.abs(Math.sin(fxT * 12)) * 0.3, ip.z);
        v.shell.rotation.y = time * 18; v.shell.scale.setScalar(1.5);
      } else if (state.fx.type === "banana" && v.flyBanana) {
        var bp3 = posAt(me.progress + (1 - fxK) * 30, me.x);
        v.flyBanana.visible = true;
        v.flyBanana.position.set(bp3.x, bp3.y + 0.5 + Math.sin(fxK * Math.PI) * 3.4, bp3.z);
        v.flyBanana.rotation.y = time * 14; v.flyBanana.scale.setScalar(1.5);
      }
      if (fxT > 0.45 && fxT < 0.6)
        for (var ei = 0; ei < 8; ei++) puffSmoke(myPos.x, myPos.y + 0.9, myPos.z, 2.4, ei % 2 ? 0xffd93b : 0xffffff);
    }
    // Bananas deixadas na pista.
    v.bananas.forEach(function (ban, i) {
      var b = state.bananas[i];
      if (!b) { ban.visible = false; return; }
      var p = posAt(b.progress, b.x);
      ban.visible = b.progress - me.progress > -3;
      ban.position.set(p.x, p.y + 0.05, p.z);
      ban.rotation.y = b.progress * 1.7;
    });

    // Fumaça e faísca da derrapada (azul, depois dourada), poeira da
    // areia, respingo da ponte, brilho da estrela e fumacinha do escape.
    var backX = myPos.x - myPos.f.x * 1.5, backZ = myPos.z - myPos.f.z * 1.5;
    if ((me.drifting && me.speed > 6) || me.spinning) {
      var spark = me.driftLevel >= 2 ? 0xff7b1c : me.driftLevel >= 1 ? 0xffb703 : 0x4dc9ff;
      for (var spi = 0; spi < 5; spi++) {
        puffSpark(backX - myPos.r.x * 0.95, myPos.y + 0.3, backZ - myPos.r.z * 0.95, spark);
        puffSpark(backX + myPos.r.x * 0.95, myPos.y + 0.3, backZ + myPos.r.z * 0.95, spark);
      }
      puffSmoke(backX, myPos.y + 0.22, backZ, 1.2, 0xffffff);
    }
    if (me.turbo) for (var tfi = 0; tfi < 2; tfi++)
      puffSpark(backX + (tfi ? 0.42 : -0.42) * myPos.r.x, myPos.y + 0.5,
        backZ + (tfi ? 0.42 : -0.42) * myPos.r.z, 0xff8a3d);
    if (Math.abs(me.x) > 1 && me.speed > 8) {
      puffSmoke(backX, myPos.y + 0.3, backZ, 1.8, 0xe8c98a);
      puffSmoke(backX, myPos.y + 0.55, backZ, 1.2, 0xf6d488);
    }
    if (onBridge(me.progress) && me.speed > 10) {
      puffSmoke(backX - myPos.r.x, myPos.y + 0.25, backZ - myPos.r.z, 0.6, 0xbfeaff);
      puffSmoke(backX + myPos.r.x, myPos.y + 0.25, backZ + myPos.r.z, 0.6, 0xffffff);
    }
    if (me.star) {
      puffSmoke(myPos.x, myPos.y + 1.1, myPos.z, 2.4, 0xffd93b);
    }
    if (me.spinning) {
      var sa = time * 9;
      puffSmoke(myPos.x + Math.cos(sa) * 0.9, myPos.y + 2.1, myPos.z + Math.sin(sa) * 0.9, 0.2, 0xffd93b);
      puffSmoke(myPos.x - Math.cos(sa) * 0.9, myPos.y + 2.25, myPos.z - Math.sin(sa) * 0.9, 0.2, 0xfff3b0);
    }
    if (me.speed > 4 && Math.random() < 0.22) {
      puffSmoke(backX, myPos.y + 0.5, backZ, 0.35, 0xd7dde6);
    }
    v.smoke.forEach(function (s) {
      if (s.life <= 0) return;
      s.life -= dt;
      if (s.life <= 0) { s.sp.visible = false; s.sp.material.opacity = 0; return; }
      s.sp.position.x += s.vx * dt;
      s.sp.position.y += s.vy * dt;
      s.sp.position.z += s.vz * dt;
      var sc = Math.min(s.spark ? 2.3 : 0.95, s.sp.scale.x + dt * (s.spark ? 2.4 : 0.9));
      s.sp.scale.set(sc, sc, 1);
      s.sp.material.opacity = s.spark ? Math.min(0.95, s.life * 2.4)
        : Math.min(0.3, s.life * 0.62);
    });

    // Mar mexendo e nuvens andando devagar.
    v.world.seaTex.offset.x = (time * 0.008) % 1;
    v.world.seaTex.offset.y = (time * 0.005) % 1;
    v.world.clouds.rotation.y = time * 0.004;
    (v.world.spinners || []).forEach(function (sp) {
      if (sp.obj) sp.obj.rotation[sp.axis || "z"] = time * sp.speed;
      if (sp.tex) sp.tex.offset.y = -(time * sp.speed) % 1;
    });
    (v.world.twinkles || []).forEach(function (tw) {
      tw.mat.opacity = Math.max(0.15, tw.base + Math.sin(time * tw.speed) * tw.amp);
    });
    if (v.world.boats) v.world.boats.forEach(function (boat) {
      boat.position.y = SEA_Y + 0.25 + Math.sin(time * 1.1 + boat.userData.phase) * 0.32;
      boat.rotation.z = Math.sin(time * 0.9 + boat.userData.phase) * 0.05;
    });
    if (v.world.beam) v.world.beam.rotation.y = time * 0.55;
    if (v.world.gantryLights) {
      var lit = state.status === "countdown"
        ? Math.max(0, Math.min(3, 4 - (state.countdownLeft || 3)))
        : (me.progress < 40 ? 3 : 0);
      v.world.gantryLights.forEach(function (bulb, li) {
        bulb.material.color.setHex(li < lit ? bulb.userData.onColor : 0x3a3f47);
      });
    }

    // Televisão: esconde enfeite longe dos dois karts (união dos focos).
    if (v.quality === "tv" && v.decor && v.decor.length) {
      var foci = (state.tvFocus && state.tvFocus.length ? state.tvFocus : [me.progress])
        .map(function (pr) { return posAt(pr, 0); });
      var cullDist = [0, 320, 250, 195][Math.min(3, v.tvLevel)] || 320;
      var cullKey = v.tvLevel + ":" + foci.map(function (f2) {
        return Math.round(f2.x / 14) + "," + Math.round(f2.z / 14); }).join("|");
      if (cullKey !== v.cullKey) {
        v.cullKey = cullKey;
        var d2max = cullDist * cullDist;
        // Enfeite pequenininho longe nem aparece na televisão: nos
        // níveis baixos ele só desenha pertinho do kart.
        var smallR = [0, 0, 1.7, 2.8][Math.min(3, v.tvLevel)] || 0;
        v.decor.forEach(function (d) {
          var best = Infinity;
          for (var fi = 0; fi < foci.length; fi++) {
            var dx = d.x - foci[fi].x, dz = d.z - foci[fi].z;
            var dd = dx * dx + dz * dz;
            if (dd < best) best = dd;
          }
          var near = best < d2max && !(smallR && d.r < smallR && best > 4900);
          d.o.visible = d.base && near;
        });
      }
    }
    }
    // Câmera baixa atrás do kart, perto do chão, olhando o horizonte.
    var f = myPos.f;
    var isTv = v.quality === "tv";
    var starting = state.status === "countdown" || state.status === "waiting";
    var camDist = starting ? 12.5 : isTv ? 7.4 : 8.0;
    var camH = starting ? 5.2 : isTv ? 3.0 : 3.1;
    if (v.sun && v.quality !== "tv") {
      v.sun.position.set(myPos.x + 70, myPos.y + 110, myPos.z - 45);
      v.sun.target.position.set(myPos.x, myPos.y, myPos.z);
    }
    var lat = isTv ? 0.45 : 0.65; // camera nao cancela a direcao: virar aparece na tela
    var camFloor = Math.max(centerAt(me.progress - camDist).y, centerAt(me.progress).y) + 2.7;
    var desired = new THREE.Vector3(
      myPos.x - f.x * camDist - myPos.r.x * me.x * lat,
      Math.max(myPos.y + camH, camFloor),
      myPos.z - f.z * camDist - myPos.r.z * me.x * lat);
    var target = new THREE.Vector3(
      myPos.x + f.x * 14.5 + myPos.r.x * ((me.steer || 0) * 2.0 + (isTv ? me.x * 0.9 : 0)),
      myPos.y + 1.25,
      myPos.z + f.z * 14.5 + myPos.r.z * ((me.steer || 0) * 2.0 + (isTv ? me.x * 0.9 : 0)));
    v.cams = v.cams || {};
    var camKey = me.id || "me";
    var camState = v.cams[camKey];
    if (!camState || camState.pos.distanceTo(desired) > 60) {
      camState = v.cams[camKey] = { pos: desired.clone(), target: target.clone() };
    } else {
      var kPos = 1 - Math.exp(-dt * 6.2);
      var kTgt = 1 - Math.exp(-dt * 8.5);
      camState.pos.lerp(desired, kPos);
      camState.target.lerp(target, kTgt);
    }
    v.camPos = camState.pos; v.camTarget = camState.target;
    var shake = me.speed > 24 ? Math.sin(time * 47) * (me.turbo ? 0.055 : 0.032) : 0;
    v.camera.position.copy(v.camPos);
    v.camera.position.y += shake;
    v.camera.lookAt(v.camTarget);
    v.camera.rotateZ(-(me.steer || 0) * 0.028 - myPos.bank * 0.2);
    var targetFov = me.turbo ? 80 : 67 + Math.min(7, Math.max(0, (me.speed - 16) * 0.3));
    if (Math.abs(v.fov - targetFov) > 0.05) {
      v.fov += (targetFov - v.fov) * Math.min(1, dt * 5);
      v.camera.fov = v.fov;
      v.camera.updateProjectionMatrix();
    }
    if (v.streaks) {
      var sp3 = Math.max(0, (me.speed || 0) - 17) / 22 + (me.turbo ? 0.55 : 0);
      v.streaks.material.opacity = Math.min(0.5, sp3 * 0.55);
      if (sp3 > 0.03) {
        var attr = v.streaks.geometry.attributes.position;
        var fwd = new THREE.Vector3(); v.camera.getWorldDirection(fwd);
        var right2 = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
        var up2 = new THREE.Vector3().crossVectors(right2, fwd);
        for (var sti = 0; sti < v.streakSeed.length; sti++) {
          var seed = v.streakSeed[sti];
          seed.d -= dt * (26 + me.speed * 1.7);
          if (seed.d < 2) { seed.d = 34 + Math.random() * 12; seed.a = Math.random() * Math.PI * 2; seed.r = 4.5 + Math.random() * 7; }
          var cx = v.camera.position.x + fwd.x * seed.d + right2.x * Math.cos(seed.a) * seed.r + up2.x * Math.sin(seed.a) * seed.r * 0.62;
          var cy = v.camera.position.y + fwd.y * seed.d + right2.y * Math.cos(seed.a) * seed.r + up2.y * Math.sin(seed.a) * seed.r * 0.62;
          var cz = v.camera.position.z + fwd.z * seed.d + right2.z * Math.cos(seed.a) * seed.r + up2.z * Math.sin(seed.a) * seed.r * 0.62;
          var len = 1.6 + sp3 * 3.4;
          attr.setXYZ(sti * 2, cx, cy, cz);
          attr.setXYZ(sti * 2 + 1, cx - fwd.x * len, cy - fwd.y * len, cz - fwd.z * len);
        }
        attr.needsUpdate = true;
      }
    }
    v.renderer.render(v.scene, v.camera);
    return true;
  }


  // Retrato do boneco e do kart reais do jogo para a tela de selecao:
  // mesmo buildKart da corrida, renderizado em cena pequena e guardado.
  var portraitCache = {}, portraitRenderer = null;
  function portrait(racer, view, cb) {
    var key = view + "|" + (racer.vehicle || "kart") + "|" + (racer.character || "") + "|" + (racer.color || "") + "|" +
      (racer.name || "") + "|" + JSON.stringify(racer.avatar || {});
    if (portraitCache[key]) { cb(portraitCache[key]); return; }
    loadThree().then(function () {
      try {
        if (!portraitRenderer) {
          portraitRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
          portraitRenderer.setPixelRatio(2);
          portraitRenderer.outputColorSpace = THREE.SRGBColorSpace;
        }
        var face = view === "face";
        var hero = view === "hero";
        portraitRenderer.setSize(face ? 160 : hero ? 760 : 360, face ? 160 : hero ? 440 : 240, false);
        var scene = new THREE.Scene();
        scene.add(new THREE.HemisphereLight(0xffffff, 0x8fb8d8, 1.15));
        var sun = new THREE.DirectionalLight(0xffffff, 1.6);
        sun.position.set(4, 7, 5);
        scene.add(sun);
        var built = buildKart(racer);
        built.group.rotation.y = face ? 0.25 : hero ? 0 : 0.55;
        scene.add(built.group);
        var cam = new THREE.PerspectiveCamera(hero ? 36 : 42, face ? 1 : hero ? 760/440 : 1.5, 0.1, 60);
        if (face) { cam.position.set(0.8, 2.9, 5.4); cam.lookAt(0, 1.55, -0.2); }
        else if (hero) { cam.position.set(7.0, 2.9, 3.7); cam.lookAt(0, 1.12, 0); }
        else if (racer.vehicle === "moto") { cam.position.set(5.2, 3.1, 5.8); cam.lookAt(0, 1.12, 0); }
        else if (racer.vehicle === "quad") { cam.position.set(4.6, 3.1, 5.4); cam.lookAt(0, 1.05, 0); }
        else { cam.position.set(3.7, 2.7, 4.7); cam.lookAt(0, 1.05, 0); }
        portraitRenderer.render(scene, cam);
        var url = portraitRenderer.domElement.toDataURL("image/png");
        portraitCache[key] = url;
        cb(url);
      } catch (e) { cb(null); }
    }).catch(function () { cb(null); });
  }

  window.KR3D = {
    ready: function () { return Boolean(THREE); },
    load: loadThree,
    draw: draw,
    dispose: disposeView,
    mapPoint: mapPoint,
    trackOutline: trackOutline,
    portrait: portrait,
    lap: LAP,
  };
  loadThree().catch(function () { /* página usa o desenho reserva */ });
})();
