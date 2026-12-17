/*
 * Kryštof: Cíl 860 kg – VR hra pro Meta Quest 3 (bez ovladačů) i PC.
 * Ovládání rukama využívá komponenty z js/interakce.js (class="clickable", dotyk, tlacitko).
 * Podporuje uhýbání do strany (krokem ve VR nebo klávesami A/D na PC) i schování.
 */

// Jednoduchý Web Audio syntezátor pro zvukové efekty bez externích souborů
var Zvuky = {
  ctx: null,
  inicializuj: function () {
    if (this.ctx) { return; }
    try {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) { this.ctx = new AudioCtx(); }
    } catch (e) {
      this.ctx = null;
    }
  },
  ton: function (frekvence, delka, typ, hlasitost, zpozdeni) {
    this.inicializuj();
    if (!this.ctx) { return; }
    try {
      if (this.ctx.state === 'suspended') { this.ctx.resume(); }
      var start = this.ctx.currentTime + (zpozdeni || 0);
      var osc = this.ctx.createOscillator();
      var gain = this.ctx.createGain();
      osc.type = typ || 'sine';
      osc.frequency.setValueAtTime(frekvence, start);
      gain.gain.setValueAtTime(hlasitost || 0.14, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + delka);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + delka);
    } catch (e) {
      // Ignorujeme případná omezení prohlížeče
    }
  },
  snedeno: function (jeMega) {
    if (jeMega) {
      this.ton(523, 0.09, 'triangle', 0.16, 0);
      this.ton(659, 0.09, 'triangle', 0.16, 0.08);
      this.ton(784, 0.14, 'triangle', 0.18, 0.16);
      this.ton(1046, 0.18, 'triangle', 0.18, 0.24);
    } else {
      this.ton(520, 0.08, 'sine', 0.15, 0);
      this.ton(780, 0.11, 'sine', 0.15, 0.07);
    }
  },
  varovani: function () {
    this.ton(440, 0.10, 'sawtooth', 0.09, 0);
    this.ton(370, 0.12, 'sawtooth', 0.09, 0.12);
  },
  schovani: function (dolu) {
    if (dolu) {
      this.ton(320, 0.09, 'sine', 0.12, 0);
      this.ton(220, 0.12, 'sine', 0.12, 0.07);
    } else {
      this.ton(240, 0.08, 'sine', 0.10, 0);
      this.ton(360, 0.10, 'sine', 0.10, 0.06);
    }
  },
  minula: function () {
    this.ton(660, 0.07, 'triangle', 0.10, 0);
    this.ton(880, 0.11, 'triangle', 0.10, 0.07);
  },
  zasahZeleninou: function () {
    this.ton(220, 0.14, 'sawtooth', 0.16, 0);
    this.ton(140, 0.24, 'sawtooth', 0.16, 0.12);
  },
  vyhra: function () {
    var noty = [523, 659, 784, 1046, 784, 1046];
    for (var i = 0; i < noty.length; i++) {
      this.ton(noty[i], 0.16, 'triangle', 0.18, i * 0.12);
    }
  },
  prohra: function () {
    this.ton(300, 0.18, 'sawtooth', 0.14, 0);
    this.ton(240, 0.18, 'sawtooth', 0.14, 0.18);
    this.ton(170, 0.35, 'sawtooth', 0.15, 0.36);
  }
};

// Herní konstanty, tři pruhy silnice a vyvážení
var STARTOVNI_VAHA = 80;
var CILOVA_VAHA = 860;
var MIN_VAHA = 50;
var MAX_ZIVOTY = 3;
var PENALE_ZELENINA = 80;
var DOBA_SCHOVANI_MS = 3800;
var PRUHY = [-1.15, 0, 1.15];

var JIDLA = [
  { typ: 'burger', body: 45, sance: 30, nazev: 'BURGER', barvaEfektu: '#f39c12' },
  { typ: 'pizza', body: 50, sance: 18, nazev: 'PIZZA', barvaEfektu: '#ff6b6b' },
  { typ: 'donut', body: 35, sance: 20, nazev: 'DONUT', barvaEfektu: '#ff6b81' },
  { typ: 'zmrzlina', body: 25, sance: 14, nazev: 'ZMRZLINA', barvaEfektu: '#ff9ff3' },
  { typ: 'dort', body: 55, sance: 10, nazev: 'DORTIK', barvaEfektu: '#ffeaa7' },
  { typ: 'mega-burger', body: 90, sance: 8, nazev: 'MEGA BURGER', barvaEfektu: '#ffd32a' }
];

var ZELENINA = [
  { typ: 'brokolice', nazev: 'BROKOLICE' },
  { typ: 'mrkev', nazev: 'MRKEV' },
  { typ: 'salat', nazev: 'OKURKA' }
];

function ziskejTitul(vaha) {
  if (vaha >= CILOVA_VAHA) { return 'KRAL BURGERU!'; }
  if (vaha >= 700) { return 'Skoro legenda!'; }
  if (vaha >= 500) { return 'Tezka vaha'; }
  if (vaha >= 300) { return 'Poradny jedlik'; }
  if (vaha >= 150) { return 'Mlsny Krystof'; }
  return 'Hubenour Krystof';
}

function vyberNahodneJidlo() {
  var soucet = 0;
  var i;
  for (i = 0; i < JIDLA.length; i++) { soucet += JIDLA[i].sance; }
  var r = Math.random() * soucet;
  for (i = 0; i < JIDLA.length; i++) {
    r -= JIDLA[i].sance;
    if (r <= 0) { return JIDLA[i]; }
  }
  return JIDLA[0];
}

// Pomocná funkce pro vytvoření primitiva s atributy
function udelejCast(tag, attrs) {
  var el = document.createElement(tag);
  var klice = Object.keys(attrs);
  for (var i = 0; i < klice.length; i++) {
    el.setAttribute(klice[i], attrs[klice[i]]);
  }
  return el;
}

// Přidá zlobivý výraz (oči s červenými zorničkami, obočí a pusu) na zeleninu
function pridejZlobiveOci(rodic, y, z) {
  rodic.appendChild(udelejCast('a-sphere', { position: '-0.085 ' + y + ' ' + z, radius: 0.058, material: 'color: #ffffff; roughness: 0.3' }));
  rodic.appendChild(udelejCast('a-sphere', { position: '0.085 ' + y + ' ' + z, radius: 0.058, material: 'color: #ffffff; roughness: 0.3' }));
  var pz = z + 0.044;
  rodic.appendChild(udelejCast('a-sphere', { position: '-0.08 ' + y + ' ' + pz, radius: 0.026, material: 'shader: flat; color: #ff3f34' }));
  rodic.appendChild(udelejCast('a-sphere', { position: '0.08 ' + y + ' ' + pz, radius: 0.026, material: 'shader: flat; color: #ff3f34' }));
  var oy = y + 0.062;
  var oz = z + 0.040;
  rodic.appendChild(udelejCast('a-box', { position: '-0.09 ' + oy + ' ' + oz, rotation: '0 0 -24', width: 0.12, height: 0.024, depth: 0.02, color: '#161b26' }));
  rodic.appendChild(udelejCast('a-box', { position: '0.09 ' + oy + ' ' + oz, rotation: '0 0 24', width: 0.12, height: 0.024, depth: 0.02, color: '#161b26' }));
  // Zamračená pusa
  rodic.appendChild(udelejCast('a-box', { position: '0 ' + (y - 0.08) + ' ' + oz, width: 0.13, height: 0.024, depth: 0.02, color: '#161b26' }));
}

// Sestaví detailní 3D model z A-Frame primitiv pro jídlo nebo zeleninu
function vytvorModelJidla(typ, jeZelenina) {
  var obal = document.createElement('a-entity');

  if (typ === 'burger' || typ === 'mega-burger') {
    var jeMega = typ === 'mega-burger';
    if (jeMega) { obal.setAttribute('scale', '1.35 1.35 1.35'); }
    var barvaHousky = jeMega ? '#f9ca24' : '#e6a15c';
    var matHousky = jeMega ? 'color: #f9ca24; metalness: 0.65; roughness: 0.25' : 'color: #e6a15c; roughness: 0.65';

    // Spodní houska, propečené maso, kečupová vrstva a čedar
    obal.appendChild(udelejCast('a-cylinder', { position: '0 -0.11 0', radius: 0.22, height: 0.085, material: matHousky }));
    obal.appendChild(udelejCast('a-cylinder', { position: '0 -0.03 0', radius: 0.235, height: 0.08, material: 'color: #5c301c; roughness: 0.8' }));
    obal.appendChild(udelejCast('a-cylinder', { position: '0 0.02 0', radius: 0.21, height: 0.025, material: 'color: #eb4d4b; roughness: 0.3' }));
    obal.appendChild(udelejCast('a-box', { position: '0 0.045 0', rotation: '0 25 0', width: 0.37, height: 0.025, depth: 0.37, material: 'color: #ffd32a; roughness: 0.4' }));

    if (jeMega) {
      obal.appendChild(udelejCast('a-cylinder', { position: '0 0.105 0', radius: 0.23, height: 0.075, material: 'color: #4a2312; roughness: 0.8' }));
      obal.appendChild(udelejCast('a-box', { position: '0 0.155 0', rotation: '0 -18 0', width: 0.36, height: 0.025, depth: 0.36, material: 'color: #ffa801; roughness: 0.4' }));
      obal.appendChild(udelejCast('a-sphere', { position: '0 0.21 0', radius: 0.22, 'theta-length': 90, scale: '1 0.68 1', material: matHousky }));
      // Zlatá korunka a zářivé jiskry
      obal.appendChild(udelejCast('a-torus', { position: '0 0.38 0', rotation: '75 0 0', radius: 0.14, 'radius-tubular': 0.024, material: 'shader: flat; color: #ffd32a' }));
      obal.appendChild(udelejCast('a-sphere', { position: '0.28 0.15 0', radius: 0.032, material: 'shader: flat; color: #fff5cc' }));
      obal.appendChild(udelejCast('a-sphere', { position: '-0.28 0.15 0', radius: 0.032, material: 'shader: flat; color: #fff5cc' }));
    } else {
      obal.appendChild(udelejCast('a-sphere', { position: '0 0.075 0', radius: 0.22, 'theta-length': 90, scale: '1 0.68 1', material: matHousky }));
    }
    // Sezamová semínka
    var sy = jeMega ? 0.32 : 0.185;
    obal.appendChild(udelejCast('a-sphere', { position: '0.07 ' + sy + ' 0.10', radius: 0.015, material: 'shader: flat; color: #fff8dc' }));
    obal.appendChild(udelejCast('a-sphere', { position: '-0.08 ' + (sy - 0.01) + ' 0.09', radius: 0.015, material: 'shader: flat; color: #fff8dc' }));
    obal.appendChild(udelejCast('a-sphere', { position: '0 ' + (sy + 0.01) + ' -0.07', radius: 0.015, material: 'shader: flat; color: #fff8dc' }));
    obal.appendChild(udelejCast('a-sphere', { position: '0.12 ' + (sy - 0.02) + ' -0.05', radius: 0.014, material: 'shader: flat; color: #fff8dc' }));
    obal.appendChild(udelejCast('a-sphere', { position: '-0.11 ' + (sy - 0.02) + ' -0.06', radius: 0.014, material: 'shader: flat; color: #fff8dc' }));
    void barvaHousky;
  } else if (typ === 'pizza') {
    // Trojúhelníkový kousek pizzy se zlatavým okrajem a salámem
    obal.appendChild(udelejCast('a-cone', { position: '0 0 0', rotation: '65 0 0', 'radius-bottom': 0.25, 'radius-top': 0.01, height: 0.44, scale: '1 1 0.14', material: 'color: #ffd32a; roughness: 0.45' }));
    obal.appendChild(udelejCast('a-cylinder', { position: '0 -0.10 -0.17', rotation: '0 0 90', radius: 0.045, height: 0.42, material: 'color: #e6a15c; roughness: 0.7' }));
    // Kolečka salámu pepperoni
    obal.appendChild(udelejCast('a-cylinder', { position: '0.06 0.05 0.02', rotation: '65 0 0', radius: 0.048, height: 0.015, material: 'color: #eb4d4b; roughness: 0.4' }));
    obal.appendChild(udelejCast('a-cylinder', { position: '-0.07 0.01 -0.04', rotation: '65 0 0', radius: 0.045, height: 0.015, material: 'color: #eb4d4b; roughness: 0.4' }));
    obal.appendChild(udelejCast('a-cylinder', { position: '0.01 -0.04 -0.10', rotation: '65 0 0', radius: 0.042, height: 0.015, material: 'color: #eb4d4b; roughness: 0.4' }));
  } else if (typ === 'donut') {
    obal.appendChild(udelejCast('a-torus', { position: '0 0 0', rotation: '25 0 0', radius: 0.175, 'radius-tubular': 0.082, material: 'color: #d99b66; roughness: 0.65' }));
    obal.appendChild(udelejCast('a-torus', { position: '0 0.022 0.012', rotation: '25 0 0', radius: 0.175, 'radius-tubular': 0.068, material: 'color: #ff6b81; roughness: 0.2' }));
    obal.appendChild(udelejCast('a-box', { position: '0.12 0.08 0.07', rotation: '0 0 35', width: 0.06, height: 0.02, depth: 0.02, material: 'shader: flat; color: #ffffff' }));
    obal.appendChild(udelejCast('a-box', { position: '-0.11 0.06 0.07', rotation: '0 0 -25', width: 0.06, height: 0.02, depth: 0.02, material: 'shader: flat; color: #ffd32a' }));
    obal.appendChild(udelejCast('a-box', { position: '0.02 -0.13 0.12', rotation: '0 0 15', width: 0.06, height: 0.02, depth: 0.02, material: 'shader: flat; color: #70a1ff' }));
    obal.appendChild(udelejCast('a-box', { position: '-0.06 -0.10 0.11', rotation: '0 0 55', width: 0.055, height: 0.02, depth: 0.02, material: 'shader: flat; color: #a8ff78' }));
  } else if (typ === 'zmrzlina') {
    obal.appendChild(udelejCast('a-cone', { position: '0 -0.13 0', rotation: '180 0 0', 'radius-bottom': 0.135, 'radius-top': 0.01, height: 0.29, material: 'color: #e1b12c; roughness: 0.7' }));
    obal.appendChild(udelejCast('a-torus', { position: '0 0.01 0', rotation: '90 0 0', radius: 0.13, 'radius-tubular': 0.018, material: 'color: #cc9a1e; roughness: 0.7' }));
    obal.appendChild(udelejCast('a-sphere', { position: '0 0.08 0', radius: 0.135, material: 'color: #ff9ff3; roughness: 0.35' }));
    obal.appendChild(udelejCast('a-sphere', { position: '0 0.22 0', radius: 0.108, material: 'color: #feca57; roughness: 0.35' }));
    obal.appendChild(udelejCast('a-cylinder', { position: '0.08 0.27 0', rotation: '0 0 -28', radius: 0.018, height: 0.18, material: 'color: #d99b66; roughness: 0.6' }));
    obal.appendChild(udelejCast('a-sphere', { position: '0 0.33 0', radius: 0.036, material: 'color: #ff4757; roughness: 0.15' }));
  } else if (typ === 'dort') {
    obal.appendChild(udelejCast('a-cylinder', { position: '0 -0.09 0', 'radius-top': 0.21, 'radius-bottom': 0.16, height: 0.14, material: 'color: #8c5a3c; roughness: 0.7' }));
    obal.appendChild(udelejCast('a-cylinder', { position: '0 0.01 0', radius: 0.22, height: 0.075, material: 'color: #fff5e6; roughness: 0.35' }));
    obal.appendChild(udelejCast('a-cylinder', { position: '0 0.10 0', radius: 0.15, height: 0.10, material: 'color: #ff9ff3; roughness: 0.35' }));
    obal.appendChild(udelejCast('a-cylinder', { position: '0 0.21 0', radius: 0.016, height: 0.10, material: 'color: #70a1ff' }));
    obal.appendChild(udelejCast('a-sphere', { position: '0 0.28 0', radius: 0.032, material: 'shader: flat; color: #ffa502' }));
  } else if (typ === 'brokolice') {
    obal.appendChild(udelejCast('a-cylinder', { position: '0 -0.15 0', 'radius-top': 0.11, 'radius-bottom': 0.08, height: 0.26, material: 'color: #7bed9f; roughness: 0.8' }));
    obal.appendChild(udelejCast('a-sphere', { position: '0 0.06 0', radius: 0.20, material: 'color: #27ae60; roughness: 0.85' }));
    obal.appendChild(udelejCast('a-sphere', { position: '-0.15 0.02 0.04', radius: 0.135, material: 'color: #2ecc71; roughness: 0.85' }));
    obal.appendChild(udelejCast('a-sphere', { position: '0.15 0.02 0.04', radius: 0.135, material: 'color: #2ecc71; roughness: 0.85' }));
    obal.appendChild(udelejCast('a-sphere', { position: '0 0.17 0.03', radius: 0.125, material: 'color: #219150; roughness: 0.85' }));
    pridejZlobiveOci(obal, 0.06, 0.19);
  } else if (typ === 'mrkev') {
    obal.appendChild(udelejCast('a-cone', { position: '0 -0.05 0', rotation: '180 0 0', 'radius-bottom': 0.155, 'radius-top': 0.02, height: 0.44, material: 'color: #ff7f27; roughness: 0.6' }));
    obal.appendChild(udelejCast('a-cone', { position: '-0.05 0.24 0', rotation: '0 0 20', 'radius-bottom': 0.05, height: 0.19, material: 'color: #27ae60' }));
    obal.appendChild(udelejCast('a-cone', { position: '0.05 0.24 0', rotation: '0 0 -20', 'radius-bottom': 0.05, height: 0.19, material: 'color: #2ecc71' }));
    obal.appendChild(udelejCast('a-cone', { position: '0 0.26 0', 'radius-bottom': 0.045, height: 0.20, material: 'color: #20bf6b' }));
    pridejZlobiveOci(obal, 0.05, 0.135);
  } else if (typ === 'salat') {
    obal.appendChild(udelejCast('a-cylinder', { position: '0 0 0', rotation: '0 0 12', radius: 0.13, height: 0.44, material: 'color: #27ae60; roughness: 0.55' }));
    obal.appendChild(udelejCast('a-sphere', { position: '-0.045 0.21 0', radius: 0.13, material: 'color: #27ae60; roughness: 0.55' }));
    obal.appendChild(udelejCast('a-sphere', { position: '0.045 -0.21 0', radius: 0.13, material: 'color: #27ae60; roughness: 0.55' }));
    pridejZlobiveOci(obal, 0.07, 0.125);
  }

  // Varovný červený prstenec a vykřičník nad zeleninou
  if (jeZelenina) {
    obal.appendChild(udelejCast('a-torus', {
      position: '0 0 0',
      radius: 0.34,
      'radius-tubular': 0.024,
      material: 'shader: flat; color: #ff3f34'
    }));
    obal.appendChild(udelejCast('a-box', { position: '0 0.50 0', width: 0.045, height: 0.16, depth: 0.045, material: 'shader: flat; color: #ff3f34' }));
    obal.appendChild(udelejCast('a-sphere', { position: '0 0.37 0', radius: 0.028, material: 'shader: flat; color: #ff3f34' }));
  }

  // Neviditelná větší kolizní koule pro snadné chycení paprskem i prsty
  obal.appendChild(udelejCast('a-sphere', {
    radius: jeZelenina ? 0.30 : 0.44,
    material: 'transparent: true; opacity: 0; depthWrite: false'
  }));

  return obal;
}

// Běžící svět: pruhy mezi 3 jízdními pruhy, obrubníky, obchůdky, stromy, lampy a oblouky
AFRAME.registerComponent('bezejici-svet', {
  init: function () {
    this.prvky = [];
    this.rychlost = 4.4;
    this.bezi = false;
    this.zpomaleno = false;

    var i;
    // Bílé přerušované čáry oddělující 3 pruhy (x = -0.58 a +0.58)
    for (i = 0; i < 10; i++) {
      var zPruh = -34 + i * 4.0;
      var pruhL = udelejCast('a-plane', {
        position: '-0.58 0.02 ' + zPruh,
        rotation: '-90 0 0',
        width: 0.10,
        height: 1.5,
        material: 'shader: flat; color: #ffffff; opacity: 0.85'
      });
      var pruhP = udelejCast('a-plane', {
        position: '0.58 0.02 ' + zPruh,
        rotation: '-90 0 0',
        width: 0.10,
        height: 1.5,
        material: 'shader: flat; color: #ffffff; opacity: 0.85'
      });
      this.el.appendChild(pruhL);
      this.el.appendChild(pruhP);
      this.prvky.push(pruhL);
      this.prvky.push(pruhP);
    }

    // Červenobílé obrubníky podél krajů silnice
    for (i = 0; i < 16; i++) {
      var zObr = -35 + i * 2.5;
      var barvaObr = i % 2 === 0 ? '#eb4d4b' : '#ffffff';
      var obrL = udelejCast('a-box', { position: '-2.62 0.05 ' + zObr, width: 0.16, height: 0.10, depth: 2.45, color: barvaObr });
      var obrP = udelejCast('a-box', { position: '2.62 0.05 ' + zObr, width: 0.16, height: 0.10, depth: 2.45, color: barvaObr });
      this.el.appendChild(obrL);
      this.el.appendChild(obrP);
      this.prvky.push(obrL);
      this.prvky.push(obrP);
    }

    // Okolní kulisy podél chodníků (Burger Bistro, Donut Café, stromy a lampy)
    for (i = 0; i < 8; i++) {
      var z = -35 + i * 5.0;
      var strany = [-1, 1];
      for (var s = 0; s < strany.length; s++) {
        var smer = strany[s];
        var skupina = document.createElement('a-entity');
        skupina.setAttribute('position', (smer * 5.8) + ' 0 ' + z);
        var typBudovy = (i + s) % 3;

        if (typBudovy === 0) {
          // Burger Bistro
          skupina.appendChild(udelejCast('a-box', { position: '0 1.45 0', width: 2.3, height: 2.9, depth: 2.6, material: 'color: #f7f1e3; roughness: 0.8' }));
          skupina.appendChild(udelejCast('a-box', { position: '0 2.98 0', width: 2.5, height: 0.24, depth: 2.8, material: 'color: #eb4d4b; roughness: 0.6' }));
          skupina.appendChild(udelejCast('a-box', { position: (-smer * 1.18) + ' 1.85 0', rotation: '0 0 ' + (smer * 22), width: 0.72, height: 0.12, depth: 2.1, color: '#ff5252' }));
          skupina.appendChild(udelejCast('a-box', { position: (-smer * 1.16) + ' 1.15 0', width: 0.04, height: 1.0, depth: 1.5, material: 'shader: flat; color: #ffeaa7' }));
          // Střešní mini-burger
          skupina.appendChild(udelejCast('a-cylinder', { position: '0 3.35 0', radius: 0.45, height: 0.22, color: '#e6a15c' }));
          skupina.appendChild(udelejCast('a-cylinder', { position: '0 3.50 0', radius: 0.48, height: 0.14, color: '#5c301c' }));
          skupina.appendChild(udelejCast('a-sphere', { position: '0 3.60 0', radius: 0.45, 'theta-length': 90, scale: '1 0.6 1', color: '#e6a15c' }));
        } else if (typBudovy === 1) {
          // Donut Café
          skupina.appendChild(udelejCast('a-box', { position: '0 1.35 0', width: 2.2, height: 2.7, depth: 2.4, material: 'color: #ffcccc; roughness: 0.8' }));
          skupina.appendChild(udelejCast('a-box', { position: '0 2.8 0', width: 2.4, height: 0.22, depth: 2.6, material: 'color: #32ff7e; roughness: 0.5' }));
          skupina.appendChild(udelejCast('a-box', { position: (-smer * 1.13) + ' 1.1 0', width: 0.04, height: 0.95, depth: 1.4, material: 'shader: flat; color: #fff5cc' }));
          // Obří střešní donut
          skupina.appendChild(udelejCast('a-torus', { position: '0 3.45 0', rotation: '0 ' + (smer * 90) + ' 0', radius: 0.42, 'radius-tubular': 0.16, material: 'color: #ff6b81; roughness: 0.25' }));
        } else {
          // Park se stromy a pouliční lampou
          skupina.appendChild(udelejCast('a-cylinder', { position: '0 0.7 0', radius: 0.20, height: 1.4, color: '#8d6e63' }));
          skupina.appendChild(udelejCast('a-cone', { position: '0 1.75 0', 'radius-bottom': 0.95, 'radius-top': 0.05, height: 1.5, color: '#20bf6b' }));
          skupina.appendChild(udelejCast('a-cone', { position: '0 2.55 0', 'radius-bottom': 0.72, 'radius-top': 0.05, height: 1.2, color: '#26de81' }));
          skupina.appendChild(udelejCast('a-cylinder', { position: (-smer * 1.45) + ' 1.5 1.2', radius: 0.055, height: 3.0, material: 'color: #2f3640; metalness: 0.6; roughness: 0.4' }));
          skupina.appendChild(udelejCast('a-sphere', { position: (-smer * 1.45) + ' 3.05 1.2', radius: 0.15, material: 'shader: flat; color: #ffeaa7' }));
          skupina.appendChild(udelejCast('a-cone', { position: (-smer * 1.45) + ' 2.1 1.2', 'radius-bottom': 0.65, 'radius-top': 0.12, height: 1.7, material: 'shader: flat; color: #ffeaa7; transparent: true; opacity: 0.10; depthWrite: false' }));
        }

        this.el.appendChild(skupina);
        this.prvky.push(skupina);
      }
    }

    // 3 svítící silniční oblouky nad bulvárem
    for (i = 0; i < 3; i++) {
      var oblouk = document.createElement('a-entity');
      oblouk.setAttribute('position', '0 0 ' + (-34 + i * 13.3));
      oblouk.appendChild(udelejCast('a-box', { position: '-2.95 2.2 0', width: 0.24, height: 4.4, depth: 0.24, material: 'color: #222f3e; metalness: 0.5' }));
      oblouk.appendChild(udelejCast('a-box', { position: '2.95 2.2 0', width: 0.24, height: 4.4, depth: 0.24, material: 'color: #222f3e; metalness: 0.5' }));
      oblouk.appendChild(udelejCast('a-box', { position: '0 4.4 0', width: 6.2, height: 0.26, depth: 0.28, material: 'color: #222f3e; metalness: 0.5' }));
      oblouk.appendChild(udelejCast('a-box', { position: '0 4.25 0.15', width: 5.4, height: 0.08, depth: 0.04, material: 'shader: flat; color: #ff9f43' }));
      this.el.appendChild(oblouk);
      this.prvky.push(oblouk);
    }
  },
  tick: function (t, dt) {
    if (!this.bezi) { return; }
    var posun = (this.rychlost * (this.zpomaleno ? 0.6 : 1)) * (dt / 1000);
    for (var i = 0; i < this.prvky.length; i++) {
      var obj = this.prvky[i].object3D;
      obj.position.z += posun;
      if (obj.position.z > 5.0) {
        obj.position.z -= 40.0;
      }
    }
  }
});

// Plovoucí text (+45 kg!, -80 kg!, VYHNUL SES!)
AFRAME.registerComponent('plovouci-text', {
  schema: {
    text: { default: '+45 kg' },
    barva: { default: '#ffd32a' }
  },
  init: function () {
    this.cas = 0;
    var napis = udelejCast('a-text', {
      value: this.data.text,
      align: 'center',
      width: 3.6,
      color: this.data.barva
    });
    this.el.appendChild(napis);
  },
  tick: function (t, dt) {
    this.cas += dt;
    this.el.object3D.position.y += 0.9 * (dt / 1000);
    if (this.cas >= 850 && this.el.parentNode) {
      this.el.parentNode.removeChild(this.el);
    }
  }
});

// Krátký efekt drobků při snědení jídla
AFRAME.registerComponent('efekt-drobky', {
  schema: {
    barva: { default: '#f39c12' },
    pocet: { default: 6 }
  },
  init: function () {
    this.cas = 0;
    this.castice = [];
    var pocet = this.data.pocet;
    for (var i = 0; i < pocet; i++) {
      var uhel = (Math.PI * 2 * i) / pocet;
      var koule = udelejCast('a-sphere', {
        radius: 0.048,
        material: 'shader: flat; color: ' + this.data.barva
      });
      this.el.appendChild(koule);
      this.castice.push({
        el: koule,
        vx: Math.cos(uhel) * (1.1 + Math.random() * 0.8),
        vy: 0.6 + Math.random() * 0.9,
        vz: Math.sin(uhel) * 0.5
      });
    }
  },
  tick: function (t, dt) {
    this.cas += dt;
    var s = dt / 1000;
    for (var i = 0; i < this.castice.length; i++) {
      var c = this.castice[i];
      c.vy -= 2.4 * s;
      c.el.object3D.position.x += c.vx * s;
      c.el.object3D.position.y += c.vy * s;
      c.el.object3D.position.z += c.vz * s;
    }
    if (this.cas >= 600 && this.el.parentNode) {
      this.el.parentNode.removeChild(this.el);
    }
  }
});

// Letící jídlo nebo zelenina směrem ke Kryštofovi (včetně vrženého stínu na silnici)
AFRAME.registerComponent('jidlo-objekt', {
  schema: {
    typ: { default: 'burger' },
    body: { default: 45 },
    jeZelenina: { default: false },
    rychlost: { default: 4.5 },
    nazev: { default: 'BURGER' },
    barvaEfektu: { default: '#f39c12' },
    pruhIndex: { default: 1 }
  },
  init: function () {
    var self = this;
    this.zpracovano = false;
    this.prochazi = false;
    this.duvodVyhnuti = '';
    this.cas = Math.random() * 10;
    this.zakladY = this.el.object3D.position.y;

    var model = vytvorModelJidla(this.data.typ, this.data.jeZelenina);
    this.model = model;
    this.el.appendChild(model);

    // Falešný stín na silnici pro okamžitý odhad pruhu a vzdálenosti
    this.stin = udelejCast('a-circle', {
      rotation: '-90 0 0',
      radius: this.data.jeZelenina ? 0.36 : 0.32,
      material: 'shader: flat; color: #11131a; transparent: true; opacity: 0.30; depthWrite: false'
    });
    this.el.appendChild(this.stin);
    this.stin.object3D.position.y = 0.025 - this.zakladY;

    // Přístupné paprskem z ruky (click), prsty (dotyk) i myší na PC
    this.el.classList.add('clickable');
    this.el.setAttribute('dotyk', '');

    this.el.addEventListener('mouseenter', function () {
      if (!self.zpracovano) { self.model.object3D.scale.set(1.16, 1.16, 1.16); }
    });
    this.el.addEventListener('mouseleave', function () {
      if (!self.zpracovano) { self.model.object3D.scale.set(1, 1, 1); }
    });

    var priInterakci = function () {
      if (self.zpracovano) { return; }
      var manazer = document.getElementById('hra').components['hra-krystof'];
      if (!manazer || manazer.stav !== 'hra') { return; }

      if (self.data.jeZelenina) {
        manazer.ukazZpravu('NEKLIKEJ! UHNI DO STRANY NEBO SE SCHOVEJ!', '#ff4757', 1600);
        Zvuky.varovani();
        return;
      }

      if (manazer.schovany) {
        manazer.ukazZpravu('VYLEZ Z UKRYTU ABYS MOHL JIST!', '#ffa502', 1400);
        return;
      }

      self.zpracovano = true;
      manazer.snedenoJidlo(self.data.body, self.data.nazev, self.data.barvaEfektu, self.el.object3D.position);
      if (self.el.parentNode) { self.el.parentNode.removeChild(self.el); }
    };

    // Pojistka proti dvojímu spuštění na stejném objektu
    this.el.addEventListener('click', priInterakci);
    this.el.addEventListener('dotyk', priInterakci);
  },
  tick: function (t, dt) {
    if (this.zpracovano) { return; }
    var manazer = document.getElementById('hra').components['hra-krystof'];
    if (!manazer || manazer.stav !== 'hra') { return; }

    var s = dt / 1000;
    this.cas += s;
    var pos = this.el.object3D.position;
    pos.z += this.data.rychlost * s;

    var hracPos = manazer.hracPos;

    if (this.data.jeZelenina) {
      // Zelenina výhružně kmitá
      this.model.object3D.rotation.y += 2.8 * s;
      this.model.object3D.rotation.z = Math.sin(this.cas * 8) * 0.22;
      pos.y = this.zakladY + Math.sin(this.cas * 5) * 0.08;
      this.stin.object3D.position.y = 0.025 - pos.y;

      if (!this.prochazi && pos.z >= hracPos.z - 0.62) {
        var dx = Math.abs(pos.x - hracPos.x);
        if (manazer.schovany) {
          this.prochazi = true;
          this.duvodVyhnuti = 'schovany';
        } else if (dx > 0.56) {
          this.prochazi = true;
          this.duvodVyhnuti = 'strana';
        } else {
          this.zpracovano = true;
          manazer.zeleninaZasahla(this.data.nazev, pos);
          if (this.el.parentNode) { this.el.parentNode.removeChild(this.el); }
          return;
        }
      }

      if (this.prochazi && pos.z >= hracPos.z + 0.45) {
        this.zpracovano = true;
        manazer.zeleninaMinula(this.data.nazev, this.duvodVyhnuti, pos);
        if (this.el.parentNode) { this.el.parentNode.removeChild(this.el); }
      }
    } else {
      // Jídlo se lehce točí a pohupuje
      this.model.object3D.rotation.y += 1.4 * s;
      pos.y = this.zakladY + Math.sin(this.cas * 3.2) * 0.07;
      this.stin.object3D.position.y = 0.025 - pos.y;

      if (pos.z >= hracPos.z + 0.85) {
        this.zpracovano = true;
        if (this.el.parentNode) { this.el.parentNode.removeChild(this.el); }
      }
    }
  }
});

// Hlavní herní komponenta: stav hry, spawner, uhýbání do strany, schování, HUD a břicho
AFRAME.registerComponent('hra-krystof', {
  init: function () {
    var self = this;

    // Atmosférická mlha při západu slunce pro lepší hloubku prostoru
    this.el.sceneEl.setAttribute('fog', 'type: linear; color: #f6c9a8; near: 18; far: 48');

    // Odkazy na prvky scény
    this.kamera = document.getElementById('kamera');
    this.svet = document.getElementById('bezejici-svet');
    this.kontejner = document.getElementById('objekty-kontejner');
    this.ukryt = document.getElementById('ukryt');
    this.ukrytBarPivot = document.getElementById('ukryt-bar-pivot');
    this.bricho = document.getElementById('krystof-bricho');
    this.hracKruh = document.getElementById('hrac-pozice-kruh');
    this.zasahEfekt = document.getElementById('zasah-efekt');

    this.pruhyNebezpeci = [
      document.getElementById('pruh-nebezpeci-0'),
      document.getElementById('pruh-nebezpeci-1'),
      document.getElementById('pruh-nebezpeci-2')
    ];

    this.btnSchovat = document.getElementById('btn-schovat');
    this.txtSchovat = document.getElementById('txt-schovat');
    this.btnStartPult = document.getElementById('btn-start-pult');
    this.txtStartPult = document.getElementById('txt-start-pult');
    this.txtPultVaha = document.getElementById('txt-pult-vaha');

    this.hudVaha = document.getElementById('hud-vaha');
    this.hudBarPivot = document.getElementById('hud-bar-pivot');
    this.hudBar = document.getElementById('hud-bar');
    this.hudTitul = document.getElementById('hud-titul');
    this.hudKombo = document.getElementById('hud-kombo');
    this.hudZivoty = document.getElementById('hud-zivoty');
    this.hudZprava = document.getElementById('hud-zprava');
    this.zivotOrby = [
      document.getElementById('zivot-orb-0'),
      document.getElementById('zivot-orb-1'),
      document.getElementById('zivot-orb-2')
    ];

    this.panelStav = document.getElementById('panel-stav');
    this.panelNadpis = document.getElementById('panel-nadpis');
    this.panelPopis = document.getElementById('panel-popis');
    this.btnPanelAkce = document.getElementById('btn-panel-akce');
    this.txtPanelAkce = document.getElementById('txt-panel-akce');
    this.vyhraTrofej = document.getElementById('vyhra-trofej');

    // Stavové proměnné
    this.stav = 'menu'; // menu | hra | vyhra | prohra
    this.vaha = STARTOVNI_VAHA;
    this.zivoty = MAX_ZIVOTY;
    this.kombo = 0;
    this.schovany = false;
    this.schovanyTlacitkem = false;
    this.schovanyPrikrcenim = false;
    this.casSchovani = 0;
    this.ukrytY = -2.5;
    this.vychoziVyskaHlavy = null;
    this.hracPos = new THREE.Vector3(0, 1.2, 0);

    this.dalsiJidloZa = 1200;
    this.dalsiZeleninaZa = 5500;
    this.zpravaCasovac = 0;
    this.blikaniCas = 0;
    this.zasahCasovac = 0;

    // Tlačítko schování na pultíku (poslouchá pouze dotyk z tlacitko komponenty)
    this.btnSchovat.addEventListener('dotyk', function () {
      if (self.stav !== 'hra') { return; }
      self.prepniSchovaniTlacitkem();
    });

    // Tlačítko Start / Restart na pultíku (poslouchá pouze dotyk)
    this.btnStartPult.addEventListener('dotyk', function () {
      self.spustHru();
    });

    // Hlavní tlačítko na velkém panelu (paprskem i myší)
    this.btnPanelAkce.addEventListener('click', function () {
      self.spustHru();
    });
    this.btnPanelAkce.addEventListener('mouseenter', function () {
      self.btnPanelAkce.setAttribute('material', 'color', '#55efc4');
    });
    this.btnPanelAkce.addEventListener('mouseleave', function () {
      self.btnPanelAkce.setAttribute('material', 'color', '#2ecc71');
    });

    // Pohodlné klávesové zkratky pro testování na PC
    this.onKeyDown = function (e) {
      if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        if (self.stav === 'hra') {
          e.preventDefault();
          self.prepniSchovaniTlacitkem();
        }
      } else if (e.code === 'Enter') {
        if (self.stav !== 'hra') { self.spustHru(); }
      }
    };
    window.addEventListener('keydown', this.onKeyDown);

    this.aktualizujHUD();
    this.aktualizujBricho();
  },

  remove: function () {
    if (this.onKeyDown) {
      window.removeEventListener('keydown', this.onKeyDown);
    }
  },

  spustHru: function () {
    Zvuky.inicializuj();
    this.vycistiObjekty();

    this.stav = 'hra';
    this.vaha = STARTOVNI_VAHA;
    this.zivoty = MAX_ZIVOTY;
    this.kombo = 0;
    this.schovany = false;
    this.schovanyTlacitkem = false;
    this.schovanyPrikrcenim = false;
    this.casSchovani = 0;
    this.ukrytY = -2.5;
    this.ukryt.object3D.position.y = -2.5;
    this.ukryt.setAttribute('visible', false);
    this.zasahEfekt.setAttribute('visible', false);
    this.zasahCasovac = 0;

    // Zapamatujeme si výšku hlavy pro detekci přikrčení ve VR brýlích
    this.vychoziVyskaHlavy = this.kamera.object3D.position.y;

    this.dalsiJidloZa = 900;
    this.dalsiZeleninaZa = 5500;

    // Skryjeme panel a přesuneme ho mimo dosah paprsku
    this.panelStav.setAttribute('visible', false);
    this.panelStav.object3D.position.set(0, -10, -2.2);
    this.vyhraTrofej.setAttribute('visible', false);
    this.vyhraTrofej.innerHTML = '';

    this.txtStartPult.setAttribute('value', 'RESTART');
    this.txtSchovat.setAttribute('value', 'SCHOVAT SE');
    this.btnSchovat.setAttribute('material', 'color', '#e67e22');

    var svetKomp = this.svet.components['bezejici-svet'];
    if (svetKomp) {
      svetKomp.bezi = true;
      svetKomp.rychlost = 4.4;
      svetKomp.zpomaleno = false;
    }

    this.vynulujPruhyNebezpeci();
    this.aktualizujHUD();
    this.aktualizujBricho();
    this.ukazZpravu('BEZ! CHYTEJ JIDLO A UHYBEJ ZELENINE!', '#2ecc71', 2600);
  },

  vycistiObjekty: function () {
    while (this.kontejner.firstChild) {
      this.kontejner.removeChild(this.kontejner.firstChild);
    }
  },

  vynulujPruhyNebezpeci: function () {
    for (var i = 0; i < this.pruhyNebezpeci.length; i++) {
      this.pruhyNebezpeci[i].setAttribute('material', 'opacity', 0);
    }
  },

  prepniSchovaniTlacitkem: function () {
    this.schovanyTlacitkem = !this.schovanyTlacitkem;
    if (this.schovanyTlacitkem) {
      this.casSchovani = DOBA_SCHOVANI_MS;
      Zvuky.schovani(true);
    } else {
      this.casSchovani = 0;
      Zvuky.schovani(false);
    }
    this.obnovStavSchovani();
  },

  obnovStavSchovani: function () {
    var novyStav = this.schovanyTlacitkem || this.schovanyPrikrcenim;
    if (novyStav === this.schovany) { return; }
    this.schovany = novyStav;
    var svetKomp = this.svet.components['bezejici-svet'];
    if (svetKomp) { svetKomp.zpomaleno = this.schovany; }

    if (this.schovany) {
      this.txtSchovat.setAttribute('value', 'VYLEZT!');
      this.btnSchovat.setAttribute('material', 'color', '#2ecc71');
    } else {
      this.txtSchovat.setAttribute('value', 'SCHOVAT SE');
      this.btnSchovat.setAttribute('material', 'color', '#e67e22');
    }
  },

  snedenoJidlo: function (body, nazev, barvaEfektu, pozice) {
    this.kombo += 1;
    this.vaha = Math.min(CILOVA_VAHA, this.vaha + body);
    Zvuky.snedeno(body >= 80);
    this.pridejPlovouciText('+' + body + ' kg!', '#ffd32a', pozice);
    this.pridejDrobky(barvaEfektu, pozice, this.kombo >= 3 ? 10 : 6);
    this.ukazZpravu('MNAM! ' + nazev + ' (+' + body + ' kg)', '#2ecc71', 1200);
    this.aktualizujHUD();
    this.aktualizujBricho();

    if (this.vaha >= CILOVA_VAHA) {
      this.ukonciHru(true);
    }
  },

  zeleninaZasahla: function (nazev, pozice) {
    this.kombo = 0;
    this.vaha = Math.max(MIN_VAHA, this.vaha - PENALE_ZELENINA);
    this.zivoty -= 1;
    Zvuky.zasahZeleninou();

    this.zasahEfekt.object3D.position.set(this.hracPos.x, 1.35, this.hracPos.z - 0.9);
    this.zasahEfekt.setAttribute('visible', true);
    this.zasahCasovac = 320;

    this.pridejPlovouciText('-' + PENALE_ZELENINA + ' kg!', '#ff4757', { x: pozice.x, y: pozice.y, z: Math.min(pozice.z, -1.4) });
    this.ukazZpravu('AU! ZASAHLA TE ' + nazev + '! (-' + PENALE_ZELENINA + ' kg)', '#ff4757', 2200);
    this.aktualizujHUD();
    this.aktualizujBricho();

    if (this.zivoty <= 0) {
      this.ukonciHru(false);
    }
  },

  zeleninaMinula: function (nazev, duvod, pozice) {
    Zvuky.minula();
    if (duvod === 'strana') {
      this.pridejPlovouciText('VYHNUL SES!', '#00d2d3', { x: this.hracPos.x, y: 1.55, z: -1.6 });
      this.ukazZpravu('UHNAL JSI! ' + nazev + ' proletela vedle!', '#00d2d3', 1600);
    } else {
      this.ukazZpravu('SCHOVAN! ' + nazev + ' te nevidela!', '#55efc4', 1500);
    }
    void pozice;
  },

  pridejPlovouciText: function (text, barva, pozice) {
    var el = document.createElement('a-entity');
    el.setAttribute('position', pozice.x + ' ' + (pozice.y + 0.15) + ' ' + Math.min(pozice.z, -1.2));
    el.setAttribute('plovouci-text', { text: text, barva: barva });
    this.kontejner.appendChild(el);
  },

  pridejDrobky: function (barva, pozice, pocet) {
    var el = document.createElement('a-entity');
    el.setAttribute('position', pozice.x + ' ' + pozice.y + ' ' + pozice.z);
    el.setAttribute('efekt-drobky', { barva: barva, pocet: pocet || 6 });
    this.kontejner.appendChild(el);
  },

  ukazZpravu: function (text, barva, dobaMs) {
    this.hudZprava.setAttribute('value', text);
    this.hudZprava.setAttribute('color', barva || '#ffd32a');
    this.zpravaCasovac = dobaMs || 1500;
  },

  aktualizujHUD: function () {
    this.hudVaha.setAttribute('value', 'KRYSTOF: ' + this.vaha + ' / ' + CILOVA_VAHA + ' kg');
    this.txtPultVaha.setAttribute('value', this.vaha + ' kg');
    this.hudTitul.setAttribute('value', ziskejTitul(this.vaha));
    this.hudKombo.setAttribute('value', this.kombo >= 2 ? 'KOMBO x' + this.kombo + '!' : '');

    for (var i = 0; i < this.zivotOrby.length; i++) {
      this.zivotOrby[i].setAttribute('material', 'color', i < this.zivoty ? '#ff4757' : '#485460');
    }

    var pomer = (this.vaha - STARTOVNI_VAHA) / (CILOVA_VAHA - STARTOVNI_VAHA);
    pomer = Math.max(0.001, Math.min(1, pomer));
    this.hudBarPivot.object3D.scale.set(pomer, 1, 1);

    if (pomer > 0.75) {
      this.hudBar.setAttribute('material', 'color', '#2ecc71');
    } else if (pomer > 0.35) {
      this.hudBar.setAttribute('material', 'color', '#f39c12');
    } else {
      this.hudBar.setAttribute('material', 'color', '#ff6b6b');
    }
  },

  aktualizujBricho: function () {
    var t = Math.max(0, Math.min(1, (this.vaha - STARTOVNI_VAHA) / (CILOVA_VAHA - STARTOVNI_VAHA)));
    var sx = 0.20 + t * 0.42;
    var sy = 0.15 + t * 0.18;
    var sz = 0.14 + t * 0.36;
    this.bricho.object3D.scale.set(sx, sy, sz);
  },

  ukonciHru: function (vyhra) {
    this.vycistiObjekty();
    this.vynulujPruhyNebezpeci();
    this.schovany = false;
    this.schovanyTlacitkem = false;
    this.schovanyPrikrcenim = false;
    this.ukryt.object3D.position.y = -2.5;
    this.ukryt.setAttribute('visible', false);
    this.btnSchovat.setAttribute('material', 'color', '#e67e22');
    this.txtSchovat.setAttribute('value', 'SCHOVAT SE');

    var svetKomp = this.svet.components['bezejici-svet'];
    if (svetKomp) { svetKomp.bezi = false; }

    this.panelStav.object3D.position.set(0, 1.44, -2.2);
    this.panelStav.setAttribute('visible', true);
    this.ukazZpravu('', '#ffd32a', 0);

    if (vyhra) {
      this.stav = 'vyhra';
      Zvuky.vyhra();
      this.panelNadpis.setAttribute('value', 'VITEZSTVI! 860 KG!');
      this.panelNadpis.setAttribute('color', '#2ecc71');
      this.panelPopis.setAttribute('value', 'Krystof snedl vsechny burgery, pizzu i sladkosti!\nZiskal titul: KRAL BURGERU!\nChces si dat dalsi kolo?');
      this.txtPanelAkce.setAttribute('value', 'HRAT ZNOVU');
      this.zobrazTrofej();
    } else {
      this.stav = 'prohra';
      Zvuky.prohra();
      this.panelNadpis.setAttribute('value', 'KONEC HRY!');
      this.panelNadpis.setAttribute('color', '#ff4757');
      this.panelPopis.setAttribute('value', 'Zelenina dostala Krystofa!\nKonecna vaha: ' + this.vaha + ' / ' + CILOVA_VAHA + ' kg.\nPriste uhni do strany nebo se vcas schovej!');
      this.txtPanelAkce.setAttribute('value', 'ZKUSIT ZNOVU');
    }
  },

  zobrazTrofej: function () {
    this.vyhraTrofej.innerHTML = '';
    var trofej = vytvorModelJidla('mega-burger', false);
    trofej.setAttribute('position', '0 0.72 0');
    trofej.setAttribute('scale', '1.8 1.8 1.8');
    this.vyhraTrofej.appendChild(trofej);
    this.vyhraTrofej.setAttribute('visible', true);
    this.trofejModel = trofej;
  },

  najdiNejblizsiPruh: function (x) {
    var nej = 1;
    var minVzd = Math.abs(x - PRUHY[1]);
    for (var i = 0; i < PRUHY.length; i++) {
      var v = Math.abs(x - PRUHY[i]);
      if (v < minVzd) {
        minVzd = v;
        nej = i;
      }
    }
    return nej;
  },

  vytvorObjekt: function (jeZelenina) {
    var el = document.createElement('a-entity');
    var postup = Math.max(0, (this.vaha - STARTOVNI_VAHA) / (CILOVA_VAHA - STARTOVNI_VAHA));

    if (jeZelenina) {
      var zel = ZELENINA[Math.floor(Math.random() * ZELENINA.length)];
      // 70 % šance, že zelenina míří přímo do pruhu, kde právě stojí Kryštof
      var pruhIdx = Math.random() < 0.70 ? this.najdiNejblizsiPruh(this.hracPos.x) : Math.floor(Math.random() * PRUHY.length);
      var xZ = PRUHY[pruhIdx];
      var yZ = 1.05 + Math.random() * 0.45;
      el.setAttribute('position', xZ.toFixed(2) + ' ' + yZ.toFixed(2) + ' -22');
      el.setAttribute('jidlo-objekt', {
        typ: zel.typ,
        body: 0,
        jeZelenina: true,
        rychlost: 4.5 + postup * 0.85,
        nazev: zel.nazev,
        barvaEfektu: '#2ecc71',
        pruhIndex: pruhIdx
      });
      Zvuky.varovani();
    } else {
      var jidlo = vyberNahodneJidlo();
      var xJ = (Math.random() - 0.5) * 2.8;
      var yJ = 0.95 + Math.random() * 0.80;
      el.setAttribute('position', xJ.toFixed(2) + ' ' + yJ.toFixed(2) + ' -19');
      el.setAttribute('jidlo-objekt', {
        typ: jidlo.typ,
        body: jidlo.body,
        jeZelenina: false,
        rychlost: 3.9 + postup * 0.9,
        nazev: jidlo.nazev,
        barvaEfektu: jidlo.barvaEfektu,
        pruhIndex: 1
      });
    }

    this.kontejner.appendChild(el);
  },

  vyhodnotNebezpeci: function () {
    var nebezpecnePruhy = [false, false, false];
    var hroziZasah = false;
    var bliziSeJinde = false;

    var deti = this.kontejner.children;
    for (var i = 0; i < deti.length; i++) {
      var komp = deti[i].components['jidlo-objekt'];
      if (komp && komp.data.jeZelenina && !komp.prochazi && !komp.zpracovano && deti[i].object3D.position.z > -19) {
        var idx = komp.data.pruhIndex;
        if (idx >= 0 && idx < 3) { nebezpecnePruhy[idx] = true; }
        var dx = Math.abs(deti[i].object3D.position.x - this.hracPos.x);
        if (dx <= 0.62) {
          hroziZasah = true;
        } else {
          bliziSeJinde = true;
        }
      }
    }

    return { pruhy: nebezpecnePruhy, hroziZasah: hroziZasah, bliziSeJinde: bliziSeJinde };
  },

  tick: function (t, dt) {
    if (this.stav === 'vyhra' && this.trofejModel) {
      this.trofejModel.object3D.rotation.y += 1.6 * (dt / 1000);
    }

    // Na PC omezíme pohyb WASD na šířku silnice (ve VR se kamera nikdy nepřepisuje)
    if (!veBrylich(this.el.sceneEl)) {
      var camPos = this.kamera.object3D.position;
      camPos.x = Math.max(-2.0, Math.min(2.0, camPos.x));
      camPos.z = Math.max(-0.7, Math.min(0.7, camPos.z));
    }

    // Sledujeme reálnou světovou polohu Kryštofa
    this.kamera.object3D.getWorldPosition(this.hracPos);
    this.hracKruh.object3D.position.set(this.hracPos.x, 0.03, this.hracPos.z);
    this.bricho.object3D.position.set(this.hracPos.x, 0.26, this.hracPos.z - 0.22);

    // Skrytí červeného záblesku zásahu po uplynutí času
    if (this.zasahCasovac > 0) {
      this.zasahCasovac -= dt;
      if (this.zasahCasovac <= 0) {
        this.zasahEfekt.setAttribute('visible', false);
      }
    }

    if (this.stav !== 'hra') { return; }

    // Časovač automatického vylezení z úkrytu po stisku tlačítka
    if (this.schovanyTlacitkem) {
      this.casSchovani -= dt;
      var pomerCasu = Math.max(0.001, Math.min(1, this.casSchovani / DOBA_SCHOVANI_MS));
      this.ukrytBarPivot.object3D.scale.set(pomerCasu, 1, 1);
      if (this.casSchovani <= 0) {
        this.schovanyTlacitkem = false;
        this.casSchovani = 0;
        Zvuky.schovani(false);
        this.obnovStavSchovani();
      }
    } else if (this.schovanyPrikrcenim) {
      this.ukrytBarPivot.object3D.scale.set(1, 1, 1);
    }

    // Fyzické přikrčení ve VR brýlích
    if (veBrylich(this.el.sceneEl) && this.vychoziVyskaHlavy !== null) {
      var aktualniVyska = this.kamera.object3D.position.y;
      if (!this.schovanyPrikrcenim && aktualniVyska <= this.vychoziVyskaHlavy - 0.25) {
        this.schovanyPrikrcenim = true;
        Zvuky.schovani(true);
        this.obnovStavSchovani();
      } else if (this.schovanyPrikrcenim && aktualniVyska >= this.vychoziVyskaHlavy - 0.18) {
        this.schovanyPrikrcenim = false;
        Zvuky.schovani(false);
        this.obnovStavSchovani();
      }
    }

    // Kartonový úkryt sleduje hráčovu boční pozici (abys se mohl schovat v libovolném pruhu)
    var cilUkrytX = Math.max(-1.3, Math.min(1.3, this.hracPos.x));
    this.ukryt.object3D.position.x = cilUkrytX;
    this.ukryt.object3D.position.z = this.hracPos.z - 0.78;

    // Plynulá animace kartonového úkrytu
    var cilY = this.schovany ? 0 : -2.5;
    if (Math.abs(this.ukrytY - cilY) > 0.01) {
      this.ukrytY += (cilY - this.ukrytY) * Math.min(1, (dt / 1000) * 14);
      this.ukryt.object3D.position.y = this.ukrytY;
      this.ukryt.setAttribute('visible', this.ukrytY > -2.4);
    } else if (!this.schovany) {
      this.ukryt.setAttribute('visible', false);
    }

    // Generátor jídla a zeleniny
    this.dalsiJidloZa -= dt;
    if (this.dalsiJidloZa <= 0) {
      this.vytvorObjekt(false);
      this.dalsiJidloZa = 1400 + Math.random() * 550;
    }

    this.dalsiZeleninaZa -= dt;
    if (this.dalsiZeleninaZa <= 0) {
      this.vytvorObjekt(true);
      this.dalsiZeleninaZa = 6200 + Math.random() * 2400;
    }

    // Vyhodnocení pruhů nebezpečí a vizuální zpětná vazba pro uhnutí do strany
    this.blikaniCas += dt;
    var stavNebezpeci = this.vyhodnotNebezpeci();
    var pulz = 0.28 + 0.22 * Math.sin(this.blikaniCas * 0.012);
    for (var p = 0; p < 3; p++) {
      this.pruhyNebezpeci[p].setAttribute('material', 'opacity', stavNebezpeci.pruhy[p] ? pulz : 0);
    }

    if (stavNebezpeci.hroziZasah && !this.schovany) {
      var cervena = Math.floor(this.blikaniCas / 160) % 2 === 0;
      this.btnSchovat.setAttribute('material', 'color', cervena ? '#ff1744' : '#e67e22');
      this.hracKruh.setAttribute('material', 'color', '#ff3f34');
      this.hudZprava.setAttribute('value', 'POZOR! ZELENINA! UHNI DO STRANY NEBO SE SCHOVEJ!');
      this.hudZprava.setAttribute('color', '#ff4757');
      this.zpravaCasovac = 200;
    } else if (stavNebezpeci.bliziSeJinde && !this.schovany) {
      if (this.btnSchovat.getAttribute('material').color !== '#e67e22') {
        this.btnSchovat.setAttribute('material', 'color', '#e67e22');
      }
      this.hracKruh.setAttribute('material', 'color', '#2ecc71');
      if (this.zpravaCasovac <= 220) {
        this.hudZprava.setAttribute('value', 'BEZPECNO! Zelenina proleti vedle!');
        this.hudZprava.setAttribute('color', '#2ecc71');
        this.zpravaCasovac = 200;
      }
    } else {
      if (!this.schovany && this.btnSchovat.getAttribute('material').color !== '#e67e22') {
        this.btnSchovat.setAttribute('material', 'color', '#e67e22');
      }
      this.hracKruh.setAttribute('material', 'color', this.schovany ? '#2ecc71' : '#00d2d3');
      if (this.zpravaCasovac > 0) {
        this.zpravaCasovac -= dt;
        if (this.zpravaCasovac <= 0) {
          this.hudZprava.setAttribute('value', '');
        }
      }
    }
  }
});
