(() => {
  "use strict";

  const TAU = Math.PI * 2;
  const spreadLayers = 8;
  const nebulaClouds = [
    [-0.58, -0.43, 0.34, 0.30, 0.77],
    [0.40, -0.47, 0.41, 0.29, 0.62],
    [-0.06, -0.03, 0.35, 0.48, 0.61],
    [0.57, 0.33, 0.31, 0.40, 0.82],
    [-0.43, 0.53, 0.47, 0.27, 0.74],
  ];
  const pointColors = ["#70d4b4", "#bef0d8", "#398b77", "#ffd28f", "#fff2d5", "#9ae3c7"];
  const cloudColors = ["#92dfd7", "#d5ede9", "#829fc4", "#ffc186", "#fff0ce", "#91c9df", "#e5b2c0"];
  const ornamentColors = ["#5b9e86", "#b95f4c", "#c39066", "#d9af61", "#7ea2ad"];
  const musicShapes = [
    { name: "tree", glow: "green", colors: pointColors },
    { name: "heart", glow: "rose", colors: ["#f68ba5", "#ffe0e4", "#ad3460", "#ffc67d", "#fff4ee", "#f76c83"] },
    { name: "star", glow: "gold", colors: ["#ffc95c", "#fff1bd", "#b57339", "#ffa75e", "#ffffe5", "#ffdf91"] },
    { name: "wreath", glow: "green", colors: ["#48d49d", "#bdffcc", "#1d8b6b", "#ff896b", "#ecf9d3", "#e8b763"] },
    { name: "galaxy", glow: "blue", colors: ["#6ccddf", "#d5d5ff", "#5263b0", "#ffc48c", "#e5f4ff", "#9cadff"] },
  ];
  const handChains = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [17, 0]];
  const clamp = (value, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, value));
  const lerp = (a, b, position) => a + (b - a) * position;
  const approach = (from, to, dt, speed = 7) => lerp(from, to, 1 - Math.exp(-dt * speed));

  function getRandom(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function points(length, random) {
    return Array.from({ length }, (_, index) => {
      const height = (index + random()) / length;
      return {
        height,
        angle: TAU * random(),
        volume: Math.pow(random(), 0.3),
        phase: TAU * random(),
        sx: (random() + random() - 1) * 1.15,
        sy: (random() + random() - 1) * 0.85,
        size: 0.3 + random() * 1.15,
        alpha: 0.27 + random() * 0.68,
        band: Math.floor(random() * 32),
        color: index % 17 === 0 ? 3 : index % 11 === 0 ? 4 : index % 4 === 0 ? 1 : index % 5 === 0 ? 5 : index % 3 === 0 ? 2 : 0,
      };
    });
  }

  function musicShapePoint(point, shape, index) {
    // Most points hug the silhouette. A thinner inner layer leaves space for the ornaments.
    const turn = point.angle;
    const fill = Math.pow(point.height, 0.46);
    const depth = Math.sin(point.phase) * (0.12 + (1 - fill) * 0.24);
    if (shape === 1) {
      const x = Math.sin(turn) ** 3;
      const y = -(13 * Math.cos(turn) - 5 * Math.cos(turn * 2) - 2 * Math.cos(turn * 3) - Math.cos(turn * 4));
      return [x * fill * 1.3, (y - 2) * fill * 0.076, depth];
    }
    if (shape === 2) {
      const side = turn / TAU * 10;
      const edge = Math.floor(side);
      const vertex = edge * TAU / 10 - Math.PI * 0.5;
      const next = vertex + TAU / 10;
      const outer = edge % 2 === 0 ? 1.48 : 0.59;
      const inner = edge % 2 === 0 ? 0.59 : 1.48;
      return [lerp(Math.cos(vertex) * outer, Math.cos(next) * inner, side - edge) * fill,
        lerp(Math.sin(vertex) * outer, Math.sin(next) * inner, side - edge) * fill, depth];
    }
    if (shape === 3) {
      const branch = 1.12 + (point.height - 0.5) * 0.49 + Math.sin(turn * 13) * 0.038;
      return [Math.cos(turn) * branch, Math.sin(turn) * branch, depth];
    }
    const arm = index % 4;
    const radius = Math.pow(point.height, 0.63) * 1.66;
    const angle = arm * TAU / 4 + radius * 3.15 + (point.volume - 0.63) * 0.85;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius * 0.66, depth + Math.sin(angle) * radius * 0.48];
  }

  function nebulaDensity(noise, x, y) {
    const warpX = x + (valueNoise(noise, x * 3.4 + 9, y * 3.4) - 0.5) * 0.32;
    const warpY = y + (valueNoise(noise, x * 3.4, y * 3.4 - 9) - 0.5) * 0.32;
    let density = 0;
    for (const [cx, cy, rx, ry, weight] of nebulaClouds) {
      density += weight * Math.exp(-2 * (((warpX - cx) / rx) ** 2 + ((warpY - cy) / ry) ** 2));
    }
    const detail = valueNoise(noise, x * 8.5 + 2, y * 8.5);
    return clamp(density * (0.36 + detail * 1.1));
  }

  function placeNebulaPoint(point, random, noise) {
    const clustered = random() < 0.48;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      point.nebulaX = (random() * 2 - 1) * 0.97;
      point.nebulaY = (random() * 2 - 1) * 0.97;
      point.nebulaDensity = nebulaDensity(noise, point.nebulaX, point.nebulaY);
      if (!clustered || random() < point.nebulaDensity) break;
    }
    point.nebulaZ = random() * 1.66 - 0.83;
    const lift = point.phase + point.nebulaY * 2.7;
    const slide = point.phase + point.nebulaX * 3.1;
    point.liftSin = Math.sin(lift);
    point.liftCos = Math.cos(lift);
    point.slideSin = Math.sin(slide);
    point.slideCos = Math.cos(slide);
    point.driftReach = Math.hypot(point.nebulaX, point.nebulaY) / Math.SQRT2;
    const fromCore = Math.abs(point.height - 0.49) * 1.4;
    const outwardLayer = Math.floor(clamp(fromCore + point.driftReach * 0.23, 0, 0.999) * spreadLayers);
    const returnLayer = Math.floor(point.driftReach * spreadLayers);
    point.spreadLayer = outwardLayer * spreadLayers + returnLayer;
  }

  function musicDriftPoint(point, flow, target) {
    const x = point.nebulaX;
    const y = point.nebulaY;
    const lift = flow.liftSin * point.liftCos + flow.liftCos * point.liftSin;
    const slide = flow.slideCos * point.slideCos - flow.slideSin * point.slideSin;
    target.x = (x + lift * 0.057 * (1 - Math.abs(x))) * flow.width;
    target.y = (y + slide * 0.052 * (1 - Math.abs(y))) * flow.height;
    target.z = point.nebulaZ + lift * 0.10;
  }

  function nebulaMist(width, height, noise) {
    const image = document.createElement("canvas");
    const scale = Math.min(1, 268 / Math.max(width, height));
    const w = image.width = Math.max(1, Math.round(width * scale));
    const h = image.height = Math.max(1, Math.round(height * scale));
    const ctx = image.getContext("2d");
    const mist = ctx.createImageData(w, h);
    for (let row = 0; row < h; row += 1) {
      const y = (row + 0.5) / h * 2 - 1;
      for (let col = 0; col < w; col += 1) {
        const x = (col + 0.5) / w * 2 - 1;
        const bend = valueNoise(noise, x * 3.1 - 5, y * 3.1 + 5);
        const fold = valueNoise(noise, x * 6.6 + bend * 2.4, y * 6.6 - bend * 2.8);
        const grain = valueNoise(noise, x * 21 - 8 + fold * 2, y * 21 + 8 - fold * 2);
        const density = nebulaDensity(noise, x, y);
        // Interrupted silver edges border darker pockets of gas. Both belong to
        // the density field used to distribute stars, so light has a local source.
        const filament = clamp(1 - Math.abs(fold * 0.65 + grain * 0.35 - 0.52) * 5.3);
        const pocket = clamp((fold - 0.22) * 2.25);
        const warm = clamp((x * 0.44 - y * 0.16 + bend + 0.13) * 1.9 - 0.59);
        const edge = 1 - Math.max(Math.abs(x), Math.abs(y)) ** 6 * 0.87;
        const light = Math.sqrt(density) * (0.28 + pocket * 0.46 + filament * filament * 0.73);
        const index = (row * w + col) * 4;
        mist.data[index] = lerp(36, 177, warm) + filament * 22;
        mist.data[index + 1] = lerp(130, 94, warm) + filament * 17;
        mist.data[index + 2] = lerp(158, 123, warm) + grain * 15;
        mist.data[index + 3] = Math.min(210, light * 168) * edge;
      }
    }
    ctx.putImageData(mist, 0, 0);
    return image;
  }

  function sparkSprite(rgb) {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 72;
    const ctx = sprite.getContext("2d");
    const light = ctx.createRadialGradient(36, 36, 0, 36, 36, 36);
    light.addColorStop(0, "rgba(255,255,247,1)");
    light.addColorStop(0.085, `rgba(${rgb},0.98)`);
    light.addColorStop(0.25, `rgba(${rgb},0.32)`);
    light.addColorStop(0.54, `rgba(${rgb},0.1)`);
    light.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, 72, 72);
    return sprite;
  }

  function musicBackdrop(width, height) {
    const image = document.createElement("canvas");
    const scale = Math.min(1, 1200 / width, 820 / height);
    const w = image.width = Math.max(1, Math.round(width * scale));
    const h = image.height = Math.max(1, Math.round(height * scale));
    const ctx = image.getContext("2d", { alpha: false });
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#07101d");
    sky.addColorStop(0.59, "#091a26");
    sky.addColorStop(1, "#040b14");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const span = Math.max(w, h);
    halo(ctx, w * 0.46, h * 0.37, span * 0.43, "rgba(42,105,128,.25)");
    halo(ctx, w * 0.56, h * 0.63, span * 0.32, "rgba(25,99,89,.22)");
    halo(ctx, w * 0.79, h * 0.22, span * 0.37, "rgba(35,52,85,.18)");

    const random = getRandom(65071);
    const grain = Math.round(600 + (w * h) / 940);
    const colors = ["#9ab5c9", "#d8e7e1", "#50818e", "#dab78e"];
    for (let index = 0; index < grain; index += 1) {
      const x = random() * w;
      const y = random() * h;
      const distance = random();
      const size = 0.36 + Math.pow(distance, 3) * 1.13;
      ctx.fillStyle = colors[index % colors.length];
      ctx.globalAlpha = (0.06 + Math.pow(distance, 2) * 0.34) * (1 - (y / h) ** 3 * 0.55);
      ctx.fillRect(x, y, size, size);
    }
    ctx.globalAlpha = 1;

    const shade = ctx.createRadialGradient(w * 0.5, h * 0.48, h * 0.16, w * 0.5, h * 0.48, span * 0.65);
    shade.addColorStop(0, "rgba(2,7,14,0)");
    shade.addColorStop(1, "rgba(2,7,14,.62)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
    return image;
  }

  function pineNeedles() {
    const image = document.createElement("canvas");
    image.width = 320;
    image.height = 344;
    const ctx = image.getContext("2d");
    const random = getRandom(73152);
    const shades = ["#427d70", "#77c1a1", "#b3dabe"];
    // Tiny separate strokes leave air between boughs, even at phone sizes.
    for (let tier = 0; tier < 8; tier++) {
      const level = (tier + 1) / 8;
      for (let branch = 0; branch < 26; branch++) {
        const angle = (branch + random()) * TAU / 26;
        const depth = Math.cos(angle);
        const reach = Math.sin(angle) * 140 * level * (0.75 + random() * 0.23);
        const rise = (14 + level * 9) * (0.7 + random() * 0.6);
        ctx.strokeStyle = shades[depth < -0.25 ? 0 : depth < 0.6 ? 1 : 2];
        ctx.globalAlpha = 0.26 + (depth + 1) * 0.15;
        ctx.lineWidth = 0.6 + (depth + 1) * 0.20;
        ctx.beginPath();
        for (let needle = 0; needle < 13; needle++) {
          const along = (needle + random()) / 13;
          const x = 160 + reach * along + (random() - 0.5) * 4;
          const y = 12 + level * 299 - rise + along * rise + depth * 13 * level * along + random() * 4;
          ctx.moveTo(x, y);
          ctx.lineTo(x + (x - 160) * 0.026 + random() * 2 - 1, y - (1.2 + random() * 4) * (0.35 + along));
        }
        ctx.stroke();
      }
    }
    return image;
  }

  function orbSprite(color) {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 48;
    const ctx = sprite.getContext("2d");
    const shine = ctx.createRadialGradient(18, 15, 0, 25, 26, 20);
    shine.addColorStop(0, "#fffff4");
    shine.addColorStop(0.25, color);
    shine.addColorStop(0.79, color);
    shine.addColorStop(1, "#1b4b3c");
    ctx.fillStyle = shine;
    ctx.beginPath();
    ctx.arc(24, 24, 18, 0, TAU);
    ctx.fill();
    return sprite;
  }

  function bellSprite() {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 60;
    const ctx = sprite.getContext("2d");
    const gold = ctx.createLinearGradient(13, 20, 47, 39);
    gold.addColorStop(0, "#a96131");
    gold.addColorStop(0.32, "#ffe4a7");
    gold.addColorStop(0.56, "#ffcc79");
    gold.addColorStop(1, "#b1713e");
    ctx.strokeStyle = "#e5ae62";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(30, 11, 4, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.moveTo(12, 42);
    ctx.quadraticCurveTo(19, 37, 20, 25);
    ctx.quadraticCurveTo(21, 13, 30, 13);
    ctx.quadraticCurveTo(39, 13, 40, 25);
    ctx.quadraticCurveTo(41, 37, 48, 42);
    ctx.quadraticCurveTo(30, 48, 12, 42);
    ctx.fill();
    ctx.fillStyle = "#ffe7ad";
    ctx.beginPath();
    ctx.arc(30, 47, 3.7, 0, TAU);
    ctx.fill();
    return sprite;
  }

  const christmasPost = [
    { title: "平安夜的窗灯", line: "最后一扇亮着的窗，给晚归的人。", sky: "#c38a70", stamp: "✧" },
    { title: "雪地上的脚印", line: "两串脚印，在松树下碰了头。", sky: "#92b9c4", stamp: "❄" },
    { title: "山谷里的铃声", line: "铃响第三下，山谷也答了一声。", sky: "#d1ad78", stamp: "♫" },
    { title: "写给初雪的信", line: "邮票贴歪了，祝福准时到了。", sky: "#ba98ab", stamp: "✉" },
    { title: "冰湖上的月亮", line: "今夜有两个月亮，一个藏在冰里。", sky: "#829ec0", stamp: "☾" },
    { title: "松枝上的星", line: "最矮的树，也分到了一颗星。", sky: "#92b89a", stamp: "✦" },
    { title: "末班圣诞列车", line: "车窗一格一格，把灯火带回家。", sky: "#bc9290", stamp: "♩" },
    { title: "路灯下的雪", line: "只有走到灯下，才看见雪有多密。", sky: "#aa92af", stamp: "❅" },
    { title: "屋顶的小烟囱", line: "炉火正旺，给你留了一杯热可可。", sky: "#b7a87d", stamp: "✴" },
  ];

  function memoryCard(seed, index) {
    const card = document.createElement("canvas");
    card.width = 270;
    card.height = 216;
    const ctx = card.getContext("2d");
    ctx.scale(3, 3);
    const random = getRandom(seed);
    const gradient = ctx.createLinearGradient(0, 0, 70, 63);
    gradient.addColorStop(0, "#182c34");
    gradient.addColorStop(1, christmasPost[index].sky);
    ctx.fillStyle = "#e6f6e8";
    ctx.fillRect(0, 0, 90, 72);
    ctx.fillStyle = gradient;
    ctx.fillRect(7, 7, 76, 51);
    const sunX = 22 + random() * 48;
    const sunY = 17 + random() * 13;
    halo(ctx, sunX, sunY, 14, "rgba(242,235,196,.68)");
    ctx.fillStyle = "rgba(249,246,210,.74)";
    ctx.beginPath();
    ctx.arc(sunX, sunY, 4.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(250,250,232,.75)";
    for (let spark = 0; spark < 28; spark += 1) ctx.fillRect(8 + random() * 74, 8 + random() * 34, 0.18 + random() * 0.38, 0.18 + random() * 0.38);
    for (let layer = 0; layer < 2; layer += 1) {
      ctx.fillStyle = layer ? "#345e56" : "#658783";
      ctx.beginPath();
      ctx.moveTo(7, 53);
      for (let ridge = 0; ridge < 9; ridge += 1) {
        ctx.lineTo(7 + ridge * 9.5, 51 - random() * 14 + layer * 8);
      }
      ctx.lineTo(83, 58);
      ctx.lineTo(7, 58);
      ctx.fill();
    }
    for (let tree = 0; tree < 18; tree += 1) {
      const x = 9 + tree * 4.15 + random() * 2;
      const base = 55.5 + random() * 1.8;
      const height = 1.5 + random() * 3.6;
      ctx.fillStyle = tree % 3 === 0 ? "#243e3e" : "#3a615a";
      ctx.beginPath();
      ctx.moveTo(x, base - height);
      ctx.lineTo(x + height * 0.27, base);
      ctx.lineTo(x - height * 0.27, base);
      ctx.closePath();
      ctx.fill();
    }
    // Add one small story detail to the landscape on each print.
    const gold = "#ffe3a0";
    ctx.fillStyle = "#293f45";
    if (index === 0 || index === 8) {
      const x = index === 0 ? 51 : 28;
      ctx.fillRect(x - 8, 44, 16, 11);
      ctx.fillRect(x + 3, 37, 3, 9);
      ctx.beginPath(); ctx.moveTo(x - 11, 45); ctx.lineTo(x, 36); ctx.lineTo(x + 11, 45); ctx.fill();
      ctx.fillStyle = gold;
      ctx.fillRect(x - 5, 47, 3, 4); ctx.fillRect(x + 2, 47, 3, 4);
      if (index === 8) {
        ctx.strokeStyle = "#d4cbc2";
        ctx.beginPath(); ctx.moveTo(x + 4, 35); ctx.bezierCurveTo(x + 12, 31, x - 1, 29, x + 9, 25); ctx.stroke();
      }
    } else if (index === 1 || index === 4) {
      ctx.fillStyle = index === 4 ? "#91aab5" : "#cad8d5";
      ctx.beginPath(); ctx.ellipse(47, 51, 23, 4, -0.05, 0, TAU); ctx.fill();
      for (let j = 0; j < 7; j++) {
        ctx.fillStyle = index === 4 ? "#e3dcb6" : "#71868a";
        ctx.fillRect(index === 4 ? 48 - j * 0.6 : 34 + j * 3.1, 48 + j * 0.85 + (j % 2) * 1.2, index === 4 ? 4 + j * 0.5 : 1.5, 0.7);
      }
    } else if (index === 2) {
      ctx.drawImage(bellSprite(), 49, 31, 20, 20);
    } else if (index === 3) {
      ctx.fillRect(54, 43, 2, 12);
      ctx.fillStyle = "#aa5853"; ctx.fillRect(49, 38, 12, 9);
      ctx.fillStyle = gold; ctx.fillRect(51, 40, 7, 1);
    } else if (index === 5) {
      ctx.beginPath(); ctx.moveTo(54, 32); ctx.lineTo(44, 54); ctx.lineTo(64, 54); ctx.fill();
      ctx.fillStyle = gold; diamond(ctx, 54, 32, 2.6, 4);
    } else if (index === 6) {
      ctx.fillRect(26, 45, 35, 8); ctx.fillRect(24, 52, 40, 1);
      ctx.fillStyle = gold;
      for (let j = 0; j < 7; j++) ctx.fillRect(29 + j * 4.3, 47, 2.6, 2.2);
    } else {
      ctx.fillRect(55, 32, 1.4, 22);
      halo(ctx, 56, 33, 8, "rgba(255,210,121,.77)");
      ctx.fillStyle = gold; ctx.fillRect(54, 31, 4, 4);
    }
    return card;
  }

  function lightMemoryCards(cards) {
    const padding = 45;
    const shadow = document.createElement("canvas");
    shadow.width = cards[0].width + padding * 2;
    shadow.height = cards[0].height + padding * 2;
    const ctx = shadow.getContext("2d");
    ctx.shadowColor = "rgba(231,225,180,.36)";
    ctx.shadowBlur = 35;
    ctx.fillStyle = "#e6f6e8";
    ctx.fillRect(padding, padding, cards[0].width, cards[0].height);
    return cards.map((card) => {
      const lit = document.createElement("canvas");
      lit.width = shadow.width;
      lit.height = shadow.height;
      const surface = lit.getContext("2d");
      surface.drawImage(shadow, 0, 0);
      surface.drawImage(card, padding, padding);
      return lit;
    });
  }

  function frostMask() {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 128;
    const ctx = sprite.getContext("2d");
    const gradient = ctx.createRadialGradient(65, 63, 0, 64, 64, 64);
    gradient.addColorStop(0, "rgba(0,0,0,1)");
    gradient.addColorStop(0.72, "rgba(0,0,0,1)");
    gradient.addColorStop(0.86, "rgba(0,0,0,.67)");
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
    return sprite;
  }

  function frostGrain() {
    const sprite = document.createElement("canvas");
    sprite.width = 420;
    sprite.height = 280;
    const ctx = sprite.getContext("2d");
    const random = getRandom(71743);
    for (let index = 0; index < 1750; index += 1) {
      const x = random() * sprite.width;
      const y = random() * sprite.height;
      const rim = Math.max(Math.abs(2 * x / sprite.width - 1), Math.abs(2 * y / sprite.height - 1));
      const size = 0.18 + Math.pow(random(), 2.4) * (0.85 + rim * 1.45);
      ctx.fillStyle = index % 4 === 0 ? "#677f86" : "#f5fcfb";
      ctx.globalAlpha = (0.08 + random() * 0.56) * (0.25 + rim * 0.75);
      ctx.beginPath();
      ctx.ellipse(x, y, size, size * (0.54 + random() * 0.44), random() * TAU, 0, TAU);
      ctx.fill();
    }
    return sprite;
  }

  function valueNoise(noise, x, y) {
    const left = Math.floor(x);
    const top = Math.floor(y);
    const fx = x - left;
    const fy = y - top;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const index = (top + 64) * 128 + left + 64;
    return lerp(lerp(noise[index], noise[index + 1], sx),
      lerp(noise[index + 128], noise[index + 129], sx), sy);
  }

  function packedSnowSprite() {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 208;
    const ctx = sprite.getContext("2d");
    const random = getRandom(94853);
    const noise = Float32Array.from({ length: 128 * 128 }, random);
    const contour = Float32Array.from({ length: 720 }, (_, index) => {
      const angle = index * TAU / 720 - Math.PI;
      return 1 + Math.sin(angle * 5 + 0.4) * 0.03 + Math.cos(angle * 13) * 0.023 + Math.sin(angle * 29 + 0.6) * 0.011;
    });
    const size = sprite.width;
    const snow = ctx.createImageData(size, size);
    for (let y = 0; y < size; y += 1) {
      const ny = (y - size * 0.5) / 92;
      for (let x = 0; x < size; x += 1) {
        const nx = (x - size * 0.5) / 92;
        const distance = nx * nx + ny * ny;
        if (distance > 1.2321) continue;
        const radius = Math.sqrt(distance);
        const angleIndex = Math.floor((Math.atan2(ny, nx) + Math.PI) * 720 / TAU) % 720;
        const clumps = valueNoise(noise, nx * 8.5 + 3.6, ny * 8.5 + 8.1);
        const rim = contour[angleIndex] + (clumps - 0.5) * 0.079;
        const coverage = clamp((rim - radius) * 51 + 0.42);
        if (coverage <= 0) continue;

        const z = Math.sqrt(Math.max(0, 1 - (radius / rim) ** 2));
        const crystals = valueNoise(noise, nx * 40 + z * 8.4, ny * 40 + z * 6.2);
        const chisel = valueNoise(noise, nx * 19 + z * 7.3, ny * 19 + z * 4.7);
        const sparkle = random();
        const light = clamp(-0.51 * nx - 0.55 * ny + 0.71 * z);
        const bounce = clamp((radius - 0.66) * 2.5) * clamp(ny * 0.82 + nx * 0.14) * 0.16;
        const shadiness = clamp(0.18 + light * 0.73 + bounce + (clumps - 0.5) * 0.27);
        const grain = (chisel - 0.5) * 32 + (crystals - 0.5) * 30 + (sparkle - 0.5) * 19;
        const glint = crystals > 0.68 && sparkle > 0.85 ? (0.40 + light * 0.60) * 35 : 0;
        const offset = (y * size + x) * 4;
        snow.data[offset] = lerp(100, 254, shadiness) + grain + glint;
        snow.data[offset + 1] = lerp(132, 252, shadiness) + grain + glint;
        snow.data[offset + 2] = lerp(158, 248, shadiness) + grain * 0.84 + glint;
        snow.data[offset + 3] = coverage * 255;
      }
    }
    ctx.putImageData(snow, 0, 0);
    return sprite;
  }

  function snowPowderSprite() {
    const sprite = document.createElement("canvas");
    const size = sprite.width = sprite.height = 100;
    const ctx = sprite.getContext("2d");
    const random = getRandom(35391);
    for (let index = 0; index < 18; index += 1) {
      const angle = random() * TAU;
      const displacement = random() * 23;
      const x = size / 2 + Math.cos(angle) * displacement;
      const y = size / 2 + Math.sin(angle) * displacement;
      const radius = 13 + random() * 15;
      const fog = ctx.createRadialGradient(x, y, 0, x, y, radius);
      fog.addColorStop(0, "rgba(245,250,252,.32)");
      fog.addColorStop(0.47, "rgba(220,239,247,.13)");
      fog.addColorStop(1, "rgba(197,225,238,0)");
      ctx.fillStyle = fog;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    return sprite;
  }

  function snowflakeSprite() {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 52;
    const ctx = sprite.getContext("2d");
    ctx.translate(26, 26);
    ctx.strokeStyle = "rgba(242,250,255,.88)";
    ctx.lineWidth = 1.65;
    ctx.lineCap = "round";
    for (let arm = 0; arm < 6; arm += 1) {
      ctx.rotate(TAU / 6);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -23);
      for (let fork = 1; fork <= 2; fork += 1) {
        const y = -fork * 7;
        ctx.moveTo(-4.8, y - 4);
        ctx.lineTo(0, y);
        ctx.lineTo(4.8, y - 4);
      }
      ctx.stroke();
    }
    return sprite;
  }

  function canDraw(media) {
    return media && media.readyState >= 2 && media.videoWidth > 0 && media.videoHeight > 0;
  }

  function decodedSprite(image) {
    return image?.complete && image.naturalWidth > 0 ? image : null;
  }

  function cover(ctx, media, width, height, mirror = false) {
    const ratio = Math.max(width / media.videoWidth, height / media.videoHeight);
    const sourceW = width / ratio;
    const sourceH = height / ratio;
    ctx.save();
    if (mirror) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(media, (media.videoWidth - sourceW) / 2, (media.videoHeight - sourceH) / 2, sourceW, sourceH, 0, 0, width, height);
    ctx.restore();
  }

  function projectToVideo(point, media, width, height, mirror = true) {
    const x = mirror ? point.x : 1 - point.x;
    if (!canDraw(media)) return { x: x * width, y: point.y * height };
    const scale = Math.max(width / media.videoWidth, height / media.videoHeight);
    const videoWidth = media.videoWidth * scale;
    const videoHeight = media.videoHeight * scale;
    return {
      x: (x - 0.5) * videoWidth + width / 2,
      y: (point.y - 0.5) * videoHeight + height / 2,
    };
  }

  function halo(ctx, x, y, radius, color, falloff = "rgba(0,0,0,0)") {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, falloff);
    ctx.fillStyle = gradient;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function diamond(ctx, x, y, rx, ry) {
    ctx.beginPath();
    ctx.moveTo(x, y - ry);
    ctx.lineTo(x + rx, y);
    ctx.lineTo(x, y + ry);
    ctx.lineTo(x - rx, y);
    ctx.closePath();
    ctx.fill();
  }

  class SoundStage {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d", { alpha: false });
      this.frost = document.createElement("canvas");
      this.frostCtx = this.frost.getContext("2d");
      this.sprites = {
        green: sparkSprite("111,255,179"),
        gold: sparkSprite("255,173,83"),
        blue: sparkSprite("124,212,255"),
        snow: sparkSprite("219,239,247"),
        wipe: frostMask(),
        snowflake: snowflakeSprite(),
      };
      const random = getRandom(20384);
      this.tree = points(3200, random);
      this.field = points(500, random);
      this.snow = points(290, random);
      this.ornaments = points(47, random);
      const nebulaRandom = getRandom(82139);
      this.nebulaNoise = Float32Array.from({ length: 128 * 128 }, nebulaRandom);
      for (const group of [this.tree, this.ornaments, this.field]) {
        for (const point of group) placeNebulaPoint(point, nebulaRandom, this.nebulaNoise);
      }
      this.tree.forEach((p, index) => {
        const level = p.height;
        const tier = (level * 7.2 + 0.13 * Math.sin(p.angle * 3 + level * 9) + 1) % 1;
        p.branchRadius = Math.pow(level, 1.09) * (0.75 + 0.33 * tier) * p.volume;
        p.branchDrop = tier * tier * level * 0.019;
        p.branchLight = index % 3 === 0 && p.volume > 0.80 && Math.cos(p.angle - level * 18 + p.sx * 0.4) > 0.945;
        p.angleSin = Math.sin(p.angle);
        p.angleCos = Math.cos(p.angle);
        p.breezeSin = Math.sin(level * 8);
        p.breezeCos = Math.cos(level * 8);
        p.cloudColor = p.nebulaZ < -0.32 ? 2 : p.color === 3 || p.color === 4 ? p.color
          : p.nebulaX > 0.22 && index % 7 < 3 ? 6 : index % 3 === 0 ? 5 : p.color % 2;
      });
      this.orbs = ornamentColors.map(orbSprite);
      this.bell = bellSprite();
      this.treeBellImage = document.getElementById("tree-bell-art");
      this.snowBellImage = document.getElementById("snow-bell-art");
      this.snowballImage = document.getElementById("packed-snow-art");
      this.treeShape = 0;
      this.treeShapeWeights = [1, 0, 0, 0, 0];
      this.treeHandOverlay = document.getElementById("tree-hand-overlay");
      this.treeHandCtx = this.treeHandOverlay?.getContext("2d");
      this.treeHandPose = document.getElementById("tree-hand-pose");
      this.previewHands = null;
      this.memories = christmasPost;
      this.cards = christmasPost.map((_, index) => memoryCard(109 + index * 67, index));
      this.litCards = lightMemoryCards(this.cards);
      this.memoryCount = this.cards.length;
      this.projectedCards = [];
      this.focusMemory = null;
      this.focusProgress = 0;
      this.focusArt = document.getElementById("postcard-art");
      this.focusLayer = this.focusArt?.replaceChildren ? document.getElementById("postcard-overlay") : null;
      this.focusFace = document.getElementById("postcard-face");
      this.focusTitle = document.getElementById("postcard-title");
      this.focusStamp = document.getElementById("postcard-stamp");
      this.focusLine = document.getElementById("postcard-line");
      this.focusNeedsPaint = true;
      this.wipes = [];
      this.projectile = null;
      this.motionTime = 0;
      this.beat = 0;
      this.yaw = 0;
      this.scatter = 0;
      this.spreadOpen = false;
      this.spreadAge = Infinity;
      this.spreadStartAmount = 0;
      this.spreadStart = new Float32Array(spreadLayers ** 2);
      this.spreadTravel = new Float32Array(spreadLayers ** 2);
      this.spreadTrailsReady = false;
      this.musicHit = 0;
      this.musicPulseTime = -Infinity;
      this.musicPulseStrength = 0;
      this.snowRevision = 0;
      this.snowMirror = true;
      this.snowOffset = 0;
      this.lastLaunchId = null;
      this.lastWipe = null;
      this.width = 0;
      this.height = 0;
      this.ratio = 1;
      this.frostRatio = 1;
      this.mode = null;
      this.musicBackdrop = null;
      this.nebulaMist = null;
    }

    setTreeShape(name) {
      const shape = musicShapes.findIndex((item) => item.name === name);
      if (shape < 0) return false;
      if (shape > 0 && !this.tree[0].shapes?.[shape]) {
        for (const group of [this.tree, this.ornaments]) {
          group.forEach((point, index) => {
            point.shapes ??= [];
            point.shapes[shape] = musicShapePoint(point, shape, index);
          });
        }
      }
      if (shape === 1 && !this.sprites.rose) this.sprites.rose = sparkSprite("255,115,157");
      this.treeShape = shape;
      return true;
    }

    resize() {
      const width = Math.max(1, this.canvas.clientWidth);
      const height = Math.max(1, this.canvas.clientHeight);
      const ratio = Math.min(1.85, window.devicePixelRatio || 1, 2300 / Math.max(width, height));
      if (this.width === width && this.height === height && this.ratio === ratio) return;
      this.width = width;
      this.height = height;
      this.ratio = ratio;
      this.canvas.width = Math.round(width * ratio);
      this.canvas.height = Math.round(height * ratio);
      this.frostRatio = Math.min(1, 1200 / Math.max(width, height));
      this.frost.width = Math.max(1, Math.round(width * this.frostRatio));
      this.frost.height = Math.max(1, Math.round(height * this.frostRatio));
      this.musicBackdrop = null;
      this.nebulaMist = null;
      this.spreadTrailsReady = false;
      this.projectedCards = [];
      this.focusNeedsPaint = true;
    }

    draw(options) {
      this.resize();
      const { mode, time = 0, audio = {}, video, camera, frostClear, memory = null } = options;
      const { snowEnabled = true, frostEnabled = true, mirrorCamera = true, snowReset = 0, memoryCursor } = options;
      const dt = clamp(options.dt ?? 1 / 60, 0, 0.08);
      const intensity = clamp(options.intensity ?? 0.75);
      const gesture = options.gesture || {};
      const charge = clamp(options.charge ?? 0);
      const burst = clamp(options.burst ?? 0);
      if (mode !== this.mode) {
        this.focusMemory = null;
        this.focusProgress = 0;
        if (this.focusLayer) this.focusLayer.hidden = true;
        this.projectedCards = [];
        this.spreadTrailsReady = false;
        this.musicHit = 0;
        this.musicPulseTime = -Infinity;
      }
      if (mode !== this.mode || snowReset !== this.snowRevision || mirrorCamera !== this.snowMirror) {
        this.wipes = [];
        this.projectile = null;
        this.bellImpact = null;
        this.heldRoll = null;
        this.lastWipe = null;
        this.lastLaunchId = null;
      }
      this.mode = mode;
      this.snowRevision = snowReset;
      this.snowMirror = mirrorCamera;
      const reading = this.focusLayer && mode === "music" && (Number.isInteger(memory) || this.focusProgress > 0);
      const holdStage = reading && this.projectedCards.length > 0;
      if (!holdStage) this.motionTime += dt * (options.reduceMotion ? 0.3 : 1);
      const motion = this.motionTime + (Number.isFinite(time) && time < 0.09 ? time * 0.4 : 0);
      this.beat = Math.max(
        this.beat * Math.exp(-dt * 5.8),
        clamp(Number(audio.hit) || 0) * (0.8 + clamp(audio.bass ?? 0) * 0.2),
      );
      const turn = gesture.active ? (clamp(gesture.x ?? 0.5) - 0.5) * 3.3 : 0;
      if (!holdStage) this.yaw = approach(this.yaw, turn, dt, 4.5);

      const { ctx, width, height, ratio } = this;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      if (!holdStage) {
        ctx.fillStyle = "#080d10";
        ctx.fillRect(0, 0, width, height);
      }

      if (mode === "video") {
        this.videoScene({ t: motion, time, dt, audio, gesture, charge, video, camera, intensity, frostClear, snowEnabled, frostEnabled, mirrorCamera,
          bellGame: options.bellGame, bellTarget: options.bellTarget, onBellImpact: options.onBellImpact });
      } else if (mode === "instrument") {
        this.instrumentScene(motion, audio, gesture, camera, intensity, options.hands, options.instrumentMetrics, mirrorCamera);
      } else {
        this.discoveredMemories = options.discoveredMemories;
        this.hoveredMemory = memoryCursor?.index;
        if (!holdStage) {
          this.updateMusicSpread(Boolean(options.scattered), dt, options.reduceMotion);
          this.musicScene(motion, audio, gesture, charge, burst, intensity, dt, options.reduceMotion);
        }
        this.drawMemory(memory, dt, options.reduceMotion);
        if (memoryCursor && !reading && this.focusProgress < 0.22) {
          const color = memoryCursor.hot ? "#ffe8aa" : "#b8ffda";
          const x = clamp(memoryCursor.x) * width;
          const y = clamp(memoryCursor.y) * height;
          this.handMark(x, y, color, memoryCursor.hot ? 1 : 0.72, memoryCursor.hot ? 14 : 10);
          if (memoryCursor.progress > 0) {
            ctx.save();
            ctx.strokeStyle = "#ffe8aa";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(x, y, 18, -Math.PI / 2, -Math.PI / 2 + TAU * memoryCursor.progress);
            ctx.stroke();
            ctx.restore();
          }
        }
        this.drawTreeHand(camera, options.hands, memoryCursor, memory);
      }
    }

    updateMusicSpread(open, dt, reduced) {
      if (open !== this.spreadOpen) {
        this.spreadOpen = open;
        this.spreadAge = 0;
        this.spreadStartAmount = this.scatter;
        this.spreadStart.set(this.spreadTravel);
      }
      const target = Number(open);
      this.spreadAge += dt;
      const duration = open ? 0.74 : 1.04;
      const stagger = open ? 0.028 : 0.021;
      if (reduced || this.spreadAge >= duration + stagger * (spreadLayers - 1)) {
        this.spreadAge = Infinity;
        this.spreadTravel.fill(target);
        this.scatter = target;
        return;
      }
      let total = 0;
      for (let layer = 0; layer < this.spreadTravel.length; layer += 1) {
        const order = open ? Math.floor(layer / spreadLayers) : spreadLayers - 1 - layer % spreadLayers;
        const phase = clamp((this.spreadAge - order * stagger) / duration);
        // The opening gains speed early; the return starts and lands at zero velocity.
        const eased = open ? 1 - (1 - phase) ** 3 * (1 + 3 * phase)
          : phase ** 3 * (10 + phase * (-15 + phase * 6));
        const travel = lerp(this.spreadStart[layer], target, eased);
        this.spreadTravel[layer] = travel;
        total += travel;
      }
      this.scatter = total / this.spreadTravel.length;
    }

    musicScene(t, audio, gesture, charge, burst, intensity, dt, reduced) {
      const { ctx, width, height } = this;
      const cx = width * 0.5;
      const centerY = height * 0.53;
      const top = height * 0.142;
      const bottom = height * 0.826;
      const h = bottom - top;
      const radius = Math.min(width * 0.353, height * 0.365);
      const fade = this.scatter;
      const beat = this.beat * intensity;
      const hit = clamp(audio.hit ?? 0);
      if (hit > 0.30 && hit > this.musicHit + 0.048 && t - this.musicPulseTime > 0.15) {
        this.musicPulseTime = t;
        this.musicPulseStrength = hit;
      }
      this.musicHit = hit;
      const pulseDistance = reduced ? -2 : (t - this.musicPulseTime) * 2.05;
      const gather = !reduced && !this.spreadOpen
        ? Math.sin(Math.PI * clamp((this.spreadAge - 0.54) / 0.62)) * this.spreadStartAmount * 0.24 : 0;
      const energy = clamp(audio.energy ?? 0);
      const bass = clamp(audio.bass ?? 0);
      const treble = clamp(audio.treble ?? 0);
      const spectrum = audio.bands || [];
      const rotation = 0.29 * t + this.yaw;
      const cosRotation = Math.cos(rotation);
      const sinRotation = Math.sin(rotation);
      const breezeSin = Math.sin(t * 0.72);
      const breezeCos = Math.cos(t * 0.72);
      const present = 0.58 + intensity * 0.5;
      const push = 1 + bass * 0.15 * present + beat * 0.22 + charge * 0.14;
      const turn = reduced ? 0 : t * 0.62 + this.yaw * 0.20;
      const flow = {
        width: width * 0.5, height: height * 0.5,
        turn, liftSin: Math.sin(turn * 0.68), liftCos: Math.cos(turn * 0.68),
        slideSin: Math.sin(turn * 0.53), slideCos: Math.cos(turn * 0.53),
        light: Math.max(beat, burst * 0.64, gather),
      };
      const alt = [];
      let dominant = 0;
      this.treeShapeWeights.forEach((weight, index, weights) => {
        const target = Number(index === this.treeShape);
        const next = reduced ? target : approach(weight, target, dt, 5.6);
        weights[index] = Math.abs(target - next) < 0.001 ? target : next;
        if (weights[index] > weights[dominant]) dominant = index;
        if (index > 0 && weights[index] > 0) alt.push({ index, weight: weights[index] });
      });
      const treeWeight = this.treeShapeWeights[0];
      const style = musicShapes[dominant];
      const tilt = this.yaw * 0.61 + Math.sin(t * 0.42) * 0.13;
      const spin = t * 0.16;
      const projection = { alt, scale: radius * (0.82 + beat * 0.092 + bass * 0.055), cos: Math.cos(tilt), sin: Math.sin(tilt),
        galaxyCos: Math.cos(spin), galaxySin: Math.sin(spin) };
      this.musicBackdrop ??= musicBackdrop(width, height);
      ctx.drawImage(this.musicBackdrop, 0, 0, width, height);
      if (fade > 0.005) {
        this.nebulaMist ??= nebulaMist(width, height, this.nebulaNoise);
        const plume = fade * fade * (3 - 2 * fade);
        const cloudScale = 0.28 + plume * 0.77;
        const cloudWidth = width * cloudScale;
        const cloudHeight = height * cloudScale;
        const cloudX = (width - cloudWidth) / 2 + Math.sin(turn * 0.47) * width * 0.009 * plume;
        const cloudY = (height - cloudHeight) / 2 + Math.sin(turn * 0.37) * height * 0.008 * plume;
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = plume * (0.71 + energy * 0.13 + beat * 0.10);
        ctx.drawImage(this.nebulaMist, cloudX, cloudY, cloudWidth, cloudHeight);
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
      }
      this.drawField(t, cx, centerY, radius, beat + burst * 0.4, fade);

      const baseY = bottom + height * 0.021;
      ctx.save();
      ctx.translate(cx, baseY + height * 0.025);
      ctx.scale(1, 0.19);
      const pool = radius * (2.55 + flow.light * 0.48);
      ctx.globalAlpha = (0.36 + flow.light * 0.30 + gather * 0.24) * (1 - fade * 0.78);
      ctx.drawImage(this.sprites.gold, -pool / 2, -pool / 2, pool, pool);
      ctx.restore();

      ctx.globalCompositeOperation = "lighter";
      const handX = gesture.active ? (clamp(gesture.x ?? 0.5) - 0.5) * radius * 0.22 : 0;
      const handY = gesture.active ? (clamp(gesture.y ?? 0.5) - 0.5) * h * 0.1 : 0;
      const coreX = cx + handX;
      const coreY = top + h * 0.49 + handY;
      const pineVisibility = treeWeight * (1 - fade) ** 2;
      if (pineVisibility > 0.015) {
        this.needles ??= pineNeedles();
        const canopyWidth = radius * push * 2.3;
        ctx.globalAlpha = pineVisibility * (0.77 + energy * 0.19);
        ctx.drawImage(this.needles, coreX - canopyWidth / 2, top + handY - h * 0.032, canopyWidth, h * 1.09);
      }
      const launch = !reduced && this.spreadOpen && this.spreadAge < 0.62 ? 1 - this.spreadStartAmount : 0;
      const bloom = radius * (1.45 + beat * 0.75 + fade * 0.72);
      const flare = launch ? Math.sin(Math.PI * clamp(this.spreadAge / 0.30)) * launch * 0.24 : 0;
      ctx.globalAlpha = (1 - fade) ** 2 * (0.27 + treeWeight * 0.19 + beat * 0.25 + gather * 0.1) + flare + fade * 0.065;
      ctx.drawImage(this.sprites[style.glow], coreX - bloom / 2, coreY - bloom / 2, bloom, bloom);
      const verticalGlow = bloom * 0.64;
      ctx.globalAlpha = treeWeight * (1 - fade) * (0.31 + beat * 0.18);
      ctx.drawImage(this.sprites.green, coreX - verticalGlow / 2, coreY - h * 0.23 - verticalGlow / 2, verticalGlow, verticalGlow);
      ctx.drawImage(this.sprites.green, coreX - verticalGlow * 0.62, coreY + h * 0.22 - verticalGlow * 0.62, verticalGlow * 1.24, verticalGlow * 1.24);
      this.drawMusicFringe({ t, cx, top, h, radius, fade, flow, treeWeight, style, rotation, reduced });
      if (launch > 0.02) this.drawNebulaLaunch(coreX, coreY, flow, style, launch);
      const shapePoint = { x: 0, y: 0, z: 0 };
      const drift = { x: 0, y: 0, z: 0 };
      const depthScale = Math.max(radius, 1);
      const trails = !reduced && this.spreadTrailsReady && fade > 0.02;
      if (trails) ctx.beginPath();
      for (let n = 0; n < this.tree.length; n += 1) {
        const p = this.tree[n];
        const v = p.height;
        const freq = spectrum[p.band] || 0;
        const spread = radius * p.branchRadius * push * (1 + freq * present * 0.19);
        const treeDepth = (p.angleCos * cosRotation - p.angleSin * sinRotation) * spread;
        const lateral = (p.angleSin * cosRotation + p.angleCos * sinRotation) * spread;
        const breeze = (p.breezeSin * breezeCos + p.breezeCos * breezeSin) * v * h * 0.011;
        if (alt.length) this.projectMusicShape(p, projection, shapePoint);
        const z = treeDepth * treeWeight + shapePoint.z;
        let x = coreX + (lateral + breeze) * treeWeight + shapePoint.x;
        const treeHeight = ((1 - bass * 0.022 - beat * 0.033) * v + p.branchDrop - 0.49) * h + treeDepth * 0.175;
        let y = coreY + treeHeight * treeWeight + shapePoint.y;
        const travel = this.spreadTravel[p.spreadLayer];
        const wave = travel * this.musicPulseStrength * clamp(1 - Math.abs(p.driftReach + p.sx * 0.09 - pulseDistance) * 4.8);
        if (travel > 0) {
          musicDriftPoint(p, flow, drift);
          const keep = 1 - travel;
          const driftBend = travel * keep * (0.15 + p.nebulaZ * 0.09);
          const emerge = travel * (1 + p.nebulaZ * 0.085 * keep + wave * 0.047);
          x = lerp(coreX, cx, travel) + (x - coreX) * keep * keep + drift.x * emerge - drift.y * p.sx * driftBend;
          y = lerp(coreY, height * 0.5, travel) + (y - coreY) * keep * keep + drift.y * emerge + drift.x * p.sy * driftBend;
        }
        if (n % 12 === 0) {
          if (trails && Number.isFinite(p.prevX)) {
            const dx = x - p.prevX;
            const dy = y - p.prevY;
            const speed = Math.hypot(dx, dy);
            if (speed > 0.14) {
              const tail = Math.min(17, speed * (1.15 + p.size * 0.60)) / speed;
              ctx.moveTo(x, y);
              ctx.lineTo(x - dx * tail, y - dy * tail);
            }
          }
          p.prevX = x;
          p.prevY = y;
        }
        const flash = 0.71 + Math.sin(t * 1.65 + p.phase) * 0.26;
        const depth = lerp(z / depthScale, drift.z, travel);
        const dust = 1 + travel * (p.nebulaDensity - 0.23) * 0.65;
        const alpha = clamp(p.alpha * flash * dust * (1.16 + energy * 0.40 + beat * (1 - travel) * 0.42 + wave * 1.7) * (0.84 + depth * (0.42 + travel * 0.20)));
        const size = p.size * (1.08 + treeWeight * 0.11 + depth * (0.45 + travel * 0.24) + beat * (1 - travel) * 0.36 + freq * 0.26 + wave * 0.49);
        const cloud = travel > 0.48 + p.sx * 0.15;
        const fairyLight = p.branchLight && treeWeight > 0.45 && !cloud;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = cloud ? cloudColors[p.cloudColor] : fairyLight ? "#ffdfa8" : style.colors[p.color];
        ctx.fillRect(x, y, size, size);

        if (fairyLight || n % 23 === 0) {
          const glow = 6 + p.alpha * 9 + beat * (1 - travel) * 7 + travel * (2 + Math.max(0, depth) * 8) + wave * 9;
          const color = fairyLight || (cloud ? p.cloudColor === 3 || (p.cloudColor === 6 && depth > 0.3) : p.color === 3) ? "gold"
            : cloud && p.cloudColor !== 0 ? "blue" : style.glow;
          ctx.globalAlpha = alpha * (fairyLight ? 0.98 : 0.83);
          ctx.drawImage(this.sprites[color], x - glow / 2, y - glow / 2, glow, glow);
        }
      }
      if (trails) {
        ctx.strokeStyle = this.spreadOpen ? "#9ee9dc" : "#ffe3ae";
        ctx.lineWidth = 0.65;
        ctx.globalAlpha = (0.03 + Math.sin(fade * Math.PI) * (this.spreadOpen ? 0.20 : 0.13)) * Math.min(1, fade * 3.2);
        ctx.stroke();
      }
      this.spreadTrailsReady = true;
      ctx.globalAlpha = 1;
      if (treeWeight > 0) this.drawMusicStar(cx + handX, top + handY - h * 0.027 + h * 0.24 * fade, height, t, beat, fade, treeWeight);
      ctx.globalCompositeOperation = "source-over";
      this.drawOrnaments({ cx: coreX, cy: coreY, h, radius, rotation, push, fade, beat, treble, treeWeight, projection, flow });
    }

    projectMusicShape(point, projection, target) {
      let x = 0;
      let y = 0;
      let depth = 0;
      for (const { index, weight } of projection.alt) {
        const shape = point.shapes[index];
        if (index === 4) {
          x += (shape[0] * projection.galaxyCos - shape[1] * projection.galaxySin) * weight;
          y += (shape[0] * projection.galaxySin + shape[1] * projection.galaxyCos) * weight;
        } else {
          x += shape[0] * weight;
          y += shape[1] * weight;
        }
        depth += shape[2] * weight;
      }
      target.x = (x * projection.cos + depth * projection.sin) * projection.scale;
      target.z = (depth * projection.cos - x * projection.sin) * projection.scale;
      target.y = y * projection.scale + target.z * 0.11;
    }

    drawOrnaments({ cx, cy, h, radius, rotation, push, fade, beat, treble, treeWeight, projection, flow }) {
      const { ctx, width, height } = this;
      const shapePoint = { x: 0, y: 0, z: 0 };
      const drift = { x: 0, y: 0, z: 0 };
      const projected = this.ornaments.map((p, index) => {
        const level = 0.22 + p.height * 0.76;
        const angle = rotation + p.angle;
        const shell = Math.pow(level, 1.13) * radius * (0.48 + p.volume * 0.65) * push;
        const treeDepth = Math.cos(angle) * shell;
        if (projection.alt.length) this.projectMusicShape(p, projection, shapePoint);
        let depth = treeDepth * treeWeight + shapePoint.z;
        const size = Math.max(3, height * (0.014 + p.size * 0.015 + depth / Math.max(1, radius) * 0.009));
        let x = cx + Math.sin(angle) * shell * treeWeight + shapePoint.x;
        let y = cy + ((level - 0.49) * h + treeDepth * 0.21) * treeWeight + shapePoint.y;
        const progress = this.spreadTravel[p.spreadLayer];
        const travel = progress * (0.61 + progress * 0.39);
        if (travel > 0) {
          musicDriftPoint(p, flow, drift);
          const inset = Math.min(size * 1.3 + 2, width * 0.48, height * 0.48);
          const targetX = width * 0.5 + drift.x * 0.91;
          const targetY = height * 0.5 + drift.y * 0.94;
          const lift = (targetX - x) * travel * (1 - travel) * p.sy * 0.12;
          x = clamp(lerp(x, targetX, travel), inset, width - inset);
          y = clamp(lerp(y, targetY, travel) + lift, inset, height - inset);
          depth = lerp(depth, drift.z * radius * 0.52, travel);
        }
        return {
          x, y, size,
          depth,
          twist: Math.sin(angle * 0.82 + p.phase + flow.turn * fade * 0.8) * 0.32,
          index,
          memory: index % 4 === 0 && index >= 12 ? (index - 12) / 4 : null,
        };
      }).sort((a, b) => a.depth - b.depth);
      this.projectedCards = projected.filter((point) => point.memory !== null);
      for (const p of projected) {
        ctx.save();
        ctx.translate(p.x, p.y);
        if (p.memory !== null) {
          ctx.rotate(p.twist);
          const w = p.size * 2;
          const cardH = w * 0.8;
          ctx.globalAlpha = 0.70 + (p.depth > 0 ? 0.23 : 0);
          const padding = w / 6;
          ctx.drawImage(this.litCards[p.memory], -w / 2 - padding, -cardH / 2 - padding, w + padding * 2, cardH + padding * 2);
          if (this.hoveredMemory === p.memory) {
            ctx.globalAlpha = 1;
            ctx.lineWidth = 2; ctx.strokeStyle = "#ffe5a3";
            ctx.strokeRect(-w / 2 - 3, -cardH / 2 - 3, w + 6, cardH + 6);
          } else if (fade > 0.55 && !this.discoveredMemories?.has(p.memory)) {
            ctx.fillStyle = "#fff0bc";
            ctx.globalAlpha = fade * (0.7 + beat * 0.3);
            diamond(ctx, w / 2, -cardH / 2, 2.6, 4.7);
          }
        } else if (p.index % 9 === 4) {
          const pulse = clamp(beat * 0.78 + treble * 0.55);
          const glow = p.size * (1.8 + pulse * 1.25);
          ctx.globalAlpha = 0.28 + pulse * 0.48;
          ctx.drawImage(this.sprites.gold, -glow / 2, -glow / 2, glow, glow);
          const diameter = p.size * (1.31 + pulse * 0.17);
          ctx.globalAlpha = p.depth > 0 ? 0.92 : 0.73;
          ctx.rotate(p.twist + pulse * Math.sin(rotation * 5 + p.index) * 0.22);
          const bell = decodedSprite(this.treeBellImage) ?? this.bell;
          ctx.drawImage(bell, -diameter / 2, -diameter / 2, diameter, diameter);
        } else {
          const diameter = p.size * (0.92 + beat * 0.23);
          ctx.globalAlpha = 0.64 + (p.depth > 0 ? 0.28 : 0);
          ctx.drawImage(this.orbs[p.index % this.orbs.length], -diameter / 2, -diameter / 2, diameter, diameter);
        }
        ctx.restore();
      }
    }

    pickMemory(x, y, source) {
      if (this.mode !== "music" || !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) return null;
      const px = x * this.width;
      const py = y * this.height;
      const camera = source === "camera";
      const reach = Math.min(66, Math.min(this.width, this.height) * 0.105);
      const padding = camera ? 5 : 0;
      let nearest = null;
      let distance = Infinity;
      for (let index = this.projectedCards.length - 1; index >= 0; index -= 1) {
        const card = this.projectedCards[index];
        if (card.x + card.size < 0 || card.x - card.size > this.width || card.y + card.size < 0 || card.y - card.size > this.height) continue;
        const dx = px - card.x;
        const dy = py - card.y;
        const cos = Math.cos(card.twist);
        const sin = Math.sin(card.twist);
        if (Math.abs(dx * cos + dy * sin) <= card.size + padding && Math.abs(dy * cos - dx * sin) <= card.size * 0.8 + padding) return card.memory;
        if (camera) continue;
        const gap = Math.hypot(dx, dy);
        if (gap < distance && gap < reach) {
          nearest = card.memory;
          distance = gap;
        }
      }
      return nearest;
    }

    drawMemory(selection, dt, reduced) {
      const { focusLayer, focusFace, width, height } = this;
      if (!focusLayer) return;
      const requested = Number.isInteger(selection) && selection >= 0 && selection < this.cards.length ? selection : null;
      const previousCard = this.focusMemory;
      const previousProgress = this.focusProgress;
      if (requested !== null && this.focusMemory !== requested) this.focusMemory = requested;
      this.focusProgress = reduced ? Number(requested !== null)
        : clamp(this.focusProgress + (requested === null ? -dt / 0.11 : dt / 0.135));
      if (this.focusProgress <= 0) {
        this.focusMemory = null;
        if (!focusLayer.hidden) focusLayer.hidden = true;
        return;
      }
      if (!this.focusNeedsPaint && !focusLayer.hidden
        && previousCard === this.focusMemory && previousProgress === this.focusProgress) return;
      const source = this.projectedCards.find((card) => card.memory === this.focusMemory);
      if (!source) return;
      const easing = 1 - (1 - this.focusProgress) ** 3;
      const cx = lerp(source.x, width / 2, easing);
      const cy = lerp(source.y, height * 0.51, easing);
      const panelWidth = Math.min(width * 0.82, height * 0.68, 350);
      const { style } = focusFace;
      if (this.focusNeedsPaint) {
        style.width = `${panelWidth}px`;
        style.setProperty("--postcard-title", `${clamp(panelWidth * 0.078, 16, 25)}px`);
        style.setProperty("--postcard-body", `${clamp(panelWidth * 0.053, 14, 17)}px`);
        this.focusNeedsPaint = false;
      }
      if (previousCard !== this.focusMemory || focusLayer.hidden) {
        const { title, line, stamp } = this.memories[this.focusMemory];
        this.focusArt.replaceChildren(this.cards[this.focusMemory]);
        this.focusTitle.textContent = title;
        this.focusLine.textContent = line;
        this.focusStamp.textContent = stamp;
        focusLayer.hidden = false;
      }
      const scale = lerp(source.size * 2 / panelWidth, 1, easing);
      const turn = lerp(source.twist, -0.015, easing);
      focusLayer.style.backgroundColor = `rgba(3,11,18,${easing * 0.69})`;
      style.opacity = String(easing);
      style.transform = `translate(${cx}px,${cy}px) translate(-50%,-50%) rotate(${turn}rad) scale(${scale})`;
    }

    drawField(t, cx, cy, radius, beat, scatter) {
      const { ctx, width, height } = this;
      for (let index = 0; index < this.field.length; index += 2) {
        const p = this.field[index];
        const turns = t * (0.025 + p.volume * 0.04) + p.angle;
        const sway = Math.cos(turns) * radius * (0.035 + beat * 0.062);
        const x = cx + p.sx * width * 0.76 + sway;
        const y = cy + p.sy * height * 0.81 + Math.sin(turns) * (4 + beat * 4);
        const flicker = 0.57 + Math.sin(t * 0.59 + p.phase) * 0.35;
        const size = p.size * 0.94;
        ctx.globalAlpha = p.alpha * (0.46 + scatter * 0.19) * flicker;
        if (index % 38 === 0) {
          const glow = size * 9.5;
          ctx.drawImage(this.sprites[index % 3 === 0 ? "gold" : "blue"], x - glow * 0.5, y - glow * 0.5, glow, glow);
        } else {
          ctx.fillStyle = p.band % 5 === 0 ? "#e7c495" : "#96c9cf";
          ctx.fillRect(x, y, size, size);
        }
      }
      ctx.globalAlpha = 1;
    }

    drawNebulaLaunch(coreX, coreY, flow, style, amount) {
      const { ctx, width, height } = this;
      const draft = { x: 0, y: 0, z: 0 };
      for (let index = 0; index < this.field.length; index += 3) {
        const p = this.field[index];
        const phase = clamp((this.spreadAge - p.volume * 0.092) / (0.42 + p.size * 0.067));
        if (phase === 0 || phase === 1) continue;
        musicDriftPoint(p, flow, draft);
        const travel = 1 - (1 - phase) ** 1.72;
        const x = lerp(coreX + p.sx * 12, width * 0.5 + draft.x, travel);
        const y = lerp(coreY + p.sy * 12, height * 0.5 + draft.y, travel);
        const light = Math.sin(phase * Math.PI) * (1 - phase * 0.6) * amount * p.alpha;
        const size = 0.55 + p.size * 1.18;
        ctx.globalAlpha = light;
        if (index % 4 === 0) {
          const glow = size * 11;
          ctx.drawImage(this.sprites[index % 8 === 0 ? "gold" : style.glow], x - glow * 0.5, y - glow * 0.5, glow, glow);
        } else {
          ctx.fillStyle = style.colors[p.color];
          ctx.fillRect(x, y, size, size);
        }
      }
    }

    drawMusicFringe({ t, cx, top, h, radius, fade, flow, treeWeight, style, rotation, reduced }) {
      const { ctx } = this;
      const centerY = this.height * 0.5;
      const canopy = treeWeight * (1 - fade);
      if (canopy + fade < 0.01) return;
      const drift = { x: 0, y: 0, z: 0 };
      const fringeTrails = !reduced && canopy > 0.15;
      if (fringeTrails) ctx.beginPath();
      for (let index = 2; index < this.field.length; index += 3) {
        const p = this.field[index];
        const level = p.height;
        const angle = p.angle + rotation * (0.55 + p.volume * 0.54) + level * 2;
        const reach = radius * (0.16 + level * 0.99) * (0.83 + p.volume * 0.78 + flow.light * 0.2);
        const depth = Math.cos(angle);
        let x = cx + Math.sin(angle) * reach + p.sx * radius * 0.40;
        let y = top + h * (level * 1.12 - 0.05) + depth * reach * 0.16 + Math.sin(t * 0.83 + p.phase) * 5;
        if (fade > 0.005) {
          musicDriftPoint(p, flow, drift);
          x = lerp(x, cx + drift.x, fade);
          y = lerp(y, centerY + drift.y, fade);
        }
        const front = (depth + 1) * 0.5;
        const warm = index % 4 === 0;
        const twinkle = 0.63 + 0.34 * Math.sin(t * (0.7 + p.volume) + p.phase);
        const size = p.size * (0.65 + front * 0.49 + flow.light * 0.24);
        ctx.globalAlpha = twinkle * p.alpha * (canopy * 0.67 + fade * 0.73) * (0.48 + front * 0.52);
        if (index % 7 === 0) {
          const glow = size * (7 + front * 6 + flow.light * 3);
          ctx.drawImage(this.sprites[warm ? "gold" : style.glow], x - glow / 2, y - glow / 2, glow, glow);
        } else {
          ctx.fillStyle = warm ? "#ffdea8" : style.colors[index % style.colors.length];
          ctx.fillRect(x, y, size, size);
        }
        if (fringeTrails && index % 13 === 2) {
          const length = (4 + flow.light * 9) * (0.37 + p.volume * 0.63);
          ctx.moveTo(x, y);
          ctx.lineTo(x + (y - centerY) / Math.max(h * 0.5, 1) * length, y - (x - cx) / Math.max(flow.width, 1) * length);
        }
      }
      if (fringeTrails) {
        ctx.globalAlpha = canopy * (0.09 + flow.light * 0.11);
        ctx.strokeStyle = "#d0e6ca";
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    drawMusicStar(cx, y, height, t, beat, scatter, formOpacity) {
      const { ctx } = this;
      const opacity = formOpacity * (1 - scatter) ** 1.45 * (0.74 + beat * 0.23);
      if (opacity < 0.004) return;
      const star = Math.max(12, height * 0.045);
      const glow = star * (4.4 + beat * 1.85 + Math.sin(t * 3) * 0.15);
      ctx.globalAlpha = opacity;
      ctx.drawImage(this.sprites.gold, cx - glow / 2, y - glow / 2, glow, glow);
      ctx.fillStyle = "#ffe3af";
      diamond(ctx, cx, y, star * 0.24, star * 0.7);
      diamond(ctx, cx, y, star * 0.67, star * 0.17);
      ctx.fillStyle = "#fffbea";
      diamond(ctx, cx, y, star * 0.18, star * 0.34);
      ctx.globalAlpha = 1;
    }

    drawTreeHand(camera, hands = [], cursor, memory) {
      const { treeHandOverlay: overlay, treeHandCtx: ctx, treeHandPose: label } = this;
      if (!ctx || !overlay || !label) return;
      const primary = hands[0];
      let pose = "waiting";
      let feedback = "把手放进画面";
      if (primary?.pinched) {
        pose = "pinch";
        feedback = Number.isInteger(memory) ? "捏合 · 已选中明信片" : "捏合 · 对准明信片";
      } else if (primary?.open) {
        pose = "open";
        feedback = "张掌 · 散开";
      } else if (primary?.fist) {
        pose = "fist";
        feedback = "握拳 · 聚合";
      } else if (primary) {
        pose = "tracking";
        feedback = cursor?.hot ? "已对准明信片" : "已追踪 · 移手旋转";
      }
      if (label.dataset.pose !== pose) label.dataset.pose = pose;
      if (label.textContent !== feedback) label.textContent = feedback;

      if (!canDraw(camera) || !primary) {
        if (this.previewHands) {
          ctx.clearRect(0, 0, overlay.width, overlay.height);
          this.previewHands = null;
        }
        return;
      }
      const width = overlay.clientWidth;
      const height = overlay.clientHeight;
      if (!width || !height) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const pixelWidth = Math.round(width * ratio);
      const pixelHeight = Math.round(height * ratio);
      const resized = overlay.width !== pixelWidth || overlay.height !== pixelHeight;
      if (!resized && this.previewHands === hands) return;
      if (resized) {
        overlay.width = pixelWidth;
        overlay.height = pixelHeight;
      }
      this.previewHands = hands;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const [index, hand] of hands.entries()) {
        if (!hand.landmarks?.length) continue;
        const projected = hand.landmarks.map((joint) => projectToVideo(joint, camera, width, height));
        const color = index > 0 ? "#f0dcff" : hand.pinched ? "#ffdb92" : "#a2ffe0";
        ctx.lineWidth = index > 0 ? 1 : 1.35;
        ctx.strokeStyle = color;
        ctx.shadowColor = "rgba(0,21,15,.9)";
        ctx.shadowBlur = 3;
        ctx.beginPath();
        for (const chain of handChains) {
          ctx.moveTo(projected[chain[0]].x, projected[chain[0]].y);
          for (const joint of chain.slice(1)) ctx.lineTo(projected[joint].x, projected[joint].y);
        }
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.beginPath();
        for (const [joint, point] of projected.entries()) {
          const radius = joint === 4 || joint === 8 ? 2.25 : 1.3;
          ctx.moveTo(point.x + radius, point.y);
          ctx.arc(point.x, point.y, radius, 0, TAU);
        }
        ctx.fill();
      }
    }

    videoScene({ t, time, dt, audio, gesture, charge, video, camera, intensity, frostClear, snowEnabled, frostEnabled, mirrorCamera, bellGame, bellTarget, onBellImpact }) {
      const { ctx, width, height } = this;
      const media = canDraw(video) ? video : canDraw(camera) ? camera : null;
      if (media) {
        cover(ctx, media, width, height, media === camera && mirrorCamera);
      } else {
        this.drawWinterSky();
      }
      const beat = this.beat * intensity;
      const bass = clamp(audio.bass ?? 0);
      const heat = Math.max(0, charge);
      const position = (point) => point.cameraSpace
        ? projectToVideo(point, camera, width, height, mirrorCamera)
        : { x: point.x * width, y: point.y * height };
      const x = gesture.x ?? 0.52;
      const y = gesture.y ?? 0.58;
      const hand = position({ ...gesture, x, y });
      const handX = clamp(hand.x, Math.min(width * 0.045, 20), width - Math.min(width * 0.045, 20));
      const handY = clamp(hand.y, Math.min(height * 0.045, 20), height - Math.min(height * 0.045, 20));
      if (frostEnabled) {
        this.drawFrost(dt, frostClear ? position(frostClear) : null, intensity, beat, media, media === camera && mirrorCamera);
      } else if (this.wipes.length || this.lastWipe) {
        this.wipes = [];
        this.lastWipe = null;
      }
      if (snowEnabled) this.drawSnow(t, dt, beat, bass, intensity, gesture.active ? handX / width : 0.5);

      ctx.globalCompositeOperation = "source-over";
      if (bellGame) {
        this.drawBellLane({ t, time, dt, handX, gesture, charge: heat, mirrorCamera, target: bellTarget, onImpact: onBellImpact });
        return;
      }
      if (heat > 0.025) this.drawSnowball(handX, handY, heat, t);
      if (gesture.id && gesture.id !== this.lastLaunchId) {
        this.lastLaunchId = gesture.id;
        const end = position({ ...gesture, x: x + (gesture.dx ?? 0), y: y + (gesture.dy ?? 0) });
        const moving = Math.hypot(end.x - hand.x, end.y - hand.y) > Math.min(width, height) * 0.013;
        const angle = moving
          ? Math.atan2(end.y - hand.y, end.x - hand.x)
          : Math.atan2(handY - height * 0.68, handX - width * 0.5);
        const strength = clamp(gesture.strength ?? 0.1);
        const speed = Math.max(310, Math.min(width, height) * (0.95 + strength * 0.92));
        this.projectile = { x: handX, y: handY, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, radius: this.snowballRadius(strength) };
      }
      if (this.projectile) this.drawProjectile(dt);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      if (frostClear) {
        const tip = position(frostClear);
        this.handMark(tip.x, tip.y, "#e8f7fa", 0.7, 8);
      } else if (gesture.active && !gesture.id && heat <= 0.025) {
        this.handMark(handX, handY, "#e8f7fa", 0.41, 9);
      }
    }

    drawBellLane({ t, time, dt, handX, gesture, charge, mirrorCamera, target, onImpact }) {
      const { ctx, width, height } = this;
      const size = Math.min(width, height);
      const radius = clamp(size * 0.066, 18, 45);
      const floor = height * 0.70;
      const y = floor - radius;
      this.drawSnowTrack(floor, size);
      const bellRadius = target?.first ? clamp(size * 0.105, 32, 60) : clamp(size * 0.078, 25, 49);
      if (target) {
        const targetX = width * target.x;
        this.drawBellTarget(targetX, y, bellRadius, t);
        const x = clamp(handX, radius, width - radius);
        const held = charge > 0.025 && !gesture.id;
        const heldRoll = this.heldRoll;
        if (held) {
          const angle = heldRoll && heldRoll.since === gesture.since ? heldRoll.angle + (x / width - heldRoll.u) * width / radius : 0;
          this.heldRoll = { u: x / width, angle, since: gesture.since };
        }
        const recentDirection = gesture.id || time * 1000 - gesture.rollAt < 400 ? gesture.rollDirection || 0 : 0;
        const inputDirection = recentDirection * (gesture.cameraSpace && !mirrorCamera ? -1 : 1);
        const direction = inputDirection || (x > targetX ? -1 : 1);
        if (gesture.id && gesture.id !== this.lastLaunchId) {
          this.lastLaunchId = gesture.id;
          const angle = heldRoll ? heldRoll.angle + (x / width - heldRoll.u) * width / radius : 0;
          this.projectile = { u: x / width, angle, direction,
            speed: 0.70 + clamp(gesture.strength ?? 0.1) * 0.46 };
        }
        if (this.projectile) {
          const ball = this.projectile;
          const from = ball.u * width;
          const to = from + ball.direction * ball.speed * width * dt;
          // Keep the collision at the visible edge even if a slow frame crosses the whole bell.
          const reach = radius + bellRadius * 0.72;
          const contacted = Math.min(from, to) <= targetX + reach && Math.max(from, to) >= targetX - reach;
          const next = contacted ? clamp(from, targetX - reach, targetX + reach) : to;
          ball.angle += (next - from) / radius;
          ball.u = next / width;
          this.drawRollingSnow(next, floor, radius, ball.angle);
          if (contacted || next < -radius || next > width + radius) {
            this.projectile = null;
            this.bellImpact = { x: contacted ? target.x : clamp(ball.u), y: y / height, age: 0, hit: contacted };
            onImpact?.(contacted, ball.direction > 0 ? "左" : "右");
          }
        } else {
          const center = held || gesture.keyboardRoll ? x : width / 2;
          this.drawRollingSnow(center, floor, radius, held ? this.heldRoll.angle : 0);
          if (held) {
            ctx.save();
            ctx.translate(center + direction * (radius + 5), y);
            ctx.scale(direction, 1);
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = "#f9dfaa";
            ctx.lineCap = ctx.lineJoin = "round";
            ctx.shadowColor = "#1b344c";
            ctx.shadowBlur = 3;
            ctx.beginPath();
            ctx.moveTo(0, -6); ctx.lineTo(7, 0); ctx.lineTo(0, 6);
            ctx.stroke();
            ctx.restore();
          }
        }
        if (!held) this.heldRoll = null;
      }
      if (this.bellImpact) this.drawBellImpact(dt, bellRadius);
    }

    drawSnowTrack(y, size) {
      const { ctx, width } = this;
      const depth = clamp(size * 0.032, 9, 18);
      const ice = ctx.createLinearGradient(0, y - 2, 0, y + depth);
      ice.addColorStop(0, "#f1f9fb");
      ice.addColorStop(0.19, "#c6e2ed");
      ice.addColorStop(0.48, "rgba(104,149,171,.70)");
      ice.addColorStop(1, "rgba(69,112,143,0)");
      ctx.save();
      ctx.fillStyle = ice;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x < width + 8; x += 8) {
        ctx.lineTo(x, y + Math.sin(x * 0.044) * 0.9 + Math.cos(x * 0.13) * 0.55);
      }
      ctx.lineTo(width, y + depth); ctx.lineTo(0, y + depth);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    drawRollingSnow(x, floor, radius, angle) {
      const { ctx } = this;
      ctx.save();
      ctx.fillStyle = "rgba(46,77,100,.29)";
      ctx.beginPath();
      ctx.ellipse(x, floor + 1, radius * 0.67, 2.5, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
      this.drawPackedSnow(x, floor - radius, radius, 1, angle);
    }

    drawBellTarget(x, y, radius, t) {
      const { ctx } = this;
      ctx.save();
      ctx.translate(x, y);
      halo(ctx, 0, 0, radius * 1.43, "rgba(249,230,186,.37)");
      const bell = decodedSprite(this.snowBellImage) ?? this.bell;
      ctx.rotate(Math.sin(t * 1.6) * 0.045);
      ctx.shadowColor = "rgba(21,43,55,.48)";
      ctx.shadowBlur = radius * 0.16;
      ctx.shadowOffsetY = radius * 0.07;
      ctx.drawImage(bell, -radius, -radius, radius * 2, radius * 2);
      ctx.restore();
    }

    drawBellImpact(dt, radius) {
      const impact = this.bellImpact;
      impact.age += dt;
      const phase = clamp(impact.age / 0.52);
      const { ctx, width, height } = this;
      ctx.save();
      ctx.translate(impact.x * width, impact.y * height);
      ctx.globalAlpha = 1 - phase;
      ctx.lineWidth = 2 * (1 - phase) + 0.5;
      ctx.strokeStyle = impact.hit ? "#efdbad" : "#e0f2fc";
      ctx.beginPath();
      ctx.arc(0, 0, radius * (0.55 + phase * 1.5), 0, TAU);
      ctx.stroke();
      for (let i = 0; i < 9; i++) {
        const angle = i * TAU / 9;
        const distance = radius * (0.8 + phase * (1.3 + i % 3 * 0.25));
        const size = radius * (0.28 - phase * 0.13);
        ctx.drawImage(impact.hit ? this.sprites.gold : this.sprites.snow, Math.cos(angle) * distance - size,
          Math.sin(angle) * distance - size + phase * phase * radius * 0.4, size * 2, size * 2);
      }
      ctx.restore();
      if (phase >= 1) this.bellImpact = null;
    }

    drawSnow(t, dt, beat, bass, intensity, handX) {
      const { ctx, width, height } = this;
      this.snowOffset += dt * (0.013 + (handX - 0.5) * 0.019);
      ctx.globalCompositeOperation = "screen";
      for (let index = 0; index < this.snow.length; index += 1) {
        const p = this.snow[index];
        const pace = (0.036 + p.volume * 0.064) * (0.92 + intensity * 0.58);
        const fy = (p.height + t * pace + 1 + Math.sin(p.phase + t * 0.26) * 0.029) % 1;
        const fx = (p.angle / TAU + this.snowOffset * (0.55 + p.volume * 0.45) + 1 + Math.sin(p.phase + t * 0.7) * 0.028 + beat * p.sx * 0.026) % 1;
        const x = fx * width;
        const y = fy * height;
        const size = p.size * (0.76 + p.volume * 1.45 + bass * intensity * 0.83);
        ctx.globalAlpha = clamp(p.alpha * (0.42 + beat * 0.55 + intensity * 0.27));
        if (index % 29 === 0) {
          const flake = Math.max(9, size * 5.2);
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(p.phase + t * (0.14 + p.volume * 0.23));
          ctx.drawImage(this.sprites.snowflake, -flake / 2, -flake / 2, flake, flake);
          ctx.restore();
        } else if (index % 8 === 0) {
          const glow = size * 7;
          ctx.drawImage(this.sprites.snow, x - glow / 2, y - glow / 2, glow, glow);
        } else {
          ctx.fillStyle = index % 7 === 0 ? "#e5f7ff" : "#e8ecef";
          ctx.beginPath();
          ctx.arc(x, y, size * 0.51, 0, TAU);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    drawWinterSky() {
      const { ctx, width, height } = this;
      const scale = Math.min(1, 1180 / width, 780 / height);
      const w = Math.max(1, Math.round(width * scale));
      const h = Math.max(1, Math.round(height * scale));
      const frame = this.winterLandscape ??= document.createElement("canvas");
      if (frame.width === w && frame.height === h && this.winterLandscapeReady) {
        ctx.drawImage(frame, 0, 0, width, height);
        return;
      }

      frame.width = w;
      frame.height = h;
      this.winterLandscapeReady = true;
      const landscape = frame.getContext("2d", { alpha: false });
      const random = getRandom(27_016);
      const depth = Math.min(w, h);
      const gradient = (top, bottom, first, last) => {
        const color = landscape.createLinearGradient(0, h * top, 0, h * bottom);
        color.addColorStop(0, first);
        color.addColorStop(1, last);
        return color;
      };
      landscape.fillStyle = gradient(0, 0.76, "#0b172b", "#60788d");
      landscape.fillRect(0, 0, w, h);

      const moonX = w * 0.68;
      const moonY = h * 0.26;
      const moonRadius = Math.max(2.3, depth * 0.024);
      halo(landscape, moonX, moonY, depth * 0.48, "rgba(198,225,240,.24)");
      halo(landscape, moonX, moonY, moonRadius * 4.5, "rgba(223,236,244,.42)");
      landscape.fillStyle = gradient(0.23, 0.30, "#f3f0e4", "#c0d7df");
      landscape.beginPath();
      landscape.arc(moonX, moonY, moonRadius, 0, TAU);
      landscape.fill();
      for (let point = 0; point < 72; point += 1) {
        const y = random() * h * 0.52;
        landscape.globalAlpha = (0.18 + random() * 0.36) * (1 - y / h);
        landscape.fillStyle = point % 9 === 0 ? "#eed6b5" : "#c7e2eb";
        const radius = 0.38 + random() * 0.85;
        landscape.fillRect(random() * w, y, radius, radius);
      }
      landscape.globalAlpha = 1;

      const terrain = (profile, color) => {
        landscape.fillStyle = color;
        landscape.beginPath();
        landscape.moveTo(0, h);
        for (let step = 0; step <= 108; step += 1) {
          const x = step / 108;
          landscape.lineTo(w * x, h * profile(x));
        }
        landscape.lineTo(w, h);
        landscape.closePath();
        landscape.fill();
      };
      const peak = (x, center, span) => Math.exp(-(((x - center) / span) ** 2));
      const distant = (x) => 0.63 - 0.27 * peak(x, 0.23, 0.24) - 0.19 * peak(x, 0.79, 0.16) + 0.018 * Math.sin(46 * x) + 0.008 * Math.sin(112 * x);
      const foothills = (x) => 0.71 - 0.22 * peak(x, 0.09, 0.25) - 0.27 * peak(x, 0.98, 0.25) + 0.018 * Math.sin(x * 35 - 1) + 0.009 * Math.cos(x * 82);
      terrain(distant, gradient(0.34, 0.67, "#6c8194", "#536d80"));
      terrain(foothills, gradient(0.42, 0.73, "#506b80", "#3e5c70"));

      landscape.save();
      landscape.translate(w * 0.54, h * 0.65);
      landscape.scale(2.2, 0.40);
      halo(landscape, 0, 0, Math.max(3, depth * 0.74), "rgba(201,222,235,.27)");
      landscape.restore();

      const pine = (x, y, size) => {
        const taper = size * (0.16 + random() * 0.09);
        const bends = 4 + Math.floor(random() * 4);
        landscape.moveTo(x, y - size);
        for (let side = 1; side >= -1; side -= 2) {
          for (let branch = 1; branch <= bends; branch += 1) {
            const step = (side > 0 ? branch : bends + 1 - branch) / bends;
            const level = lerp(y - size, y, step);
            const spread = taper * step * (0.83 + random() * 0.29) * side;
            landscape.lineTo(x + spread * 0.47, level - size * 0.055);
            landscape.lineTo(x + spread, level);
          }
          if (side > 0) landscape.lineTo(x, y + size * 0.038);
        }
        landscape.closePath();
      };
      const farBank = (x) => 0.76 - 0.13 * peak(x, 0.04, 0.31) - 0.15 * peak(x, 1, 0.32) + 0.014 * Math.sin(19 * x);
      terrain(farBank, "#334e64");
      landscape.fillStyle = "#334e64";
      landscape.beginPath();
      for (let point = 0; point < 100; point += 1) {
        const x = (point + random()) / 100;
        pine(x * w, h * farBank(x) + 1, h * (0.022 + random() * 0.057));
      }
      landscape.fill();

      const snowfields = (x) => 0.77 + 0.046 * Math.cos(5 * x - 0.6) + 0.019 * Math.sin(14 * x + 1.2);
      terrain(snowfields, gradient(0.68, 1, "#859aac", "#2e4962"));
      terrain((x) => 0.89 + 0.043 * Math.sin(x * 6.3 + 0.2) - 0.026 * Math.cos(x * 13), gradient(0.79, 1, "#617c93", "#263f57"));
      landscape.save();
      landscape.translate(w * 0.55, h * 0.84);
      landscape.scale(1.6, 0.26);
      halo(landscape, 0, 0, depth * 0.78, "rgba(211,230,238,.33)");
      landscape.restore();

      const foreground = (x) => 0.91 + 0.05 * Math.sin(x * 9 + 1);
      landscape.fillStyle = "#192c40";
      landscape.beginPath();
      for (let tree = 0; tree < 31; tree += 1) {
        const side = tree % 2 === 0;
        const shoulder = random() ** 1.45 * 0.32;
        const x = side ? shoulder : 1 - shoulder;
        const size = h * (0.08 + (1 - shoulder * 2.2) * random() * 0.26);
        pine(w * x, h * foreground(x) + random() * h * 0.045, size);
      }
      landscape.fill();
      ctx.drawImage(frame, 0, 0, width, height);
    }

    drawFrost(dt, frostClear, intensity, beat, media, mirrored) {
      const { ctx, frostCtx, frost, frostRatio, width, height } = this;
      const clearRadius = Math.max(24, Math.min(width, height) * 0.104);
      const frostLifetime = 5.8;
      if (frostClear) {
        const x = clamp(frostClear.x, 0, width);
        const y = clamp(frostClear.y, 0, height);
        const previous = this.lastWipe;
        const gap = previous ? Math.hypot(x - previous.x, y - previous.y) : 0;
        if (previous && gap < clearRadius * 0.22) {
          previous.life = frostLifetime;
        } else {
          const join = previous && gap < clearRadius * 4.4;
          const steps = join ? Math.ceil(gap / (clearRadius * 0.34)) : 1;
          for (let step = 1; step <= steps; step += 1) {
            const mark = {
              x: lerp(join ? previous.x : x, x, step / steps),
              y: lerp(join ? previous.y : y, y, step / steps),
              life: frostLifetime,
            };
            this.wipes.push(mark);
            this.lastWipe = mark;
          }
        }
      } else {
        this.lastWipe = null;
      }
      this.wipes = this.wipes.filter((wipe) => (wipe.life -= dt) > 0).slice(-112);
      frostCtx.setTransform(frostRatio, 0, 0, frostRatio, 0, 0);
      frostCtx.globalCompositeOperation = "source-over";
      frostCtx.globalAlpha = 1;
      frostCtx.clearRect(0, 0, width, height);

      // Sample a low-resolution copy for the diffuse part of frosted glass.
      // It stays cheap during live video, while the erased portion keeps full detail.
      if (media) {
        const backdrop = (this.frostBackdrop ??= document.createElement("canvas"));
        const backdropCtx = (this.frostBackdropCtx ??= backdrop.getContext("2d", { alpha: false }));
        const sampleScale = 132 / Math.max(width, height);
        const sampleWidth = Math.max(1, Math.round(width * sampleScale));
        const sampleHeight = Math.max(1, Math.round(height * sampleScale));
        if (backdrop.width !== sampleWidth || backdrop.height !== sampleHeight) {
          backdrop.width = sampleWidth;
          backdrop.height = sampleHeight;
        }
        cover(backdropCtx, media, sampleWidth, sampleHeight, mirrored);
        frostCtx.globalAlpha = 0.79;
        frostCtx.drawImage(backdrop, 0, 0, width, height);
        frostCtx.globalAlpha = 1;
      }

      const radius = Math.hypot(width * 0.53, height * 0.58);
      const ice = frostCtx.createRadialGradient(width * 0.53, height * 0.43, height * 0.1, width * 0.53, height * 0.43, radius);
      ice.addColorStop(0, `rgba(226,234,232,${0.17 + intensity * 0.13})`);
      ice.addColorStop(0.6, `rgba(199,215,217,${0.21 + intensity * 0.17})`);
      ice.addColorStop(1, `rgba(222,239,240,${0.6 + beat * 0.03})`);
      frostCtx.fillStyle = ice;
      frostCtx.fillRect(0, 0, width, height);
      this.frostTexture ??= frostGrain();
      frostCtx.drawImage(this.frostTexture, 0, 0, width, height);

      frostCtx.globalCompositeOperation = "destination-out";
      for (const wipe of this.wipes) {
        const thaw = clamp(wipe.life / 2.8);
        const brush = clearRadius * (0.64 + 0.36 * thaw);
        frostCtx.globalAlpha = thaw;
        frostCtx.drawImage(this.sprites.wipe, wipe.x - brush, wipe.y - brush, brush * 2, brush * 2);
      }
      frostCtx.globalAlpha = 1;
      frostCtx.globalCompositeOperation = "source-over";
      ctx.drawImage(frost, 0, 0, width, height);
    }

    snowballRadius(charge) {
      return Math.max(11, Math.min(this.width, this.height) * (0.032 + charge * 0.075));
    }

    drawPackedSnow(x, y, radius, alpha, angle = 0) {
      const { ctx } = this;
      const sprite = decodedSprite(this.snowballImage) ?? (this.snowballSprite ??= packedSnowSprite());
      const bounds = radius * 1.105;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.globalAlpha = alpha;
      halo(ctx, 0, 0, radius * 1.42, "rgba(190,224,244,.22)");
      ctx.shadowColor = "rgba(27,52,78,.28)";
      ctx.shadowBlur = radius * 0.19;
      ctx.shadowOffsetY = radius * 0.06;
      ctx.drawImage(sprite, -bounds, -bounds, bounds * 2, bounds * 2);
      ctx.restore();
    }

    drawSnowDust(x, y, radius, opacity) {
      const { ctx } = this;
      this.snowPowder ??= snowPowderSprite();
      ctx.globalAlpha = opacity;
      ctx.drawImage(this.snowPowder, x - radius, y - radius, radius * 2, radius * 2);
    }

    drawSnowball(x, y, charge, t) {
      const { ctx } = this;
      const radius = this.snowballRadius(charge);
      const opacity = clamp(charge * 3.1);
      const breathing = Math.sin(t * 4.3) * radius * 0.027;
      const centerY = y + breathing;
      this.drawSnowDust(x, centerY + radius * 0.12, radius * 1.58, 0.48 * opacity);
      for (let puff = 0; puff < 3; puff += 1) {
        const phase = (t * 0.46 + puff / 3) % 1;
        const angle = t * 1.6 + puff * 2.4;
        const distance = (1.24 - phase * 0.49) * radius;
        this.drawSnowDust(x + Math.cos(angle) * distance, centerY + Math.sin(angle) * distance * 0.77,
          radius * (0.63 + phase * 0.23), Math.sin(phase * Math.PI) * opacity * 0.29);
      }
      ctx.fillStyle = "#effaff";
      for (let index = 0; index < 28; index += 1) {
        const flake = this.snow[index];
        const phase = (t * (0.48 + flake.volume * 0.43) + flake.height * 19) % 1;
        const distance = radius * (1.02 + (1 - phase) * (0.56 + flake.volume * 0.38));
        const angle = flake.angle + t * (0.62 + charge * 1.1) + phase * 0.81;
        ctx.globalAlpha = Math.sin(phase * Math.PI) * opacity * (0.24 + flake.alpha * 0.62);
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(angle) * distance, centerY + Math.sin(angle) * distance * 0.78,
          0.5 + flake.size * 1.05, 0.32 + flake.size * 0.42, angle, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      this.drawPackedSnow(x, centerY, radius, opacity, Math.sin(t * 1.88) * 0.16);
      this.drawSnowDust(x + radius * 0.15, centerY + radius * 0.46, radius * 0.96, opacity * 0.24);
      ctx.globalAlpha = 1;
    }

    drawProjectile(dt) {
      const { ctx, projectile } = this;
      const now = projectile.age += dt;
      const x = projectile.x + projectile.vx * now;
      const y = projectile.y + projectile.vy * now + 180 * now * now;
      if (now > 1.05) {
        this.projectile = null;
        return;
      }
      const radius = projectile.radius * (1 - now * 0.38);
      const alpha = clamp((1.05 - now) / 0.29);
      const dispersal = clamp(now / 0.46);
      this.drawSnowDust(projectile.x, projectile.y, projectile.radius * (0.83 + dispersal * 2.16),
        (1 - dispersal) * alpha * 0.83);
      for (let wake = 1; wake <= 6; wake += 1) {
        const timeAgo = wake * 0.034;
        const previous = Math.max(0, now - timeAgo);
        const dustRadius = radius * (0.58 + wake * 0.15);
        const ripple = Math.sin(wake * 2.8 + now * 7) * radius * wake * 0.035;
        this.drawSnowDust(projectile.x + projectile.vx * previous, projectile.y + projectile.vy * previous + 180 * previous ** 2 + ripple,
          dustRadius, alpha * (0.41 - wake * 0.044) * clamp(now / timeAgo));
      }
      for (let index = 0; index < 44; index += 1) {
        const grain = this.snow[index];
        const delay = 0.025 + (index % 11) * 0.014;
        const previous = Math.max(0, now - delay);
        const spread = grain.volume * (radius * 0.39 + delay * radius * 4.9);
        const px = projectile.x + projectile.vx * previous + Math.cos(grain.angle) * spread;
        const py = projectile.y + projectile.vy * previous + 180 * previous * previous + Math.sin(grain.angle) * spread;
        ctx.globalAlpha = alpha * grain.alpha * (1 - delay * 3.5);
        ctx.fillStyle = index % 3 ? "#e2f1fa" : "#fffdf5";
        ctx.beginPath();
        ctx.ellipse(px, py, 0.45 + grain.size * 1.8 * radius / projectile.radius, 0.38 + grain.size * 0.72, grain.angle, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      this.drawPackedSnow(x, y, radius, alpha, Math.sin(now * 3.4) * Math.sign(projectile.vx || 1) * 0.66);
    }

    drawInstrumentBackdrop() {
      const { ctx, width, height } = this;
      const scale = Math.min(1, 1050 / width, 720 / height);
      const frameWidth = Math.max(1, Math.round(width * scale));
      const frameHeight = Math.max(1, Math.round(height * scale));
      const frame = this.instrumentBackdrop ??= document.createElement("canvas");
      if (frame.width !== frameWidth || frame.height !== frameHeight || !this.instrumentBackdropReady) {
        frame.width = frameWidth;
        frame.height = frameHeight;
        this.instrumentBackdropReady = true;
        const layer = frame.getContext("2d", { alpha: false });
        const night = layer.createLinearGradient(0, 0, frameWidth * 0.82, frameHeight);
        night.addColorStop(0, "#090e1b");
        night.addColorStop(0.54, "#102232");
        night.addColorStop(1, "#080e18");
        layer.fillStyle = night;
        layer.fillRect(0, 0, frameWidth, frameHeight);

        const focal = Math.min(frameWidth, frameHeight);
        layer.save();
        layer.translate(frameWidth * 0.48, frameHeight * 0.51);
        layer.scale(1.75, 0.68);
        halo(layer, 0, 0, focal * 0.73, "rgba(89,171,184,.25)");
        layer.restore();
        halo(layer, frameWidth * 0.74, frameHeight * 0.32, focal * 0.72, "rgba(61,119,156,.16)");

        const axisY = frameHeight / 2;
        layer.strokeStyle = "rgba(182,227,232,.105)";
        layer.lineWidth = 1;
        layer.beginPath();
        layer.moveTo(frameWidth * 0.08, axisY);
        layer.lineTo(frameWidth * 0.92, axisY);
        for (let tick = 0; tick <= 40; tick += 1) {
          const x = frameWidth * (0.08 + 0.84 * tick / 40);
          const length = tick % 5 === 0 ? 5 : 2;
          layer.moveTo(x, axisY - length);
          layer.lineTo(x, axisY + length);
        }
        layer.stroke();

        const random = getRandom(6_416);
        for (let point = 0; point < 105; point += 1) {
          const x = random() * frameWidth;
          const y = random() * frameHeight;
          const grain = 0.55 + random() * 1.15;
          layer.globalAlpha = 0.13 + random() * 0.26;
          layer.fillStyle = point % 7 === 0 ? "#ecdbb6" : "#94cfdf";
          layer.fillRect(x, y, grain, grain);
        }
        layer.globalAlpha = 1;
      }
      ctx.drawImage(frame, 0, 0, width, height);
    }

    drawLiveInstrument(t, audio, camera, intensity, hands, metrics, mirrorCamera) {
      const { ctx, width, height } = this;
      const scale = Math.min(width, height);
      const radius = clamp(scale * 0.013, 5, 8);
      const visible = ({ x, y }) => x >= -radius && x <= width + radius && y >= -radius && y <= height + radius;
      const pairs = hands.flatMap((hand) => {
        const tips = [hand.landmarks?.[8], hand.landmarks?.[4]];
        if (tips.some((tip) => !Number.isFinite(tip?.x) || !Number.isFinite(tip?.y))) return [];
        const [a, b] = tips.map((tip) => projectToVideo(tip, camera, width, height, mirrorCamera)).sort((p, q) => p.y - q.y);
        if (!visible(a) && !visible(b)) return [];
        return [{
          hand, a, b,
          x: clamp((a.x + b.x) / 2, radius, width - radius),
          y: clamp((a.y + b.y) / 2, radius, height - radius),
        }];
      }).sort((a, b) => a.x - b.x);
      const [left, right] = pairs;
      if (!left) return;
      if (right) this.drawLinkedWaveform(left, right, t, audio, intensity, metrics);

      ctx.save();
      ctx.lineCap = "round";
      ctx.beginPath();
      for (const { a, b } of pairs) {
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        for (const tip of [a, b]) if (visible(tip)) {
          ctx.moveTo(tip.x + radius, tip.y);
          ctx.arc(tip.x, tip.y, radius, 0, TAU);
        }
      }
      ctx.strokeStyle = "rgba(16,14,20,.65)";
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = "#fff5e6";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      const volumePair = pairs.find(({ hand }) => hand === metrics.volumeHand);
      const frequencyPair = pairs.find(({ hand }) => hand === metrics.frequencyHand);
      const labels = [];
      if (volumePair) {
        const side = right ? (volumePair === left ? -1 : 1) : -1;
        const volume = Math.round(clamp(metrics.volume ?? 0) * 100);
        labels.push({ text: `音量 ${volume}%`, point: volumePair.a, side, row: -1 });
        if (Number.isFinite(metrics.speed)) {
          labels.push({ text: `速度 ${metrics.speed.toFixed(2)}`, point: volumePair.b, side, row: 1 });
        }
      }
      if (frequencyPair) {
        const side = right && frequencyPair === left ? -1 : 1;
        const frequency = Number(metrics.frequency);
        const text = Number.isFinite(frequency) && frequency > 0 ? `音高 ${Math.round(frequency)} 赫兹` : "音高";
        labels.push({ text, point: frequencyPair.a, side, row: -1 });
      }
      this.drawInstrumentReadouts(labels, pairs.flatMap(({ a, b }) => [a, b]).filter(visible), radius);
    }

    drawLinkedWaveform(left, right, t, audio, intensity, metrics) {
      const { ctx, width, height } = this;
      const dx = right.x - left.x;
      const dy = right.y - left.y;
      const separation = Math.hypot(dx, dy);
      if (separation < 34) return;
      const inset = Math.min(15, separation * 0.12);
      const span = separation - inset * 2;
      const count = Math.round(clamp(span / 5.2, 7, 47));
      const samples = audio.waveform || [];
      const bands = audio.bands || [];
      const energy = clamp(audio.energy ?? 0);
      const beat = this.beat * intensity;
      const spread = Math.min(Math.min(width, height) * 0.22, separation * 0.42);
      const gain = 0.14 + clamp(metrics.volume ?? 0) * 0.41 + energy * 0.21 + beat * 0.15;
      const crest = metrics.frequencyHand === left.hand ? 0.36 : metrics.frequencyHand === right.hand ? 0.64 : 0.5;

      ctx.save();
      ctx.translate(left.x + dx / separation * inset, left.y + dy / separation * inset);
      ctx.rotate(Math.atan2(dy, dx));
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(span, 0);
      ctx.strokeStyle = "rgba(255,248,236,.39)";
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.beginPath();
      for (let index = 0; index < count; index += 1) {
        const position = index / (count - 1);
        const center = 1 - Math.abs(position - crest) / (position < crest ? crest : 1 - crest);
        const sampleStart = Math.floor(index * samples.length / count);
        const sampleEnd = Math.floor((index + 1) * samples.length / count);
        let peak = 0;
        for (let sample = sampleStart; sample < sampleEnd; sample += 1) peak = Math.max(peak, Math.abs(samples[sample]));
        const signal = clamp(Math.max(peak * 2.8, bands[Math.floor((1 - center) * 23)] ?? 0));
        const motion = 0.72 + 0.28 * Math.sin(t * 3.5 + index * 0.63) ** 2;
        const height = 1.8 + spread * (0.06 + center ** 2.8 * 0.94) * (gain * motion + signal * 0.33);
        const x = position * span;
        ctx.moveTo(x, -height);
        ctx.lineTo(x, height);
      }
      ctx.lineWidth = 3.4;
      ctx.strokeStyle = "rgba(18,15,24,.45)";
      ctx.stroke();
      const trace = ctx.createLinearGradient(0, 0, span, 0);
      trace.addColorStop(0, "rgba(255,248,237,.68)");
      trace.addColorStop(0.23, "#f2e6d6");
      trace.addColorStop(0.5, "#fffdf6");
      trace.addColorStop(0.77, "#f2e6d6");
      trace.addColorStop(1, "rgba(255,248,237,.68)");
      ctx.strokeStyle = trace;
      ctx.lineWidth = clamp(span / (count - 1) * 0.26, 1.15, 2);
      ctx.stroke();
      ctx.restore();
    }

    drawInstrumentReadouts(labels, tips, radius) {
      const { ctx, width, height } = this;
      const fontSize = clamp(Math.min(width, height) * 0.032, 13, 18);
      const rowHeight = fontSize + 7;
      const margin = 8;
      const occupied = tips.map(({ x, y }) => ({
        x: x - radius - 3, y: y - radius - 3, width: 2 * radius + 6, height: 2 * radius + 6,
      }));
      const overlaps = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
      ctx.save();
      ctx.font = `600 ${fontSize}px system-ui, sans-serif`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(13,11,19,.76)";
      ctx.lineWidth = 3.2;
      ctx.fillStyle = "#fff7e9";
      for (const { text, point, side, row } of labels) {
        const labelWidth = Math.ceil(ctx.measureText(text).width) + 6;
        if (labelWidth + margin * 2 > width) continue;
        const x = clamp(point.x, margin, width - margin);
        const y = clamp(point.y, margin, height - margin);
        const sideX = (direction) => x + (direction > 0 ? radius + 10 : -radius - 10 - labelWidth);
        const preferredY = y - rowHeight / 2 + row * 2;
        const candidates = [
          [sideX(side), preferredY], [sideX(-side), preferredY],
          [x - labelWidth / 2, y + (row < 0 ? -radius - rowHeight - 8 : radius + 8)],
          [sideX(side), preferredY + row * rowHeight], [sideX(-side), preferredY + row * rowHeight],
          [sideX(side), preferredY - row * rowHeight], [sideX(-side), preferredY - row * rowHeight],
          [sideX(side), preferredY + row * rowHeight * 2], [sideX(-side), preferredY + row * rowHeight * 2],
          [sideX(side), preferredY - row * rowHeight * 2], [sideX(-side), preferredY - row * rowHeight * 2],
        ];
        for (const [desiredX, desiredY] of candidates) {
          const rect = { x: clamp(desiredX, margin, width - margin - labelWidth),
            y: clamp(desiredY, margin, height - margin - rowHeight), width: labelWidth, height: rowHeight };
          if (occupied.some((box) => overlaps(rect, box))) continue;
          occupied.push(rect);
          const textX = rect.x + 3;
          const textY = rect.y + rowHeight / 2;
          ctx.strokeText(text, textX, textY);
          ctx.fillText(text, textX, textY);
          break;
        }
      }
      ctx.restore();
    }

    instrumentScene(t, audio, gesture, camera, intensity, hands = [], metrics = {}, mirrorCamera = true) {
      const { ctx, width, height } = this;
      if (canDraw(camera)) {
        cover(ctx, camera, width, height, mirrorCamera);
        this.drawLiveInstrument(t, audio, camera, intensity, hands, metrics, mirrorCamera);
        return;
      }
      this.drawInstrumentBackdrop();
      const scale = Math.min(width, height);
      const bass = clamp(audio.bass ?? 0);
      const energy = clamp(audio.energy ?? 0);
      const beat = this.beat * intensity;
      const centerX = gesture.active ? lerp(width / 2, clamp(gesture.x ?? 0.5) * width, 0.22) : width / 2;
      const centerY = gesture.active ? lerp(height / 2, clamp(gesture.y ?? 0.5) * height, 0.23) : height / 2;
      const span = Math.min(width * 0.64, height * 1.42);
      const baseHeight = scale * 0.49;
      const barCount = Math.round(clamp(span / 5.7, 15, 95));
      const stride = span / (barCount - 1);
      const half = (barCount - 1) / 2;
      const frequency = Number(metrics.frequency);
      const volume = Number(metrics.volume);
      const speed = Number(metrics.speed);
      const bands = audio.bands || [];
      const waveform = audio.waveform || [];
      const gain = 0.38 + energy * 0.23 + bass * intensity * 0.24 + beat * 0.29;
      const pace = 2.6 + (Number.isFinite(speed) ? clamp(speed) * 2.8 : 0);
      const spectrum = this.instrumentSpectrum ??= new Float32Array(95);
      const signalLeft = centerX - span / 2;
      const signalRight = centerX + span / 2;
      const verticalRoom = Math.max(1, Math.min(centerY, height - centerY));
      const signalLimit = verticalRoom * 0.66;

      ctx.save();
      for (let index = 0; index < barCount; index += 1) {
        const offset = (index - half) / Math.max(1, half);
        const position = Math.abs(offset);
        const bin = Math.min(31, Math.floor(position * 28.5));
        const windowStart = Math.floor(index * waveform.length / barCount);
        const windowEnd = Math.floor((index + 1) * waveform.length / barCount);
        let samplePeak = 0;
        for (let sample = windowStart; sample < windowEnd; sample += 1) {
          samplePeak = Math.max(samplePeak, Math.abs(waveform[sample]));
        }
        const signal = clamp(Math.max(bands[bin] || 0, samplePeak * 3.2));
        const ribs = 0.59 + 0.41 * Math.sin(t * pace + index * 0.69) ** 2;
        const falloff = 0.2 + 0.8 * Math.pow(1 - position, 2.05);
        const amplitude = baseHeight * falloff * gain * (ribs + signal * 0.38);
        const central = 1 + 0.8 * Math.exp(-position * position * 130);
        spectrum[index] = signalLimit * Math.tanh(Math.max(3, amplitude * central) / (2 * signalLimit));
      }

      const trace = ctx.createLinearGradient(signalLeft, 0, signalRight, 0);
      trace.addColorStop(0, "rgba(122,212,228,.28)");
      trace.addColorStop(0.25, "#a1e7ed");
      trace.addColorStop(0.5, "#fff5df");
      trace.addColorStop(0.75, "#a1e7ed");
      trace.addColorStop(1, "rgba(122,212,228,.28)");

      ctx.lineWidth = 1;
      ctx.strokeStyle = trace;
      ctx.globalAlpha = 0.13 + energy * 0.13;
      for (const direction of [-1, 1]) {
        ctx.beginPath();
        for (let index = 0; index < barCount; index += 4) {
          const x = signalLeft + index * stride;
          const y = centerY + spectrum[index] * direction * (1.35 + bass * 0.13);
          if (index === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      ctx.beginPath();
      for (let index = 0; index < barCount; index += 1) {
        const x = signalLeft + index * stride;
        const halfHeight = spectrum[index];
        ctx.moveTo(x, centerY - halfHeight);
        ctx.lineTo(x, centerY + halfHeight);
      }
      ctx.lineCap = "round";
      ctx.strokeStyle = "#69e0ed";
      ctx.lineWidth = Math.min(7, stride * 1.26);
      ctx.globalAlpha = 0.16 + energy * 0.11;
      ctx.stroke();
      ctx.strokeStyle = trace;
      ctx.lineWidth = clamp(stride * 0.44, 1, 2.6);
      ctx.globalAlpha = 0.96;
      ctx.stroke();

      ctx.globalAlpha = 0.23;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(signalLeft, centerY);
      ctx.lineTo(signalRight, centerY);
      ctx.stroke();

      ctx.restore();
      const hasVoice = Number.isFinite(frequency) && frequency > 0;
      if (hasVoice) {
        const labels = [
          { text: `音量 ${Math.round(clamp(volume || 0) * 100)}%`, point: { x: signalLeft, y: centerY - baseHeight * 0.28 }, side: -1, row: -1 },
          { text: `速度 ${Math.max(0, speed || 0).toFixed(2)}`, point: { x: signalLeft, y: centerY + baseHeight * 0.23 }, side: -1, row: 1 },
          { text: `音高 ${Math.round(frequency)} 赫兹`, point: { x: signalRight, y: centerY - baseHeight * 0.22 }, side: 1, row: -1 },
        ];
        this.drawInstrumentReadouts(labels, [], 0);
      }
    }

    handMark(x, y, color, opacity, radius) {
      const { ctx } = this;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.globalAlpha = opacity;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, TAU);
      ctx.stroke();
      diamond(ctx, x, y, 2.3, 2.3);
      ctx.restore();
    }
  }

  window.SoundStage = SoundStage;
})();
