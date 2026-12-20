// Batalha Naval moderna em 3D (20/12/2026): mar com ondas e brilho,
// ilhas, farol, nuvens e navios modelados flutuando. Arte toda nossa.
// Só desenha o estado que a página manda; navio escondido do outro
// nunca chega aqui. Toque na água mira pela casa (callback da página).
(function () {
  "use strict";
  var THREE = null, loading = null, views = new Map();
  function loadThree() {
    if (!loading) loading = import("/vendor/three.module.js").then(function (m) { THREE = m; return m; });
    return loading;
  }
  function lam(c, o) { return new THREE.MeshLambertMaterial(Object.assign({ color: c }, o || {})); }
  var SHIP_COLORS = [0xff5d8f, 0x3aa0ff, 0x2ec4a6, 0xffc531];
  function buildShip(size, color, sunk) {
    var g = new THREE.Group();
    var hull = new THREE.Mesh(new THREE.BoxGeometry(size * 0.92, 0.5, 0.78), lam(sunk ? 0x5a6a72 : color, { flatShading: true }));
    hull.position.y = 0.25; g.add(hull);
    var bow = new THREE.Mesh(new THREE.ConeGeometry(0.39, 0.8, 4), lam(sunk ? 0x5a6a72 : color, { flatShading: true }));
    bow.rotation.z = -Math.PI / 2; bow.rotation.y = Math.PI / 4;
    bow.position.set(size * 0.46 + 0.35, 0.25, 0); g.add(bow);
    var deck = new THREE.Mesh(new THREE.BoxGeometry(size * 0.8, 0.14, 0.62), lam(0xfff6e8));
    deck.position.y = 0.56; g.add(deck);
    var cabin = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.55), lam(0xffffff, { flatShading: true }));
    cabin.position.set(-size * 0.18, 0.9, 0); g.add(cabin);
    var roof = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.4, 4), lam(color, { flatShading: true }));
    roof.rotation.y = Math.PI / 4; roof.position.set(-size * 0.18, 1.35, 0); g.add(roof);
    var chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.7, 9), lam(0x37474f));
    chimney.position.set(size * 0.22, 0.95, 0); g.add(chimney);
    var mast = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.5, 6), lam(0x6a4a2e));
    mast.position.set(size * 0.34, 1.25, 0); g.add(mast);
    var flag = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.32, 0.04), lam(color));
    flag.position.set(size * 0.34 + 0.3, 1.85, 0); g.add(flag);
    // Corujinha capitã a bordo.
    var owl = new THREE.Group();
    var body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 11, 9), lam(0xa9744f, { flatShading: true }));
    body.scale.set(1, 1.1, 0.9); owl.add(body);
    var face = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), lam(0xf3e2c7));
    face.position.set(0, 0.03, 0.13); owl.add(face);
    [-1, 1].forEach(function (sd) {
      var eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), lam(0x20242c));
      eye.position.set(sd * 0.08, 0.08, 0.28); owl.add(eye);
      var tuft = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.2, 6), lam(0xa9744f));
      tuft.position.set(sd * 0.17, 0.28, 0); tuft.rotation.z = sd * -0.3; owl.add(tuft);
    });
    var beak = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 6), lam(0xffa726));
    beak.rotation.x = Math.PI / 2; beak.position.set(0, -0.02, 0.3); owl.add(beak);
    var hat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.14, 12), lam(0xffffff));
    hat.position.y = 0.3; owl.add(hat);
    owl.position.set(-size * 0.18, 1.62, 0);
    g.add(owl);
    return g;
  }
  function ensureView(canvas, quality) {
    // Um renderizador por canvas: o mar do outro e o meu mar aparecem
    // juntos na tela; alternar um unico renderizador entre os dois
    // recriava o contexto WebGL a cada quadro e quebrava o jogo.
    if (views.has(canvas)) return views.get(canvas);
    views.forEach(function (v, cv) {
      if (!cv.isConnected) {
        try { v.renderer.dispose(); if (v.renderer.forceContextLoss) v.renderer.forceContextLoss(); } catch (e) {}
        views.delete(cv);
      }
    });
    var tv = quality === "tv";
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: !tv });
    renderer.setPixelRatio(tv ? 0.6 : Math.min(1.25, window.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0x8fd8f2);
    scene.fog = new THREE.Fog(0xbfeef2, 40, 110);
    var camera = new THREE.PerspectiveCamera(46, 1, 0.1, 220);
    camera.position.set(0, 13.5, 12.5);
    camera.lookAt(0, 0, -0.6);
    scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x2a9dc8, 1.15));
    var sun = new THREE.DirectionalLight(0xfff2d8, 1.8);
    sun.position.set(18, 26, 10); scene.add(sun);
    // Mar grande com brilho.
    var sea = new THREE.Mesh(new THREE.CircleGeometry(70, 36),
      lam(0x12a8c8, { emissive: 0x064a66 }));
    sea.rotation.x = -Math.PI / 2; sea.position.y = -0.32; scene.add(sea);
    // Casas do mar 8x8.
    var tiles = [];
    var tileGeo = new THREE.BoxGeometry(0.94, 0.16, 0.94);
    for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) {
      var tile = new THREE.Mesh(tileGeo, lam((r + c) % 2 ? 0x1cb8dc : 0x25c4e6, { emissive: 0x075a76 }));
      tile.position.set(c - 3.5, 0, r - 3.5);
      tile.userData.cell = r * 8 + c;
      scene.add(tile); tiles.push(tile);
    }
    // Letras e números grandes nas bordas.
    function label(text, x, z) {
      var cv = document.createElement("canvas"); cv.width = cv.height = 96;
      var ctx = cv.getContext("2d");
      ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(48, 48, 42, 0, 7); ctx.fill();
      ctx.fillStyle = "#0a5a76"; ctx.font = "900 56px sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, 48, 52);
      var tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
      sp.scale.set(0.72, 0.72, 1); sp.position.set(x, 0.35, z); scene.add(sp);
    }
    for (var i = 0; i < 8; i++) { label("ABCDEFGH"[i], i - 3.5, -4.45); label(String(i + 1), -4.45, i - 3.5); }
    // Ilhas, farol, palmeiras e nuvens.
    [[-10, -8, 3.4], [10.5, -6, 2.8], [-11, 5, 2.6], [11, 7, 3.2]].forEach(function (isl, ii) {
      var sand = new THREE.Mesh(new THREE.CylinderGeometry(isl[2], isl[2] * 1.25, 0.8, 14), lam(0xf6d488, { flatShading: true }));
      sand.position.set(isl[0], -0.1, isl[1]); scene.add(sand);
      var grass = new THREE.Mesh(new THREE.ConeGeometry(isl[2] * 0.72, 1.6, 12), lam(0x57b84c, { flatShading: true }));
      grass.position.set(isl[0], 0.9, isl[1]); scene.add(grass);
      for (var p = 0; p < 3; p++) {
        var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 2.4, 7), lam(0x8a5a36));
        trunk.position.set(isl[0] + (p - 1) * 1.1, 2.2, isl[1] + (p % 2) * 0.8);
        trunk.rotation.z = 0.14; scene.add(trunk);
        for (var lf = 0; lf < 5; lf++) {
          var leaf = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.9, 6), lam(0x2e9d5a, { flatShading: true }));
          leaf.position.set(trunk.position.x + Math.cos(lf * 1.26) * 0.75, 3.55, trunk.position.z + Math.sin(lf * 1.26) * 0.75);
          leaf.rotation.set(-Math.sin(lf * 1.26) * 1.1, 0, Math.cos(lf * 1.26) * 1.1);
          scene.add(leaf);
        }
      }
      if (ii === 0) {
        var tower = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 4.6, 12), lam(0xffffff, { flatShading: true }));
        tower.position.set(isl[0], 3.4, isl[1]); scene.add(tower);
        [2.2, 3.6, 5.0].forEach(function (y) {
          var band = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.82, 0.7, 12), lam(0xe63946));
          band.position.set(isl[0], y, isl[1]); scene.add(band);
        });
        var lamp = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10),
          new THREE.MeshBasicMaterial({ color: 0xffe66d }));
        lamp.position.set(isl[0], 6.0, isl[1]); scene.add(lamp);
        var cap = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.9, 12), lam(0xe63946, { flatShading: true }));
        cap.position.set(isl[0], 6.75, isl[1]); scene.add(cap);
      }
    });
    var clouds = new THREE.Group();
    for (var ci = 0; ci < 9; ci++) {
      var cloud = new THREE.Group();
      for (var b = 0; b < 4; b++) {
        var puff = new THREE.Mesh(new THREE.SphereGeometry(1 + (b % 2) * 0.5, 10, 8), lam(0xffffff));
        puff.scale.y = 0.55; puff.position.x = b * 1.15 - 1.7; cloud.add(puff);
      }
      cloud.position.set(-26 + ci * 6.5, 10 + (ci % 3) * 2.2, -22 - (ci % 4) * 4);
      clouds.add(cloud);
    }
    scene.add(clouds);
    var view = { canvas: canvas, renderer: renderer, scene: scene, camera: camera,
      tiles: tiles, ships: [], markers: [], clouds: clouds, sea: sea, key: "", aim: null };
    views.set(canvas, view);
    return view;
  }
  function dispose() {
    views.forEach(function (v) {
      try { v.renderer.dispose(); if (v.renderer.forceContextLoss) v.renderer.forceContextLoss(); } catch (e) {}
    });
    views.clear();
  }
  function disposeCanvas(canvas) {
    var v = views.get(canvas);
    if (!v) return;
    try { v.renderer.dispose(); if (v.renderer.forceContextLoss) v.renderer.forceContextLoss(); } catch (e) {}
    views.delete(canvas);
  }
  function cellPos(cell) { return { x: (cell % 8) - 3.5, z: Math.floor(cell / 8) - 3.5 }; }
  function draw(canvas, state, onCell) {
    if (!THREE) { loadThree(); return false; }
    var v = ensureView(canvas, state.quality);
    if (state.renderScale && Math.abs(v.renderer.getPixelRatio() - state.renderScale) > 0.01)
      v.renderer.setPixelRatio(state.renderScale);
    var w = canvas.clientWidth || 360, h = canvas.clientHeight || 330;
    if (canvas.width !== Math.round(w * v.renderer.getPixelRatio())) {
      v.renderer.setSize(w, h, false);
      v.camera.aspect = w / h; v.camera.updateProjectionMatrix();
    }
    var key = JSON.stringify(state);
    var time = performance.now() / 1000;
    if (key !== v.key) {
      v.key = key;
      v.ships.forEach(function (s) { v.scene.remove(s.g); });
      v.markers.forEach(function (mk) { v.scene.remove(mk); });
      v.ships = []; v.markers = [];
      (state.ships || []).forEach(function (ship, si) {
        var cells = ship.cells || [];
        if (!cells.length) return;
        var horiz = cells.length < 2 || (cells[1] - cells[0] === 1);
        var first = cellPos(cells[0]), last = cellPos(cells[cells.length - 1]);
        var sunk = ship.hits && ship.hits.length >= ship.size;
        var g = buildShip(ship.size || cells.length, SHIP_COLORS[si % 4], sunk);
        g.position.set((first.x + last.x) / 2, sunk ? -0.42 : 0.12, (first.z + last.z) / 2);
        if (!horiz) g.rotation.y = Math.PI / 2;
        if (sunk) g.rotation.z = 0.32;
        v.scene.add(g);
        v.ships.push({ g: g, sunk: sunk, phase: si * 1.7, baseY: g.position.y });
      });
      (state.shots || []).forEach(function (shot) {
        var p = cellPos(shot.cell);
        var mk;
        if (shot.result === "hit") {
          mk = new THREE.Group();
          var flame = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.95, 8),
            lam(0xff7a2e, { emissive: 0x8a3a00, flatShading: true }));
          flame.position.y = 0.65; mk.add(flame);
          var core = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8),
            new THREE.MeshBasicMaterial({ color: 0xffd93b }));
          core.position.y = 0.42; mk.add(core);
          if (shot.sunk) {
            var star = new THREE.Mesh(new THREE.OctahedronGeometry(0.42),
              lam(0xffe66d, { emissive: 0x997700, flatShading: true }));
            star.scale.set(1, 1.3, 0.5); star.position.y = 1.35; mk.add(star);
          }
        } else {
          mk = new THREE.Group();
          var ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 8, 18),
            lam(0xeaffff, { emissive: 0x3a7ba8 }));
          ring.rotation.x = Math.PI / 2; ring.position.y = 0.18; mk.add(ring);
          for (var d = 0; d < 5; d++) {
            var drop = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), lam(0xbfeaff));
            drop.position.set(Math.cos(d * 1.26) * 0.24, 0.42 + (d % 2) * 0.18, Math.sin(d * 1.26) * 0.24);
            mk.add(drop);
          }
        }
        mk.position.set(p.x, 0.1, p.z);
        v.scene.add(mk); v.markers.push(mk);
      });
      if (v.aim) { v.scene.remove(v.aim); v.aim = null; }
      if (state.aim != null && state.aim >= 0) {
        var ap = cellPos(state.aim);
        v.aim = new THREE.Group();
        var aimRing = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.07, 8, 22),
          new THREE.MeshBasicMaterial({ color: 0xff5d8f }));
        aimRing.rotation.x = Math.PI / 2; v.aim.add(aimRing);
        [[0.62, 0], [-0.62, 0], [0, 0.62], [0, -0.62]].forEach(function (o) {
          var tick = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.3),
            new THREE.MeshBasicMaterial({ color: 0xff5d8f }));
          tick.position.set(o[0], 0, o[1]);
          if (o[0]) tick.rotation.y = Math.PI / 2;
          v.aim.add(tick);
        });
        v.aim.position.set(ap.x, 0.32, ap.z);
        v.scene.add(v.aim);
      }
    }
    // Balanço dos navios, nuvens andando e mira pulsando.
    v.ships.forEach(function (s) {
      if (!s.sunk) {
        s.g.position.y = s.baseY + Math.sin(time * 1.6 + s.phase) * 0.07;
        s.g.rotation.x = Math.sin(time * 1.3 + s.phase) * 0.045;
      }
    });
    v.clouds.position.x = Math.sin(time * 0.05) * 2.4;
    if (v.aim) { var sc = 1 + Math.sin(time * 5) * 0.12; v.aim.scale.set(sc, 1, sc); }
    v.tiles.forEach(function (t, i) {
      t.position.y = Math.sin(time * 1.8 + i * 0.55) * 0.035;
    });
    if (onCell && !canvas._bnClick) {
      canvas._bnClick = true;
      canvas.addEventListener("pointerdown", function (ev) {
        var view = views.get(canvas);
        if (!view || !THREE) return;
        var rect = canvas.getBoundingClientRect();
        var mouse = new THREE.Vector2(
          ((ev.clientX - rect.left) / rect.width) * 2 - 1,
          -((ev.clientY - rect.top) / rect.height) * 2 + 1);
        var ray = new THREE.Raycaster();
        ray.setFromCamera(mouse, view.camera);
        var hits = ray.intersectObjects(view.tiles);
        if (hits.length && canvas._bnOnCell) canvas._bnOnCell(hits[0].object.userData.cell);
      });
    }
    canvas._bnOnCell = onCell;
    v.renderer.render(v.scene, v.camera);
    return true;
  }
  window.BN3D = { ready: function () { return Boolean(THREE); }, load: loadThree, draw: draw, dispose: dispose, disposeCanvas: disposeCanvas };
  loadThree().catch(function () {});
})();
