/* =========================================================
   NEW YEAR 2027 — CHAMPAGNE TOAST ENGINE (ChampagneFX)

   Owns the full toast choreography on scene 4:
     glass 1 fades in near the middle
     glass 2 glides in from the right
     both move together, rims clink at a measured contact point
     golden sparkle + impact flash + layered toast message
     recoil, settle and rising bubbles

   main.js calls start() / stop() and listens for
   "newyear:champagnecomplete".
   ========================================================= */

(() => {
    "use strict";

    const T = {
        in1Start: 0.15,
        in1Dur: 0.85,
        in2Start: 0.7,
        in2Dur: 0.9,
        anticEnd: 1.95,
        moveEnd: 2.85,
        recoilEnd: 3.3,
        settleEnd: 3.95,
        completeAt: 4.65
    };
    T.in1End = T.in1Start + T.in1Dur;
    T.in2End = T.in2Start + T.in2Dur;
    T.sparklesClear = T.moveEnd + 1.4;

    const REDUCED_MOTION = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    /* Optional live-synthesised sounds (js/sound-effects.js) */
    function sound(name, ...args) {
        const fx = window.SoundFX;
        if (!fx || typeof fx[name] !== "function") return;
        try {
            fx[name](...args);
        } catch (error) {
            /* sound is optional */
        }
    }

    const stage = document.getElementById("champagne-stage");
    const restCanvas = document.getElementById("restaurant-canvas");
    const restCtx = restCanvas ? restCanvas.getContext("2d") : null;
    const leftGlass = stage ? stage.querySelector(".glass-left") : null;
    const rightGlass = stage ? stage.querySelector(".glass-right") : null;
    const messageEl = document.getElementById("toast-message");
    const sparklesEl = document.getElementById("toast-sparkles");
    const bubbleContainers = stage
        ? Array.from(stage.querySelectorAll(".glass-bubbles"))
        : [];

    /* -------------------------------------
       CANDLELIT ROOFTOP RESTAURANT BACKDROP
       Static interior + f/1.4 city bokeh + fairy lights + perspective
       linen table cached once per resize for zero-lag 60fps. Only the
       candle flames, warm bounce light & bokeh shimmer update per frame.
    ------------------------------------- */

    const restStatic = document.createElement("canvas");
    const restStaticCtx = restStatic.getContext("2d");
    let restW = 0;
    let restH = 0;
    let restDpr = 1;
    let restDirty = true;
    let restBokeh = [];
    let restCandles = [];
    let clinkGlow = 0; // warm table flash when rims collide

    function seededRng(seed) {
        let a = seed >>> 0;
        return () => {
            a |= 0;
            a = (a + 0x6d2b79f5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function ensureRestaurantCanvas() {
        if (!restCanvas || !restCtx) return false;
        const cw = Math.round(restCanvas.clientWidth || window.innerWidth);
        const ch = Math.round(restCanvas.clientHeight || window.innerHeight);
        const ratio = Math.min(window.devicePixelRatio || 1, 1.5);

        if (cw !== restW || ch !== restH || ratio !== restDpr) {
            restW = cw;
            restH = ch;
            restDpr = ratio;
            restCanvas.width = Math.round(cw * ratio);
            restCanvas.height = Math.round(ch * ratio);
            restStatic.width = Math.round(cw * ratio);
            restStatic.height = Math.round(ch * ratio);
            restDirty = true;
        }

        restCtx.setTransform(restDpr, 0, 0, restDpr, 0, 0);
        if (restDirty) buildRestaurantStatic(restW, restH);
        return true;
    }

    function buildRestaurantStatic(W, H) {
        restDirty = false;
        const g = restStaticCtx;
        g.setTransform(restDpr, 0, 0, restDpr, 0, 0);
        g.clearRect(0, 0, W, H);

        const rng = seededRng(20270505);
        const horizonY = H * 0.72;

        /* 1. Night city view outside the panoramic rooftop windows */
        const sky = g.createLinearGradient(0, 0, 0, horizonY);
        sky.addColorStop(0, "#0b0d1f");
        sky.addColorStop(0.55, "#191529");
        sky.addColorStop(1, "#2f1e26");
        g.fillStyle = sky;
        g.fillRect(0, 0, W, horizonY + 8);

        /* Soft out-of-focus distant city skyline silhouette */
        let bx = -20;
        while (bx < W + 20) {
            const bw = 42 + rng() * 90;
            const bh = H * (0.1 + rng() * 0.24);
            g.fillStyle = "rgba(18, 12, 24, 0.56)";
            g.fillRect(bx, horizonY - bh, bw, bh + 12);
            bx += bw - 10;
        }

        /* 2. Dreamy f/1.4 golden/champagne city bokeh orbs outside the glass */
        restBokeh = [];
        const bokehColors = [
            "255, 212, 134",
            "255, 236, 188",
            "255, 174, 112",
            "255, 188, 198",
            "186, 212, 255"
        ];
        const orbCount = Math.round(clamp((W * H) / 26000, 24, 48));
        for (let i = 0; i < orbCount; i++) {
            const r = 10 + rng() * 44;
            const x = rng() * W;
            const y = H * (0.08 + rng() * 0.62);
            const col = bokehColors[Math.floor(rng() * bokehColors.length)];
            const a = 0.09 + rng() * 0.2;
            restBokeh.push({ x, y, r, col, a, ph: rng() * Math.PI * 2, sp: 0.7 + rng() * 1.4 });
        }

        /* 3. Draped overhead bistro fairy-light garlands */
        const drawGarland = (x0, y0, cx, cy, x1, y1, bulbs) => {
            g.strokeStyle = "rgba(38, 22, 20, 0.55)";
            g.lineWidth = 1.6;
            g.beginPath();
            g.moveTo(x0, y0);
            g.quadraticCurveTo(cx, cy, x1, y1);
            g.stroke();

            for (let i = 1; i < bulbs; i++) {
                const t = i / bulbs;
                const u = 1 - t;
                const px = u * u * x0 + 2 * u * t * cx + t * t * x1;
                const py = u * u * y0 + 2 * u * t * cy + t * t * y1;
                const halo = g.createRadialGradient(px, py, 1, px, py, 18);
                halo.addColorStop(0, "rgba(255, 246, 214, 0.92)");
                halo.addColorStop(0.28, "rgba(255, 204, 114, 0.42)");
                halo.addColorStop(1, "rgba(255, 168, 76, 0)");
                g.fillStyle = halo;
                g.beginPath();
                g.arc(px, py, 18, 0, Math.PI * 2);
                g.fill();

                g.fillStyle = "#fff7dc";
                g.beginPath();
                g.arc(px, py, 2.6, 0, Math.PI * 2);
                g.fill();
            }
        };

        drawGarland(-10, H * 0.06, W * 0.26, H * 0.24, W * 0.52, H * 0.04, 11);
        drawGarland(W * 0.48, H * 0.04, W * 0.74, H * 0.24, W + 10, H * 0.06, 11);

        /* 4. Architectural dark walnut window mullions / tall pillars */
        const drawPillar = (px, pw) => {
            const pg = g.createLinearGradient(px, 0, px + pw, 0);
            pg.addColorStop(0, "#12090d");
            pg.addColorStop(0.35, "#2b1618");
            pg.addColorStop(0.55, "#3a1e1d");
            pg.addColorStop(1, "#0d0609");
            g.fillStyle = pg;
            g.fillRect(px, 0, pw, horizonY + 14);

            // Subtle warm rim sheen catching the candlelight
            g.fillStyle = "rgba(255, 198, 128, 0.12)";
            g.fillRect(px + (px < W * 0.5 ? pw - 2 : 0), 0, 2, horizonY);
        };

        const sideW = Math.max(20, W * 0.045);
        drawPillar(0, sideW);
        drawPillar(W - sideW, sideW);
        if (W > 700) {
            drawPillar(W * 0.22, Math.max(10, W * 0.012));
            drawPillar(W * 0.77, Math.max(10, W * 0.012));
        }

        // Subtle warm sheer side curtains framing the edges
        const drawCurtain = isLeft => {
            const cw = Math.min(130, W * 0.11);
            const cg = g.createLinearGradient(isLeft ? 0 : W, 0, isLeft ? cw : W - cw, 0);
            cg.addColorStop(0, "rgba(42, 16, 22, 0.85)");
            cg.addColorStop(0.6, "rgba(62, 22, 28, 0.36)");
            cg.addColorStop(1, "rgba(62, 22, 28, 0)");
            g.fillStyle = cg;
            g.fillRect(isLeft ? 0 : W - cw, 0, cw, horizonY + 20);
        };
        drawCurtain(true);
        drawCurtain(false);

        /* 5. Perspective fine-dining table with crisp linen cloth */
        const tableTopY = horizonY;
        const tableGrad = g.createLinearGradient(0, tableTopY, 0, H);
        tableGrad.addColorStop(0, "#3b2324");
        tableGrad.addColorStop(0.14, "#4b2c2a");
        tableGrad.addColorStop(0.55, "#2b1617");
        tableGrad.addColorStop(1, "#160a0d");
        g.fillStyle = tableGrad;
        g.fillRect(0, tableTopY, W, H - tableTopY);

        /* Soft curved table edge highlight + velvet tablecloth shimmer */
        const rimGrad = g.createLinearGradient(0, tableTopY, 0, tableTopY + 18);
        rimGrad.addColorStop(0, "rgba(255, 224, 178, 0.32)");
        rimGrad.addColorStop(1, "rgba(255, 200, 130, 0)");
        g.fillStyle = rimGrad;
        g.fillRect(0, tableTopY, W, 18);

        /* Two tabletop votive candles framing the toast symmetrically */
        restCandles = [];
        const cOffset = clamp(W * 0.31, 145, 360);
        const cY = tableTopY + Math.max(16, (H - tableTopY) * 0.2);
        [W * 0.5 - cOffset, W * 0.5 + cOffset].forEach((cx, i) => {
            if (cx < 26 || cx > W - 26) return;
            restCandles.push({ x: cx, y: cY, ph: i * 2.4 });

            // Glass votive holder base & shadow
            g.fillStyle = "rgba(0, 0, 0, 0.38)";
            g.beginPath();
            g.ellipse(cx, cY + 15, 22, 6, 0, 0, Math.PI * 2);
            g.fill();

            const cupG = g.createLinearGradient(cx - 14, cY, cx + 14, cY);
            cupG.addColorStop(0, "rgba(180, 120, 68, 0.32)");
            cupG.addColorStop(0.45, "rgba(255, 232, 186, 0.52)");
            cupG.addColorStop(1, "rgba(130, 74, 38, 0.28)");
            g.fillStyle = cupG;
            g.beginPath();
            g.roundRect(cx - 13, cY - 12, 26, 26, 4);
            g.fill();
            g.strokeStyle = "rgba(255, 234, 192, 0.45)";
            g.lineWidth = 1;
            g.stroke();

            // Warm ivory wax column inside holder
            g.fillStyle = "#f2dec0";
            g.fillRect(cx - 9, cY - 2, 18, 13);
        });
    }

    function drawRestaurantFrame(time, dt) {
        if (!ensureRestaurantCanvas()) return;

        restCtx.clearRect(0, 0, restW, restH);
        restCtx.drawImage(restStatic, 0, 0, restW, restH);

        /* Soft drifting bokeh shimmer outside the tall restaurant windows */
        restCtx.save();
        restCtx.globalCompositeOperation = "lighter";
        for (let i = 0; i < restBokeh.length; i++) {
            const b = restBokeh[i];
            const pulse = 0.78 + 0.22 * Math.sin(time * b.sp + b.ph);
            const grad = restCtx.createRadialGradient(b.x, b.y, b.r * 0.1, b.x, b.y, b.r);
            grad.addColorStop(0, `rgba(${b.col}, ${(b.a * pulse * 0.85).toFixed(3)})`);
            grad.addColorStop(0.76, `rgba(${b.col}, ${(b.a * pulse).toFixed(3)})`);
            grad.addColorStop(1, `rgba(${b.col}, 0)`);
            restCtx.fillStyle = grad;
            restCtx.beginPath();
            restCtx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
            restCtx.fill();
        }
        restCtx.restore();

        /* Soft central warm glow across the tablecloth right beneath the flutes */
        clinkGlow = Math.max(0, clinkGlow - dt * 1.4);
        const cx = restW * 0.5;
        const tableGlowY = restH * 0.78;
        const tableR = clamp(restW * 0.34, 180, 420);
        const tg = restCtx.createRadialGradient(cx, tableGlowY, 8, cx, tableGlowY, tableR);
        const gStrength = 0.18 + 0.04 * Math.sin(time * 3.1) + clinkGlow * 0.28;
        tg.addColorStop(0, `rgba(255, 224, 152, ${gStrength.toFixed(3)})`);
        tg.addColorStop(0.45, `rgba(255, 168, 86, ${(gStrength * 0.42).toFixed(3)})`);
        tg.addColorStop(1, "rgba(255, 140, 62, 0)");
        restCtx.fillStyle = tg;
        restCtx.fillRect(cx - tableR, tableGlowY - tableR * 0.5, tableR * 2, tableR);

        /* Live flickering tabletop votive flames */
        for (let i = 0; i < restCandles.length; i++) {
            const c = restCandles[i];
            const flick = 0.92 + 0.08 * Math.sin(time * 13.5 + c.ph) + 0.05 * Math.cos(time * 22.1 + c.ph);
            const sway = Math.sin(time * 10.2 + c.ph) * 2.2;
            const fx = c.x;
            const fy = c.y - 4;

            // Warm candlelight pool on the linen
            const cg = restCtx.createRadialGradient(fx, fy - 6, 2, fx, fy, 110 * flick);
            cg.addColorStop(0, `rgba(255, 232, 162, ${(0.52 * flick).toFixed(3)})`);
            cg.addColorStop(0.32, `rgba(255, 168, 72, ${(0.22 * flick).toFixed(3)})`);
            cg.addColorStop(1, "rgba(255, 130, 42, 0)");
            restCtx.fillStyle = cg;
            restCtx.beginPath();
            restCtx.arc(fx, fy, 110 * flick, 0, Math.PI * 2);
            restCtx.fill();

            // Outer orange flame
            restCtx.fillStyle = "#ff9628";
            restCtx.beginPath();
            restCtx.moveTo(fx - 4.5, fy);
            restCtx.quadraticCurveTo(fx - 6.5, fy - 12, fx + sway, fy - 22 * flick);
            restCtx.quadraticCurveTo(fx + 6.5, fy - 12, fx + 4.5, fy);
            restCtx.closePath();
            restCtx.fill();

            // White-hot inner teardrop
            restCtx.fillStyle = "#fff8dc";
            restCtx.beginPath();
            restCtx.moveTo(fx - 2.2, fy - 1);
            restCtx.quadraticCurveTo(fx - 3, fy - 7, fx + sway * 0.55, fy - 13 * flick);
            restCtx.quadraticCurveTo(fx + 3, fy - 7, fx + 2.2, fy - 1);
            restCtx.closePath();
            restCtx.fill();
        }
    }

    /* -------------------------------------
       MATH HELPERS
    ------------------------------------- */

    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
    const lerp = (a, b, t) => a + (b - a) * t;
    const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
    const easeInOutCubic = t =>
        t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const easeInQuad = t => t * t;
    const smooth = t => t * t * (3 - 2 * t);

    function mixPose(a, b, t) {
        return {
            x: lerp(a.x, b.x, t),
            y: lerp(a.y, b.y, t),
            rot: lerp(a.rot, b.rot, t),
            scale: lerp(a.scale, b.scale, t),
            opacity: lerp(a.opacity, b.opacity, t)
        };
    }

    /* -------------------------------------
       STATE
    ------------------------------------- */

    let active = false;
    let completed = false;
    let clinked = false;
    let sparklesCleared = false;
    let glidePlayed = false;
    let rafId = null;
    let reducedTimer = null;
    let lastTs = null;
    let startTs = null;
    let elapsed = 0;
    let impactEl = null;
    let cachedGeometry = null;
    let cachedPoses = null;

    function refreshGeometry() {
        if (!stage || !leftGlass) return;
        cachedGeometry = computeGeometry();
        cachedPoses = buildPoses(cachedGeometry);
    }

    window.addEventListener("resize", () => {
        restDirty = true;
        if (active) refreshGeometry();
    });

    function dispatchComplete() {
        window.dispatchEvent(new CustomEvent("newyear:champagnecomplete"));
    }

    /* -------------------------------------
       GEOMETRY & POSES
       All values are stage-local pixels relative to the stage centre
       (where CSS places each glass's centre by default).
    ------------------------------------- */

    function computeGeometry() {
        const stageW = stage.clientWidth || window.innerWidth;
        const stageH = stage.clientHeight || Math.round(window.innerHeight * 0.4);

        const gw = leftGlass.offsetWidth || 100;
        const gh = leftGlass.offsetHeight || Math.round(gw * 2.45);

        const rotC = 17; // degrees at contact
        const xC = gw * 0.94;
        const yC = -gh * 0.02;

        /* Top rim height at contact: pivot is at 88% of the glass height. */
        const rad = (rotC * Math.PI) / 180;
        const rimOffsetY = yC + 0.38 * gh - Math.cos(rad) * 0.88 * gh;

        return {
            stageW,
            stageH,
            gw,
            gh,
            xC,
            yC,
            rotC,
            contact: {
                x: stageW / 2,
                y: stageH / 2 + rimOffsetY + 3
            }
        };
    }

    function buildPoses(g) {
        const { gw, gh, xC, yC, rotC } = g;

        return {
            g1Start:   { x: -gw * 0.8,  y: gh * 0.15,  rot: -4,    scale: 0.92, opacity: 0 },
            g1Home:    { x: -gw * 0.95, y: 0,          rot: 0,     scale: 1,    opacity: 1 },
            g1Antic:   { x: -gw * 1.08, y: gh * 0.01,  rot: -2,    scale: 1,    opacity: 1 },
            g1Contact: { x: -xC,        y: yC,         rot: rotC,  scale: 1,    opacity: 1 },
            g1Recoil:  { x: -xC - gw * 0.12, y: -gh * 0.01, rot: rotC - 7, scale: 1, opacity: 1 },
            g1Rest:    { x: -gw * 1.16, y: gh * 0.002, rot: 4.5,   scale: 1,    opacity: 1 },

            g2Start:   { x: gw * 2.55,  y: gh * 0.16,  rot: -5,    scale: 0.9,  opacity: 0 },
            g2Home:    { x: gw * 2.05,  y: gh * 0.045, rot: -2.5,  scale: 0.94, opacity: 1 },
            g2Antic:   { x: gw * 2.22,  y: gh * 0.055, rot: -4,    scale: 0.94, opacity: 1 },
            g2Contact: { x: xC,         y: yC,         rot: -rotC, scale: 1,    opacity: 1 },
            g2Recoil:  { x: xC + gw * 0.36, y: -gh * 0.008, rot: -rotC + 9, scale: 1, opacity: 1 },
            g2Rest:    { x: gw * 1.02,  y: gh * 0.002, rot: -6,    scale: 1,    opacity: 1 }
        };
    }

    /* -------------------------------------
       PER-FRAME POSES
    ------------------------------------- */

    function computeLeft(t, p, g) {
        if (t < T.in1Start) {
            return { ...p.g1Start, opacity: 0 };
        }

        if (t < T.in1End) {
            const linear = (t - T.in1Start) / T.in1Dur;
            const pose = mixPose(p.g1Start, p.g1Home, easeOutCubic(linear));
            pose.opacity = clamp(linear * 1.9, 0, 1);
            return pose;
        }

        if (t < T.anticEnd) {
            const k = smooth((t - T.in1End) / (T.anticEnd - T.in1End));
            return mixPose(p.g1Home, p.g1Antic, k);
        }

        if (t < T.moveEnd) {
            const k = easeInOutCubic((t - T.anticEnd) / (T.moveEnd - T.anticEnd));
            return mixPose(p.g1Antic, p.g1Contact, k);
        }

        if (t < T.recoilEnd) {
            const k = easeOutCubic((t - T.moveEnd) / (T.recoilEnd - T.moveEnd));
            return mixPose(p.g1Contact, p.g1Recoil, k);
        }

        if (t < T.settleEnd) {
            const k = easeInOutCubic(
                (t - T.recoilEnd) / (T.settleEnd - T.recoilEnd)
            );
            return mixPose(p.g1Recoil, p.g1Rest, k);
        }

        const idle = t - T.settleEnd;
        return {
            ...p.g1Rest,
            y: p.g1Rest.y + Math.sin(idle * 1.5) * g.gh * 0.005,
            rot: p.g1Rest.rot + Math.sin(idle * 1.1) * 0.5,
            opacity: 1
        };
    }

    function computeRight(t, p, g) {
        if (t < T.in2Start) {
            return { ...p.g2Start, opacity: 0 };
        }

        if (t < T.in2End) {
            const linear = (t - T.in2Start) / T.in2Dur;
            const pose = mixPose(p.g2Start, p.g2Home, easeOutCubic(linear));
            pose.opacity = clamp(linear * 1.9, 0, 1);
            return pose;
        }

        if (t < T.anticEnd) {
            const k = smooth((t - T.in2End) / (T.anticEnd - T.in2End));
            return mixPose(p.g2Home, p.g2Antic, k);
        }

        if (t < T.moveEnd) {
            /* Accelerates into the clink so contact feels crisp. */
            const k = easeInQuad((t - T.anticEnd) / (T.moveEnd - T.anticEnd));
            return mixPose(p.g2Antic, p.g2Contact, k);
        }

        if (t < T.recoilEnd) {
            const k = easeOutCubic((t - T.moveEnd) / (T.recoilEnd - T.moveEnd));
            return mixPose(p.g2Contact, p.g2Recoil, k);
        }

        if (t < T.settleEnd) {
            const k = easeInOutCubic(
                (t - T.recoilEnd) / (T.settleEnd - T.recoilEnd)
            );
            return mixPose(p.g2Recoil, p.g2Rest, k);
        }

        const idle = t - T.settleEnd;
        return {
            ...p.g2Rest,
            y: p.g2Rest.y + Math.sin(idle * 1.5 + 0.9) * g.gh * 0.005,
            rot: p.g2Rest.rot + Math.sin(idle * 1.1 + 0.6) * 0.5,
            opacity: 1
        };
    }

    function applyPose(element, pose) {
        if (!element) return;
        element.style.opacity = pose.opacity.toFixed(3);
        element.style.transform =
            `translate3d(${pose.x.toFixed(2)}px, ${pose.y.toFixed(2)}px, 0) ` +
            `rotate(${pose.rot.toFixed(2)}deg) ` +
            `scale(${pose.scale.toFixed(3)})`;
    }

    /* -------------------------------------
       BUBBLES
    ------------------------------------- */

    function createBubbles() {
        bubbleContainers.forEach(container => {
            container.textContent = "";
            const count = 9;

            for (let i = 0; i < count; i++) {
                const bubble = document.createElement("span");
                bubble.className = "glass-bubble";

                bubble.style.setProperty(
                    "--bubble-x",
                    `${(8 + Math.random() * 82).toFixed(1)}%`
                );
                bubble.style.setProperty(
                    "--bubble-size",
                    `${(2.4 + Math.random() * 3.6).toFixed(2)}px`
                );
                bubble.style.setProperty(
                    "--bubble-delay",
                    `${(Math.random() * 2.8).toFixed(2)}s`
                );
                bubble.style.setProperty(
                    "--bubble-duration",
                    `${(2.2 + Math.random() * 2.2).toFixed(2)}s`
                );
                bubble.style.setProperty(
                    "--bubble-drift",
                    `${(Math.random() * 14 - 7).toFixed(1)}px`
                );
                bubble.style.setProperty(
                    "--bubble-rise",
                    `${(-70 - Math.random() * 62).toFixed(0)}px`
                );

                container.appendChild(bubble);
            }
        });
    }

    function clearBubbles() {
        bubbleContainers.forEach(container => {
            container.textContent = "";
        });
    }

    /* -------------------------------------
       CLINK: SPARKLES, IMPACT, MESSAGE
    ------------------------------------- */

    function triggerClink(g) {
        clinked = true;
        clinkGlow = 1.0;

        const cx = g.contact.x;
        const cy = g.contact.y;
        const scale = clamp(g.gw / 100, 0.72, 1.2);

        if (sparklesEl) {
            sparklesEl.textContent = "";

            const count = 22;

            for (let i = 0; i < count; i++) {
                const sparkle = document.createElement("span");
                sparkle.className = "toast-sparkle";

                /* Fan of sparks spraying upward and sideways from the rims. */
                const angle =
                    -Math.PI * 0.94 + Math.random() * Math.PI * 0.88;
                const distance = (38 + Math.random() * 112) * scale;

                const dx = Math.cos(angle) * distance;
                const dy =
                    Math.sin(angle) * distance + 6 + Math.random() * 24;

                sparkle.style.setProperty("--x", `${cx.toFixed(1)}px`);
                sparkle.style.setProperty("--y", `${cy.toFixed(1)}px`);
                sparkle.style.setProperty("--dx", `${dx.toFixed(1)}px`);
                sparkle.style.setProperty("--dy", `${dy.toFixed(1)}px`);
                sparkle.style.setProperty(
                    "--size",
                    `${(5 + Math.random() * 7).toFixed(1)}px`
                );
                sparkle.style.setProperty(
                    "--delay",
                    `${(Math.random() * 0.08).toFixed(3)}s`
                );
                sparkle.style.setProperty(
                    "--duration",
                    `${(0.8 + Math.random() * 0.45).toFixed(2)}s`
                );
                sparkle.style.setProperty(
                    "--end-scale",
                    `${(0.55 + Math.random() * 0.7).toFixed(2)}`
                );
                sparkle.style.setProperty(
                    "--spin",
                    `${Math.round((Math.random() * 2 - 1) * 220)}deg`
                );

                if (i % 3 === 0) sparkle.classList.add("is-star");

                sparklesEl.appendChild(sparkle);
            }
        }

        if (impactEl && impactEl.parentNode) {
            impactEl.parentNode.removeChild(impactEl);
        }
        impactEl = document.createElement("div");
        impactEl.className = "champagne-impact";
        impactEl.setAttribute("aria-hidden", "true");
        impactEl.style.setProperty("--contact-x", `${cx.toFixed(1)}px`);
        impactEl.style.setProperty("--contact-y", `${cy.toFixed(1)}px`);
        stage.appendChild(impactEl);

        leftGlass.classList.add("bubbles-active");
        rightGlass.classList.add("bubbles-active");

        if (messageEl) {
            messageEl.classList.add("visible");
        }

        /* Crystal clink + rising fizz, on the exact contact frame */
        sound("champagneClink");
    }

    function clearClinkEffects() {
        if (sparklesEl) sparklesEl.textContent = "";
        if (impactEl && impactEl.parentNode) {
            impactEl.parentNode.removeChild(impactEl);
        }
        impactEl = null;
    }

    /* -------------------------------------
       FRAME LOOP
    ------------------------------------- */

    function render(t) {
        if (!cachedGeometry || !cachedPoses) refreshGeometry();
        const geometry = cachedGeometry;
        const poses = cachedPoses;

        applyPose(leftGlass, computeLeft(t, poses, geometry));
        applyPose(rightGlass, computeRight(t, poses, geometry));

        /* Glass 2 starts its glide: soft airy swish as it enters */
        if (!glidePlayed && t >= T.in2Start) {
            glidePlayed = true;
            sound("champagneGlide");
        }

        if (!clinked && t >= T.moveEnd) {
            triggerClink(geometry);
        }

        if (clinked && !sparklesCleared && t >= T.sparklesClear) {
            sparklesCleared = true;
            clearClinkEffects();
        }

        if (!completed && t >= T.completeAt) {
            completed = true;
            dispatchComplete();
        }
    }

    function frame(timestamp) {
        if (!active) return;

        /* Wall-clock timeline: glide, clink and completion stay in
           sync with the sound cues even when frames draw late. */
        if (startTs === null) startTs = timestamp;
        if (lastTs === null) lastTs = timestamp;

        const dt = clamp((timestamp - lastTs) / 1000, 0, 0.05);
        lastTs = timestamp;
        elapsed = Math.max(0, (timestamp - startTs) / 1000);

        drawRestaurantFrame(elapsed, dt);
        render(elapsed);

        rafId = requestAnimationFrame(frame);
    }

    /* -------------------------------------
       REDUCED MOTION PATH
    ------------------------------------- */

    function startReduced() {
        const geometry = computeGeometry();
        const poses = buildPoses(geometry);

        applyPose(leftGlass, { ...poses.g1Rest, opacity: 1 });
        applyPose(rightGlass, { ...poses.g2Rest, opacity: 1 });

        leftGlass.classList.add("bubbles-active");
        rightGlass.classList.add("bubbles-active");

        if (messageEl) messageEl.classList.add("visible");

        /* Reduced motion: no glide, just a soft clink under the toast */
        sound("champagneClink");

        clinked = true;
        completed = false;
        sparklesCleared = true;

        reducedTimer = window.setTimeout(() => {
            reducedTimer = null;
            if (!active) return;
            completed = true;
            dispatchComplete();
        }, 550);
    }

    /* -------------------------------------
       PUBLIC API
    ------------------------------------- */

    function stop() {
        active = false;
        completed = false;
        clinked = false;
        sparklesCleared = false;
        glidePlayed = false;
        elapsed = 0;
        lastTs = null;
        startTs = null;

        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }

        if (reducedTimer !== null) {
            window.clearTimeout(reducedTimer);
            reducedTimer = null;
        }

        clearClinkEffects();
        clearBubbles();

        [leftGlass, rightGlass].forEach(glass => {
            if (!glass) return;
            glass.classList.remove("bubbles-active");
            glass.style.transform = "";
            glass.style.opacity = "";
        });

        if (restCtx && restW && restH) {
            restCtx.clearRect(0, 0, restW, restH);
        }
        clinkGlow = 0;

        if (messageEl) {
            messageEl.classList.remove("visible");
        }
    }

    function start() {
        stop();

        if (!stage || !leftGlass || !rightGlass) {
            console.warn("[ChampagneFX] Champagne markup not found.");
            reducedTimer = window.setTimeout(() => {
                reducedTimer = null;
                dispatchComplete();
            }, 500);
            active = true;
            return;
        }

        active = true;
        elapsed = 0;
        lastTs = null;
        startTs = null;
        cachedGeometry = null;
        cachedPoses = null;

        createBubbles();
        refreshGeometry();

        if (REDUCED_MOTION) {
            drawRestaurantFrame(0, 0);
            startReduced();
            return;
        }

        drawRestaurantFrame(0, 0);
        render(0);
        rafId = requestAnimationFrame(frame);
    }

    window.ChampagneFX = Object.freeze({
        start,
        stop,
        getActive() { return active; },
        isCompleted() { return completed; }
    });

    console.log("[ChampagneFX] Champagne toast engine ready.");
})();
