/* =========================================================
   NEW YEAR 2027 — REAL-TIME 3D CYLINDRICAL LANTERN (LanternFX)

   Flow:
     1. Unlit cylindrical Kongming lantern gently floats in place
        with a soft "Tap the lantern to light it up" cue.
     2. Visitor taps / clicks (or presses Enter/Space on) the lantern.
     3. Match strike & multi-layer live flame flares inside the
        circular bamboo mouth, flooding the 8 rice-paper gores with
        warm volumetric light from bottom to top.
     4. Buoyant lift-off: pitches slightly back so you look up into
        the glowing circular opening, crossing wires, fuel pad and
        flickering flame as it climbs away into the night sky.
     5. Dispatches "newyear:lanterncomplete" to reveal the note.

   Zero CSS blur filters — silky 60fps.
   ========================================================= */

(() => {
    "use strict";

    function sound(name, ...args) {
        const fx = window.SoundFX;
        if (!fx || typeof fx[name] !== "function") return;
        try {
            fx[name](...args);
        } catch (error) {
            /* sound is optional */
        }
    }

    const CONFIG = {
        appearDuration: 0.95,
        igniteDuration: 1.35,   // flame flare → full paper glow
        riseStart: 1.25,        // seconds after tap
        riseEnd: 7.55,          // seconds after tap → note reveals
        reducedDuration: 700
    };

    const stage = document.getElementById("lantern-stage");
    const mainLantern = document.getElementById("main-lantern");
    const canvas3d = document.getElementById("lantern-3d-canvas");
    const ctx = canvas3d ? canvas3d.getContext("2d") : null;
    const skyCanvas = document.getElementById("lantern-sky-canvas");
    const skyCtx = skyCanvas ? skyCanvas.getContext("2d") : null;
    const smallLanterns = Array.from(
        document.querySelectorAll("#lantern-stage .small-lantern")
    );

    const REDUCED_MOTION = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    /* -------------------------------------
       SMALL LANTERNS (10 parallax lights)
    ------------------------------------- */

    const SMALL_CONFIG = [
        { startX: 0.1,  startY: 0.92, endX: 0.3,  endY: -0.16, period: 17,   delay: 0.5, sway: 30, phase: 0.4, scale: 1.0  },
        { startX: 0.5,  startY: 1.0,  endX: 0.41, endY: -0.18, period: 21.5, delay: 3.1, sway: 38, phase: 1.9, scale: 1.1  },
        { startX: 0.86, startY: 0.88, endX: 0.69, endY: -0.16, period: 15,   delay: 1.7, sway: 24, phase: 4.1, scale: 0.94 },

        { startX: 0.04, startY: 0.98, endX: 0.22, endY: -0.2,  period: 27,   delay: 0.9, sway: 20, phase: 2.2, scale: 0.62 },
        { startX: 0.32, startY: 1.04, endX: 0.42, endY: -0.22, period: 31,   delay: 4.2, sway: 26, phase: 0.8, scale: 0.58 },
        { startX: 0.66, startY: 1.0,  endX: 0.58, endY: -0.2,  period: 29,   delay: 2.4, sway: 22, phase: 3.6, scale: 0.64 },
        { startX: 0.94, startY: 0.96, endX: 0.8,  endY: -0.18, period: 25,   delay: 5.8, sway: 20, phase: 5.1, scale: 0.6  },

        { startX: 0.24, startY: 0.9,  endX: 0.34, endY: -0.18, period: 19,   delay: 3.9, sway: 34, phase: 1.2, scale: 0.82 },
        { startX: 0.74, startY: 0.94, endX: 0.64, endY: -0.2,  period: 20.5, delay: 5.4, sway: 30, phase: 2.8, scale: 0.86 },
        { startX: 0.56, startY: 1.02, endX: 0.5,  endY: -0.22, period: 23,   delay: 6.3, sway: 36, phase: 4.6, scale: 0.78 }
    ];

    /* -------------------------------------
       3D CYLINDRICAL MESH PARAMETERS
    ------------------------------------- */

    const PANELS = 8;
    const SUB_U = 2;
    const RING_SEGS = PANELS * SUB_U;
    const STACKS = 14;
    const BODY_H = 1.74;       // tall graceful cylinder
    const BASE_R = 0.54;       // sleek cylindrical radius
    const MOUTH_Y = -BODY_H * 0.5;
    const TOP_Y = BODY_H * 0.5;
    const FLAME_Y = MOUTH_Y + 0.16;

    /* Tall rounded-cylinder silhouette:
       0.00 → 0.82  almost pure smooth cylinder with slight hot-air bow
       0.82 → 1.00  crisp gently-domed top crown */
    function profileRadius(t) {
        if (t <= 0.82) {
            const u = t / 0.82;
            const bow = Math.sin(u * Math.PI) * 0.045;
            return BASE_R * (0.97 + bow);
        }
        const u = (t - 0.82) / 0.18;
        return BASE_R * 0.97 * Math.pow(Math.max(0, Math.cos(u * Math.PI * 0.5)), 0.44);
    }

    /* Subtle 8-gore scalloped tautness between vertical paper ribs */
    function panelRadius(t, phi) {
        const base = profileRadius(t);
        const span = (Math.PI * 2) / PANELS;
        const ribAngle = ((phi % span) + span) % span;
        const puff = Math.sin((ribAngle / span) * Math.PI);
        const belly = Math.sin(Math.min(1, t / 0.92) * Math.PI);
        return base * (1 + 0.032 * puff * belly);
    }

    const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
    const lerp = (a, b, t) => a + (b - a) * t;
    const smooth = v => v * v * (3 - 2 * v);

    /* Cached rice-paper fiber texture (generated once) */
    let paperPattern = null;
    function getPaperPattern(targetCtx) {
        if (paperPattern !== null) return paperPattern;
        const size = 64;
        const tile = document.createElement("canvas");
        tile.width = size;
        tile.height = size;
        const g = tile.getContext("2d");

        for (let i = 0; i < 420; i++) {
            const x = Math.random() * size;
            const y = Math.random() * size;
            const alpha = Math.random() * 0.085;
            g.fillStyle = Math.random() < 0.55
                ? `rgba(255, 244, 210, ${alpha.toFixed(3)})`
                : `rgba(92, 34, 8, ${(alpha * 0.85).toFixed(3)})`;
            g.fillRect(x, y, Math.random() < 0.22 ? 2.4 : 1, 1);
        }
        paperPattern = targetCtx.createPattern(tile, "repeat") || false;
        return paperPattern;
    }

    /* -------------------------------------
       STATE
    ------------------------------------- */

    let active = false;
    let lit = false;
    let litAt = 0;          // elapsed timestamp when visitor tapped
    let completed = false;
    let risen = false;
    let rafId = null;
    let reducedTimer = null;
    let lastTs = null;
    let startTs = null;
    let elapsed = 0;
    let cw = 0;
    let ch = 0;
    let dpr = 1;
    let sw = 0;
    let sh = 0;
    let skyDpr = 1;

    const embers = [];
    let emberSpawnAcc = 0;
    const skyLanterns = [];
    const skyStars = [];

    function dispatchComplete() {
        window.dispatchEvent(new CustomEvent("newyear:lanterncomplete"));
    }

    if (!stage || !mainLantern) {
        console.warn("[LanternFX] Lantern markup not found.");
        let fallbackTimer = null;
        window.LanternFX = Object.freeze({
            start() {
                window.clearTimeout(fallbackTimer);
                fallbackTimer = window.setTimeout(() => {
                    fallbackTimer = null;
                    dispatchComplete();
                }, 500);
            },
            stop() {
                window.clearTimeout(fallbackTimer);
                fallbackTimer = null;
            },
            getActive() { return false; },
            isCompleted() { return false; },
            getElapsed() { return 0; }
        });
        return;
    }

    /* -------------------------------------
       CANVAS SIZING
    ------------------------------------- */

    function resizeCanvas() {
        if (canvas3d && ctx) {
            const rect = canvas3d.getBoundingClientRect();
            const w = Math.max(120, Math.round(rect.width || mainLantern.offsetWidth * 2.4 || 360));
            const h = Math.max(120, Math.round(rect.height || mainLantern.offsetHeight * 2.1 || 440));
            const nextDpr = Math.min(window.devicePixelRatio || 1, 1.5);

            if (w !== cw || h !== ch || nextDpr !== dpr) {
                cw = w;
                ch = h;
                dpr = nextDpr;
                canvas3d.width = Math.round(w * dpr);
                canvas3d.height = Math.round(h * dpr);
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            }
        }

        if (skyCanvas && skyCtx) {
            const w = Math.max(200, Math.round(stage.clientWidth || window.innerWidth));
            const h = Math.max(200, Math.round(stage.clientHeight || window.innerHeight));
            const nextDpr = Math.min(window.devicePixelRatio || 1, 1.5);

            if (w !== sw || h !== sh || nextDpr !== skyDpr) {
                sw = w;
                sh = h;
                skyDpr = nextDpr;
                skyCanvas.width = Math.round(w * skyDpr);
                skyCanvas.height = Math.round(h * skyDpr);
                skyCtx.setTransform(skyDpr, 0, 0, skyDpr, 0, 0);
            }
        }
    }

    window.addEventListener("resize", () => {
        if (active) resizeCanvas();
    });

    /* -------------------------------------
       3D TRANSFORM & PROJECTION
    ------------------------------------- */

    function rotate3D(p, rotX, rotY, rotZ) {
        const cy = Math.cos(rotY), sy = Math.sin(rotY);
        const x1 = p.x * cy + p.z * sy;
        const z1 = -p.x * sy + p.z * cy;
        const y1 = p.y;

        // Negative rotX tilts bottom rim toward camera so we look inside!
        const cx = Math.cos(rotX), sx = Math.sin(rotX);
        const y2 = y1 * cx - z1 * sx;
        const z2 = y1 * sx + z1 * cx;
        const x2 = x1;

        const cz = Math.cos(rotZ), sz = Math.sin(rotZ);
        return {
            x: x2 * cz - y2 * sz,
            y: x2 * sz + y2 * cz,
            z: z2
        };
    }

    function project(p, unitScale, cx, cy, camD = 5.4) {
        const k = camD / Math.max(1.2, camD - p.z);
        return {
            x: cx + p.x * unitScale * k,
            y: cy - p.y * unitScale * k,
            z: p.z,
            k
        };
    }

    /* Rice-paper color ramp: warm unlit cream-parchment → glowing amber → white-gold */
    function paperColor(heat, isInside, edgeShade) {
        const h = clamp(heat, 0, 1);
        const shade = clamp(edgeShade, 0.34, 1.0);

        let r, g, b;
        if (h < 0.08) {
            // Unlit natural cream-amber rice paper under moonlight
            const t = h / 0.08;
            r = lerp(222, 232, t);
            g = lerp(196, 174, t);
            b = lerp(164, 128, t);
        } else if (h < 0.38) {
            const t = (h - 0.08) / 0.30;
            r = lerp(232, 248, t);
            g = lerp(174, 128, t);
            b = lerp(128, 44,  t);
        } else if (h < 0.74) {
            const t = (h - 0.38) / 0.36;
            r = lerp(248, 255, t);
            g = lerp(128, 204, t);
            b = lerp(44,  104, t);
        } else {
            const t = (h - 0.74) / 0.26;
            r = 255;
            g = lerp(204, 250, t);
            b = lerp(104, 218, t);
        }

        if (isInside) {
            if (h < 0.08) {
                r *= 0.62;
                g *= 0.56;
                b *= 0.52;
            } else {
                r *= 0.90;
                g *= 0.72;
                b *= 0.54;
            }
        }

        r = Math.round(clamp(r * shade, 0, 255));
        g = Math.round(clamp(g * shade, 0, 255));
        b = Math.round(clamp(b * shade, 0, 255));
        return `rgb(${r},${g},${b})`;
    }

    /* -------------------------------------
       REALISTIC MULTI-LAYER LIVE FLAME
    ------------------------------------- */

    function drawRealisticFlame(proj, lw, time, ignite, flicker, rotX, rotY, rotZ) {
        if (ignite <= 0.02) return;

        const base3 = { x: 0, y: MOUTH_Y + 0.055, z: 0 };
        const base = proj(rotate3D(base3, rotX, rotY, rotZ));

        // Organic dual-wave wind turbulence bending the upper tongue
        const sway1 = Math.sin(time * 12.4) * 0.052 + Math.cos(time * 21.7) * 0.024;
        const sway2 = Math.sin(time * 16.8 + 1.4) * 0.032;
        const heightScale = (0.35 + 0.72 * smooth(clamp(ignite * 1.15, 0, 1))) * (0.9 + 0.14 * flicker);
        const flameH = 0.36 * heightScale;

        const mid = proj(rotate3D({ x: sway2, y: base3.y + flameH * 0.48, z: 0 }, rotX, rotY, rotZ));
        const tip = proj(rotate3D({ x: sway1, y: base3.y + flameH, z: 0 }, rotX, rotY, rotZ));
        const w = lw * (0.046 + 0.038 * ignite) * base.k;

        // 1. Soft rising atmospheric radiance pool
        const haloR = w * 5.2;
        const halo = ctx.createRadialGradient(mid.x, mid.y, 1, base.x, mid.y, haloR);
        halo.addColorStop(0, `rgba(255, 246, 206, ${(0.82 * ignite).toFixed(3)})`);
        halo.addColorStop(0.28, `rgba(255, 184, 72, ${(0.44 * ignite).toFixed(3)})`);
        halo.addColorStop(0.62, `rgba(255, 118, 28, ${(0.16 * ignite).toFixed(3)})`);
        halo.addColorStop(1, "rgba(255, 92, 16, 0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(mid.x, mid.y, haloR, 0, Math.PI * 2);
        ctx.fill();

        // 2. Outer translucent orange-red dancing flame tongue
        const outerGrad = ctx.createLinearGradient(base.x, base.y, tip.x, tip.y);
        outerGrad.addColorStop(0,    `rgba(255, 140, 28, ${(0.92 * ignite).toFixed(3)})`);
        outerGrad.addColorStop(0.42, `rgba(255, 112, 22, ${(0.86 * ignite).toFixed(3)})`);
        outerGrad.addColorStop(0.82, `rgba(255, 76,  14, ${(0.55 * ignite).toFixed(3)})`);
        outerGrad.addColorStop(1,    `rgba(255, 120, 20, 0)`);

        ctx.fillStyle = outerGrad;
        ctx.beginPath();
        ctx.moveTo(base.x - w * 0.72, base.y + 1);
        ctx.bezierCurveTo(
            base.x - w * 1.15, lerp(base.y, mid.y, 0.7),
            mid.x - w * 0.72, lerp(mid.y, tip.y, 0.45),
            tip.x, tip.y
        );
        ctx.bezierCurveTo(
            mid.x + w * 0.72, lerp(mid.y, tip.y, 0.45),
            base.x + w * 1.15, lerp(base.y, mid.y, 0.7),
            base.x + w * 0.72, base.y + 1
        );
        ctx.closePath();
        ctx.fill();

        // 3. Rich golden-yellow mid flame
        const midTipX = lerp(mid.x, tip.x, 0.72);
        const midTipY = lerp(mid.y, tip.y, 0.72);
        const midGrad = ctx.createLinearGradient(base.x, base.y, midTipX, midTipY);
        midGrad.addColorStop(0,    `rgba(255, 240, 142, ${(0.96 * ignite).toFixed(3)})`);
        midGrad.addColorStop(0.55, `rgba(255, 204, 72,  ${(0.92 * ignite).toFixed(3)})`);
        midGrad.addColorStop(1,    `rgba(255, 146, 28,  0.1)`);

        ctx.fillStyle = midGrad;
        ctx.beginPath();
        ctx.moveTo(base.x - w * 0.48, base.y);
        ctx.bezierCurveTo(
            base.x - w * 0.72, lerp(base.y, mid.y, 0.65),
            mid.x - w * 0.42, lerp(mid.y, midTipY, 0.5),
            midTipX, midTipY
        );
        ctx.bezierCurveTo(
            mid.x + w * 0.42, lerp(mid.y, midTipY, 0.5),
            base.x + w * 0.72, lerp(base.y, mid.y, 0.65),
            base.x + w * 0.48, base.y
        );
        ctx.closePath();
        ctx.fill();

        // 4. Incandescent white-hot inner teardrop core
        const coreTipX = lerp(base.x, mid.x, 0.85);
        const coreTipY = lerp(base.y, mid.y, 0.85);
        ctx.fillStyle = `rgba(255, 252, 232, ${(0.98 * ignite).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(base.x - w * 0.25, base.y - 1);
        ctx.quadraticCurveTo(base.x - w * 0.34, lerp(base.y, coreTipY, 0.48), coreTipX, coreTipY);
        ctx.quadraticCurveTo(base.x + w * 0.34, lerp(base.y, coreTipY, 0.48), base.x + w * 0.25, base.y - 1);
        ctx.closePath();
        ctx.fill();

        // 5. Realistic faint blue-violet combustion collar at the wick base
        const blueGrad = ctx.createRadialGradient(base.x, base.y + 1, 0.5, base.x, base.y + 1, w * 0.62);
        blueGrad.addColorStop(0, `rgba(182, 212, 255, ${(0.55 * ignite).toFixed(3)})`);
        blueGrad.addColorStop(0.55, `rgba(92, 134, 255, ${(0.28 * ignite).toFixed(3)})`);
        blueGrad.addColorStop(1, "rgba(70, 100, 255, 0)");
        ctx.fillStyle = blueGrad;
        ctx.beginPath();
        ctx.arc(base.x, base.y + 1, w * 0.62, 0, Math.PI * 2);
        ctx.fill();

        // 6. Glowing tiny wick tip ember
        ctx.fillStyle = `rgba(255, 212, 132, ${ignite.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(base.x, base.y + 2, Math.max(1.2, w * 0.14), 0, Math.PI * 2);
        ctx.fill();
    }

    /* -------------------------------------
       EMBERS & HEART EMBLEM
    ------------------------------------- */

    function updateEmbers(dt, ignite, riseEase) {
        if (ignite > 0.35) {
            emberSpawnAcc += dt * (5 + ignite * 8);
            while (emberSpawnAcc >= 1) {
                emberSpawnAcc -= 1;
                if (embers.length < 22) {
                    const rising = Math.random() < 0.45;
                    embers.push({
                        x: (Math.random() - 0.5) * 0.16,
                        y: MOUTH_Y + (rising ? 0.14 : 0.02),
                        z: (Math.random() - 0.5) * 0.16,
                        vx: (Math.random() - 0.5) * 0.15,
                        vy: rising
                            ? (0.28 + Math.random() * 0.25)
                            : -(0.18 + Math.random() * 0.24) * (0.7 + 0.6 * riseEase),
                        vz: (Math.random() - 0.5) * 0.15,
                        life: 0,
                        maxLife: rising ? (0.45 + Math.random() * 0.4) : (0.7 + Math.random() * 0.8),
                        size: 1.0 + Math.random() * 1.9
                    });
                }
            }
        }

        for (let i = embers.length - 1; i >= 0; i--) {
            const e = embers[i];
            e.life += dt;
            if (e.life >= e.maxLife) {
                embers.splice(i, 1);
                continue;
            }
            e.x += e.vx * dt;
            e.y += e.vy * dt;
            e.z += e.vz * dt;
        }
    }

    function drawHeartOnPanel(proj, uScale, rotX, rotY, rotZ, ignite) {
        const panelY = 0.02;
        const r = panelRadius((panelY - MOUTH_Y) / BODY_H, 0) + 0.012;
        const base = rotate3D({ x: 0, y: panelY, z: r }, rotX, rotY, rotZ);
        if (base.z <= 0.1) return;

        const rightV = rotate3D({ x: 1, y: 0, z: 0 }, rotX, rotY, rotZ);
        const upV = rotate3D({ x: 0, y: 1, z: 0 }, rotX, rotY, rotZ);
        const pt = proj(base);

        const normalFacing = clamp(base.z / (r + 0.04), 0, 1);
        const size = 0.165 * uScale * pt.k;

        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.transform(rightV.x, -rightV.y, -upV.x, upV.y, 0, 0);
        ctx.globalAlpha = (0.42 + 0.42 * ignite) * Math.pow(normalFacing, 0.72);

        ctx.fillStyle = ignite > 0.2 ? "rgba(154, 42, 16, 0.9)" : "rgba(138, 66, 56, 0.72)";
        ctx.beginPath();
        ctx.moveTo(0, size * 0.48);
        ctx.bezierCurveTo(-size * 0.95, -size * 0.05, -size * 0.85, -size * 0.86, 0, -size * 0.34);
        ctx.bezierCurveTo(size * 0.85, -size * 0.86, size * 0.95, -size * 0.05, 0, size * 0.48);
        ctx.fill();
        ctx.restore();
    }

    /* -------------------------------------
       DRAW 3D CYLINDRICAL LANTERN
    ------------------------------------- */

    function drawLantern3D(time, ignite, riseEase, dt) {
        if (!ctx || !cw || !ch) return;

        ctx.clearRect(0, 0, cw, ch);

        const cx = cw * 0.5;
        const cy = ch * 0.5;
        const lw = mainLantern.offsetWidth || Math.min(cw, ch) * 0.42;
        const uScale = lw * 0.74;

        /* Slight welcoming tilt while waiting to be tapped; pitches further
           back as it lifts overhead so you look up into the glowing mouth! */
        const rotY = Math.sin(time * 0.45) * 0.36 + (lit ? (time - litAt) * 0.11 : time * 0.06);
        const rotX = lerp(-0.18, -0.48, riseEase) + Math.sin(time * 0.68 + 0.4) * 0.035;
        const rotZ = Math.sin(time * 0.82 + 0.6) * (0.032 + 0.028 * riseEase);

        const flicker =
            0.93 +
            0.055 * Math.sin(time * 16.9) +
            0.04 * Math.sin(time * 28.3 + 1.1) +
            0.025 * Math.cos(time * 9.3);
        const glow = clamp(ignite * flicker, 0, 1.08);

        const proj = p => project(p, uScale, cx, cy, 5.4);

        /* --- 1. Soft inner glow behind the cylinder --- */
        if (ignite > 0.01) {
            const hr = lw * 1.18;
            const halo = ctx.createRadialGradient(cx, cy + lw * 0.06, lw * 0.08, cx, cy + lw * 0.06, hr);
            halo.addColorStop(0, `rgba(255, 246, 206, ${(0.52 * ignite).toFixed(3)})`);
            halo.addColorStop(0.28, `rgba(255, 202, 108, ${(0.34 * ignite).toFixed(3)})`);
            halo.addColorStop(0.6, `rgba(255, 146, 52, ${(0.12 * ignite).toFixed(3)})`);
            halo.addColorStop(1, "rgba(255, 140, 48, 0)");
            ctx.fillStyle = halo;
            ctx.fillRect(cx - hr, cy + lw * 0.06 - hr, hr * 2, hr * 2);
        }

        /* --- 2. Cylindrical 8-gore vertex grid --- */
        const grid = [];
        for (let s = 0; s <= STACKS; s++) {
            const t = s / STACKS;
            const y = lerp(MOUTH_Y, TOP_Y, t);
            const row = [];
            for (let i = 0; i <= RING_SEGS; i++) {
                const phi = (i / RING_SEGS) * Math.PI * 2;
                const r = panelRadius(t, phi);
                const p3 = rotate3D(
                    { x: r * Math.sin(phi), y, z: r * Math.cos(phi) },
                    rotX, rotY, rotZ
                );
                row.push({ p3, s: proj(p3), t, phi });
            }
            grid.push(row);
        }

        const backQuads = [];
        const frontQuads = [];

        for (let s = 0; s < STACKS; s++) {
            for (let i = 0; i < RING_SEGS; i++) {
                const a = grid[s][i];
                const b = grid[s][i + 1];
                const c = grid[s + 1][i + 1];
                const d = grid[s + 1][i];

                const cross =
                    (b.s.x - a.s.x) * (c.s.y - a.s.y) -
                    (b.s.y - a.s.y) * (c.s.x - a.s.x);
                const avgZ = (a.p3.z + b.p3.z + c.p3.z + d.p3.z) * 0.25;
                const midT = (a.t + d.t) * 0.5;
                const midR = profileRadius(midT);
                const midY = lerp(MOUTH_Y, TOP_Y, midT);

                const dyF = midY - FLAME_Y;
                const distF = Math.sqrt(midR * midR + dyF * dyF);
                const atten = clamp(1.2 - distF * 0.58, 0.08, 1);

                const quad = { a, b, c, d, avgZ, midT, atten };
                if (cross < 0) frontQuads.push(quad);
                else backQuads.push(quad);
            }
        }

        backQuads.sort((p, q) => p.avgZ - q.avgZ);
        frontQuads.sort((p, q) => p.avgZ - q.avgZ);

        /* --- 3. Interior back wall (visible inside the circular mouth) --- */
        backQuads.forEach(q => {
            const heat = clamp(glow * (0.28 + 0.88 * q.atten), 0, 1);
            const depthShade = clamp(0.6 + (q.avgZ + BASE_R) * 0.28, 0.44, 0.94);
            ctx.beginPath();
            ctx.moveTo(q.a.s.x, q.a.s.y);
            ctx.lineTo(q.b.s.x, q.b.s.y);
            ctx.lineTo(q.c.s.x, q.c.s.y);
            ctx.lineTo(q.d.s.x, q.d.s.y);
            ctx.closePath();
            ctx.fillStyle = paperColor(heat, true, depthShade);
            ctx.fill();
        });

        /* --- 4. Back half of circular bamboo mouth rim --- */
        const rimSteps = 32;
        const rimPts = [];
        for (let i = 0; i <= rimSteps; i++) {
            const phi = (i / rimSteps) * Math.PI * 2;
            const r = profileRadius(0) * 1.01;
            const p3 = rotate3D({ x: r * Math.sin(phi), y: MOUTH_Y, z: r * Math.cos(phi) }, rotX, rotY, rotZ);
            rimPts.push({ p3, s: proj(p3) });
        }

        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        for (let i = 0; i < rimSteps; i++) {
            if ((rimPts[i].p3.z + rimPts[i + 1].p3.z) * 0.5 > 0) continue;
            ctx.beginPath();
            ctx.moveTo(rimPts[i].s.x, rimPts[i].s.y);
            ctx.lineTo(rimPts[i + 1].s.x, rimPts[i + 1].s.y);
            ctx.lineWidth = Math.max(2.6, lw * 0.036) * rimPts[i].s.k;
            ctx.strokeStyle = "#542f14";
            ctx.stroke();
        }

        /* --- 5. Crossing iron suspension wires + fuel pad + realistic flame --- */
        const fuelCenter = proj(rotate3D({ x: 0, y: MOUTH_Y + 0.04, z: 0 }, rotX, rotY, rotZ));
        const wireAngles = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
        ctx.lineWidth = Math.max(0.85, lw * 0.008);
        ctx.strokeStyle = `rgba(218, 178, 118, ${(0.45 + 0.35 * ignite).toFixed(2)})`;
        wireAngles.forEach(ang => {
            const r = profileRadius(0) * 0.99;
            const rimP = proj(rotate3D({ x: r * Math.sin(ang), y: MOUTH_Y, z: r * Math.cos(ang) }, rotX, rotY, rotZ));
            ctx.beginPath();
            ctx.moveTo(rimP.x, rimP.y);
            ctx.lineTo(fuelCenter.x, fuelCenter.y);
            ctx.stroke();
        });

        /* Wax fuel block */
        const fw = lw * 0.128 * fuelCenter.k;
        const fh = lw * 0.068 * fuelCenter.k;
        ctx.fillStyle = "#2b160c";
        ctx.strokeStyle = `rgba(255, 198, 110, ${(0.22 + 0.55 * ignite).toFixed(2)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(fuelCenter.x - fw / 2, fuelCenter.y - fh / 2, fw, fh, 2);
        ctx.fill();
        ctx.stroke();

        /* Realistic multi-layer flickering flame */
        drawRealisticFlame(proj, lw, time, ignite, flicker, rotX, rotY, rotZ);

        /* --- 6. Front exterior glowing cylindrical rice-paper wall --- */
        const pattern = getPaperPattern(ctx);
        frontQuads.forEach(q => {
            const centerFacing = clamp((q.avgZ + 0.06) / BASE_R, 0, 1);
            const silhouette = 0.44 + 0.56 * Math.pow(centerFacing, 0.56);
            const heat = clamp(
                glow * (0.2 + 0.96 * q.atten) * (0.72 + 0.28 * centerFacing) +
                    (1 - q.midT) * 0.06 * glow,
                0,
                1
            );

            ctx.beginPath();
            ctx.moveTo(q.a.s.x, q.a.s.y);
            ctx.lineTo(q.b.s.x, q.b.s.y);
            ctx.lineTo(q.c.s.x, q.c.s.y);
            ctx.lineTo(q.d.s.x, q.d.s.y);
            ctx.closePath();

            const fill = paperColor(heat, false, silhouette);
            ctx.fillStyle = fill;
            ctx.fill();
            ctx.strokeStyle = fill;
            ctx.lineWidth = 0.65;
            ctx.stroke();

            if (pattern) {
                ctx.fillStyle = pattern;
                ctx.fill();
            }
        });

        /* --- 7. Vertical folded panel ribs --- */
        ctx.lineWidth = Math.max(0.85, lw * 0.0085);
        for (let p = 0; p < PANELS; p++) {
            const col = p * SUB_U;
            for (let s = 0; s < STACKS; s++) {
                const a = grid[s][col];
                const b = grid[s + 1][col];
                if ((a.p3.z + b.p3.z) * 0.5 < -0.04) continue;
                const vis = clamp(((a.p3.z + b.p3.z) * 0.5 + 0.04) / BASE_R, 0, 1);
                ctx.beginPath();
                ctx.moveTo(a.s.x, a.s.y);
                ctx.lineTo(b.s.x, b.s.y);
                ctx.strokeStyle = `rgba(92, 36, 12, ${(0.18 + 0.34 * vis).toFixed(2)})`;
                ctx.stroke();
            }
        }

        /* --- 8. Three delicate horizontal bamboo support hoops --- */
        [0.28, 0.56, 0.82].forEach(hoopT => {
            ctx.lineWidth = Math.max(0.75, lw * 0.006);
            const sIdx = Math.round(hoopT * STACKS);
            for (let i = 0; i < RING_SEGS; i++) {
                const a = grid[sIdx][i];
                const b = grid[sIdx][i + 1];
                if ((a.p3.z + b.p3.z) * 0.5 < 0) continue;
                ctx.beginPath();
                ctx.moveTo(a.s.x, a.s.y);
                ctx.lineTo(b.s.x, b.s.y);
                ctx.strokeStyle = `rgba(116, 54, 18, ${(0.22 + 0.2 * ignite).toFixed(2)})`;
                ctx.stroke();
            }
        });

        /* --- 9. Curved 3D heart emblem on the front face --- */
        drawHeartOnPanel(proj, uScale, rotX, rotY, rotZ, ignite);

        /* --- 10. Front half of circular bamboo mouth rim --- */
        for (let i = 0; i < rimSteps; i++) {
            const avgZ = (rimPts[i].p3.z + rimPts[i + 1].p3.z) * 0.5;
            if (avgZ <= 0) continue;
            const litEdge = clamp(avgZ / profileRadius(0), 0, 1);
            ctx.beginPath();
            ctx.moveTo(rimPts[i].s.x, rimPts[i].s.y);
            ctx.lineTo(rimPts[i + 1].s.x, rimPts[i + 1].s.y);
            ctx.lineWidth = Math.max(2.8, lw * 0.038) * rimPts[i].s.k;
            ctx.strokeStyle = litEdge > 0.45 ? "#d8a45c" : "#885024";
            ctx.stroke();
        }

        /* --- 11. Live glowing embers --- */
        updateEmbers(dt, ignite, riseEase);
        embers.forEach(e => {
            const lifeK = 1 - e.life / e.maxLife;
            const pt = proj(rotate3D({ x: e.x, y: e.y, z: e.z }, rotX, rotY, rotZ));
            ctx.globalAlpha = lifeK * ignite * 0.92;
            ctx.fillStyle = lifeK > 0.55 ? "#fff0b8" : "#ff9b36";
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, e.size * lifeK * pt.k, 0, Math.PI * 2);
            ctx.fill();
        });
        ctx.globalAlpha = 1;
    }

    /* -------------------------------------
       MAIN LANTERN POSITION & ANIMATION
    ------------------------------------- */

    function updateMainLantern(time, dt) {
        const stageW = stage.clientWidth || window.innerWidth;
        const stageH = stage.clientHeight || window.innerHeight;

        const appear = clamp(time / CONFIG.appearDuration, 0, 1);
        const appearEase = 1 - Math.pow(1 - appear, 3);

        const sinceLit = lit ? Math.max(0, time - litAt) : 0;
        const ignite = lit ? smooth(clamp(sinceLit / CONFIG.igniteDuration, 0, 1)) : 0;

        const rise = lit
            ? clamp((sinceLit - CONFIG.riseStart) / (CONFIG.riseEnd - CONFIG.riseStart), 0, 1)
            : 0;
        const riseEase = 1 - Math.pow(1 - rise, 2.2);

        const riseDistance = Math.min(stageH * 0.5, 460);
        const windDrift = Math.min(stageW * 0.05, 60);

        const floatY = Math.sin(time * 0.95) * (4 + 5 * rise) * (0.5 + 0.5 * appearEase);
        const y = (1 - appearEase) * 24 - riseEase * riseDistance + floatY;

        const x =
            Math.sin(time * 0.55 + 0.4) * 8 * (0.35 + riseEase) +
            windDrift * riseEase * riseEase +
            Math.sin(time * 1.3 + 1.1) * 2.2;

        let scale = 0.88 + 0.12 * appearEase;
        if (lit) {
            scale *= 1 + 0.05 * Math.sin(Math.PI * clamp(rise * 1.15, 0, 1));
            const shrink = clamp((rise - 0.52) / 0.48, 0, 1);
            scale *= 1 - 0.6 * smooth(shrink);
        }

        let opacity = clamp(appear * 2.2, 0, 1);
        if (lit) {
            const fade = clamp((rise - 0.7) / 0.3, 0, 1);
            opacity *= 1 - smooth(fade);
            if (sinceLit >= CONFIG.riseEnd) opacity = 0;
        }

        mainLantern.style.setProperty("--ignite", ignite.toFixed(3));
        mainLantern.style.transform =
            `translate(calc(-50% + ${x.toFixed(2)}px), calc(-50% + ${y.toFixed(2)}px)) ` +
            `scale(${scale.toFixed(3)})`;
        mainLantern.style.opacity = opacity.toFixed(3);

        drawLantern3D(time, ignite, riseEase, dt);
    }

    /* -------------------------------------
       YI PENG 3D FLOATING LANTERN SKY
       96 depth-sorted 3D Kongming lanterns rising in a vast glowing
       river across a deep blue-hour indigo-to-amber sky. Uses
       pre-rendered sprites for crisp 3D paper shading at silky 60fps.
    ------------------------------------- */

    let skySprites = null;

    function buildSkySprites() {
        if (skySprites) return skySprites;

        /* 1. Detailed cylindrical 3D lantern sprite (for near & mid depth) */
        const lw = 72;
        const lh = 104;
        const lCanvas = document.createElement("canvas");
        lCanvas.width = lw;
        lCanvas.height = lh;
        const lg = lCanvas.getContext("2d");

        // Soft warm bloom baked around the body
        const halo = lg.createRadialGradient(lw * 0.5, lh * 0.58, 4, lw * 0.5, lh * 0.55, lw * 0.5);
        halo.addColorStop(0, "rgba(255, 224, 148, 0.55)");
        halo.addColorStop(0.55, "rgba(255, 162, 62, 0.18)");
        halo.addColorStop(1, "rgba(255, 130, 38, 0)");
        lg.fillStyle = halo;
        lg.fillRect(0, 0, lw, lh);

        // Tall cylindrical body path with gentle domed crown
        const bx = lw * 0.24;
        const bw = lw * 0.52;
        const topY = lh * 0.14;
        const botY = lh * 0.78;
        const bh = botY - topY;

        lg.save();
        lg.beginPath();
        lg.moveTo(bx + 2, botY);
        lg.lineTo(bx, topY + bh * 0.22);
        lg.quadraticCurveTo(bx, topY, lw * 0.5, topY);
        lg.quadraticCurveTo(bx + bw, topY, bx + bw, topY + bh * 0.22);
        lg.lineTo(bx + bw - 2, botY);
        lg.closePath();
        lg.clip();

        // Vertical internal flame illumination (white-gold bottom → toasted crown)
        const vGrad = lg.createLinearGradient(0, topY, 0, botY);
        vGrad.addColorStop(0, "#b84e18");
        vGrad.addColorStop(0.28, "#e67c28");
        vGrad.addColorStop(0.62, "#ffbe58");
        vGrad.addColorStop(0.88, "#ffeca4");
        vGrad.addColorStop(1, "#fff8d8");
        lg.fillStyle = vGrad;
        lg.fillRect(bx - 2, topY, bw + 4, bh + 2);

        // Cylindrical edge shading (real 3D wrap around the tube)
        const hGrad = lg.createLinearGradient(bx, 0, bx + bw, 0);
        hGrad.addColorStop(0, "rgba(88, 28, 6, 0.58)");
        hGrad.addColorStop(0.18, "rgba(156, 60, 14, 0.18)");
        hGrad.addColorStop(0.46, "rgba(255, 250, 220, 0.26)");
        hGrad.addColorStop(0.62, "rgba(255, 240, 186, 0.12)");
        hGrad.addColorStop(0.82, "rgba(156, 60, 14, 0.18)");
        hGrad.addColorStop(1, "rgba(88, 28, 6, 0.58)");
        lg.fillStyle = hGrad;
        lg.fillRect(bx - 2, topY, bw + 4, bh + 2);

        // Subtle hot flame glow near lower center
        const core = lg.createRadialGradient(lw * 0.5, botY - bh * 0.18, 1, lw * 0.5, botY - bh * 0.2, bw * 0.56);
        core.addColorStop(0, "rgba(255, 253, 236, 0.92)");
        core.addColorStop(0.48, "rgba(255, 212, 118, 0.42)");
        core.addColorStop(1, "rgba(255, 160, 56, 0)");
        lg.fillStyle = core;
        lg.fillRect(bx - 2, topY, bw + 4, bh + 2);

        // Subtle vertical paper panel ribs
        lg.strokeStyle = "rgba(92, 34, 8, 0.34)";
        lg.lineWidth = 1.1;
        [0.32, 0.5, 0.68].forEach(f => {
            const rx = bx + bw * f;
            lg.beginPath();
            lg.moveTo(rx, topY + 2);
            lg.lineTo(rx + (f - 0.5) * -2, botY);
            lg.stroke();
        });

        // Delicate horizontal bamboo hoop
        lg.strokeStyle = "rgba(104, 42, 10, 0.22)";
        lg.lineWidth = 0.9;
        lg.beginPath();
        lg.ellipse(lw * 0.5, topY + bh * 0.44, bw * 0.52, 3.2, 0, 0.15, Math.PI - 0.15);
        lg.stroke();

        lg.restore();

        // Perspective circular bamboo bottom mouth + glowing inner flame dot
        lg.fillStyle = "#5c2e12";
        lg.beginPath();
        lg.ellipse(lw * 0.5, botY, bw * 0.46, 4.4, 0, 0, Math.PI * 2);
        lg.fill();
        lg.fillStyle = "#fff2bc";
        lg.beginPath();
        lg.ellipse(lw * 0.5, botY - 0.4, bw * 0.2, 2.1, 0, 0, Math.PI * 2);
        lg.fill();

        /* 2. Soft golden radial glow sprite (for overlapping festival haze) */
        const gs = 64;
        const gCanvas = document.createElement("canvas");
        gCanvas.width = gs;
        gCanvas.height = gs;
        const gg = gCanvas.getContext("2d");
        const grad = gg.createRadialGradient(gs / 2, gs / 2, 0, gs / 2, gs / 2, gs / 2);
        grad.addColorStop(0, "rgba(255, 240, 188, 0.72)");
        grad.addColorStop(0.28, "rgba(255, 192, 92, 0.42)");
        grad.addColorStop(0.62, "rgba(255, 138, 48, 0.12)");
        grad.addColorStop(1, "rgba(255, 120, 32, 0)");
        gg.fillStyle = grad;
        gg.fillRect(0, 0, gs, gs);

        skySprites = { lantern: lCanvas, glow: gCanvas };
        return skySprites;
    }

    function seedSky() {
        skyLanterns.length = 0;
        skyStars.length = 0;

        /* Subtle twinkling stars high in the blue-hour indigo zenith */
        for (let i = 0; i < 65; i++) {
            skyStars.push({
                x: Math.random(),
                y: Math.random() * 0.62,
                r: 0.6 + Math.random() * 1.15,
                a: 0.24 + Math.random() * 0.55,
                ph: Math.random() * Math.PI * 2,
                sp: 0.7 + Math.random() * 1.8
            });
        }

        /* 96 3D floating lanterns in 3 atmospheric tiers (far, mid, near) */
        const total = 96;
        for (let i = 0; i < total; i++) {
            let z, xSpread;
            if (i < 48) {
                // Far festival river — dense sea of tiny golden lights
                z = 4.6 + Math.random() * 4.2;
                xSpread = 2.6;
            } else if (i < 82) {
                // Midground — clearly cylindrical drifting amber lanterns
                z = 2.1 + Math.random() * 2.5;
                xSpread = 2.15;
            } else {
                // Near foreground — larger detailed lanterns framing the sides
                z = 0.95 + Math.random() * 1.15;
                xSpread = 1.95;
            }

            let x = (Math.random() * 2 - 1) * xSpread;
            // Push near lanterns slightly off dead-center so hero lantern shines
            if (z < 1.9 && Math.abs(x) < 0.42) {
                x = (x < 0 ? -1 : 1) * (0.48 + Math.random() * 0.75);
            }

            skyLanterns.push({
                x,
                y: -1.15 + Math.random() * 2.4, // normalized 3D height
                z,
                speedY: (0.048 + Math.random() * 0.052) * (1.2 / Math.pow(z, 0.22)),
                driftX: (Math.random() - 0.5) * 0.025 + 0.012, // gentle breeze rightward
                swayAmp: 0.04 + Math.random() * 0.06,
                swayFreq: 0.35 + Math.random() * 0.55,
                phase: Math.random() * Math.PI * 2,
                tiltAmp: 0.06 + Math.random() * 0.09,
                flickerFreq: 6 + Math.random() * 7,
                flickerPh: Math.random() * Math.PI * 2,
                sizeMul: 0.85 + Math.random() * 0.38
            });
        }

        // Far-to-near painter's order (closer lanterns overlap distant ones!)
        skyLanterns.sort((a, b) => b.z - a.z);
    }

    function drawLanternSky(time, dt) {
        if (!skyCtx || !sw || !sh) return;
        const sprites = buildSkySprites();

        skyCtx.clearRect(0, 0, sw, sh);

        /* Subtle zenith stars above the warm horizon glow */
        skyCtx.save();
        for (let i = 0; i < skyStars.length; i++) {
            const st = skyStars[i];
            const tw = 0.65 + 0.35 * Math.sin(time * st.sp + st.ph);
            skyCtx.globalAlpha = st.a * tw * (1 - st.y * 0.9);
            skyCtx.fillStyle = "#eef2ff";
            skyCtx.beginPath();
            skyCtx.arc(st.x * sw, st.y * sh, st.r, 0, Math.PI * 2);
            skyCtx.fill();
        }
        skyCtx.restore();

        /* Soft collective golden haze rising from lower horizon */
        const hazeAlpha = 0.16 + 0.03 * Math.sin(time * 0.5);
        const hGrad = skyCtx.createLinearGradient(0, sh * 0.45, 0, sh);
        hGrad.addColorStop(0, "rgba(255, 168, 76, 0)");
        hGrad.addColorStop(0.65, `rgba(255, 158, 70, ${(hazeAlpha * 0.65).toFixed(3)})`);
        hGrad.addColorStop(1, `rgba(255, 178, 88, ${hazeAlpha.toFixed(3)})`);
        skyCtx.fillStyle = hGrad;
        skyCtx.fillRect(0, sh * 0.45, sw, sh * 0.55);

        /* Project & draw all 96 3D floating lanterns back-to-front */
        const fov = Math.min(sw, sh) * 0.95;
        const vpX = sw * 0.5;
        const vpY = sh * 0.42; // looking slightly upward into the vast sky

        for (let i = 0; i < skyLanterns.length; i++) {
            const L = skyLanterns[i];
            if (!REDUCED_MOTION && dt > 0) {
                L.y -= L.speedY * dt;
                L.x += L.driftX * dt;
                if (L.y < -1.35) {
                    L.y = 1.25 + Math.random() * 0.25;
                    L.x = (Math.random() * 2 - 1) * (L.z > 4.5 ? 2.6 : 2.1);
                    if (L.z < 1.9 && Math.abs(L.x) < 0.42) {
                        L.x = (L.x < 0 ? -1 : 1) * (0.48 + Math.random() * 0.75);
                    }
                }
                if (L.x > 2.8) L.x = -2.8;
            }

            const sway = Math.sin(time * L.swayFreq + L.phase) * L.swayAmp;
            const persp = fov / (L.z * 320);
            const sx = vpX + (L.x + sway) * sw * 0.52 * (1.25 / Math.pow(L.z, 0.78));
            const sy = vpY + L.y * sh * 0.68 * (1.15 / Math.pow(L.z, 0.42));

            // Skip if outside screen
            const drawH = clamp(168 * persp * L.sizeMul, 6, 92);
            const drawW = drawH * 0.69;
            if (sx + drawW < -20 || sx - drawW > sw + 20 || sy + drawH < -20 || sy - drawH > sh + 20) {
                continue;
            }

            const flick = 0.9 + 0.1 * Math.sin(time * L.flickerFreq + L.flickerPh);
            const depthFade = clamp(1.05 - (L.z - 1.0) * 0.08, 0.26, 0.96);
            const vFade = clamp(1 - Math.abs(L.y) * 0.35, 0.2, 1);
            const alpha = depthFade * vFade * flick;

            // Additive golden atmosphere halo behind each lantern
            const haloSize = drawH * 2.15;
            skyCtx.save();
            skyCtx.globalCompositeOperation = "lighter";
            skyCtx.globalAlpha = alpha * (L.z > 4.5 ? 0.52 : 0.36);
            skyCtx.drawImage(
                sprites.glow,
                sx - haloSize * 0.5,
                sy - haloSize * 0.5,
                haloSize,
                haloSize
            );
            skyCtx.restore();

            // Pre-rendered 3D cylindrical Kongming lantern body
            const tilt = Math.sin(time * L.swayFreq * 0.9 + L.phase) * L.tiltAmp;
            skyCtx.save();
            skyCtx.translate(sx, sy);
            skyCtx.rotate(tilt);
            skyCtx.globalAlpha = alpha;
            skyCtx.drawImage(
                sprites.lantern,
                -drawW * 0.5,
                -drawH * 0.5,
                drawW,
                drawH
            );
            skyCtx.restore();
        }
    }

    /* -------------------------------------
       SMALL LANTERNS (fallback if legacy markup exists)
    ------------------------------------- */

    function updateSmallLanterns(time) {
        if (!smallLanterns.length) return;

        const stageW = stage.clientWidth || window.innerWidth;
        const stageH = stage.clientHeight || window.innerHeight;

        smallLanterns.forEach((element, index) => {
            const config = SMALL_CONFIG[index % SMALL_CONFIG.length];
            const localTime = time - config.delay;

            if (localTime < 0) {
                element.style.opacity = "0";
                return;
            }

            const progress = (localTime % config.period) / config.period;
            const fadeIn = clamp(progress / 0.14, 0, 1);
            const fadeOut = clamp((1 - progress) / 0.2, 0, 1);
            const opacity = fadeIn * fadeOut;

            const swayX = Math.sin(progress * Math.PI * 2.2 + config.phase) * config.sway;
            const bobY = Math.sin(progress * Math.PI * 3.0 + config.phase) * config.sway * 0.35;

            const x = (config.startX + (config.endX - config.startX) * progress) * stageW + swayX;
            const y = (config.startY + (config.endY - config.startY) * progress) * stageH + bobY;

            const rotation = Math.sin(progress * Math.PI * 3.1 + config.phase) * 7;
            const scale = config.scale * (0.82 + 0.3 * progress);

            element.style.opacity = opacity.toFixed(3);
            element.style.transform =
                `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) ` +
                `rotate(${rotation.toFixed(2)}deg) ` +
                `scale(${scale.toFixed(3)})`;
        });
    }

    /* -------------------------------------
       TAP TO LIGHT HANDLER
    ------------------------------------- */

    function igniteLantern() {
        if (!active || lit) return;

        lit = true;
        litAt = elapsed;
        risen = false;
        mainLantern.classList.remove("is-awaiting-tap");
        mainLantern.setAttribute("aria-label", "Lantern lit and rising");

        sound("unlock");
        sound("lanternIgnite");

        if (REDUCED_MOTION) {
            mainLantern.style.setProperty("--ignite", "1");
            drawLantern3D(elapsed, 1, 0.2, 0);
            reducedTimer = window.setTimeout(() => {
                reducedTimer = null;
                if (!active) return;
                completed = true;
                mainLantern.style.opacity = "0";
                sound("lanternChime");
                dispatchComplete();
            }, CONFIG.reducedDuration);
        }
    }

    function handleTap(event) {
        if (!active || lit) return;
        event.preventDefault();
        igniteLantern();
    }

    function handleKeyDown(event) {
        if (!active || lit) return;
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            igniteLantern();
        }
    }

    mainLantern.addEventListener("click", handleTap);
    mainLantern.addEventListener("keydown", handleKeyDown);

    /* -------------------------------------
       FRAME LOOP
    ------------------------------------- */

    function frame(timestamp) {
        if (!active) return;
        if (startTs === null) startTs = timestamp;
        if (lastTs === null) lastTs = timestamp;

        /* Scene clocks follow wall time so ignite / rise / reveal land
           on time even when a slow frame arrives late. */
        const dt = clamp((timestamp - lastTs) / 1000, 0, 0.05);
        lastTs = timestamp;
        elapsed = Math.max(0, (timestamp - startTs) / 1000);

        updateMainLantern(elapsed, dt);
        drawLanternSky(elapsed, dt);
        updateSmallLanterns(elapsed);

        if (lit) {
            const sinceLit = elapsed - litAt;

            if (!risen && sinceLit >= CONFIG.riseStart) {
                risen = true;
                sound("lanternRise");
            }

            if (!completed && sinceLit >= CONFIG.riseEnd) {
                completed = true;
                sound("lanternChime");
                dispatchComplete();
            }
        }

        rafId = requestAnimationFrame(frame);
    }

    /* -------------------------------------
       PUBLIC API
    ------------------------------------- */

    function stop() {
        active = false;
        lit = false;
        litAt = 0;
        completed = false;
        risen = false;
        elapsed = 0;
        lastTs = null;
        startTs = null;
        embers.length = 0;
        emberSpawnAcc = 0;

        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }

        if (reducedTimer !== null) {
            window.clearTimeout(reducedTimer);
            reducedTimer = null;
        }

        if (ctx && cw && ch) {
            ctx.clearRect(0, 0, cw, ch);
        }
        if (skyCtx && sw && sh) {
            skyCtx.clearRect(0, 0, sw, sh);
        }

        stage.classList.remove("is-active");
        mainLantern.classList.remove("is-awaiting-tap");
        mainLantern.setAttribute("aria-label", "Tap the lantern to light it up");
        mainLantern.style.removeProperty("--ignite");
        mainLantern.style.transform = "";
        mainLantern.style.opacity = "";

        smallLanterns.forEach(element => {
            element.style.transform = "";
            element.style.opacity = "";
        });
    }

    function start() {
        stop();

        active = true;
        lit = false;
        litAt = 0;
        completed = false;
        risen = false;
        elapsed = 0;
        lastTs = null;
        startTs = null;

        stage.classList.add("is-active");
        mainLantern.classList.add("is-awaiting-tap");
        resizeCanvas();
        seedSky();

        if (REDUCED_MOTION) {
            mainLantern.style.setProperty("--ignite", "0");
            mainLantern.style.transform = "translate(-50%, -50%)";
            mainLantern.style.opacity = "1";
            drawLantern3D(0, 0, 0, 0);
            drawLanternSky(0, 0);
            return;
        }

        updateMainLantern(0, 0);
        drawLanternSky(0, 0);
        updateSmallLanterns(0);
        rafId = requestAnimationFrame(frame);
    }

    window.LanternFX = Object.freeze({
        start,
        stop,
        ignite: igniteLantern,
        getActive() { return active; },
        isLit() { return lit; },
        isCompleted() { return completed; },
        getElapsed() { return elapsed; }
    });

    console.log("[LanternFX] Tap-to-light 3D cylindrical lantern ready.");
})();
