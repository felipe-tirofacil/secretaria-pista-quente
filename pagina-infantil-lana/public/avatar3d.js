// Avatar 3D interativo da página infantil — personagem de blocos arredondados
// (cabeça, tronco, braços e pernas em blocos, cabelo e roupas em camadas e
// bichinho companheiro também em blocos), leve para celular. Arrastar gira.
let THREE = null;
let raf = 0;
let renderer = null;

async function loadThree() {
  if (!THREE) THREE = await import("/vendor/three.module.js");
  return THREE;
}

const SKINS = [0xffe0bd, 0xf7cfa5, 0xe8b088, 0xc68642, 0x8d5524];
const HAIR_COLORS = { castanho: 0x6b3f22, preto: 0x2b2118, loiro: 0xf2c14e, ruivo: 0xc65a2e, rosa: 0xff7eb6, azul: 0x4da3ff };
const OUTFIT_COLORS = { rosa: 0xff5d8f, roxo: 0x7c4dff, azul: 0x3aa0ff, menta: 0x2ec4a6, coral: 0xff7a59, dourado: 0xf5a623, arcoiris: 0xff5d8f };
const SHOE_COLORS = { rosa: 0xff5d8f, branco: 0xffffff, roxo: 0x7c4dff, vermelho: 0xe0447c, dourado: 0xf5a623, azul: 0x3aa0ff };
const PET_COLORS = { gato: 0xf2a65a, cachorro: 0xc98d5e, coelho: 0xf6e7f4, passarinho: 0x6ec6ff, tartaruga: 0x7ac74f, hamster: 0xf2c14e };
const RAINBOW = [0xff5d8f, 0xffc531, 0x2ec4a6, 0x3aa0ff, 0x9b5de5];

function mat(color, rough = 0.68) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02 });
}

// Bloco com cantos arredondados: retângulo arredondado extrudado com chanfro,
// para a peça parecer um bloco de montar macio, não uma esfera.
function rboxGeo(w, h, d, r) {
  const bevel = Math.max(0.005, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01));
  const sw = w - bevel * 2, sh = h - bevel * 2;
  const rad = Math.max(0.01, Math.min(r, sw / 2, sh / 2));
  const s = new THREE.Shape();
  const x = -sw / 2, y = -sh / 2;
  s.moveTo(x + rad, y);
  s.lineTo(x + sw - rad, y); s.quadraticCurveTo(x + sw, y, x + sw, y + rad);
  s.lineTo(x + sw, y + sh - rad); s.quadraticCurveTo(x + sw, y + sh, x + sw - rad, y + sh);
  s.lineTo(x + rad, y + sh); s.quadraticCurveTo(x, y + sh, x, y + sh - rad);
  s.lineTo(x, y + rad); s.quadraticCurveTo(x, y, x + rad, y);
  const depth = Math.max(0.01, d - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.92,
    bevelSegments: 2, curveSegments: 5,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function block(color, w, h, d, x = 0, y = 0, z = 0, r = 0.055) {
  const m = new THREE.Mesh(rboxGeo(w, h, d, r), mat(color));
  m.position.set(x, y, z);
  return m;
}
function panel(color, w, h, x, y, z, r = 0.03) {
  return block(color, w, h, 0.055, x, y, z, r);
}
// Saia em bloco: tronco de pirâmide de base quadrada.
function skirtBlock(color, topW, bottomW, h, y, depthScale = 0.64) {
  const geo = new THREE.CylinderGeometry(topW / Math.SQRT2, bottomW / Math.SQRT2, h, 4, 1);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.68, metalness: 0.02, flatShading: true }));
  m.rotation.y = Math.PI / 4;
  m.scale.z = depthScale;
  m.position.y = y;
  return m;
}
function cyl(color, rt, rb, h, x, y, z, rz = 0, rx = 0, seg = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color));
  m.position.set(x, y, z); m.rotation.z = rz; m.rotation.x = rx;
  return m;
}
function cone4(color, r, h, x, y, z, rz = 0, rx = 0) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 4), new THREE.MeshStandardMaterial({ color, roughness: 0.68, flatShading: true }));
  m.position.set(x, y, z); m.rotation.set(rx, Math.PI / 4, rz);
  return m;
}
function starMesh(color, r, x, y, z) {
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(r), new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.3, emissive: color, emissiveIntensity: 0.22 }));
  m.position.set(x, y, z); m.scale.set(1, 1.25, 0.45);
  return m;
}
function emblem(color, x, y, z, r = 0.11) {
  const s = starMesh(color, r, x, y, z);
  s.scale.z = 0.32;
  return s;
}

function buildHair(g, style, color) {
  // Tampa do cabelo em bloco + franja em blocos com pontinhas.
  g.add(block(color, 1.18, 0.34, 1.02, 0, 3.3, -0.02, 0.09));
  g.add(block(color, 1.16, 0.26, 0.2, 0, 3.13, 0.42, 0.07));
  for (const [x, h] of [[-0.4, 0.15], [-0.13, 0.23], [0.14, 0.17], [0.41, 0.23]]) {
    g.add(block(color, 0.27, h, 0.18, x, 3.02 - h / 4, 0.44, 0.05));
  }
  if (style === "coque") {
    const bun = block(color, 0.52, 0.48, 0.52, 0, 3.68, -0.12, 0.12);
    bun.rotation.set(0.25, 0.5, 0.15);
    g.add(bun);
    g.add(block(0xff5d8f, 0.56, 0.14, 0.56, 0, 3.48, -0.1, 0.05));
    for (const side of [-1, 1]) g.add(block(color, 0.2, 0.62, 0.72, side * 0.56, 2.82, -0.06, 0.07));
    g.add(block(color, 1.14, 0.78, 0.2, 0, 2.82, -0.44, 0.07));
  } else if (style === "trancinhas") {
    for (const side of [-1, 1]) {
      g.add(block(color, 0.22, 0.66, 0.76, side * 0.56, 2.84, -0.04, 0.07));
      for (let i = 0; i < 5; i++) {
        const seg = block(color, 0.3 - i * 0.02, 0.27, 0.3 - i * 0.02, side * (0.64 + (i % 2) * 0.07), 2.62 - i * 0.25, 0.3, 0.08);
        seg.rotation.y = side * (i % 2 ? 0.35 : -0.15);
        g.add(seg);
      }
      g.add(block(0xffc531, 0.2, 0.13, 0.2, side * 0.68, 1.42, 0.3, 0.04));
    }
    g.add(block(color, 1.14, 0.9, 0.2, 0, 2.76, -0.44, 0.07));
  } else if (style === "cacheado") {
    // Cacheado com volume de verdade (correção de 20/12/2026, depois da
    // foto da boneca de costas): casca cobrindo topo, laterais e toda a
    // parte de trás até a nuca, e cachos em camadas por cima dela —
    // frente, lados, costas e ombros. Nada de coroa com careca atrás.
    const shade = (f) => {
      const r = Math.min(255, Math.round(((color >> 16) & 255) * f));
      const gg = Math.min(255, Math.round(((color >> 8) & 255) * f));
      const b = Math.min(255, Math.round((color & 255) * f));
      return (r << 16) | (gg << 8) | b;
    };
    // Casca de volume: costas inteiras, laterais e topo mais alto.
    g.add(block(color, 1.26, 1.34, 0.34, 0, 2.74, -0.42, 0.14));
    for (const side of [-1, 1]) g.add(block(color, 0.3, 1.22, 0.9, side * 0.58, 2.74, -0.05, 0.12));
    g.add(block(color, 1.3, 0.42, 1.14, 0, 3.38, -0.04, 0.16));
    const curls = [];
    // Costas: grade de cachos cobrindo da nuca ao topo.
    [3.42, 3.12, 2.82, 2.52, 2.24].forEach((y, row) => {
      [-0.48, -0.16, 0.16, 0.48].forEach((x, col) => {
        curls.push([x + (row % 2 ? 0.07 : -0.03), y, -0.58, 0.42]);
      });
    });
    // Ombros atrás, caindo com volume.
    [-0.46, 0, 0.46].forEach((x) => curls.push([x, 1.98, -0.46, 0.4]));
    // Topo cheio.
    for (const z of [-0.34, 0, 0.3]) for (const x of [-0.46, 0, 0.46]) curls.push([x, 3.6, z, 0.44]);
    // Laterais caindo ao redor do rosto e dos ombros.
    for (const side of [-1, 1]) {
      [[3.2, 0.3], [2.88, 0.34], [2.56, 0.3], [2.26, 0.22], [3.04, -0.12], [2.7, -0.16], [2.38, -0.2], [3.24, -0.42], [2.9, -0.46]]
        .forEach(([y, z]) => curls.push([side * 0.68, y, z, 0.42]));
    }
    // Franja de cachinhos sobre a testa, sem cobrir os olhos.
    [-0.46, -0.15, 0.15, 0.46].forEach((x) => curls.push([x, 3.3, 0.48, 0.36]));
    curls.forEach(([x, y, z, sz], i) => {
      const c = block(shade(i % 3 === 0 ? 1.14 : i % 3 === 1 ? 0.92 : 1.0), sz, sz * 0.94, sz, x, y, z, 0.16);
      c.rotation.set(i * 0.21, i * 0.47, i * 0.13);
      g.add(c);
    });
  } else {
    // Solto: laterais longas e costas em painéis de bloco.
    for (const side of [-1, 1]) {
      g.add(block(color, 0.26, 1.42, 0.82, side * 0.58, 2.5, -0.06, 0.09));
      g.add(block(color, 0.2, 0.92, 0.18, side * 0.52, 2.5, 0.42, 0.06));
    }
    g.add(block(color, 1.16, 1.62, 0.24, 0, 2.42, -0.45, 0.09));
  }
}

function buildAccessory(g, acc) {
  if (acc === "laco") {
    const bow = new THREE.Group();
    const bl = block(0xff5d8f, 0.34, 0.24, 0.14, -0.2, 0.03, 0, 0.06); bl.rotation.z = 0.42; bow.add(bl);
    const br = block(0xff5d8f, 0.34, 0.24, 0.14, 0.2, 0.03, 0, 0.06); br.rotation.z = -0.42; bow.add(br);
    bow.add(block(0xe0447c, 0.18, 0.18, 0.18, 0, 0, 0.03, 0.05));
    bow.position.set(0.44, 3.52, 0.4); bow.rotation.z = -0.22;
    g.add(bow);
  } else if (acc === "tiara") {
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.08 + i * 0.14);
      const seg = block(0xffc531, 0.3, 0.09, 0.12, Math.cos(a) * 0.56, 3.06 + Math.sin(a) * 0.5, 0.3, 0.03);
      seg.rotation.z = a - Math.PI / 2;
      g.add(seg);
    }
    g.add(starMesh(0xffc531, 0.15, 0, 3.68, 0.36));
  } else if (acc === "chapeu") {
    g.add(block(0xf7d774, 1.52, 0.09, 1.3, 0, 3.48, 0.02, 0.04));
    g.add(block(0xf7d774, 0.84, 0.44, 0.78, 0, 3.72, 0.02, 0.08));
    g.add(block(0xff5d8f, 0.88, 0.15, 0.82, 0, 3.56, 0.02, 0.05));
  } else if (acc === "coroa") {
    g.add(block(0xffc531, 0.76, 0.26, 0.7, 0, 3.58, 0, 0.05));
    for (const [x, z] of [[-0.3, 0.26], [0, 0.3], [0.3, 0.26], [-0.3, -0.26], [0.3, -0.26]]) {
      g.add(block(0xffc531, 0.18, 0.34, 0.18, x, 3.86, z, 0.04));
    }
    g.add(block(0xff5d8f, 0.15, 0.15, 0.08, 0, 3.58, 0.38, 0.03));
    g.add(block(0x3aa0ff, 0.11, 0.11, 0.08, -0.26, 3.58, 0.38, 0.03));
    g.add(block(0x2ec4a6, 0.11, 0.11, 0.08, 0.26, 3.58, 0.38, 0.03));
  } else if (acc === "oculos") {
    for (const side of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.04, 8, 4), mat(0xff5d8f, 0.45));
      ring.position.set(side * 0.25, 2.68, 0.5); ring.rotation.z = Math.PI / 4;
      g.add(ring);
      g.add(block(0xff5d8f, 0.07, 0.07, 0.62, side * 0.56, 2.78, 0.18, 0.02));
    }
    g.add(block(0xff5d8f, 0.2, 0.07, 0.07, 0, 2.76, 0.5, 0.02));
  } else if (acc === "fones") {
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (i / 6);
      const seg = block(0x7c4dff, 0.34, 0.11, 0.16, Math.cos(a) * 0.64, 2.78 + Math.sin(a) * 0.66, 0, 0.04);
      seg.rotation.z = a - Math.PI / 2;
      g.add(seg);
    }
    for (const side of [-1, 1]) {
      g.add(block(0xff5d8f, 0.2, 0.46, 0.46, side * 0.66, 2.72, 0, 0.07));
      g.add(block(0xffc531, 0.08, 0.2, 0.2, side * 0.78, 2.72, 0, 0.03));
    }
  }
}

function rainbowSkirt(topW, bottomW, topY, h) {
  const g = new THREE.Group();
  const n = RAINBOW.length;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n;
    const w0 = topW + (bottomW - topW) * t0;
    const w1 = topW + (bottomW - topW) * t1;
    g.add(skirtBlock(RAINBOW[i], w0, w1, h / n + 0.015, topY - (i + 0.5) * (h / n)));
  }
  return g;
}

function buildOutfit(g, opts) {
  const color = OUTFIT_COLORS[opts.outfitColor] ?? 0xff5d8f;
  const rainbow = opts.outfitColor === "arcoiris";
  if (opts.outfit === "macacao") {
    g.add(block(0xffffff, 1.08, 1.04, 0.6, 0, 1.66, 0, 0.07)); // blusa
    g.add(panel(color, 0.7, 0.66, 0, 1.7, 0.32)); // peito do macacão
    for (const side of [-1, 1]) {
      g.add(panel(color, 0.17, 0.56, side * 0.24, 2.02, 0.32)); // alças
      const btn = cyl(0xffc531, 0.055, 0.055, 0.05, side * 0.24, 1.82, 0.37, 0, Math.PI / 2);
      g.add(btn);
    }
    g.add(panel(0xffffff, 0.34, 0.28, 0, 1.58, 0.36)); // bolsinho
    g.add(emblem(color, 0, 1.58, 0.42, 0.09));
    g.add(block(color, 1.12, 0.34, 0.64, 0, 1.24, 0, 0.06)); // cintura
  } else if (opts.outfit === "saia") {
    g.add(block(0xffffff, 1.08, 1.02, 0.6, 0, 1.68, 0, 0.07));
    g.add(panel(color, 0.5, 0.16, 0, 2.08, 0.32)); // golinha
    g.add(emblem(rainbow ? 0xffc531 : color, 0, 1.82, 0.35, 0.13));
    g.add(block(0xffc531, 1.14, 0.14, 0.66, 0, 1.42, 0, 0.05)); // cinto
    g.add(rainbow ? rainbowSkirt(1.08, 1.56, 1.36, 0.58) : skirtBlock(color, 1.08, 1.56, 0.58, 1.07));
    g.add(skirtBlock(0xffffff, 1.5, 1.58, 0.09, 0.8));
  } else {
    const festa = opts.outfit === "festa";
    g.add(block(color, 1.08, 0.78, 0.6, 0, 1.82, 0, 0.07)); // corpete
    g.add(panel(0xffffff, 0.54, 0.18, 0, 2.14, 0.32)); // golinha
    g.add(emblem(0xffc531, 0, 1.9, 0.35, 0.11));
    g.add(block(0xffffff, 1.14, 0.15, 0.66, 0, 1.46, 0, 0.05)); // cintinho
    g.add(block(0xffc531, 0.18, 0.18, 0.08, 0, 1.46, 0.36, 0.04)); // fivela
    const skirtH = festa ? 0.98 : 0.82;
    const skirtTop = 1.42;
    g.add(rainbow
      ? rainbowSkirt(1.08, festa ? 1.86 : 1.66, skirtTop, skirtH)
      : skirtBlock(color, 1.08, festa ? 1.86 : 1.66, skirtH, skirtTop - skirtH / 2));
    g.add(skirtBlock(0xffffff, festa ? 1.78 : 1.58, festa ? 1.88 : 1.68, 0.1, skirtTop - skirtH + 0.04));
    if (festa) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        g.add(starMesh(0xffc531, 0.06, Math.sin(a) * 0.72, 0.72 + (i % 3) * 0.2, Math.cos(a) * 0.46));
      }
    }
  }
}

function petFace(g, eyeY, eyeZ, eyeX = 0.13) {
  for (const side of [-1, 1]) {
    g.add(block(0x33244d, 0.09, 0.13, 0.05, side * eyeX, eyeY, eyeZ, 0.03));
    g.add(block(0xffffff, 0.035, 0.035, 0.03, side * eyeX - 0.02, eyeY + 0.035, eyeZ + 0.03, 0.01));
    g.add(block(0xffb3c8, 0.11, 0.07, 0.04, side * (eyeX + 0.13), eyeY - 0.11, eyeZ - 0.02, 0.02));
  }
}

function buildPet(type) {
  const g = new THREE.Group();
  const color = PET_COLORS[type] ?? 0xf2a65a;
  const cream = 0xfff6ec;
  if (type === "tartaruga") {
    g.add(block(0x4e9a3d, 0.82, 0.46, 0.9, 0, 0.4, -0.14, 0.14)); // casco em bloco
    g.add(block(0x7ac74f, 0.62, 0.16, 0.66, 0, 0.66, -0.14, 0.06));
    g.add(block(0x4e9a3d, 0.3, 0.08, 0.3, 0, 0.76, -0.14, 0.03));
    g.add(block(0xa8d97c, 0.38, 0.36, 0.38, 0, 0.46, 0.56, 0.09)); // cabecinha
    for (const [x, z] of [[-0.34, 0.3], [0.34, 0.3], [-0.34, -0.36], [0.34, -0.36]]) {
      g.add(block(0xa8d97c, 0.2, 0.18, 0.24, x, 0.1, z, 0.05));
    }
    petFace(g, 0.53, 0.76, 0.1);
    g.add(block(0xe0447c, 0.07, 0.05, 0.04, 0, 0.4, 0.77, 0.02));
    return g;
  }
  if (type === "passarinho") {
    g.add(block(color, 0.58, 0.62, 0.56, 0, 0.52, 0, 0.14)); // corpinho
    g.add(panel(cream, 0.36, 0.4, 0, 0.46, 0.3));
    g.add(block(color, 0.54, 0.5, 0.52, 0, 1.06, 0.02, 0.13)); // cabeça
    g.add(cone4(0xf5a623, 0.18, 0.3, 0, 1.0, 0.44, 0, Math.PI / 2)); // bico
    for (const side of [-1, 1]) {
      const wing = block(0x4da3ff, 0.16, 0.48, 0.44, side * 0.36, 0.56, -0.04, 0.06);
      wing.rotation.z = side * 0.28;
      g.add(wing);
      g.add(block(0xf5a623, 0.07, 0.22, 0.07, side * 0.13, 0.11, 0.06, 0.02));
      g.add(block(0xf5a623, 0.18, 0.06, 0.24, side * 0.13, 0.03, 0.1, 0.02));
    }
    for (let i = 0; i < 3; i++) {
      const crest = block(color, 0.12, 0.24, 0.12, (i - 1) * 0.14, 1.4, -0.06, 0.04);
      crest.rotation.set(-0.55, 0, (i - 1) * -0.3);
      g.add(crest);
    }
    const tail = block(0x4da3ff, 0.34, 0.12, 0.42, 0, 0.34, -0.44, 0.04);
    tail.rotation.x = -0.5;
    g.add(tail);
    petFace(g, 1.14, 0.29, 0.14);
    return g;
  }
  // Gato, cachorro, coelho e hamster: corpo e cabeça em blocos.
  g.add(block(color, 0.62, 0.54, 0.58, 0, 0.4, 0, 0.12)); // corpinho
  g.add(block(cream, 0.36, 0.34, 0.07, 0, 0.36, 0.3, 0.09)); // barriguinha
  g.add(block(color, 0.62, 0.56, 0.56, 0, 0.96, 0.04, 0.13)); // cabeça
  g.add(block(cream, 0.36, 0.24, 0.16, 0, 0.84, 0.34, 0.06)); // focinho
  g.add(block(0xe0447c, 0.11, 0.08, 0.06, 0, 0.92, 0.44, 0.03)); // nariz
  for (const side of [-1, 1]) g.add(block(color, 0.2, 0.16, 0.3, side * 0.19, 0.09, 0.2, 0.05)); // patinhas
  if (type === "gato") {
    for (const side of [-1, 1]) {
      g.add(cone4(color, 0.19, 0.34, side * 0.2, 1.38, 0.02, side * -0.14));
      g.add(cone4(0xffb3c8, 0.1, 0.2, side * 0.2, 1.37, 0.1, side * -0.14));
      for (let i = 0; i < 2; i++) {
        const whisker = block(0xffffff, 0.26, 0.025, 0.025, side * 0.36, 0.86 - i * 0.07, 0.4, 0.01);
        whisker.rotation.z = side * (i ? -0.18 : 0.14);
        g.add(whisker);
      }
    }
    for (let i = 0; i < 3; i++) {
      const seg = block(color, 0.15, 0.3, 0.15, 0.38 + i * 0.05, 0.34 + i * 0.24, -0.3, 0.05);
      seg.rotation.z = -0.35 + i * 0.18;
      g.add(seg);
    }
    g.add(block(0xffffff, 0.16, 0.16, 0.16, 0.52, 1.0, -0.3, 0.05));
  } else if (type === "cachorro") {
    for (const side of [-1, 1]) {
      const ear = block(0x8a5a33, 0.2, 0.52, 0.34, side * 0.38, 0.98, 0.02, 0.07);
      ear.rotation.z = side * 0.14;
      g.add(ear);
    }
    g.add(panel(0x8a5a33, 0.22, 0.24, 0.24, 1.16, 0.33)); // manchinha
    g.add(block(0x3aa0ff, 0.64, 0.13, 0.6, 0, 0.7, 0.02, 0.05)); // coleira
    g.add(block(0xffc531, 0.14, 0.16, 0.06, 0, 0.6, 0.34, 0.03));
    const tail = block(color, 0.15, 0.42, 0.15, 0.4, 0.52, -0.3, 0.05);
    tail.rotation.z = -0.7;
    g.add(tail);
  } else if (type === "coelho") {
    for (const side of [-1, 1]) {
      const ear = block(color, 0.2, 0.66, 0.16, side * 0.17, 1.56, 0, 0.07);
      ear.rotation.z = side * 0.13;
      g.add(ear);
      const inner = block(0xffb3c8, 0.1, 0.46, 0.06, side * 0.2, 1.56, 0.09, 0.03);
      inner.rotation.z = side * 0.13;
      g.add(inner);
      g.add(block(0xffffff, 0.22, 0.14, 0.38, side * 0.2, 0.08, 0.28, 0.05)); // pezões
    }
    g.add(block(0xffffff, 0.24, 0.24, 0.2, 0, 0.42, -0.38, 0.08)); // rabinho
    g.add(block(0xffffff, 0.13, 0.14, 0.05, 0, 0.72, 0.43, 0.02)); // dentinhos
  } else if (type === "hamster") {
    for (const side of [-1, 1]) {
      g.add(block(color, 0.22, 0.22, 0.14, side * 0.22, 1.3, 0.02, 0.07));
      g.add(block(0xffb3c8, 0.11, 0.11, 0.06, side * 0.22, 1.3, 0.1, 0.03));
      g.add(block(cream, 0.24, 0.26, 0.14, side * 0.24, 0.82, 0.3, 0.07)); // bochechas
    }
    g.add(block(0xffffff, 0.11, 0.12, 0.05, 0, 0.72, 0.43, 0.02));
    g.add(block(0x8a5a33, 0.16, 0.2, 0.12, 0.42, 0.2, 0.34, 0.05)); // sementinha
  }
  petFace(g, 1.06, 0.34, 0.15);
  return g;
}

function buildGirl(opts) {
  const g = new THREE.Group();
  const skin = SKINS[opts.skin] ?? SKINS[1];
  const hairColor = HAIR_COLORS[opts.hairColor] ?? HAIR_COLORS.castanho;
  const outfitColor = OUTFIT_COLORS[opts.outfitColor] ?? 0xff5d8f;
  const shoeColor = SHOE_COLORS[opts.shoes] ?? 0xff5d8f;

  // Pernas em blocos, meias e sapatos em blocos.
  for (const side of [-1, 1]) {
    if (opts.outfit === "macacao") {
      g.add(block(outfitColor, 0.46, 1.02, 0.5, side * 0.24, 0.68, 0, 0.07));
      g.add(block(0xffffff, 0.48, 0.14, 0.52, side * 0.24, 0.26, 0, 0.05)); // barra da calça
    } else {
      g.add(block(skin, 0.42, 0.94, 0.46, side * 0.24, 0.66, 0, 0.07));
      g.add(block(0xffffff, 0.45, 0.2, 0.49, side * 0.24, 0.3, 0, 0.06)); // meia
      g.add(panel(0xffb3c8, 0.46, 0.07, side * 0.24, 0.38, 0.25));
    }
    g.add(block(shoeColor, 0.48, 0.24, 0.66, side * 0.24, 0.13, 0.08, 0.07)); // sapato
    g.add(block(0xffffff, 0.5, 0.09, 0.68, side * 0.24, 0.045, 0.08, 0.04)); // sola
    g.add(panel(0xffffff, 0.3, 0.09, side * 0.24, 0.2, 0.42)); // tira do sapato
  }
  buildOutfit(g, opts);
  // Braços em blocos com manga e mãozinha, girando no ombro para acenar.
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    const sleeve = opts.outfit === "macacao" || opts.outfit === "saia" ? 0xffffff : outfitColor;
    arm.add(block(sleeve, 0.38, 0.44, 0.46, 0, -0.2, 0, 0.08));
    arm.add(block(skin, 0.34, 0.66, 0.42, 0, -0.72, 0, 0.07));
    arm.add(block(skin, 0.36, 0.26, 0.44, 0, -1.16, 0, 0.08)); // mãozinha
    arm.position.set(side * 0.73, 2.1, 0);
    arm.rotation.z = side * 0.09;
    arm.name = side < 0 ? "armL" : "armR";
    g.add(arm);
  }
  // Pescoço e cabeça em bloco.
  g.add(block(skin, 0.34, 0.24, 0.34, 0, 2.22, 0, 0.05));
  g.add(block(skin, 1.06, 0.98, 0.92, 0, 2.72, 0, 0.13));
  for (const side of [-1, 1]) g.add(block(skin, 0.12, 0.26, 0.3, side * 0.56, 2.66, 0, 0.05)); // orelhinhas
  // Rosto simples e fofo sobre a frente do bloco.
  const eyes = [];
  for (const side of [-1, 1]) {
    const eye = block(0x33244d, 0.14, 0.23, 0.055, side * 0.24, 2.7, 0.47, 0.05);
    eye.name = "eye";
    eyes.push(eye);
    g.add(eye);
    g.add(block(0xffffff, 0.05, 0.05, 0.03, side * 0.24 - 0.03, 2.78, 0.51, 0.015));
    const lash = block(0x33244d, 0.16, 0.04, 0.04, side * 0.35, 2.84, 0.48, 0.015);
    lash.rotation.z = side * -0.45;
    g.add(lash);
    g.add(block(0xffa8c5, 0.2, 0.12, 0.045, side * 0.39, 2.46, 0.47, 0.05)); // bochecha
  }
  g.add(block(0xe8a07a, 0.09, 0.09, 0.06, 0, 2.54, 0.48, 0.03)); // narizinho
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 8, 18, Math.PI), mat(0xc2185b, 0.5));
  mouth.position.set(0, 2.42, 0.48); mouth.rotation.z = Math.PI;
  g.add(mouth);
  buildHair(g, opts.hair, hairColor);
  buildAccessory(g, opts.accessory);
  if (opts.accessory === "varinha") {
    const wand = new THREE.Group();
    wand.add(block(0x9b5de5, 0.07, 0.68, 0.07, 0, 0.24, 0, 0.03));
    wand.add(starMesh(0xffc531, 0.18, 0, 0.72, 0));
    wand.position.set(0.92, 0.92, 0.24); wand.rotation.z = -0.32;
    g.add(wand);
  }
  g.userData.eyes = eyes;
  return g;
}

function disposeGroup(group) {
  group.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) obj.material.dispose();
  });
}

window.Avatar3D = {
  async mount(container, opts) {
    await loadThree();
    this.stop();
    const width = container.clientWidth || 340;
    const height = container.clientHeight || 340;
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.cursor = "grab";
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
    camera.position.set(0, 2.05, 8.2);
    camera.lookAt(0, 1.78, 0);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd9ccff, 1.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.65);
    sun.position.set(3, 6, 5);
    scene.add(sun);
    const fill = new THREE.DirectionalLight(0xffe4ee, 0.5);
    fill.position.set(-4, 3, -2);
    scene.add(fill);

    const stage = new THREE.Group();
    scene.add(stage);
    // Base de montar com pinos, como um palquinho de blocos.
    const base = block(0xbfe6fb, 3.55, 0.2, 2.95, 0, -0.1, 0, 0.08);
    stage.add(base);
    stage.add(block(0x8fd0f5, 3.62, 0.09, 3.02, 0, -0.22, 0, 0.04));
    for (let ix = -3; ix <= 3; ix++) {
      for (let iz = -2; iz <= 2; iz++) {
        stage.add(cyl(0xd8f2ff, 0.11, 0.11, 0.07, ix * 0.48, 0.035, iz * 0.52, 0, 0, 18));
      }
    }
    const floaters = [];
    const starColors = [0xffc531, 0xff5d8f, 0x2ec4a6, 0x3aa0ff, 0x9b5de5];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const s = starMesh(starColors[i % starColors.length], 0.07 + (i % 3) * 0.02, Math.sin(a) * 2.0, 0.55 + (i % 4) * 0.8, Math.cos(a) * 1.75);
      s.userData.baseY = s.position.y;
      s.userData.phase = i * 0.7;
      floaters.push(s);
      stage.add(s);
    }

    let girl = null, pet = null, current = { ...opts };
    function rebuild(next) {
      current = { ...next };
      if (girl) { stage.remove(girl); disposeGroup(girl); }
      if (pet) { stage.remove(pet); disposeGroup(pet); }
      girl = buildGirl(current);
      girl.position.x = -0.34;
      stage.add(girl);
      pet = buildPet(current.pet || "gato");
      pet.position.set(1.08, 0.02, 0.52);
      pet.rotation.y = -0.32;
      stage.add(pet);
    }
    rebuild(opts);
    this._rebuild = rebuild;

    // Girar com o dedo (arrastar), com inércia suave.
    let rotY = -0.12, vel = 0, dragging = false, lastX = 0, moved = 0;
    const el = renderer.domElement;
    el.addEventListener("pointerdown", (e) => { dragging = true; lastX = e.clientX; moved = 0; vel = 0; el.setPointerCapture(e.pointerId); });
    el.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      moved += Math.abs(dx);
      rotY += dx * 0.012;
      vel = dx * 0.012;
    });
    const endDrag = () => { dragging = false; };
    el.addEventListener("pointerup", endDrag);
    el.addEventListener("pointercancel", endDrag);

    const clock = new THREE.Clock();
    let waveUntil = 0;
    el.addEventListener("click", () => { if (moved < 6) waveUntil = clock.elapsedTime + 1.4; });
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      if (!dragging) { rotY += vel; vel *= 0.94; if (Math.abs(vel) < 0.0004) rotY += 0.0016; }
      stage.rotation.y = rotY;
      if (girl) {
        girl.position.y = Math.abs(Math.sin(t * 2.2)) * 0.04;
        const armR = girl.getObjectByName("armR");
        const armL = girl.getObjectByName("armL");
        if (armR) armR.rotation.z = t < waveUntil ? 2.55 + Math.sin(t * 14) * 0.42 : 0.09 + Math.sin(t * 2.2) * 0.05;
        if (armL) armL.rotation.z = -0.09 - Math.sin(t * 2.2) * 0.05;
        const blink = (t % 3.4) > 3.26 ? 0.14 : 1;
        for (const eye of girl.userData.eyes || []) eye.scale.y = blink;
      }
      if (pet) pet.position.y = 0.02 + Math.abs(Math.sin(t * 3.1 + 1)) * 0.08;
      for (const s of floaters) {
        s.position.y = s.userData.baseY + Math.sin(t * 1.6 + s.userData.phase) * 0.09;
        s.rotation.y = t * 1.4 + s.userData.phase;
      }
      renderer.render(scene, camera);
    };
    animate();
    return true;
  },
  update(opts) { if (this._rebuild) this._rebuild(opts); },
  stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (renderer) { renderer.dispose(); renderer = null; }
    this._rebuild = null;
  },
};
