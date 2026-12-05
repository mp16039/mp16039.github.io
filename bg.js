// Animated solarpunk background, drawn procedurally on a canvas.
(function () {
    const canvas = document.getElementById('bg');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let W, H, DPR, layers, clouds, turbines, roofRotors, particles, birds, airship;

    // Seeded random so the city looks the same on every visit
    function rng(seed) {
        return function () {
            seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
            let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function offscreen() {
        const c = document.createElement('canvas');
        c.width = W * DPR;
        c.height = (H + 120) * DPR;
        const x = c.getContext('2d');
        x.scale(DPR, DPR);
        return [c, x];
    }

    const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

    function hillY(x, base, amp, f1, f2, phase) {
        return base - amp * (0.6 * Math.sin(x * f1 + phase) + 0.4 * Math.sin(x * f2 + phase * 2.3));
    }

    function drawHills(x, color, base, amp, f1, f2, phase) {
        x.fillStyle = color;
        x.beginPath();
        x.moveTo(0, H + 120);
        for (let i = 0; i <= W; i += 6) x.lineTo(i, hillY(i, base, amp, f1, f2, phase));
        x.lineTo(W, H + 120);
        x.closePath();
        x.fill();
    }

    function leafCluster(x, r, cx, cy, size, greens) {
        for (let i = 0; i < 7; i++) {
            x.fillStyle = pick(r, greens);
            x.beginPath();
            x.ellipse(cx + (r() - 0.5) * size * 1.6, cy + (r() - 0.5) * size * 0.6,
                size * (0.35 + r() * 0.4), size * (0.3 + r() * 0.3), 0, 0, Math.PI * 2);
            x.fill();
        }
    }

    function drawBuilding(x, r, bx, by, bw, bh, far) {
        const walls = far ? ['#e6dccb', '#dfe7dc', '#ece1d0'] : ['#f3e4c9', '#ead2ae', '#dcc7a2', '#d3e3d1', '#f1dac4', '#e4d6ea'];
        const greens = far ? ['#a9c7a4', '#b9d3b0', '#9fbf9a'] : ['#5f9e6e', '#7bb37a', '#4c8a5d', '#8cc084', '#3f7d55'];
        const wall = pick(r, walls);
        const rounded = r() < 0.35;

        // Body
        x.fillStyle = wall;
        x.beginPath();
        if (rounded) {
            x.moveTo(bx, by + bh);
            x.lineTo(bx, by + bw * 0.5);
            x.arc(bx + bw / 2, by + bw * 0.5, bw / 2, Math.PI, 0);
            x.lineTo(bx + bw, by + bh);
        } else {
            x.rect(bx, by, bw, bh);
        }
        x.fill();

        // Shaded side
        x.fillStyle = 'rgba(80, 60, 40, 0.08)';
        x.fillRect(bx + bw * 0.78, by + (rounded ? bw * 0.5 : 0), bw * 0.22, bh);

        // Windows
        const cols = Math.max(2, Math.floor(bw / 14));
        const rows = Math.floor((bh - (rounded ? bw * 0.5 : 0) - 12) / 16);
        const gx = bw / cols;
        for (let c = 0; c < cols; c++) {
            for (let rr = 0; rr < rows; rr++) {
                const wx = bx + c * gx + gx * 0.28;
                const wy = by + bh - 12 - (rr + 1) * 16;
                if (r() < 0.12) continue;
                x.fillStyle = r() < 0.12 ? (far ? 'rgba(255, 214, 140, 0.5)' : '#ffd98a') : (far ? 'rgba(90, 120, 130, 0.18)' : 'rgba(60, 95, 110, 0.32)');
                x.beginPath();
                x.roundRect ? x.roundRect(wx, wy, gx * 0.44, 9, 2) : x.rect(wx, wy, gx * 0.44, 9);
                x.fill();
            }
        }

        // Terraces with plants
        if (!far && bh > 120 && r() < 0.7) {
            const n = 1 + Math.floor(r() * 3);
            for (let i = 1; i <= n; i++) {
                const ty = by + bh * (i / (n + 1));
                x.fillStyle = 'rgba(120, 95, 70, 0.35)';
                x.fillRect(bx - 3, ty, bw + 6, 3);
                for (let p = bx; p < bx + bw; p += 7 + r() * 6) leafCluster(x, r, p, ty - 3, 5 + r() * 3, greens);
            }
        }

        // Vines hanging from the roof edge
        if (!far && r() < 0.55) {
            const vines = 2 + Math.floor(r() * 4);
            for (let v = 0; v < vines; v++) {
                const vx = bx + r() * bw;
                const len = bh * (0.2 + r() * 0.45);
                x.strokeStyle = '#4f8a5b';
                x.lineWidth = 1.2;
                x.beginPath();
                x.moveTo(vx, by + (rounded ? bw * 0.35 : 0));
                x.quadraticCurveTo(vx + (r() - 0.5) * 10, by + len / 2, vx + (r() - 0.5) * 6, by + len);
                x.stroke();
                for (let k = 0; k < len; k += 6) {
                    x.fillStyle = pick(r, greens);
                    x.beginPath();
                    x.ellipse(vx + Math.sin(k) * 3, by + k + 4, 2.4, 1.6, r() * 3, 0, Math.PI * 2);
                    x.fill();
                }
            }
        }

        // Roof
        const roof = r();
        if (rounded) {
            leafCluster(x, r, bx + bw / 2, by + 4, bw * 0.3, greens);
        } else if (roof < 0.4) {
            // Rooftop garden with small trees
            for (let p = bx + 4; p < bx + bw - 2; p += 8) leafCluster(x, r, p, by - 3, 6 + r() * 4, greens);
            if (!far && r() < 0.6) {
                const tx = bx + bw * (0.2 + r() * 0.6);
                x.fillStyle = '#7a5a3c';
                x.fillRect(tx - 1.5, by - 16, 3, 14);
                leafCluster(x, r, tx, by - 20, 10, greens);
            }
        } else if (roof < 0.75) {
            // Solar panels
            const n = Math.max(1, Math.floor(bw / 18));
            for (let i = 0; i < n; i++) {
                const px = bx + 3 + i * (bw - 6) / n;
                const pw = (bw - 6) / n - 3;
                x.fillStyle = far ? '#9fb3c4' : '#2f5878';
                x.beginPath();
                x.moveTo(px, by);
                x.lineTo(px + pw, by);
                x.lineTo(px + pw - 4, by - 9);
                x.lineTo(px + 4, by - 9);
                x.closePath();
                x.fill();
                if (!far) {
                    x.strokeStyle = 'rgba(200, 230, 255, 0.5)';
                    x.lineWidth = 0.6;
                    x.beginPath();
                    x.moveTo(px + pw / 2, by);
                    x.lineTo(px + pw / 2, by - 9);
                    x.stroke();
                }
            }
        } else {
            // Glass dome
            x.fillStyle = far ? 'rgba(190, 220, 225, 0.7)' : 'rgba(150, 205, 215, 0.85)';
            x.beginPath();
            x.arc(bx + bw / 2, by, bw * 0.38, Math.PI, 0);
            x.fill();
            x.strokeStyle = 'rgba(255, 255, 255, 0.7)';
            x.lineWidth = 1;
            x.beginPath();
            x.arc(bx + bw / 2, by, bw * 0.38, Math.PI * 1.1, Math.PI * 1.4);
            x.stroke();
            if (!far) leafCluster(x, r, bx + bw / 2, by - 3, bw * 0.15, greens);
        }

        // Small rooftop wind rotor, animated later
        if (!far && !rounded && r() < 0.25) {
            roofRotors.push({ x: bx + bw * 0.8, y: by - 24, s: 9, speed: 0.03 + r() * 0.03, a: r() * 6 });
            x.strokeStyle = '#8b8f8a';
            x.lineWidth = 1.5;
            x.beginPath();
            x.moveTo(bx + bw * 0.8, by);
            x.lineTo(bx + bw * 0.8, by - 24);
            x.stroke();
        }
    }

    function drawTree(x, r, tx, ty, size) {
        const greens = ['#3f7d55', '#4c8a5d', '#5f9e6e', '#2f6b48', '#6aa972'];
        x.fillStyle = '#6b4f36';
        x.fillRect(tx - size * 0.08, ty - size * 0.9, size * 0.16, size * 0.9);
        for (let i = 0; i < 9; i++) {
            x.fillStyle = pick(r, greens);
            x.beginPath();
            x.arc(tx + (r() - 0.5) * size * 0.9, ty - size * (0.9 + r() * 0.7), size * (0.3 + r() * 0.25), 0, Math.PI * 2);
            x.fill();
        }
    }

    function build() {
        DPR = Math.min(window.devicePixelRatio || 1, 2);
        W = window.innerWidth;
        H = window.innerHeight;
        canvas.width = W * DPR;
        canvas.height = H * DPR;
        canvas.style.width = W + 'px';
        canvas.style.height = H + 'px';

        const r = rng(16039);
        roofRotors = [];
        turbines = [];
        const ground = H * 0.86;

        // Sky
        const [sky, sx] = offscreen();
        const g = sx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#fbeed6');
        g.addColorStop(0.45, '#f4f1e4');
        g.addColorStop(1, '#e3efe6');
        sx.fillStyle = g;
        sx.fillRect(0, 0, W, H + 120);

        // Far hills with turbines
        const [hills, hx] = offscreen();
        drawHills(hx, '#d5e4d3', H * 0.62, 26, 0.004, 0.011, 1.2);
        for (let i = 0; i < Math.max(4, Math.floor(W / 220)); i++) {
            const tx = (i + 0.5) * W / Math.max(4, Math.floor(W / 220)) + (r() - 0.5) * 60;
            const ty = hillY(tx, H * 0.62, 26, 0.004, 0.011, 1.2) + 2;
            const th = 38 + r() * 18;
            turbines.push({ x: tx, y: ty - th, s: th * 0.55, speed: 0.008 + r() * 0.01, a: r() * 6, layer: 'hills' });
            hx.strokeStyle = '#c4cfc6';
            hx.lineWidth = 2;
            hx.beginPath();
            hx.moveTo(tx, ty);
            hx.lineTo(tx, ty - th);
            hx.stroke();
        }
        drawHills(hx, '#c3dabf', H * 0.68, 20, 0.006, 0.013, 3.1);

        // Far city
        const [far, fx] = offscreen();
        for (let bx = -20; bx < W + 20;) {
            const bw = 26 + r() * 40;
            const bh = H * (0.12 + r() * 0.2);
            drawBuilding(fx, r, bx, ground - 30 - bh, bw, bh + 40, true);
            bx += bw + 4 + r() * 18;
        }
        fx.fillStyle = 'rgba(244, 241, 228, 0.35)';
        fx.fillRect(0, 0, W, H + 120);

        // Near city
        const [near, nx] = offscreen();
        for (let bx = -10; bx < W + 10;) {
            const bw = 44 + r() * 70;
            const bh = H * (0.14 + r() * 0.28);
            if (r() < 0.18) { bx += 30 + r() * 40; continue; }
            drawBuilding(nx, r, bx, ground - bh, bw, bh + 40, false);
            bx += bw + 8 + r() * 26;
        }
        // Sky bridges with plants between some towers
        nx.strokeStyle = 'rgba(110, 90, 70, 0.4)';
        nx.lineWidth = 3;
        for (let i = 0; i < W / 300; i++) {
            const y = ground - H * (0.12 + r() * 0.1);
            const x0 = r() * W;
            nx.beginPath();
            nx.moveTo(x0, y);
            nx.quadraticCurveTo(x0 + 45, y + 10, x0 + 90, y);
            nx.stroke();
        }

        // Foreground ground, trees and flowers
        const [front, frx] = offscreen();
        const gg = frx.createLinearGradient(0, ground, 0, H);
        gg.addColorStop(0, '#9cc58f');
        gg.addColorStop(1, '#7fb075');
        frx.fillStyle = gg;
        frx.beginPath();
        frx.moveTo(0, H + 120);
        for (let i = 0; i <= W; i += 8) frx.lineTo(i, ground + 6 * Math.sin(i * 0.01));
        frx.lineTo(W, H + 120);
        frx.fill();
        // River with a light shimmer
        frx.fillStyle = '#a9d3d6';
        frx.beginPath();
        frx.moveTo(0, H * 0.95);
        frx.bezierCurveTo(W * 0.3, H * 0.9, W * 0.6, H * 0.98, W, H * 0.93);
        frx.lineTo(W, H * 0.97);
        frx.bezierCurveTo(W * 0.6, H * 1.02, W * 0.3, H * 0.94, 0, H * 0.99);
        frx.fill();
        for (let tx = 10; tx < W; tx += 50 + r() * 90) drawTree(frx, r, tx, ground + 18 + r() * 20, 16 + r() * 14);
        for (let i = 0; i < W / 4; i++) {
            frx.fillStyle = pick(r, ['#f6c85f', '#f08a6c', '#ffffff', '#c98bd6', '#ffe28a']);
            frx.beginPath();
            frx.arc(r() * W, ground + 10 + r() * (H - ground), 1.4 + r() * 1.2, 0, Math.PI * 2);
            frx.fill();
        }

        layers = [
            { c: sky, p: 0 },
            { c: hills, p: 0.02, turbines: true },
            { c: far, p: 0.04 },
            { c: near, p: 0.07, rotors: true },
            { c: front, p: 0.1 }
        ];

        clouds = Array.from({ length: Math.ceil(W / 260) }, () => ({
            x: r() * W, y: H * (0.06 + r() * 0.3), s: 30 + r() * 40, v: 0.08 + r() * 0.12
        }));

        particles = Array.from({ length: Math.min(90, Math.floor(W / 14)) }, () => ({
            x: r() * W, y: r() * H, s: 1 + r() * 2.5, v: 0.15 + r() * 0.35,
            ph: r() * 6, leaf: r() < 0.35, c: pick(r, ['#f6d365', '#ffe9a6', '#9ccc8c', '#7fb77a'])
        }));

        birds = Array.from({ length: 5 }, () => ({
            x: r() * W, y: H * (0.12 + r() * 0.2), v: 0.4 + r() * 0.3, ph: r() * 6, s: 4 + r() * 3
        }));

        airship = { x: -160, y: H * 0.2, v: 0.25 };
    }

    function drawCloud(c) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.beginPath();
        ctx.ellipse(c.x, c.y, c.s * 1.6, c.s * 0.45, 0, 0, Math.PI * 2);
        ctx.ellipse(c.x - c.s * 0.6, c.y - c.s * 0.2, c.s * 0.7, c.s * 0.45, 0, 0, Math.PI * 2);
        ctx.ellipse(c.x + c.s * 0.4, c.y - c.s * 0.35, c.s * 0.8, c.s * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    function drawRotor(t, color, width) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        for (let i = 0; i < 3; i++) {
            const a = t.a + i * Math.PI * 2 / 3;
            ctx.beginPath();
            ctx.moveTo(t.x, t.y);
            ctx.lineTo(t.x + Math.cos(a) * t.s, t.y + Math.sin(a) * t.s);
            ctx.stroke();
        }
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(t.x, t.y, width, 0, Math.PI * 2);
        ctx.fill();
    }

    function drawAirship(a, time) {
        ctx.save();
        ctx.translate(a.x, a.y + Math.sin(time * 0.001) * 4);
        ctx.fillStyle = '#f3e1c2';
        ctx.beginPath();
        ctx.ellipse(0, 0, 60, 17, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2f5878';
        ctx.beginPath();
        ctx.ellipse(0, -8, 40, 6, 0, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = '#c9a77c';
        ctx.fillRect(-14, 16, 28, 9);
        ctx.fillStyle = '#5f9e6e';
        for (let i = -12; i <= 10; i += 6) {
            ctx.beginPath();
            ctx.arc(i + 2, 16, 3, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.strokeStyle = '#b89c78';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-10, 12); ctx.lineTo(-14, 16);
        ctx.moveTo(10, 12); ctx.lineTo(14, 16);
        ctx.stroke();
        ctx.fillStyle = '#e6cfa8';
        ctx.beginPath();
        ctx.moveTo(-58, 0); ctx.lineTo(-72, -12); ctx.lineTo(-72, 12);
        ctx.fill();
        ctx.restore();
    }

    function frame(time) {
        const scroll = window.scrollY || 0;
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        ctx.clearRect(0, 0, W, H);

        // Sky
        ctx.drawImage(layers[0].c, 0, 0, W, H + 120);

        // Sun with a slow glow
        const sunX = W * 0.8, sunY = H * 0.2;
        const glow = 1 + 0.05 * Math.sin(time * 0.0008);
        const sg = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 160 * glow);
        sg.addColorStop(0, 'rgba(255, 226, 150, 0.95)');
        sg.addColorStop(0.25, 'rgba(255, 214, 140, 0.55)');
        sg.addColorStop(1, 'rgba(255, 214, 140, 0)');
        ctx.fillStyle = sg;
        ctx.fillRect(sunX - 200, sunY - 200, 400, 400);

        clouds.forEach(c => {
            if (!reduceMotion) { c.x += c.v; if (c.x - c.s * 2 > W) c.x = -c.s * 2; }
            drawCloud(c);
        });

        if (!reduceMotion) { airship.x += airship.v; if (airship.x > W + 160) airship.x = -160; }
        drawAirship(airship, time);

        ctx.strokeStyle = 'rgba(70, 70, 70, 0.55)';
        ctx.lineWidth = 1.3;
        birds.forEach(b => {
            if (!reduceMotion) { b.x += b.v; if (b.x > W + 20) b.x = -20; }
            const f = Math.sin(time * 0.008 + b.ph) * b.s * 0.6;
            ctx.beginPath();
            ctx.moveTo(b.x - b.s, b.y - f);
            ctx.quadraticCurveTo(b.x - b.s * 0.4, b.y - b.s * 0.3, b.x, b.y);
            ctx.quadraticCurveTo(b.x + b.s * 0.4, b.y - b.s * 0.3, b.x + b.s, b.y - f);
            ctx.stroke();
        });

        // Layers with gentle parallax on scroll
        for (let i = 1; i < layers.length; i++) {
            const L = layers[i];
            const off = -Math.min(scroll * L.p, 110);
            ctx.drawImage(L.c, 0, off, W, H + 120);
            if (L.turbines) {
                turbines.forEach(t => {
                    if (!reduceMotion) t.a += t.speed;
                    drawRotor({ x: t.x, y: t.y + off, s: t.s, a: t.a }, '#ced8cf', 1.8);
                });
            }
            if (L.rotors) {
                roofRotors.forEach(t => {
                    if (!reduceMotion) t.a += t.speed;
                    drawRotor({ x: t.x, y: t.y + off, s: t.s, a: t.a }, '#7d837e', 1.4);
                });
            }
        }

        // Drifting pollen and leaves
        particles.forEach(p => {
            if (!reduceMotion) {
                p.x += p.v * 0.6 + Math.sin(time * 0.001 + p.ph) * 0.3;
                p.y += Math.sin(time * 0.0015 + p.ph) * 0.25 - 0.05;
                if (p.x > W + 10) p.x = -10;
                if (p.y < -10) p.y = H + 10;
            }
            ctx.fillStyle = p.c;
            ctx.globalAlpha = 0.75;
            ctx.beginPath();
            if (p.leaf) ctx.ellipse(p.x, p.y, p.s * 1.8, p.s * 0.8, time * 0.001 + p.ph, 0, Math.PI * 2);
            else ctx.arc(p.x, p.y, p.s, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
        });

        if (!reduceMotion) requestAnimationFrame(frame);
    }

    let resizeTimer;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => { build(); if (reduceMotion) frame(0); }, 150);
    });
    if (reduceMotion) window.addEventListener('scroll', () => frame(0), { passive: true });

    build();
    requestAnimationFrame(frame);
})();
