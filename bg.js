// Animated solarpunk Auckland harbour, drawn procedurally on a canvas.
// Static scenery is painted once into offscreen layers. Each frame only copies
// those layers and draws the few moving things, and all movement is scaled by
// elapsed time so speed stays the same at 30, 60 or 120 frames per second.
(function () {
    const canvas = document.getElementById('bg');
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const EXTRA = 90;                 // extra height on each layer for scroll parallax
    const TAU = Math.PI * 2;

    let dprCap = (coarse || window.innerWidth < 820) ? 1.5 : 2;
    let W, H, DPR, S, HY, landTop, cityR, edgeW;
    let back, mid, front;
    let clouds, haps, shimmer, turbines, roofRotors, hillRotor, boats, particles, towerTop;
    let builtW = 0, builtH = 0;

    // ---------- helpers ----------
    function rng(seed) {
        return function () {
            seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
            let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    const pick = (r, a) => a[Math.floor(r() * a.length)];
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

    function layer(h) {
        const c = document.createElement('canvas');
        c.width = Math.ceil(W * DPR);
        c.height = Math.ceil((h || H + EXTRA) * DPR);
        const x = c.getContext('2d');
        x.scale(DPR, DPR);
        return [c, x];
    }

    function rrect(x, px, py, w, h, rad) {
        x.beginPath();
        if (x.roundRect) x.roundRect(px, py, w, h, rad);
        else x.rect(px, py, w, h);
        x.fill();
    }

    function blob(x, cx, cy, rx, ry, a) {
        x.save();
        x.translate(cx, cy);
        x.scale(1, ry / rx);
        const g = x.createRadialGradient(0, 0, 0, 0, 0, rx);
        g.addColorStop(0, 'rgba(45, 60, 50,' + a + ')');
        g.addColorStop(1, 'rgba(45, 60, 50, 0)');
        x.fillStyle = g;
        x.beginPath();
        x.arc(0, 0, rx, 0, TAU);
        x.fill();
        x.restore();
    }

    function roundTree(x, r, tx, ty, s) {
        blob(x, tx + s * 0.4, ty + s * 0.15, s * 1.1, s * 0.4, 0.18);
        x.fillStyle = pick(r, ['#8fc08a', '#7fb67f', '#9cc995']);
        x.beginPath(); x.arc(tx, ty - s * 0.6, s, 0, TAU); x.fill();
        x.fillStyle = 'rgba(255, 255, 255, 0.18)';
        x.beginPath(); x.arc(tx - s * 0.3, ty - s * 0.85, s * 0.45, 0, TAU); x.fill();
    }

    function pohutukawa(x, r, tx, ty, s) {
        blob(x, tx + s * 0.3, ty + s * 0.1, s * 1.5, s * 0.4, 0.2);
        x.fillStyle = '#7a5d43';
        x.fillRect(tx - s * 0.1, ty - s * 0.7, s * 0.2, s * 0.7);
        for (let i = 0; i < 7; i++) {
            x.fillStyle = pick(r, ['#3f7d55', '#4c8a5d', '#558f60']);
            x.beginPath();
            x.ellipse(tx + (r() - 0.5) * s * 2.1, ty - s * (0.9 + r() * 0.5), s * (0.45 + r() * 0.3), s * (0.35 + r() * 0.2), 0, 0, TAU);
            x.fill();
        }
        x.fillStyle = '#d6483a';
        for (let i = 0; i < 10; i++) {
            x.beginPath();
            x.arc(tx + (r() - 0.5) * s * 2.2, ty - s * (0.7 + r() * 0.9), s * 0.09 + 0.6, 0, TAU);
            x.fill();
        }
    }

    function cabbageTree(x, r, tx, ty, s) {
        x.strokeStyle = '#9b8466';
        x.lineWidth = Math.max(1, s * 0.08);
        x.beginPath();
        x.moveTo(tx, ty);
        x.quadraticCurveTo(tx + s * 0.1, ty - s * 0.6, tx + s * 0.05, ty - s * 1.2);
        x.stroke();
        x.strokeStyle = '#5f9558';
        x.lineWidth = Math.max(0.8, s * 0.05);
        for (let i = 0; i < 11; i++) {
            const a = -Math.PI / 2 + (i / 10 - 0.5) * 2.6;
            x.beginPath();
            x.moveTo(tx + s * 0.05, ty - s * 1.2);
            x.lineTo(tx + s * 0.05 + Math.cos(a) * s * 0.45, ty - s * 1.2 + Math.sin(a) * s * 0.4);
            x.stroke();
        }
    }

    function flax(x, r, fx, fy, s) {
        x.strokeStyle = pick(r, ['#5d8a55', '#6b9a5d', '#4f7d4c']);
        x.lineWidth = Math.max(1, s * 0.09);
        for (let i = 0; i < 6; i++) {
            const lean = (i / 5 - 0.5) * s * 1.1;
            x.beginPath();
            x.moveTo(fx, fy);
            x.quadraticCurveTo(fx + lean * 0.3, fy - s * 0.7, fx + lean, fy - s * (0.8 + r() * 0.3));
            x.stroke();
        }
    }

    function solarPanel(x, px, py, w, h) {
        x.fillStyle = '#2f5d86';
        x.beginPath();
        x.moveTo(px, py);
        x.lineTo(px + w, py);
        x.lineTo(px + w - h * 0.4, py - h);
        x.lineTo(px + h * 0.4, py - h);
        x.closePath();
        x.fill();
        x.strokeStyle = 'rgba(190, 225, 245, 0.55)';
        x.lineWidth = 0.6;
        x.beginPath();
        x.moveTo(px + w / 2, py); x.lineTo(px + w / 2, py - h);
        x.moveTo(px + h * 0.2, py - h / 2); x.lineTo(px + w - h * 0.2, py - h / 2);
        x.stroke();
    }

    // ---------- scenery ----------
    function building(x, r, bx, base, bw, bh, near) {
        const walls = near
            ? ['#f6f1e6', '#ede7da', '#e5ece7', '#f2e9d8', '#e9e6ee', '#f3eee2']
            : ['#e6e9e2', '#e1e7e1', '#e8e5db'];
        const greens = near ? ['#6aa86f', '#7fb77a', '#5c9a63', '#8cc084'] : ['#a8c9a2', '#b5d1ad'];
        const top = base - bh;
        const rounded = r() < 0.25;

        blob(x, bx + bw * 0.75, base, bw * 0.75, 5, near ? 0.22 : 0.12);

        x.fillStyle = pick(r, walls);
        x.beginPath();
        if (rounded) {
            x.moveTo(bx, base);
            x.lineTo(bx, top + bw * 0.45);
            x.quadraticCurveTo(bx, top, bx + bw / 2, top);
            x.quadraticCurveTo(bx + bw, top, bx + bw, top + bw * 0.45);
            x.lineTo(bx + bw, base);
        } else {
            x.rect(bx, top, bw, bh);
        }
        x.fill();

        x.fillStyle = 'rgba(60, 75, 85, 0.07)';
        x.fillRect(bx + bw * 0.8, top + (rounded ? bw * 0.3 : 0), bw * 0.2, bh - (rounded ? bw * 0.3 : 0));

        // Window bands
        const start = top + (rounded ? bw * 0.45 : 7);
        for (let y = start; y < base - 6; y += near ? 9 : 7) {
            x.fillStyle = r() < 0.08 ? 'rgba(255, 205, 120, 0.7)' : (near ? 'rgba(85, 135, 165, 0.32)' : 'rgba(110, 150, 170, 0.22)');
            x.fillRect(bx + bw * 0.1, y, bw * 0.66, near ? 3.2 : 2.4);
        }

        if (near && bh > 50) {
            // Vertical garden
            if (r() < 0.4) {
                x.fillStyle = pick(r, greens);
                for (let y = start; y < base - 4; y += 5) {
                    x.beginPath();
                    x.ellipse(bx + bw * 0.1 + (r() - 0.5) * 3, y, 3, 2.4, 0, 0, TAU);
                    x.fill();
                }
            }
            // Terraces
            if (r() < 0.6) {
                const n = 1 + Math.floor(r() * 2);
                for (let i = 1; i <= n; i++) {
                    const ty = top + bh * (i / (n + 1));
                    x.fillStyle = 'rgba(130, 110, 90, 0.3)';
                    x.fillRect(bx - 2, ty, bw + 4, 2);
                    for (let p = bx; p < bx + bw; p += 6 + r() * 5) {
                        x.fillStyle = pick(r, greens);
                        x.beginPath();
                        x.arc(p, ty - 2, 2.6 + r() * 1.6, 0, TAU);
                        x.fill();
                    }
                }
            }
        }

        // Roof
        const roof = r();
        if (rounded || roof < 0.38) {
            for (let p = bx + 3; p < bx + bw - 2; p += 6) {
                x.fillStyle = pick(r, greens);
                x.beginPath();
                x.arc(p, top + (rounded ? bw * 0.12 : 0) - 1, 3.2 + r() * 2.5, 0, TAU);
                x.fill();
            }
            if (near && !rounded && r() < 0.5) roundTree(x, r, bx + bw * (0.25 + r() * 0.5), top - 2, 6 + r() * 3);
        } else if (roof < 0.8) {
            const n = Math.max(1, Math.floor(bw / 16));
            for (let i = 0; i < n; i++) {
                const pw = (bw - 4) / n - 2;
                if (near) solarPanel(x, bx + 2 + i * (bw - 4) / n, top, pw, 7);
                else { x.fillStyle = '#8ea9bf'; x.fillRect(bx + 2 + i * (bw - 4) / n, top - 4, pw, 4); }
            }
        } else {
            x.fillStyle = near ? 'rgba(160, 210, 222, 0.95)' : 'rgba(190, 218, 224, 0.9)';
            x.beginPath();
            x.arc(bx + bw / 2, top, bw * 0.34, Math.PI, 0);
            x.fill();
            x.strokeStyle = 'rgba(255, 255, 255, 0.75)';
            x.lineWidth = 1;
            x.beginPath();
            x.arc(bx + bw / 2, top, bw * 0.34, Math.PI * 1.15, Math.PI * 1.45);
            x.stroke();
        }

        if (near && !rounded && r() < 0.22) {
            const rx = bx + bw * 0.75;
            x.strokeStyle = '#9aa09b';
            x.lineWidth = 1.4;
            x.beginPath(); x.moveTo(rx, top); x.lineTo(rx, top - 20); x.stroke();
            roofRotors.push({ x: rx, y: top - 20, s: 8, w: 2.4 + r() * 1.6, a: r() * TAU });
        }
    }

    function skyTower(x, cx, base, th) {
        blob(x, cx + th * 0.05, base, th * 0.12, 5, 0.25);
        const shaftTop = base - th * 0.6;
        // Legs
        x.fillStyle = '#d8d6ce';
        x.beginPath();
        x.moveTo(cx - th * 0.05, base);
        x.lineTo(cx - th * 0.018, base - th * 0.1);
        x.lineTo(cx + th * 0.018, base - th * 0.1);
        x.lineTo(cx + th * 0.05, base);
        x.closePath();
        x.fill();
        // Shaft
        x.fillStyle = '#eeece6';
        x.beginPath();
        x.moveTo(cx - th * 0.022, base - th * 0.05);
        x.lineTo(cx - th * 0.016, shaftTop);
        x.lineTo(cx + th * 0.016, shaftTop);
        x.lineTo(cx + th * 0.022, base - th * 0.05);
        x.closePath();
        x.fill();
        x.fillStyle = 'rgba(60, 75, 85, 0.08)';
        x.fillRect(cx + th * 0.004, shaftTop, th * 0.014, th * 0.55);
        // Main pod
        const podY = base - th * 0.64;
        x.fillStyle = '#e9e7e0';
        rrect(x, cx - th * 0.06, podY - th * 0.025, th * 0.12, th * 0.05, th * 0.02);
        x.fillStyle = '#6f9fb8';
        x.fillRect(cx - th * 0.055, podY - th * 0.008, th * 0.11, th * 0.012);
        x.fillStyle = '#f4f2ec';
        rrect(x, cx - th * 0.07, podY + th * 0.018, th * 0.14, th * 0.012, th * 0.006);
        // Upper pod
        x.fillStyle = '#e9e7e0';
        rrect(x, cx - th * 0.035, base - th * 0.715, th * 0.07, th * 0.03, th * 0.012);
        x.fillStyle = '#6f9fb8';
        x.fillRect(cx - th * 0.03, base - th * 0.705, th * 0.06, th * 0.008);
        // Mast
        x.fillStyle = '#f1efe9';
        x.beginPath();
        x.moveTo(cx - th * 0.01, base - th * 0.715);
        x.lineTo(cx - 0.8, base - th);
        x.lineTo(cx + 0.8, base - th);
        x.lineTo(cx + th * 0.01, base - th * 0.715);
        x.closePath();
        x.fill();
        towerTop = { x: cx, y: base - th };
    }

    function rotor(c, t, oy, color, width, sx) {
        c.strokeStyle = color;
        c.lineWidth = width;
        c.lineCap = 'round';
        c.beginPath();
        for (let i = 0; i < 3; i++) {
            const a = t.a + i * TAU / 3;
            c.moveTo(t.x, t.y + oy);
            c.lineTo(t.x + Math.cos(a) * t.s * (sx || 1), t.y + oy + Math.sin(a) * t.s);
        }
        c.stroke();
        c.fillStyle = color;
        c.beginPath();
        c.arc(t.x, t.y + oy, width * 0.9, 0, TAU);
        c.fill();
    }

    function edgeX(y) {
        // Right edge of the city headland at a given height
        if (y < landTop) return -999;
        return cityR + edgeW * Math.sqrt(clamp((y - landTop) / (H - landTop), 0, 1));
    }

    function build() {
        DPR = Math.min(window.devicePixelRatio || 1, dprCap);
        W = window.innerWidth;
        H = window.innerHeight + (coarse ? 80 : 0);
        builtW = window.innerWidth;
        builtH = window.innerHeight;
        canvas.width = Math.ceil(W * DPR);
        canvas.height = Math.ceil(H * DPR);
        canvas.style.width = W + 'px';
        canvas.style.height = H + 'px';

        S = clamp(W / 1400, 0.55, 1.15);
        const U = Math.min(H, W * (H > W * 1.15 ? 1.3 : 0.95));   // height unit so tall phones do not stretch the city
        const portrait = H > W * 1.15;
        HY = H * (portrait ? 0.42 : 0.5);
        landTop = HY + U * 0.1;
        cityR = W * (portrait ? 0.46 : W < 900 ? 0.52 : 0.47);
        edgeW = W * 0.06;
        const r = rng(16039);
        roofRotors = [];
        turbines = [];

        // ---- Back layer: sky, sun, ranges, Rangitoto, harbour ----
        let x;
        [back, x] = layer();
        const sky = x.createLinearGradient(0, 0, 0, HY);
        sky.addColorStop(0, '#bfe0ee');
        sky.addColorStop(0.65, '#e3f0ee');
        sky.addColorStop(1, '#f6f1e2');
        x.fillStyle = sky;
        x.fillRect(0, 0, W, HY + 2);

        const sunX = W * 0.82, sunY = H * 0.17, sunR = 190 * S + 60;
        const sg = x.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunR);
        sg.addColorStop(0, 'rgba(255, 236, 170, 0.95)');
        sg.addColorStop(0.18, 'rgba(255, 228, 160, 0.7)');
        sg.addColorStop(1, 'rgba(255, 228, 160, 0)');
        x.fillStyle = sg;
        x.fillRect(sunX - sunR, sunY - sunR, sunR * 2, sunR * 2);

        // Waitakere ranges on the left horizon
        function ridge(color, x0, x1, amp, ph) {
            x.fillStyle = color;
            x.beginPath();
            x.moveTo(x0, HY + 2);
            for (let i = x0; i <= x1; i += 6) {
                const k = Math.sin(Math.PI * (i - x0) / (x1 - x0));
                x.lineTo(i, HY - k * amp * (0.75 + 0.25 * Math.sin(i * 0.02 + ph)));
            }
            x.lineTo(x1, HY + 2);
            x.fill();
        }
        ridge('#c9dcc3', -W * 0.05, W * 0.45, U * 0.06, 1);
        ridge('#b5cfae', -W * 0.1, W * 0.3, U * 0.045, 3);

        // North Shore strip with small houses
        x.fillStyle = '#c4dabd';
        x.beginPath();
        x.moveTo(W * 0.18, HY + 2);
        x.quadraticCurveTo(W * 0.4, HY - U * 0.014, W * 0.62, HY + 2);
        x.fill();
        for (let i = 0; i < W * 0.05; i++) {
            const hx = W * (0.22 + r() * 0.36);
            x.fillStyle = r() < 0.5 ? '#ece6d8' : (r() < 0.5 ? '#8ea9bf' : '#a7c9a0');
            x.fillRect(hx, HY - U * 0.006 - r() * 3, 2.5, 2);
        }

        // Rangitoto, the shield volcano in the harbour
        const rx = W * (W < 700 ? 0.74 : 0.76);
        const rw = Math.min(W * 0.5, 720);
        const rh = rw * 0.11;
        const L = rx - rw / 2;
        x.fillStyle = '#a5c49f';
        x.beginPath();
        x.moveTo(L, HY + 1.5);
        x.bezierCurveTo(L + rw * 0.25, HY - rh * 0.2, rx - rw * 0.2, HY - rh * 0.78, rx - rw * 0.06, HY - rh * 0.94);
        x.lineTo(rx - rw * 0.025, HY - rh * 0.88);
        x.lineTo(rx, HY - rh);
        x.lineTo(rx + rw * 0.03, HY - rh * 0.9);
        x.lineTo(rx + rw * 0.06, HY - rh * 0.94);
        x.bezierCurveTo(rx + rw * 0.2, HY - rh * 0.78, rx + rw * 0.25, HY - rh * 0.2, L + rw, HY + 1.5);
        x.fill();
        x.fillStyle = 'rgba(255, 255, 255, 0.16)';
        x.beginPath();
        x.moveTo(L + rw * 0.06, HY + 1);
        x.bezierCurveTo(L + rw * 0.25, HY - rh * 0.2, rx - rw * 0.2, HY - rh * 0.78, rx - rw * 0.06, HY - rh * 0.94);
        x.lineTo(rx - rw * 0.1, HY + 1);
        x.fill();
        x.fillStyle = '#93b88f';
        for (let i = 0; i < 40; i++) {
            const t = r();
            const px = L + rw * (0.12 + t * 0.76);
            const k = 1 - Math.abs(t - 0.5) * 2;
            x.beginPath();
            x.arc(px, HY - rh * k * (0.2 + r() * 0.55), 1.2 + r() * 1.6, 0, TAU);
            x.fill();
        }
        // Motutapu beside it
        x.fillStyle = '#b8d3b0';
        x.beginPath();
        x.moveTo(L + rw * 0.92, HY + 1.5);
        x.quadraticCurveTo(L + rw * 1.05, HY - rh * 0.28, L + rw * 1.2, HY + 1.5);
        x.fill();

        // Harbour
        const sea = x.createLinearGradient(0, HY, 0, H + EXTRA);
        sea.addColorStop(0, '#c6e6f0');
        sea.addColorStop(0.25, '#97d0e4');
        sea.addColorStop(0.7, '#6db4d6');
        sea.addColorStop(1, '#5aa5cc');
        x.fillStyle = sea;
        x.fillRect(0, HY + 1, W, H + EXTRA - HY);
        x.fillStyle = 'rgba(255, 255, 255, 0.7)';
        x.fillRect(0, HY + 1, W, 1);
        // Soft reflection of Rangitoto
        x.fillStyle = 'rgba(120, 170, 140, 0.18)';
        x.beginPath();
        x.ellipse(rx, HY + 3, rw * 0.4, rh * 0.3, 0, 0, TAU);
        x.fill();
        // Faint bands of calmer water
        for (let i = 0; i < 6; i++) {
            const y = HY + (H - HY) * (0.12 + i * 0.15);
            x.fillStyle = 'rgba(255, 255, 255, 0.07)';
            x.fillRect(0, y, W, 2 + i * 1.5);
        }

        // Floating offshore wind turbines
        const nt = Math.max(3, Math.floor(W / 240));
        for (let i = 0; i < nt; i++) {
            const tx = W * (0.5 + 0.48 * (i + 0.5) / nt) + (r() - 0.5) * 30;
            const ty = HY + U * (0.025 + r() * 0.06);
            const th = (16 + (ty - HY) * 0.55) * clamp(S * 1.3, 0.8, 1.3);
            x.fillStyle = '#e9c45a';
            x.beginPath();
            x.ellipse(tx, ty, th * 0.14, th * 0.04, 0, 0, TAU);
            x.fill();
            x.strokeStyle = '#f7f7f3';
            x.lineWidth = Math.max(1.2, th * 0.04);
            x.beginPath(); x.moveTo(tx, ty); x.lineTo(tx, ty - th); x.stroke();
            turbines.push({ x: tx, y: ty - th, s: th * 0.5, w: 0.9 + r() * 0.5, a: r() * TAU, lw: Math.max(1, th * 0.035) });
        }

        // ---- Mid layer: the city headland ----
        [mid, x] = layer();
        x.fillStyle = '#dfe8d2';
        x.beginPath();
        x.moveTo(0, landTop - U * 0.01);
        x.lineTo(cityR, landTop);
        for (let y = landTop; y <= H + EXTRA; y += 8) x.lineTo(edgeX(y), y);
        x.lineTo(0, H + EXTRA);
        x.closePath();
        x.fill();
        // Sea wall and a sandy edge
        x.strokeStyle = '#efe7d2';
        x.lineWidth = 3;
        x.beginPath();
        x.moveTo(0, landTop - U * 0.01);
        x.lineTo(cityR, landTop);
        for (let y = landTop; y <= H; y += 8) x.lineTo(edgeX(y), y);
        x.stroke();
        // Wharves
        x.fillStyle = '#f4f1ea';
        for (let i = 0; i < 3; i++) {
            const wy = landTop + H * (0.06 + i * 0.07);
            const wx = edgeX(wy);
            x.fillRect(wx - 2, wy, 26 * S + 14, 3);
        }
        // Waterfront road
        x.fillStyle = '#f7f6f1';
        x.fillRect(0, landTop + U * 0.06, cityR + edgeW * 0.4, U * 0.012 + 2);

        // Harbour bridge running out to the North Shore
        if (!portrait) {
        const ax = cityR * 0.9, ay = landTop + 1;
        const bxp = Math.min(W * 0.64, cityR + W * 0.2), byp = HY + 2;
        x.strokeStyle = '#a7b4b3';
        x.lineWidth = 1.2;
        for (let t = 0.1; t < 1; t += 0.1) {
            const px = ax + (bxp - ax) * t, py = ay + (byp - ay) * t;
            x.beginPath(); x.moveTo(px, py); x.lineTo(px, py + (1 - t) * 10 + 3); x.stroke();
        }
        x.strokeStyle = '#b9c4c2';
        x.lineWidth = 2.5;
        x.beginPath(); x.moveTo(ax, ay); x.lineTo(bxp, byp); x.stroke();
        x.lineWidth = 1.4;
        x.beginPath();
        x.moveTo(ax + (bxp - ax) * 0.25, ay + (byp - ay) * 0.25);
        x.quadraticCurveTo(ax + (bxp - ax) * 0.42, ay + (byp - ay) * 0.42 - U * 0.035, ax + (bxp - ax) * 0.6, ay + (byp - ay) * 0.6);
        x.stroke();
        }

        // Back row of towers
        const backBase = landTop + U * 0.012;
        for (let bx = -10; bx < cityR - 20;) {
            const bw = 18 + r() * 26;
            const bh = U * (0.05 + r() * 0.13) * (1 - 0.4 * bx / cityR);
            building(x, r, bx, backBase, bw, bh, false);
            bx += bw + 3 + r() * 10;
        }

        skyTower(x, cityR * 0.52, landTop + U * 0.03, Math.min(U * 0.44, 400));

        // Front row of towers
        const frontBase = landTop + U * 0.055;
        for (let bx = -6; bx < cityR - 10;) {
            if (Math.abs(bx + 20 - cityR * 0.52) < 28) { bx += 40; continue; }
            const bw = 28 + r() * 40;
            const bh = U * (0.04 + r() * 0.12) * (1 - 0.35 * bx / cityR);
            if (r() < 0.15) { roundTree(x, r, bx + 14, frontBase, 8 + r() * 4); bx += 30; continue; }
            building(x, r, bx, frontBase, bw, bh, true);
            bx += bw + 5 + r() * 14;
        }
        // Waterfront trees
        for (let tx = 6; tx < cityR + edgeW * 0.2; tx += 18 + r() * 22) {
            if (r() < 0.6) pohutukawa(x, r, tx, landTop + U * 0.1 + r() * 6, 7 + r() * 4);
            else roundTree(x, r, tx, landTop + U * 0.1 + r() * 6, 6 + r() * 3);
        }

        // Low-rise streets running down to the foreground
        const roadY = landTop + U * 0.06;
        for (let y = roadY + U * 0.05; y < H * 0.93; y += U * 0.045 + (y - roadY) * 0.08) {
            const k = 0.7 + (y - roadY) / (H - roadY) * 0.9;
            x.fillStyle = 'rgba(255, 255, 255, 0.55)';
            x.fillRect(0, y + 2, edgeX(y) - 6, 1.5);
            for (let hx = 4 + r() * 10; hx < edgeX(y) - 22 * k; ) {
                const roll = r();
                if (roll < 0.3) {
                    roundTree(x, r, hx + 6 * k, y, (5 + r() * 3) * k);
                    hx += 16 * k;
                } else if (roll < 0.36) {
                    pohutukawa(x, r, hx + 6 * k, y, 6 * k);
                    hx += 18 * k;
                } else {
                    const hw = (14 + r() * 10) * k, hh = (8 + r() * 5) * k;
                    blob(x, hx + hw * 0.7, y, hw * 0.7, 3, 0.18);
                    x.fillStyle = pick(r, ['#f3eee2', '#ebe5d6', '#e4ebe5', '#f1e6d4']);
                    x.fillRect(hx, y - hh, hw, hh);
                    x.fillStyle = 'rgba(85, 135, 165, 0.3)';
                    x.fillRect(hx + hw * 0.18, y - hh * 0.6, hw * 0.22, hh * 0.3);
                    x.fillRect(hx + hw * 0.58, y - hh * 0.6, hw * 0.22, hh * 0.3);
                    x.fillStyle = r() < 0.5 ? '#c9b9a0' : '#a9c49f';
                    x.beginPath();
                    x.moveTo(hx - 2, y - hh);
                    x.lineTo(hx + hw / 2, y - hh - hw * 0.3);
                    x.lineTo(hx + hw + 2, y - hh);
                    x.fill();
                    if (r() < 0.6) {
                        x.fillStyle = '#2f5d86';
                        x.beginPath();
                        x.moveTo(hx + hw * 0.08, y - hh - 1);
                        x.lineTo(hx + hw * 0.42, y - hh - hw * 0.25);
                        x.lineTo(hx + hw * 0.42, y - hh - hw * 0.12);
                        x.lineTo(hx + hw * 0.22, y - hh - 1);
                        x.fill();
                    }
                    hx += hw + (3 + r() * 6) * k;
                }
            }
        }

        // ---- Front layer: a grassy volcanic cone and park ----
        [front, x] = layer();
        const fy = H * 0.9;
        const hillTop = H * 0.79;
        const gg = x.createLinearGradient(0, hillTop, 0, H);
        gg.addColorStop(0, '#c4dfae');
        gg.addColorStop(1, '#a4cc90');
        x.fillStyle = gg;
        x.beginPath();
        x.moveTo(0, H + EXTRA);
        x.lineTo(0, fy);
        x.bezierCurveTo(W * 0.3, fy + H * 0.012, W * 0.55, fy - H * 0.02, W * 0.72, H * 0.83);
        x.quadraticCurveTo(W * 0.84, hillTop - H * 0.01, W * 0.9, hillTop);
        x.quadraticCurveTo(W * 0.93, hillTop + H * 0.012, W * 0.96, hillTop);
        x.quadraticCurveTo(W * 0.98, hillTop - H * 0.004, W, hillTop + H * 0.004);
        x.lineTo(W, H + EXTRA);
        x.closePath();
        x.fill();
        // Old terraces on the cone
        x.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        x.lineWidth = 2;
        for (let i = 1; i <= 3; i++) {
            x.beginPath();
            x.moveTo(W * (0.7 + i * 0.02), H * 0.84 + i * H * 0.012);
            x.quadraticCurveTo(W * 0.88, hillTop + i * H * 0.02, W, hillTop + i * H * 0.022);
            x.stroke();
        }
        // Edge highlight
        x.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        x.lineWidth = 1.5;
        x.beginPath();
        x.moveTo(0, fy);
        x.bezierCurveTo(W * 0.3, fy + H * 0.012, W * 0.55, fy - H * 0.02, W * 0.72, H * 0.83);
        x.stroke();
        // Winding path
        x.strokeStyle = '#f7f5ee';
        x.lineWidth = Math.max(4, 7 * S);
        x.lineCap = 'round';
        x.beginPath();
        x.moveTo(W * 0.05, H + 20);
        x.bezierCurveTo(W * 0.3, H * 0.94, W * 0.55, H * 0.98, W * 0.78, H * 0.86);
        x.quadraticCurveTo(W * 0.86, H * 0.82, W * 0.93, hillTop + H * 0.01);
        x.stroke();
        // Community solar on the slope
        for (let i = 0; i < 4; i++) {
            const px = W * 0.6 + i * 22 * S + 10;
            const py = H * 0.9 - i * 3;
            blob(x, px + 10, py + 2, 14, 3, 0.15);
            solarPanel(x, px, py, 18 * S + 8, 8 * S + 4);
        }
        // Small wind turbine on the cone
        const hx = W * 0.95, hy = hillTop + 1;
        const hh = 46 * S + 16;
        x.strokeStyle = '#f2f2ee';
        x.lineWidth = 2.2;
        x.beginPath(); x.moveTo(hx, hy); x.lineTo(hx, hy - hh); x.stroke();
        hillRotor = { x: hx, y: hy - hh, s: hh * 0.5, w: 1.1, a: 0 };
        // Trees and flax
        for (let tx = 10; tx < W; tx += 40 + r() * 70) {
            const base = tx < W * 0.72 ? fy + 12 + r() * (H - fy) * 0.6 : H * 0.88 + r() * H * 0.08;
            const k = r();
            if (k < 0.35) pohutukawa(x, r, tx, base, 10 + r() * 6);
            else if (k < 0.6) cabbageTree(x, r, tx, base, 18 + r() * 10);
            else if (k < 0.8) roundTree(x, r, tx, base, 9 + r() * 5);
            else flax(x, r, tx, base, 12 + r() * 8);
        }
        for (let i = 0; i < W / 5; i++) {
            x.fillStyle = pick(r, ['#f6c85f', '#ffffff', '#f08a6c', '#ffe28a', '#c98bd6']);
            const px = r() * W;
            const py = (px < W * 0.72 ? fy + 8 : H * 0.86) + r() * (H * 0.1);
            x.beginPath(); x.arc(px, py, 1.2 + r() * 1.1, 0, TAU); x.fill();
        }

        // ---- Moving things ----
        clouds = [];
        const nc = Math.max(3, Math.ceil(W / 300));
        for (let i = 0; i < nc; i++) clouds.push(makeCloud(r, r() * W, H * (0.05 + r() * 0.3)));

        shimmer = [];
        const ns = Math.min(70, Math.floor(W / 18));
        for (let i = 0; i < ns; i++) {
            const y = HY + 6 + Math.pow(r(), 0.8) * (H - HY - 10);
            let px = r() * W;
            if (px < edgeX(y) + 10) px = edgeX(y) + 10 + r() * (W - edgeX(y));
            const k = (y - HY) / (H - HY);
            shimmer.push({ x: px, y, l: 5 + k * 22 * S + r() * 8, ph: r() * TAU, f: 0.8 + r() * 0.8 });
        }

        boats = [];
        const nb = Math.max(3, Math.floor(W / 330));
        for (let i = 0; i < nb; i++) {
            const y = HY + (H * 0.86 - HY) * (0.12 + r() * 0.8);
            const k = 0.45 + (y - HY) / (H - HY);
            boats.push({
                y, k, type: r() < 0.3 ? 'ferry' : 'sail',
                x: Math.max(edgeX(y), 0) + r() * (W - Math.max(edgeX(y), 0)),
                v: (6 + r() * 10) * k * S + 3,
                bob: r() * TAU
            });
        }

        haps = [
            { type: 'airship', x: W * 0.15, y: H * 0.13, v: 7, ph: 0 },
            { type: 'balloon', x: W * 0.62, y: H * 0.075, v: 2.5, ph: 1.7 },
            { type: 'hale', x: W * 0.4, y: H * 0.24, v: -14, ph: 3.1 },
            { type: 'wing', x: W * 0.9, y: H * 0.05, v: 9, ph: 4.4 }
        ];
        if (W < 600) haps[3].y = H * 0.035;

        particles = [];
        const np = Math.min(36, Math.floor(W / 32));
        for (let i = 0; i < np; i++) {
            particles.push({
                x: r() * W, y: H * (0.55 + r() * 0.45), s: 1 + r() * 2, v: 8 + r() * 14,
                ph: r() * TAU, leaf: r() < 0.4, c: pick(r, ['#f6d365', '#ffe9a6', '#9ccc8c', '#7fb77a'])
            });
        }
    }

    function makeCloud(r, cx, cy) {
        const s = (26 + r() * 36) * clamp(S * 1.2, 0.7, 1.2);
        const w = s * 4;
        const cc = document.createElement('canvas');
        cc.width = Math.ceil(w * DPR);
        cc.height = Math.ceil(s * 1.6 * DPR);
        const cx2 = cc.getContext('2d');
        cx2.scale(DPR, DPR);
        cx2.fillStyle = 'rgba(255, 255, 255, 0.85)';
        cx2.beginPath();
        cx2.ellipse(w / 2, s * 1.15, s * 1.6, s * 0.4, 0, 0, TAU);
        cx2.ellipse(w / 2 - s * 0.6, s * 0.95, s * 0.7, s * 0.45, 0, 0, TAU);
        cx2.ellipse(w / 2 + s * 0.4, s * 0.8, s * 0.8, s * 0.55, 0, 0, TAU);
        cx2.fill();
        return { img: cc, w, h: s * 1.6, x: cx, y: cy, v: 5 + r() * 7 };
    }

    // ---------- high altitude platform stations ----------
    // Aircraft are drawn as a plan view tilted towards the viewer. x runs along the
    // direction of flight and sp along the wingspan, which recedes up and to the right.
    function wp(x, sp) { return { x: x - sp * 0.3, y: sp * 0.26 }; }

    function wingPanel(sp0, sp1, back, front, small) {
        const a = wp(front, sp0), b = wp(front, sp1), c = wp(back, sp1), d = wp(back, sp0);
        ctx.fillStyle = small ? '#e6eae8' : '#2f5d86';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#eef2f4';
        ctx.lineWidth = 0.9;
        ctx.stroke();
        if (small) return;
        // Ribs between the solar cells and a white leading edge
        ctx.strokeStyle = 'rgba(205, 228, 244, 0.7)';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        for (let sp = Math.ceil(sp0 / 9) * 9; sp < sp1; sp += 9) {
            const f = wp(front, sp), r = wp(back, sp);
            ctx.moveTo(f.x, f.y); ctx.lineTo(r.x, r.y);
        }
        ctx.stroke();
        ctx.strokeStyle = '#f7f9f8';
        ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }

    function fuselage(x0, x1, r) {
        ctx.fillStyle = '#f3f5f4';
        ctx.beginPath();
        ctx.moveTo(x0, -r * 0.4);
        ctx.lineTo(x1 - 6, -r);
        ctx.quadraticCurveTo(x1 + 1, -r, x1 + 1, 0);
        ctx.quadraticCurveTo(x1 + 1, r, x1 - 6, r);
        ctx.lineTo(x0, r * 0.4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(60, 75, 85, 0.12)';
        ctx.fillRect(x0, 0, x1 - x0 - 4, r * 0.6);
    }

    function prop(x, sp, t, len) {
        const p = wp(x, sp);
        ctx.fillStyle = '#dfe3e2';
        ctx.beginPath(); ctx.ellipse(p.x + 1.5, p.y, 2.2, 1.1, 0, 0, TAU); ctx.fill();
        const k = Math.abs(Math.sin(t * 0.045));
        ctx.fillStyle = 'rgba(120, 130, 135, 0.55)';
        ctx.beginPath(); ctx.ellipse(p.x + 3.6, p.y, 0.8, len * (0.35 + 0.65 * k), 0, 0, TAU); ctx.fill();
    }

    function pulse(cx, cy, t, ph, size) {
        for (let k = 0; k < 2; k++) {
            const p = ((t * 0.00025 + ph + k * 0.5) % 1);
            ctx.strokeStyle = 'rgba(31, 111, 139,' + (0.22 * (1 - p)).toFixed(3) + ')';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.ellipse(cx, cy + 6 + p * size * 0.9, size * (0.3 + p * 1.4), size * (0.08 + p * 0.3), 0, 0.15, Math.PI - 0.15);
            ctx.stroke();
        }
    }

    function drawHaps(h, t) {
        const s = clamp(S * 1.15, 0.6, 1.2);
        const bobY = h.y + Math.sin(t * 0.0006 + h.ph) * 3;
        ctx.save();
        ctx.translate(h.x, bobY);
        if (h.type === 'airship') {
            // Lighter than air: solar stratospheric airship
            pulse(0, 18 * s, t, h.ph, 40 * s);
            ctx.scale(s, s);
            ctx.fillStyle = '#f4efe2';
            ctx.beginPath(); ctx.ellipse(0, 0, 62, 15, 0, 0, TAU); ctx.fill();
            ctx.fillStyle = 'rgba(60, 75, 85, 0.08)';
            ctx.beginPath(); ctx.ellipse(0, 5, 58, 9, 0, 0, Math.PI); ctx.fill();
            ctx.fillStyle = '#2f5d86';
            ctx.beginPath(); ctx.ellipse(4, -7, 40, 6, 0, Math.PI, 0); ctx.fill();
            ctx.strokeStyle = 'rgba(190, 225, 245, 0.6)';
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            for (let i = -30; i <= 38; i += 8) { ctx.moveTo(i, -7); ctx.lineTo(i + 1, -12); }
            ctx.stroke();
            ctx.fillStyle = '#e3d8c2';
            ctx.beginPath(); ctx.moveTo(-54, -2); ctx.lineTo(-72, -14); ctx.lineTo(-68, 0); ctx.lineTo(-72, 12); ctx.lineTo(-54, 4); ctx.fill();
            ctx.fillStyle = '#d6dbdc';
            rrect(ctx, -10, 14, 20, 5, 2);
            ctx.fillStyle = '#9aa3a6';
            ctx.beginPath(); ctx.ellipse(-74, 0, 1.4, 6 * Math.abs(Math.sin(t * 0.03)) + 1, 0, 0, TAU); ctx.fill();
        } else if (h.type === 'balloon') {
            // Lighter than air: superpressure balloon with a solar payload
            pulse(0, 52 * s, t, h.ph, 34 * s);
            ctx.scale(s, s);
            ctx.fillStyle = '#f6f3ec';
            ctx.beginPath(); ctx.ellipse(0, 0, 22, 17, 0, 0, TAU); ctx.fill();
            ctx.strokeStyle = 'rgba(150, 160, 165, 0.45)';
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            for (let i = -2; i <= 2; i++) { ctx.moveTo(0, -17); ctx.quadraticCurveTo(i * 11, 0, 0, 17); }
            ctx.stroke();
            ctx.strokeStyle = '#b8bfc2';
            ctx.beginPath(); ctx.moveTo(0, 17); ctx.lineTo(0, 40); ctx.stroke();
            ctx.fillStyle = '#e6e9e8';
            rrect(ctx, -5, 40, 10, 9, 2);
            ctx.fillStyle = '#2f5d86';
            ctx.beginPath(); ctx.moveTo(-5, 43); ctx.lineTo(-17, 39); ctx.lineTo(-17, 44); ctx.lineTo(-5, 47); ctx.fill();
            ctx.beginPath(); ctx.moveTo(5, 43); ctx.lineTo(17, 39); ctx.lineTo(17, 44); ctx.lineTo(5, 47); ctx.fill();
            ctx.strokeStyle = '#9aa3a6';
            ctx.beginPath(); ctx.moveTo(0, 50); ctx.lineTo(0, 56); ctx.stroke();
        } else if (h.type === 'hale') {
            // Heavier than air: long-wing solar aircraft, seen from slightly above
            pulse(0, 12 * s, t, h.ph, 34 * s);
            ctx.scale(s * 1.25 * (h.v < 0 ? -1 : 1), s * 1.25);
            wingPanel(-66, 0, -4, 4);
            fuselage(-36, 24, 1.8);
            wingPanel(-14, 14, -36, -30, true);
            ctx.fillStyle = '#f3f5f4';
            ctx.beginPath(); ctx.moveTo(-36, 0); ctx.lineTo(-37, -10); ctx.lineTo(-32, -10); ctx.lineTo(-29, 0); ctx.fill();
            wingPanel(0, 66, -4, 4);
            prop(4, -22, t, 5);
            prop(4, 22, t + 7, 5);
        } else {
            // Heavier than air: solar flying wing with a row of propellers and hanging pods
            pulse(0, 14 * s, t, h.ph, 36 * s);
            ctx.scale(s * 1.1, s * 1.1);
            wingPanel(-90, 90, -6, 6);
            ctx.fillStyle = '#eef1f0';
            ctx.strokeStyle = '#c9cfcd';
            ctx.lineWidth = 0.6;
            for (let sp = -72; sp <= 72; sp += 36) {
                const p = wp(0, sp);
                ctx.fillRect(p.x - 0.6, p.y, 1.2, 9);
                ctx.beginPath(); ctx.ellipse(p.x, p.y + 12, 4.5, 2.6, 0, 0, TAU); ctx.fill(); ctx.stroke();
            }
            for (let sp = -81; sp <= 81; sp += 18) prop(6, sp, t + sp, 4);
        }
        ctx.restore();
    }

    // ---------- boats ----------
    function drawBoat(b, t, oy) {
        const k = b.k * clamp(S * 1.2, 0.7, 1.2);
        const y = b.y + oy + Math.sin(t * 0.002 + b.bob) * 0.8;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(b.x - 10 * k, y + 2 * k); ctx.lineTo(b.x - 34 * k, y + 0.5 * k);
        ctx.moveTo(b.x - 10 * k, y + 3.5 * k); ctx.lineTo(b.x - 30 * k, y + 6 * k);
        ctx.stroke();
        if (b.type === 'sail') {
            ctx.fillStyle = '#f7f6f1';
            ctx.beginPath();
            ctx.moveTo(b.x - 9 * k, y); ctx.lineTo(b.x + 10 * k, y); ctx.lineTo(b.x + 7 * k, y + 3.5 * k); ctx.lineTo(b.x - 7 * k, y + 3.5 * k);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.moveTo(b.x, y - 1); ctx.lineTo(b.x, y - 22 * k); ctx.lineTo(b.x + 10 * k, y - 2 * k); ctx.fill();
            ctx.fillStyle = '#eef3f1';
            ctx.beginPath(); ctx.moveTo(b.x - 1, y - 2); ctx.lineTo(b.x - 1, y - 17 * k); ctx.lineTo(b.x - 8 * k, y - 2 * k); ctx.fill();
        } else {
            ctx.fillStyle = '#f7f6f1';
            ctx.beginPath();
            ctx.moveTo(b.x - 16 * k, y); ctx.lineTo(b.x + 18 * k, y); ctx.lineTo(b.x + 14 * k, y + 5 * k); ctx.lineTo(b.x - 14 * k, y + 5 * k);
            ctx.fill();
            ctx.fillStyle = '#1f6f8b';
            ctx.fillRect(b.x - 14 * k, y + 2.5 * k, 28 * k, 1.2 * k);
            ctx.fillStyle = '#eef0ee';
            ctx.fillRect(b.x - 10 * k, y - 5 * k, 20 * k, 5 * k);
            ctx.fillStyle = '#2f5d86';
            ctx.fillRect(b.x - 11 * k, y - 6.5 * k, 22 * k, 1.6 * k);
            ctx.fillStyle = 'rgba(85, 135, 165, 0.5)';
            ctx.fillRect(b.x - 8 * k, y - 3.5 * k, 16 * k, 1.6 * k);
        }
    }

    // ---------- frame loop ----------
    let last = 0, slowFrames = 0, sampled = 0, downgraded = false;

    function frame(t) {
        let dt = last ? (t - last) / 1000 : 0;
        last = t;
        if (dt > 0.1) dt = 0.1;              // after a hidden tab, resume without a jump
        const move = !reduceMotion;

        // If a device struggles, render at 1x once and carry on
        if (move && !downgraded && dt > 0) {
            sampled++;
            if (dt > 0.028) slowFrames++;
            if (sampled === 120) {
                if (slowFrames > 50 && DPR > 1) { downgraded = true; dprCap = 1; build(); }
                sampled = 0; slowFrames = 0;
            }
        }

        const scroll = window.scrollY || 0;
        const offB = -Math.round(Math.min(scroll * 0.012, 30) * DPR) / DPR;
        const offM = -Math.round(Math.min(scroll * 0.035, 60) * DPR) / DPR;
        const offF = -Math.round(Math.min(scroll * 0.07, EXTRA) * DPR) / DPR;

        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        ctx.drawImage(back, 0, offB, W, H + EXTRA);

        for (const c of clouds) {
            if (move) { c.x += c.v * dt; if (c.x - c.w > W) c.x = -c.w; }
            ctx.drawImage(c.img, c.x - c.w / 2, c.y + offB - c.h / 2, c.w, c.h);
        }

        for (const h of haps) {
            if (move) {
                h.x += h.v * dt;
                if (h.x > W + 120) h.x = -120;
                if (h.x < -120) h.x = W + 120;
            }
            drawHaps({ type: h.type, x: h.x, y: h.y + offB, v: h.v, ph: h.ph }, t);
        }

        // Water shimmer
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.lineCap = 'round';
        for (const s of shimmer) {
            const a = 0.12 + 0.3 * (0.5 + 0.5 * Math.sin(t * 0.0012 * s.f + s.ph));
            ctx.globalAlpha = a;
            const dx = Math.sin(t * 0.0004 + s.ph) * 4;
            ctx.beginPath();
            ctx.moveTo(s.x + dx, s.y + offB);
            ctx.lineTo(s.x + dx + s.l, s.y + offB);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;

        for (const tb of turbines) {
            if (move) tb.a += tb.w * dt;
            rotor(ctx, tb, offB, '#f7f7f3', tb.lw);
        }

        // Boats sail out from behind the headland
        for (const b of boats) {
            if (move) {
                b.x += b.v * dt;
                if (b.x > W + 40) b.x = Math.max(edgeX(b.y) - 40, -40);
            }
            drawBoat(b, t, offB);
        }

        ctx.drawImage(mid, 0, offM, W, H + EXTRA);
        for (const rr of roofRotors) {
            if (move) rr.a += rr.w * dt;
            rotor(ctx, rr, offM, '#8a918c', 1.3);
        }
        if (towerTop) {
            ctx.fillStyle = 'rgba(232, 92, 70,' + (0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * 0.003))).toFixed(3) + ')';
            ctx.beginPath(); ctx.arc(towerTop.x, towerTop.y + offM, 1.8, 0, TAU); ctx.fill();
        }

        ctx.drawImage(front, 0, offF, W, H + EXTRA);
        if (move) hillRotor.a += hillRotor.w * dt;
        rotor(ctx, hillRotor, offF, '#f2f2ee', 1.8);

        // Drifting pollen and leaves
        for (const p of particles) {
            if (move) {
                p.x += (p.v + Math.sin(t * 0.001 + p.ph) * 8) * dt;
                p.y += (Math.sin(t * 0.0013 + p.ph) * 6 - 2) * dt;
                if (p.x > W + 10) p.x = -10;
                if (p.y < H * 0.45) p.y = H + 5;
            }
            ctx.fillStyle = p.c;
            ctx.globalAlpha = 0.75;
            ctx.beginPath();
            if (p.leaf) ctx.ellipse(p.x, p.y, p.s * 1.8, p.s * 0.8, t * 0.001 + p.ph, 0, TAU);
            else ctx.arc(p.x, p.y, p.s, 0, TAU);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        if (move) requestAnimationFrame(frame);
    }

    // Rebuild on real size changes only. Phones change height when the address bar
    // slides in and out, and rebuilding then is what caused the jumps.
    let resizeTimer;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            const dw = Math.abs(window.innerWidth - builtW);
            const dh = Math.abs(window.innerHeight - builtH);
            if (dw > 0 || dh > (coarse ? 160 : 0)) {
                build();
                if (reduceMotion) requestAnimationFrame(frame);
            }
        }, 200);
    });

    if (reduceMotion) {
        let queued = false;
        window.addEventListener('scroll', () => {
            if (queued) return;
            queued = true;
            requestAnimationFrame(tt => { queued = false; frame(tt); });
        }, { passive: true });
    }

    document.addEventListener('visibilitychange', () => { last = 0; });

    build();
    requestAnimationFrame(frame);
})();
