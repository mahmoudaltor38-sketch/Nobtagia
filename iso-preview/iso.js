/* Nobtagia — isometric view layer.
 * The game keeps its own logic, levels, sounds, texts, buttons and progression.
 * This file only changes how the emergency room is projected (tilted camera,
 * real depth, ground shadows) and how screen taps map back onto the room.
 */
(function () {
  var ISO = {
    on: false,
    scene: 'er',
    SX: 0.34,             // screen px per world px along the room's x axis
    SY: 0.60,             // ... and along the depth axis
    wallH: 190,           // back wall height, iso px
    MA: 1, KA: 0, TA: 0,
    tf: 1, sx: 0, sy: 0,
    e0: 0, f0: 0,
    zAx: 0, Efx: 0,
    roomCv: null, roomKey: '', roomU: 0, roomV: 0,
    stats: { text: 0, img: 0, rr: 0, off: 0, flat: 0 },
  };
  window.__ISO = ISO;

  function isoU(wx, wy) { return (wx - wy) * ISO.SX; }
  function isoV(wx, wy) { return (wx + wy) * ISO.SY; }
  ISO.isoU = isoU; ISO.isoV = isoV;

  function devU(u) { return ISO.e0 + u * ISO.MA * ISO.tf; }
  function devV(v) { return ISO.f0 + v * ISO.MA * ISO.tf; }
  ISO.devU = devU; ISO.devV = devV;
  function devOf(wx, wy) { return { x: devU(isoU(wx, wy)), y: devV(isoV(wx, wy)) }; }
  ISO.devOf = devOf;

  ISO.fit = function (zAx, Efx, P, B, K0) {
    ISO.zAx = zAx; ISO.Efx = Efx;
    var W = (zAx + Efx) * ISO.SX;
    var H = (zAx + Efx) * ISO.SY;
    ISO.MA = Math.min(P / W, (B - 96) / H) * (K0 || 1);
    ISO.KA = (P - W * ISO.MA) / 2 + Efx * ISO.SX * ISO.MA;
    ISO.TA = 96 + Math.max(0, (B - 96 - H * ISO.MA) / 2);
    return ISO.MA;
  };

  ISO.cam = function (ctx, tf, MA, sx, sy, scene) {
    ISO.tf = tf; ISO.scene = scene;
    ISO.on = scene === 'er';
    if (scene !== 'er') { ISO.e0 = sx; ISO.f0 = sy; ISO.sx = sx; ISO.sy = sy; ctx.setTransform(tf * MA, 0, 0, tf * MA, sx, sy); return; }
    var cv = ISO.canvas || ctx.canvas;
    var P = cv.clientWidth || cv.width / tf, B = cv.clientHeight || cv.height / tf;
    var zAx = ISO.zAx || 520, Efx = ISO.Efx || 680;
    var W = (zAx + Efx) * ISO.SX, H = (zAx + Efx) * ISO.SY;
    var ma = Math.min(P / W, (B - 96) / H) * (ISO.zoom || 1);
    var a = tf * ma * ISO.SX, b = tf * ma * ISO.SY;
    var e = tf * ((P - W * ma) / 2 + Efx * ISO.SX * ma);
    var f = tf * (96 + Math.max(0, (B - 96 - H * ma) / 2));
    ISO.MA = ma; ISO.KA = e / tf; ISO.TA = f / tf;
    ISO.e0 = e; ISO.f0 = f; ISO.sx = e; ISO.sy = f;
    ctx.setTransform(a, b, -a, b, e, f);
  };

  /* screen css px -> world */
  function inv(px, py) {
    var u = (px - ISO.sx / ISO.tf) / ISO.MA;
    var v = (py - ISO.sy / ISO.tf) / ISO.MA;
    return { u: u, v: v };
  }
  ISO.wx = function (px, py) {
    if (ISO.scene !== 'er') return (px - ISO.KA) / ISO.MA;
    var q = inv(px, py);
    return (q.u / ISO.SX + q.v / ISO.SY) / 2;
  };
  ISO.wy = function (px, py) {
    if (ISO.scene !== 'er') return (py - ISO.TA) / ISO.MA;
    var q = inv(px, py);
    return (q.v / ISO.SY - q.u / ISO.SX) / 2;
  };

  /* ---------- context interception ---------- */
  function isWorld(ctx2) {
    if (!ISO.on || ISO.scene !== 'er') { ISO.stats.off++; return false; }
    var m = ctx2.getTransform();
    if (Math.abs(m.b) < 1e-6) { ISO.stats.flat++; return false; }
    return true;
  }

  ISO.init = function (ctx, canvas) {
    ISO.ctx = ctx; ISO.canvas = canvas;
    var M = CanvasRenderingContext2D.prototype;
    var _drawImage = M.drawImage, _fillText = M.fillText, _strokeText = M.strokeText;
    var _roundRect = M.roundRect, _fillRect = M.fillRect, _rect = M.rect;

    function place(ctx2, ax, ay) {
      var m = ctx2.getTransform();
      var dx = m.a * ax + m.c * ay + m.e;
      var dy = m.b * ax + m.d * ay + m.f;
      var s = ISO.tf * ISO.MA;
      ctx2.setTransform(s, 0, 0, s, dx, dy);
    }

    ctx.drawImage = function (img, x, y, w, h) {
      if (!isWorld(this)) return _drawImage.apply(this, arguments);
      if (arguments.length === 3) {
        var iw = img.naturalWidth || img.width || 0, ih = img.naturalHeight || img.height || 0;
        if (!iw || !ih) return _drawImage.apply(this, arguments);
        ISO.stats.img++;
        this.save(); place(this, x + iw / 2, y + ih);
        _drawImage.call(this, img, -iw / 2, -ih, iw, ih);
        this.restore();
        return;
      }
      if (arguments.length < 5) return _drawImage.apply(this, arguments);
      ISO.stats.img++;
      this.save();
      place(this, x + w / 2, y + h);
      _drawImage.call(this, img, -w / 2, -h, w, h);
      this.restore();
    };

    ctx.fillText = function (t, x, y) {
      if (!isWorld(this)) return _fillText.apply(this, arguments);
      ISO.stats.text++;
      this.save(); place(this, x, y);
      _fillText.call(this, t, 0, 0);
      this.restore();
    };
    ctx.strokeText = function (t, x, y) {
      if (!isWorld(this)) return _strokeText.apply(this, arguments);
      this.save(); place(this, x, y);
      _strokeText.call(this, t, 0, 0);
      this.restore();
    };

    // Build a path whose filled result is an upright rect on screen: map the
    // wanted screen rect back into room space, so the later fill lands upright.
    function uprightQuad(ctx2, x, y, w, h) {
      var m = ctx2.getTransform();
      var s = ISO.tf * ISO.MA;
      var dx = m.a * x + m.c * y + m.e, dy = m.b * x + m.d * y + m.f;
      var det = m.a * m.d - m.b * m.c || 1;
      var ia = m.d / det, ib = -m.b / det, ic = -m.c / det, id = m.a / det;
      var cs = [[dx, dy], [dx + w * s, dy], [dx + w * s, dy + h * s], [dx, dy + h * s]];
      var pts = cs.map(function (p) {
        var X = p[0] - m.e, Y = p[1] - m.f;
        return [ia * X + ic * Y, ib * X + id * Y];
      });
      ctx2.beginPath();
      ctx2.moveTo(pts[0][0], pts[0][1]);
      for (var i = 1; i < 4; i++) ctx2.lineTo(pts[i][0], pts[i][1]);
      ctx2.closePath();
    }
    // Pills: one projected point (the rect's centre) positions the body, and the
    // game's own fillText uses that same centre, so body and words cannot drift.
    ctx.roundRect = function (x, y, w, h, r) {
      if (!isWorld(this)) return _roundRect.apply(this, arguments);
      ISO.stats.rr++;
      var m = this.getTransform();
      var s = ISO.tf * ISO.MA;
      var cx = m.a * (x + w / 2) + m.c * (y + h / 2) + m.e;
      var cy = m.b * (x + w / 2) + m.d * (y + h / 2) + m.f;
      var W = Math.abs(w) * s, H = Math.abs(h) * s;
      var rr = Math.max(0, Math.min(r * s, H / 2));
      this.save();
      this.setTransform(1, 0, 0, 1, 0, 0);
      this.beginPath();
      this.roundRect(cx - W / 2, cy - H / 2, W, H, rr);
      this.fill();
      this.restore();
      this.beginPath();   // the caller's own fill()/stroke() must not paint again
    };
    // rect() stays native: it is used for clipping paths, and remapping it
    // makes clip regions enormous (huge overdraw, frame time collapses).
    ctx.fillRect = function (x, y, w, h) {
      if (!isWorld(this)) return _fillRect.apply(this, arguments);
      var m = this.getTransform();
      var dx = m.a * x + m.c * y + m.e, dy = m.b * x + m.d * y + m.f;
      var s = ISO.tf * ISO.MA;
      this.save();
      this.setTransform(s, 0, 0, s, dx, dy);
      var out = _fillRect.call(this, 0, 0, w, h);
      this.restore();
      return out;
    };
  };

  /* ---------- helpers ---------- */
  function poly(ctx, pts, fill, stroke, lw) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  }
  function shade(hex, k) {
    var n = parseInt(hex.slice(1), 16);
    var r = Math.min(255, Math.max(0, ((n >> 16) & 255) * k)) | 0;
    var g = Math.min(255, Math.max(0, ((n >> 8) & 255) * k)) | 0;
    var b = Math.min(255, Math.max(0, (n & 255) * k)) | 0;
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  ISO.shade = shade;

  function foot(wx, wy, w, h) {
    return [devOf(wx, wy), devOf(wx + w, wy), devOf(wx + w, wy + h), devOf(wx, wy + h)];
  }
  ISO.foot = foot;

  /* ---------- room ---------- */
  ISO.ensureRoom = function () {
    var zAx = ISO.zAx, Efx = ISO.Efx;
    if (!zAx) return null;
    var key = [zAx, Efx, ISO.SX, ISO.SY, ISO.wallH].join('|');
    if (ISO.roomCv && ISO.roomKey === key) return ISO.roomCv;
    var Q = 1.4;
    var W = (zAx + Efx) * ISO.SX, H = (zAx + Efx) * ISO.SY;
    var uMin = -Efx * ISO.SX, vMin = -ISO.wallH;
    var cv = document.createElement('canvas');
    cv.width = Math.ceil(W * Q) + 4; cv.height = Math.ceil((H + ISO.wallH) * Q) + 4;
    var c = cv.getContext('2d');
    c.setTransform(Q, 0, 0, Q, (-uMin) * Q + 2, (-vMin) * Q + 2);
    drawRoomArt(c, zAx, Efx, W, H);
    ISO.roomCv = cv; ISO.roomKey = key; ISO.roomU = uMin; ISO.roomV = vMin;
    return cv;
  };

  function drawRoomArt(c, zAx, Efx, W, H) {
    var U = isoU, V = isoV, wh = ISO.wallH;
    var fl = [[U(0, 0), V(0, 0)], [U(zAx, 0), V(zAx, 0)], [U(zAx, Efx), V(zAx, Efx)], [U(0, Efx), V(0, Efx)]];

    // floor
    poly(c, fl, '#e9e2cf');
    c.save();
    c.beginPath(); c.moveTo(fl[0][0], fl[0][1]);
    for (var i = 1; i < 4; i++) c.lineTo(fl[i][0], fl[i][1]);
    c.closePath(); c.clip();
    var step = 40;
    c.strokeStyle = 'rgba(150,138,112,.20)'; c.lineWidth = 1;
    for (var wx = 0; wx <= zAx; wx += step) { c.beginPath(); c.moveTo(U(wx, 0), V(wx, 0)); c.lineTo(U(wx, Efx), V(wx, Efx)); c.stroke(); }
    for (var wy = 0; wy <= Efx; wy += step) { c.beginPath(); c.moveTo(U(0, wy), V(0, wy)); c.lineTo(U(zAx, wy), V(zAx, wy)); c.stroke(); }
    var lx = U(zAx * .42, Efx * .34), ly = V(zAx * .42, Efx * .34);
    var g = c.createRadialGradient(lx, ly, 10, lx, ly, (zAx + Efx) * .5);
    g.addColorStop(0, 'rgba(255,249,228,.60)');
    g.addColorStop(.5, 'rgba(255,246,216,.16)');
    g.addColorStop(1, 'rgba(60,54,40,.22)');
    c.fillStyle = g; c.fillRect(-W * 2, -H * 2, W * 4, H * 4);
    c.restore();

    // far walls
    function wall(ax, ay, bx, by, tint) {
      var p1 = [U(ax, ay), V(ax, ay)], p2 = [U(bx, by), V(bx, by)];
      poly(c, [[p1[0], p1[1]], [p2[0], p2[1]], [p2[0], p2[1] - wh], [p1[0], p1[1] - wh]], tint);
      poly(c, [[p1[0], p1[1] - wh * .40], [p2[0], p2[1] - wh * .40], [p2[0], p2[1]], [p1[0], p1[1]]], 'rgba(150,190,188,.55)');
      poly(c, [[p1[0], p1[1] - wh * .42], [p2[0], p2[1] - wh * .42], [p2[0], p2[1] - wh * .38], [p1[0], p1[1] - wh * .38]], 'rgba(255,255,255,.6)');
      poly(c, [[p1[0], p1[1] - wh], [p2[0], p2[1] - wh], [p2[0], p2[1] - wh + 9], [p1[0], p1[1] - wh + 9]], 'rgba(120,165,163,.85)');
      c.save(); c.strokeStyle = 'rgba(255,255,255,.30)'; c.lineWidth = 1;
      var len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      for (var d = 0; d < len; d += 34) {
        var t = d / len, x = p1[0] + (p2[0] - p1[0]) * t, y = p1[1] + (p2[1] - p1[1]) * t;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - wh * .40); c.stroke();
      }
      c.restore();
    }
    wall(0, 0, zAx, 0, '#cfe4e2');
    wall(0, 0, 0, Efx, '#c2dbd9');

    // entrance door on the right wall
    (function () {
      var p1 = [U(zAx * .60, 0), V(zAx * .60, 0)], p2 = [U(zAx * .80, 0), V(zAx * .80, 0)];
      var dh = wh * .80;
      poly(c, [[p1[0], p1[1]], [p2[0], p2[1]], [p2[0], p2[1] - dh], [p1[0], p1[1] - dh]], '#22403e');
      poly(c, [[p1[0], p1[1] - dh * .55], [p2[0], p2[1] - dh * .55], [p2[0], p2[1] - dh * .50], [p1[0], p1[1] - dh * .50]], 'rgba(180,220,215,.25)');
      var mx = (p1[0] + p2[0]) / 2, my = (p1[1] + p2[1]) / 2 - dh - 18;
      c.save();
      c.fillStyle = 'rgba(198,40,40,.95)';
      c.beginPath(); c.roundRect(mx - 46, my - 13, 92, 26, 7); c.fill();
      c.fillStyle = '#fff'; c.font = 'bold 15px system-ui,sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = 'rtl';
      c.fillText('طوارئ', mx, my + 1);
      c.restore();
    })();

    // wall clock on the left wall
    (function () {
      var cx = U(0, Efx * .26), cy = V(0, Efx * .26) - wh * .62;
      c.save();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(cx, cy, 17, 0, 7); c.fill();
      c.strokeStyle = '#9fb8b6'; c.lineWidth = 2.5; c.stroke();
      c.strokeStyle = '#33504f'; c.lineWidth = 1.8;
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx, cy - 10); c.moveTo(cx, cy); c.lineTo(cx + 7, cy + 4); c.stroke();
      c.restore();
    })();

    // notice board on the right wall
    (function () {
      var p1 = [U(zAx * .18, 0), V(zAx * .18, 0)], p2 = [U(zAx * .40, 0), V(zAx * .40, 0)];
      var top = wh * .58;
      poly(c, [[p1[0], p1[1] - top - 42], [p2[0], p2[1] - top - 42], [p2[0], p2[1] - top - 6], [p1[0], p1[1] - top - 6]], '#f6f8f3');
      poly(c, [[p1[0], p1[1] - top - 42], [p2[0], p2[1] - top - 42], [p2[0], p2[1] - top - 34], [p1[0], p1[1] - top - 34]], '#8fc98f');
    })();

    // contact shadow where the walls meet the floor
    c.save();
    var sg = c.createLinearGradient(0, V(0, 0) - 6, 0, V(0, 0) + 40);
    sg.addColorStop(0, 'rgba(35,45,40,.22)'); sg.addColorStop(1, 'rgba(35,45,40,0)');
    c.fillStyle = sg; poly(c, fl, null, null); c.fill();
    c.restore();
  }

  // device position of an iso-space point, taken from the live world transform
  function isoToDev(ctx, u, v) {
    var m = ctx.getTransform(), SX = ISO.SX, SY = ISO.SY;
    var a = (m.a - m.c) / (2 * SX);
    var b = (m.b - m.d) / (2 * SX);
    var c = (m.a + m.c) / (2 * SY);
    var d = (m.b + m.d) / (2 * SY);
    return { a: a, b: b, c: c, d: d, x: m.e + a * u + c * v, y: m.f + b * u + d * v };
  }

  ISO.room = function (ctx, zAx, Efx, scene) {
    if (scene !== 'er') return false;
    var cv = ISO.ensureRoom();
    if (!cv) return false;
    var Q = 1.4;
    var t = isoToDev(ctx, ISO.roomU, ISO.roomV);
    ctx.save();
    ctx.setTransform(t.a / Q, t.b / Q, t.c / Q, t.d / Q, t.x - 2 * t.a / Q, t.y - 2 * t.b / Q);
    ctx.drawImage(cv, 0, 0);
    ctx.restore();
    return true;
  };

  /* ---------- furniture ---------- */
  var PROP = {
    bed: { h: 34, top: '#ffffff', side: '#e3ebf0', accent: '#4fc3f7' },
    icu: { h: 40, top: '#fbfbfb', side: '#e0e6ea', accent: '#7e57c2' },
    desk: { h: 38, top: '#c7b3a8', side: '#a1887f', accent: '#d7ccc8' },
    chair: { h: 26, top: '#5c6bc0', side: '#3f51b5', accent: '#9fa8da' },
    bench: { h: 24, top: '#7986cb', side: '#5c6bc0', accent: '#c5cae9' },
    shelf: { h: 62, top: '#a1887f', side: '#8d6e63', accent: '#d7ccc8' },
    plant: { h: 52, top: '#81c784', side: '#66bb6a', accent: '#a5d6a7' },
    xray: { h: 64, top: '#eceff1', side: '#b0bec5', accent: '#90a4ae' },
    dental: { h: 44, top: '#e0f2f1', side: '#b2dfdb', accent: '#4db6ac' },
    coffee: { h: 38, top: '#6d4c41', side: '#5d4037', accent: '#a1887f' },
    rest: { h: 30, top: '#8d6e63', side: '#795548', accent: '#bcaaa4' },
    gen: { h: 54, top: '#78909c', side: '#607d8b', accent: '#b0bec5' },
    food: { h: 34, top: '#ffe0b2', side: '#ffcc80', accent: '#ffb74d' },
    table: { h: 32, top: '#c5a48a', side: '#a1785c', accent: '#e0c3a8' },
    wash: { h: 44, top: '#e3f2fd', side: '#bbdefb', accent: '#90caf9' },
    mask: { h: 44, top: '#eceff1', side: '#cfd8dc', accent: '#b0bec5' },
  };

  function inner(q, k) {
    var cx = (q[0].x + q[1].x + q[2].x + q[3].x) / 4, cy = (q[0].y + q[1].y + q[2].y + q[3].y) / 4;
    return q.map(function (p) { return { x: cx + (p.x - cx) * k, y: cy + (p.y - cy) * k }; });
  }

  ISO.prop = function (ctx, t) {
    var kind = PROP[t.kind] ? t.kind : 'desk';
    var P = PROP[kind];
    var m = ctx.getTransform();
    var sc = Math.hypot(m.a, m.b);
    var h = P.h * sc;
    function pt(wx, wy) { return { x: m.a * wx + m.c * wy + m.e, y: m.b * wx + m.d * wy + m.f }; }
    var q = [pt(t.x, t.y), pt(t.x + t.w, t.y), pt(t.x + t.w, t.y + t.h), pt(t.x, t.y + t.h)];
    var top = q.map(function (p) { return { x: p.x, y: p.y - h }; });
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // contact shadow
    poly(ctx, [[q[0].x, q[0].y], [q[1].x, q[1].y], [q[2].x, q[2].y], [q[3].x, q[3].y]], 'rgba(20,34,36,.18)');

    // visible side walls of the box (front-left and front-right)
    poly(ctx, [q[3], q[2], top[2], top[3]], shade(P.side, 0.78));
    poly(ctx, [q[2], q[1], top[1], top[2]], shade(P.side, 0.94));

    // top face
    poly(ctx, top, P.top, 'rgba(0,0,0,.14)', 1.2);

    if (kind === 'bed' || kind === 'icu') {
      // mattress inset, pillow at the head, blanket band
      var mat = inner(top, 0.80);
      poly(ctx, mat, '#fbfdff', 'rgba(150,170,185,.55)', 1);
      var head = inner([top[0], top[1], { x: (top[1].x + top[2].x) / 2, y: (top[1].y + top[2].y) / 2 }, { x: (top[0].x + top[3].x) / 2, y: (top[0].y + top[3].y) / 2 }], 0.92);
      poly(ctx, head, '#eef4f8', 'rgba(160,180,195,.5)', 1);
      var bl = inner([{ x: (mat[0].x + mat[3].x) / 2, y: (mat[0].y + mat[3].y) / 2 }, { x: (mat[1].x + mat[2].x) / 2, y: (mat[1].y + mat[2].y) / 2 }, mat[2], mat[3]], 0.99);
      poly(ctx, bl, P.accent);
      // head rail
      poly(ctx, [top[0], top[1], { x: top[1].x, y: top[1].y - h * 0.45 }, { x: top[0].x, y: top[0].y - h * 0.45 }], shade(P.side, 0.9));
    } else if (kind === 'desk' || kind === 'table' || kind === 'coffee' || kind === 'food') {
      var panel = inner(top, 0.86);
      poly(ctx, panel, shade(P.top, 0.92), 'rgba(120,95,80,.35)', 1);
      poly(ctx, [q[2], q[1], top[1], top[2]], P.accent || shade(P.side, 1.05));
    } else if (kind === 'chair' || kind === 'bench') {
      var seat = inner(top, 0.82);
      poly(ctx, seat, shade(P.top, 1.04), 'rgba(30,40,90,.35)', 1);
      poly(ctx, [top[0], top[1], { x: top[1].x, y: top[1].y - h * 0.8 }, { x: top[0].x, y: top[0].y - h * 0.8 }], P.side);
    } else if (kind === 'plant') {
      var c0 = inner(top, 0.45);
      ctx.fillStyle = '#4e7d52';
      ctx.beginPath();
      ctx.ellipse(c0[0].x, c0[0].y - h * 0.25, h * 0.5, h * 0.42, 0, 0, 7);
      ctx.fill();
      ctx.fillStyle = '#6faa72';
      ctx.beginPath();
      ctx.ellipse(c0[0].x - h * 0.18, c0[0].y - h * 0.45, h * 0.34, h * 0.3, 0, 0, 7);
      ctx.fill();
    } else {
      poly(ctx, inner(top, 0.8), P.accent || shade(P.top, 0.95), 'rgba(0,0,0,.12)', 1);
    }
    ctx.restore();
  };
})();
