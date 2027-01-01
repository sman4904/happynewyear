/* =========================================================
   NEW YEAR 2027 — CINEMATIC FIREWORKS ENGINE (Fireworks3D)

   Everything in the fireworks scene is drawn on ONE canvas:
     1. Three decorated skyrockets bundled together on the launch
        pad (paper-wrapped bodies, gold bands, pointed nose cones,
        clay nozzles, guide sticks, fuses and a binding cord).
     2. The visitor lights them: main.js calls arm() when the scene
        opens (static preview on the pad) and start() when the
        "Light the rockets" button is pressed.
     3. Fuse burn → ignition flash → fast powered flight with an
        exhaust flame, glowing sparks and a drifting smoke trail.
     4. A realistic 3D-projected shell burst at the rocket's EXACT
        final point. Each rocket carries a different shell:
          ruby   → red peony with a golden pistil + crackle
          royal  → blue chrysanthemum with long trails + pistil
          violet → violet/rose brocade, gold willow streamers,
                   a tilted teal ring + crackle
        Stars and sparks are drawn as additive glow sprites on a
        separate light layer that fades every frame, which gives the
        long, soft streak trails real fireworks photographs have.
     5. A glowing message in the upper band after each burst, in order.
     6. "newyear:fireworkscomplete" only after the third message; the
        whole show is paced to finish in under ~9 seconds.

   The single source of truth for a rocket's position is
   rocket.x / rocket.y. The burst reads those values, and the
   flight path ends exactly on the target (flightPoint(r, 1)).

   main.js calls arm() / start() / stop(). The loop stops itself
   after the finale and once all particles have faded.
   ========================================================= */

(() => {
    "use strict";

    const TAU = Math.PI * 2;

    const MESSAGES = [
        "Here's to all the beautiful days ahead ♡",
        "May all your little dreams come true ✨",
        "And may you always have a reason to smile ♡"
    ];

    /* Pacing: the whole show (click → Continue unlock) is ~8.5 s.
       fuse 0.56 s → flight 0.76 s → burst → message 1.02 s → gap.
       MSG_DRIFT is the beat after the pop when the line starts to
       drift a little downward while the burst blooms. */
    const TIMING = {
        BURN_DELAY: 0.08,
        FUSE: 0.56,
        FLIGHT: 0.76,
        MSG_DELAY: 0.08,
        MSG_DRIFT: 0.18,
        MSG_HOLD: 1.02,
        GAP: 0.10,
        END_HOLD: 0.36,
        END_GRACE: 2.2
    };

    /* Optional live-synthesised sounds (js/sound-effects.js). Every call
       is guarded so a missing / blocked audio device never touches the show. */
    function sound(name, ...args) {
        const fx = window.SoundFX;
        if (!fx || typeof fx[name] !== "function") return;
        try {
            fx[name](...args);
        } catch (error) {
            /* sound is optional */
        }
    }

    const ROCKET_LEN = 96;
    const ROCKET_WIDTH = 15.5;
    const ROCKET_SPACING = 31;   // gap between the rockets' tails in the bundle
    const ROCKET_STICK = 0.34;   // guide stick length below the nozzle, in rocket lengths

    const LIGHT_FADE = 5.0;      // how fast the light layer forgets (trail length)
    const GLOW_SIZE = 64;        // glow sprite resolution

    /* Three distinct rockets: colours, fuses, tilts, targets, shells */
    const ROCKET_DEFS = [
        {
            name: "ruby",
            shell: "peony",
            body: "#c62f4c",
            bodyDark: "#6f142b",
            bodyLight: "#ff8ea1",
            fin: "#9c213e",
            finDark: "#621127",
            finLight: "#ffa2b3",
            nose: "#ffd27a",
            noseDark: "#b67822",
            noseLight: "#fff4c8",
            emblem: "#ffe3a0",
            fuseBase: [0.6, 1.0],
            fuseCtrl: [-13, 7.6],
            fuseTip: [-18, 20],
            tilt: -11.5,
            target: { x: 0.23, yFrac: 0.6 },
            radiusFactor: 1.0,
            /* Bézier flight shape: launch along the nose for `lift` of the
               distance, approach the target with a sideways `sweep` and
               arrive slightly from below (`arrive`). */
            path: { lift: 0.36, arrive: 0.2, sweep: 0.26 },
            palette: ["#ff5c7a", "#ffd166", "#fff1d6", "#ff9a5a"],
            message: MESSAGES[0]
        },
        {
            name: "royal",
            shell: "chrysanthemum",
            body: "#2f5fe0",
            bodyDark: "#132a86",
            bodyLight: "#8ab6ff",
            fin: "#1f47b8",
            finDark: "#102a7c",
            finLight: "#9cc2ff",
            nose: "#ffe1a0",
            noseDark: "#b98a3c",
            noseLight: "#fffbe8",
            emblem: "#ffeec2",
            fuseBase: [3.0, 1.0],
            fuseCtrl: [10, 8],
            fuseTip: [8.5, 21],
            tilt: 0,
            target: { x: 0.5, yFrac: 0.48 },
            radiusFactor: 1.08,
            path: { lift: 0.42, arrive: 0.24, sweep: 0.06 },
            palette: ["#5aa8ff", "#ffd67a", "#ffffff", "#9c8cff"],
            message: MESSAGES[1]
        },
        {
            name: "violet",
            shell: "willow",
            body: "#8a4be0",
            bodyDark: "#45197f",
            bodyLight: "#c9a0ff",
            fin: "#6c33b8",
            finDark: "#3f1877",
            finLight: "#d9b8ff",
            nose: "#ffb2cf",
            noseDark: "#b85c86",
            noseLight: "#ffe6ef",
            emblem: "#ffe0ee",
            fuseBase: [0.6, 1.0],
            fuseCtrl: [13, 7.6],
            fuseTip: [18, 20],
            tilt: 11.5,
            target: { x: 0.77, yFrac: 0.57 },
            radiusFactor: 0.98,
            path: { lift: 0.36, arrive: 0.2, sweep: 0.26 },
            palette: ["#b982ff", "#ff8fc7", "#ffe9b0", "#7fe3d4"],
            message: MESSAGES[2]
        }
    ];

    /* -------------------------------------
       DOM REFERENCES
    ------------------------------------- */

    const canvas = document.getElementById("fireworks-canvas");
    const stageEl = document.getElementById("rocket-stage");
    const topEl = document.getElementById("fireworks-top");
    const messageEl = document.getElementById("fireworks-message");
    const messageTextEl = document.getElementById("fireworks-message-text");

    const REDUCED_MOTION = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    const ctx = canvas ? canvas.getContext("2d") : null;

    if (!canvas || !ctx) {
        console.warn("[Fireworks3D] Canvas not found. Using fallback flow.");

        let fallbackTimer = null;

        const fallbackComplete = () => {
            window.clearTimeout(fallbackTimer);
            fallbackTimer = window.setTimeout(() => {
                fallbackTimer = null;
                window.dispatchEvent(
                    new CustomEvent("newyear:fireworkscomplete")
                );
            }, 800);
        };

        window.Fireworks3D = Object.freeze({
            arm() { fallbackComplete(); },
            start() { fallbackComplete(); },
            stop() {
                window.clearTimeout(fallbackTimer);
                fallbackTimer = null;
            },
            getActive() { return false; },
            isArmed() { return false; },
            isCompleted() { return false; },
            getExplosionCount() { return 0; },
            getPhase() { return "idle"; }
        });
        return;
    }

    /* Second, off-screen canvas: the "light layer". Light drawn here
       is faded a little every frame (destination-out) and then added
       onto the main canvas with "lighter" — long-exposure trails. */
    const fxCanvas = document.createElement("canvas");
    const fxCtx = fxCanvas.getContext("2d");

    /* -------------------------------------
       SMALL MATH HELPERS
    ------------------------------------- */

    const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
    const rand = (min, max) => min + Math.random() * (max - min);
    const pick = list => list[(Math.random() * list.length) | 0];

    function hexToRgb(hex) {
        let h = String(hex).replace("#", "");
        if (h.length === 3) {
            h = h.split("").map(c => c + c).join("");
        }
        const n = parseInt(h, 16) || 0;
        return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
    }

    function rgba(hex, alpha) {
        const c = hexToRgb(hex);
        return `rgba(${c.r},${c.g},${c.b},${clamp(alpha, 0, 1).toFixed(3)})`;
    }

    function rotatePoint(x, y, angle) {
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        return { x: x * c - y * s, y: x * s + y * c };
    }

    function quadPoint(p0, p1, p2, t) {
        const u = 1 - t;
        return {
            x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
            y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y
        };
    }

    /* -------------------------------------
       GLOW SPRITES
       One small radial-gradient sprite per colour: a white-hot core,
       a tinted body and a soft transparent halo. Drawn with the
       "lighter" blend mode, overlaps bloom like real pyrotechnic light.
    ------------------------------------- */

    const glowCache = new Map();

    function getGlowSprite(hex) {
        let sprite = glowCache.get(hex);
        if (sprite) return sprite;

        sprite = document.createElement("canvas");
        sprite.width = GLOW_SIZE;
        sprite.height = GLOW_SIZE;

        const g = sprite.getContext("2d");
        const c = hexToRgb(hex);
        const r = GLOW_SIZE / 2;

        const core = {
            r: Math.round(c.r + (255 - c.r) * 0.5),
            g: Math.round(c.g + (255 - c.g) * 0.5),
            b: Math.round(c.b + (255 - c.b) * 0.5)
        };

        const grad = g.createRadialGradient(r, r, 0, r, r, r);
        grad.addColorStop(0, "rgba(255,255,255,1)");
        grad.addColorStop(0.12, `rgba(${core.r},${core.g},${core.b},0.96)`);
        grad.addColorStop(0.3, `rgba(${c.r},${c.g},${c.b},0.62)`);
        grad.addColorStop(0.55, `rgba(${c.r},${c.g},${c.b},0.22)`);
        grad.addColorStop(0.8, `rgba(${c.r},${c.g},${c.b},0.06)`);
        grad.addColorStop(1, `rgba(${c.r},${c.g},${c.b},0)`);

        g.fillStyle = grad;
        g.beginPath();
        g.arc(r, r, r, 0, TAU);
        g.fill();

        glowCache.set(hex, sprite);
        return sprite;
    }

    function drawGlow(target, color, x, y, radius, alpha) {
        if (alpha <= 0.012 || radius <= 0.2) return;
        const sprite = getGlowSprite(color);
        target.globalAlpha = clamp(alpha, 0, 1);
        target.drawImage(
            sprite,
            x - radius, y - radius,
            radius * 2, radius * 2
        );
    }

    /* -------------------------------------
       STATE
    ------------------------------------- */

    let armed = false;       // preview on the pad, waiting for the lighter
    let active = false;      // show has been lit (running or finished)
    let running = false;     // rAF loop is live
    let rafId = null;
    let reducedTimers = [];
    let lastTs = null;

    let w = 0;
    let h = 0;
    let dpr = 1;
    let view = null;

    let elapsed = 0;
    let phase = "idle"; // idle | fuse | flight | burst | gap | finished
    let phaseStart = 0;
    let activeIndex = 0;
    let messageShown = false;
    let messageDrifting = false;
    let completed = false;
    let explosionCount = 0;
    let emptySince = null;   // when the last particle faded (finished phase)

    let rockets = [];
    let sparks = [];
    let smokes = [];
    let flashes = [];

    /* -------------------------------------
       CANVAS SIZING (DPR aware, CSS-pixel drawing)
    ------------------------------------- */

    function ensureCanvasSize() {
        const cw = Math.round(canvas.clientWidth);
        const ch = Math.round(canvas.clientHeight);

        if (cw < 2 || ch < 2) return false;

        const ratio = Math.min(window.devicePixelRatio || 1, 2);

        if (cw !== w || ch !== h || ratio !== dpr) {
            w = cw;
            h = ch;
            dpr = ratio;

            const pw = Math.round(cw * ratio);
            const ph = Math.round(ch * ratio);

            canvas.width = pw;
            canvas.height = ph;
            fxCanvas.width = pw;
            fxCanvas.height = ph;

            fxCtx.setTransform(1, 0, 0, 1, 0, 0);
            fxCtx.clearRect(0, 0, pw, ph);
        }

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        return true;
    }

    /* -------------------------------------
       VIEW: MAP THE LAYOUT ANCHORS INTO CANVAS SPACE
       getBoundingClientRect includes any scene-transition scale, so
       converting through the canvas rect keeps the bundle glued to
       #rocket-stage on every screen size. The top band's bottom edge
       tells the engine where the free "sky" begins, so bursts always
       bloom below the heading / messages.
    ------------------------------------- */

    function readGeometry() {
        const W = w || canvas.clientWidth || window.innerWidth;
        const H = h || canvas.clientHeight || window.innerHeight;

        let origin = { x: W / 2, y: H * 0.72 };
        let stageH = H * 0.24;
        let skyTop = H * 0.18;

        const cRect = canvas.getBoundingClientRect();
        const sRect = stageEl ? stageEl.getBoundingClientRect() : null;
        const tRect = topEl ? topEl.getBoundingClientRect() : null;

        if (
            sRect &&
            sRect.width > 0 &&
            sRect.height > 0 &&
            cRect.width > 0 &&
            cRect.height > 0
        ) {
            const kx = W / cRect.width;
            const ky = H / cRect.height;

            origin = {
                x: (sRect.left + sRect.width / 2 - cRect.left) * kx,
                y: (sRect.top + sRect.height * 0.8 - cRect.top) * ky
            };
            stageH = sRect.height * ky;
        }

        if (tRect && tRect.height > 0 && cRect.height > 0) {
            skyTop = (tRect.bottom - cRect.top) * (H / cRect.height) + 6;
        }

        const scale = clamp(
            clamp(stageH / 205, 0.72, 1.12) *
                clamp(W / 680, 0.86, 1.06),
            0.68,
            1.15
        );

        /* Free sky: below the text band and above the resting noses */
        const restNose = origin.y - ROCKET_LEN * scale;
        let skyBottom = restNose - 14;

        if (skyBottom - skyTop < 100) {
            skyTop = Math.min(skyTop, Math.max(H * 0.1, skyBottom - 120));
            skyBottom = Math.max(skyBottom, skyTop + 100);
        }

        return { W, H, origin, stageH, scale, skyTop, skyBottom };
    }

    /* -------------------------------------
       ROCKET GEOMETRY & TARGETS
    ------------------------------------- */

    function bundleBase(index, origin, scale) {
        return {
            x: origin.x + (index - 1) * ROCKET_SPACING * scale,
            y: origin.y,
            angle: (ROCKET_DEFS[index].tilt * Math.PI) / 180
        };
    }

    function getRadius(g, index) {
        const windowH = Math.max(80, g.skyBottom - g.skyTop);
        const base = clamp(
            Math.min(g.W * 0.24, g.H * 0.225, windowH * 0.5),
            52,
            168
        );
        return base * ROCKET_DEFS[index].radiusFactor;
    }

    function getTarget(index, g) {
        const def = ROCKET_DEFS[index];
        const R = getRadius(g, index);
        const windowH = Math.max(80, g.skyBottom - g.skyTop);
        const margin = R * 1.06 + 8;

        const x = clamp(
            g.W * def.target.x,
            Math.min(margin, g.W / 2),
            Math.max(g.W - margin, g.W / 2)
        );

        const minY = g.skyTop + R * 1.02;
        const maxY = g.skyBottom - R * 0.5;
        const desired = g.skyTop + windowH * def.target.yFrac;
        const y = clamp(desired, minY, Math.max(minY, maxY));

        return { x, y, R };
    }

    /* Rocket path: a cubic Bézier curve
         P0 = launch pad nose
         P1 = pad + launch direction × span × lift   (leaves along the nose)
         P2 = target pulled back along the travel direction × sweep and
              dropped below the target × span × arrive (curves in, rising)
         P3 = exact burst target
       The rocket eases out along the curve (s = 1 − (1 − q)^1.6) and
       flightPoint(rocket, 1) is always exactly (target.x, target.y). */
    function flightPoint(rocket, p) {
        const q = clamp(p, 0, 1);
        const s = 1 - Math.pow(1 - q, 1.6);
        const u = 1 - s;

        const b0 = u * u * u;
        const b1 = 3 * u * u * s;
        const b2 = 3 * u * s * s;
        const b3 = s * s * s;

        return {
            x: b0 * rocket.sx + b1 * rocket.c1x + b2 * rocket.c2x + b3 * rocket.tx,
            y: b0 * rocket.sy + b1 * rocket.c1y + b2 * rocket.c2y + b3 * rocket.ty
        };
    }

    function fusePoint(def, scale, burnT) {
        const p0 = { x: def.fuseBase[0] * scale, y: def.fuseBase[1] * scale };
        const p1 = { x: def.fuseCtrl[0] * scale, y: def.fuseCtrl[1] * scale };
        const p2 = { x: def.fuseTip[0] * scale, y: def.fuseTip[1] * scale };
        return quadPoint(p0, p1, p2, 1 - clamp(burnT, 0, 1));
    }

    /* -------------------------------------
       RESET
    ------------------------------------- */

    function resetState() {
        rockets = ROCKET_DEFS.map((def, index) => ({
            def,
            index,
            state: "idle", // idle | fuse | flight | exploded
            burnT: 0,
            x: 0,
            y: 0,
            angle: (def.tilt * Math.PI) / 180,
            sx: 0,
            sy: 0,
            tx: 0,
            ty: 0,
            c1x: 0,
            c1y: 0,
            c2x: 0,
            c2y: 0,
            R: 0,
            trailAcc: 0,
            exhaustAcc: 0,
            smokeAcc: 0,
            fuseAcc: 0,
            fuseSmokeAcc: 0
        }));

        sparks = [];
        smokes = [];
        flashes = [];

        elapsed = 0;
        phase = "idle";
        phaseStart = 0;
        activeIndex = 0;
        messageShown = false;
        messageDrifting = false;
        completed = false;
        explosionCount = 0;
        emptySince = null;
        lastTs = null;
    }

    /* -------------------------------------
       MESSAGE DOM
    ------------------------------------- */

    function showMessage(text) {
        if (!messageEl || !messageTextEl) return;
        messageTextEl.textContent = text;
        /* Start each line at rest; the downward drift is added a beat later */
        messageEl.classList.remove("hiding", "drifting");
        messageEl.classList.add("visible");
    }

    function hideMessage() {
        if (!messageEl) return;
        messageEl.classList.remove("visible");
        messageEl.classList.add("hiding");
    }

    function resetMessage() {
        messageDrifting = false;
        if (!messageEl) return;
        messageEl.classList.remove("visible", "hiding", "drifting");
        if (messageTextEl) messageTextEl.textContent = "";
    }

    function complete() {
        if (completed) return;
        completed = true;
        window.dispatchEvent(new CustomEvent("newyear:fireworkscomplete"));
    }

    function clearLayers() {
        if (!w || !h) return;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
        ctx.clearRect(0, 0, w, h);

        fxCtx.setTransform(1, 0, 0, 1, 0, 0);
        fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
        fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    /* -------------------------------------
       PARTICLES
       Sparks live on the light layer: x/y in CSS pixels, velocity in
       px/s, drag as an exponential decay rate, gravity in px/s².
       A negative age is a delay (glitter / crackle waits to be lit).
    ------------------------------------- */

    function addSpark(o) {
        const x = o.x;
        const y = o.y;

        const p = {
            x: x,
            y: y,
            px: x,
            py: y,
            vx: o.vx || 0,
            vy: o.vy || 0,
            age: -(o.delay || 0),
            life: o.life,
            size: o.size,
            color: o.color,
            cool: o.cool || null,
            drag: o.drag == null ? 0.9 : o.drag,
            gravity: o.gravity == null ? 60 : o.gravity,
            twinkle: o.twinkle || 0,
            twSpeed: o.twSpeed || 0,
            twPhase: o.twPhase == null ? Math.random() * TAU : o.twPhase
        };

        sparks.push(p);
        return p;
    }

    function addSmoke(o) {
        smokes.push({
            x: o.x,
            y: o.y,
            vx: o.vx || 0,
            vy: o.vy || 0,
            radius: o.radius,
            grow: o.grow || 0,
            age: 0,
            life: o.life,
            alpha: o.alpha,
            color: o.color || "196,186,220",
            drag: o.drag == null ? 0.9 : o.drag,
            lit: o.lit || 0
        });
    }

    function updateParticles(dt) {
        for (let i = flashes.length - 1; i >= 0; i--) {
            const f = flashes[i];
            f.age += dt;
            if (f.age >= f.life) flashes.splice(i, 1);
        }

        for (let i = smokes.length - 1; i >= 0; i--) {
            const sm = smokes[i];
            sm.age += dt;
            if (sm.age >= sm.life) {
                smokes.splice(i, 1);
                continue;
            }
            const d = Math.exp(-sm.drag * dt);
            sm.vx *= d;
            sm.vy *= d;
            sm.x += sm.vx * dt;
            sm.y += sm.vy * dt;
            sm.radius += sm.grow * dt;
        }

        for (let i = sparks.length - 1; i >= 0; i--) {
            const p = sparks[i];
            p.age += dt;

            if (p.age >= p.life) {
                sparks.splice(i, 1);
                continue;
            }

            /* Still waiting to be lit */
            if (p.age <= 0) continue;

            const d = Math.exp(-p.drag * dt);
            p.vx *= d;
            p.vy *= d;
            p.vy += p.gravity * dt;

            p.px = p.x;
            p.py = p.y;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
        }
    }

    /* -------------------------------------
       SHELL BUILDERS
       Stars are distributed on a Fibonacci sphere and projected to 2D:
       the depth (z) component gives nearer stars a slightly bigger,
       longer-lived look, so a burst reads as a volume, not a disc.
       With exponential drag the star glides to rest at v0 / drag, so
       "reach" is measured as a fraction of the burst radius R.
    ------------------------------------- */

    function sphereDirection(k, count, rot) {
        const y = 1 - ((k + 0.5) / count) * 2;
        const r = Math.sqrt(Math.max(0, 1 - y * y));
        const phi = k * 2.399963229728653; // golden angle

        let x = Math.cos(phi) * r;
        let z = Math.sin(phi) * r;

        let c = Math.cos(rot.y);
        let s = Math.sin(rot.y);
        const x1 = x * c + z * s;
        const z1 = -x * s + z * c;

        c = Math.cos(rot.x);
        s = Math.sin(rot.x);
        const y1 = y * c - z1 * s;
        const z2 = y * s + z1 * c;

        c = Math.cos(rot.z);
        s = Math.sin(rot.z);

        return { x: x1 * c - y1 * s, y: x1 * s + y1 * c, z: z2 };
    }

    function emitSphere(rocket, opts) {
        const count = opts.count | 0;
        const drag = opts.drag;
        const jitter = opts.jitter == null ? 0.1 : opts.jitter;
        const rot = {
            x: rand(-0.55, 0.55),
            y: rand(0, TAU),
            z: rand(-0.35, 0.35)
        };

        for (let i = 0; i < count; i++) {
            const dir = sphereDirection(i, count, rot);

            let dx = dir.x + rand(-jitter, jitter);
            let dy = dir.y + rand(-jitter, jitter);
            let dz = dir.z + rand(-jitter, jitter);

            const len = Math.hypot(dx, dy, dz) || 1;
            dx /= len;
            dy /= len;
            dz /= len;

            const depth = (dz + 1) / 2; // 0 = far side, 1 = near side
            const reach = rand(opts.reach[0], opts.reach[1]) * rocket.R;
            const speed = reach * drag;
            const size = rand(opts.size[0], opts.size[1]) * (0.82 + depth * 0.42);
            const life = rand(opts.life[0], opts.life[1]) * (0.84 + depth * 0.28);
            const color = opts.color(i, depth);

            let cool = null;
            if (typeof opts.cool === "function") cool = opts.cool(color);
            else if (opts.cool) cool = opts.cool;

            const twinkle = typeof opts.twinkle === "function"
                ? opts.twinkle(i, depth)
                : (opts.twinkle || 0);

            addSpark({
                x: rocket.x + dx * 2.5,
                y: rocket.y + dy * 2.5,
                vx: dx * speed,
                vy: dy * speed,
                life: life,
                size: size,
                color: color,
                cool: cool,
                drag: drag,
                gravity: opts.gravity == null ? 46 : opts.gravity,
                twinkle: twinkle,
                twSpeed: opts.twSpeed ? rand(opts.twSpeed[0], opts.twSpeed[1]) : 0,
                delay: opts.delay ? rand(opts.delay[0], opts.delay[1]) : 0
            });
        }
    }

    function emitRing(rocket, opts) {
        const count = opts.count | 0;
        const drag = opts.drag;
        const tilt = opts.tilt == null ? 1.1 : opts.tilt;
        const roll = opts.roll || 0;
        const cr = Math.cos(roll);
        const sr = Math.sin(roll);

        for (let i = 0; i < count; i++) {
            const a = (i / count) * TAU;

            /* Circle in 3D, tipped over by "tilt", then rolled on screen */
            const x0 = Math.cos(a);
            const y0 = Math.sin(a) * Math.cos(tilt);
            const z0 = Math.sin(a) * Math.sin(tilt);

            const dx = x0 * cr - y0 * sr;
            const dy = x0 * sr + y0 * cr;
            const depth = (z0 + 1) / 2;

            const reach = rocket.R * rand(opts.reach[0], opts.reach[1]);
            const speed = reach * drag;

            addSpark({
                x: rocket.x,
                y: rocket.y,
                vx: dx * speed,
                vy: dy * speed,
                life: rand(opts.life[0], opts.life[1]) * (0.86 + depth * 0.26),
                size: rand(opts.size[0], opts.size[1]) * (0.86 + depth * 0.36),
                color: opts.color(i, depth),
                cool: opts.cool || null,
                drag: drag,
                gravity: opts.gravity == null ? 34 : opts.gravity,
                twinkle: opts.twinkle || 0,
                twSpeed: opts.twSpeed ? rand(opts.twSpeed[0], opts.twSpeed[1]) : 0,
                delay: opts.delay ? rand(opts.delay[0], opts.delay[1]) : 0
            });
        }
    }

    /* Delayed crackle: a cloud of tiny "dragon eggs" that light up
       randomly after the main stars have started to fall. */
    function emitGlitter(rocket, opts) {
        const count = opts.count | 0;
        const drag = opts.drag == null ? 3.0 : opts.drag;
        const rot = { x: rand(-0.5, 0.5), y: rand(0, TAU), z: 0 };

        for (let i = 0; i < count; i++) {
            const dir = sphereDirection(i, count, rot);
            const rr = rocket.R * rand(opts.spread[0], opts.spread[1]) * rand(0.55, 1.0);
            const x = rocket.x + dir.x * rr;
            const y = rocket.y + dir.y * rr;
            const ang = rand(0, TAU);
            const sp = rand(5, 26);

            addSpark({
                x: x,
                y: y,
                vx: Math.cos(ang) * sp,
                vy: Math.sin(ang) * sp + 8,
                life: rand(opts.life[0], opts.life[1]),
                size: rand(opts.size[0], opts.size[1]),
                color: pick(opts.colors),
                drag: drag,
                gravity: 26,
                twinkle: 0.92,
                twSpeed: rand(38, 64),
                delay: rand(opts.delay[0], opts.delay[1])
            });
        }
    }

    const SHELLS = {
        /* Ruby — red peony: a dense sphere of crimson stars around a
           warm golden pistil, finished by a short red/gold crackle. */
        peony(rocket, R) {
            const u = clamp(R / 160, 0.8, 1.2);
            const reds = ["#ff4d6d", "#ff647c", "#ff8095", "#ff3d5e"];

            emitSphere(rocket, {
                count: 128,
                drag: 2.15,
                reach: [0.84, 1.04],
                life: [0.95, 1.35],
                size: [7.2 * u, 10.6 * u],
                gravity: 48,
                color: () => (Math.random() < 0.86 ? pick(reds) : "#ffd166"),
                cool: "#8a2440",
                twinkle: (i) => (i % 9 === 0 ? 0.4 : 0),
                twSpeed: [14, 24]
            });

            emitSphere(rocket, {
                count: 40,
                drag: 2.7,
                reach: [0.38, 0.56],
                life: [0.75, 1.05],
                size: [6.4 * u, 9.2 * u],
                gravity: 40,
                color: () => pick(["#fff1c8", "#ffd166", "#ffe08a", "#ffc24d"]),
                cool: "#b0622a",
                twinkle: 0.25,
                twSpeed: [18, 30]
            });

            emitGlitter(rocket, {
                count: 52,
                spread: [0.34, 0.92],
                delay: [0.4, 0.62],
                life: [0.26, 0.52],
                size: [4.6 * u, 6.8 * u],
                colors: ["#fff4d2", "#ffd88a", "#ff8fa3", "#ffffff"]
            });
        },

        /* Royal — blue chrysanthemum: heavy blue stars that keep long
           glowing trails as they arc, a gold pistil, a crisp inner
           ring and a cool electric crackle. */
        chrysanthemum(rocket, R) {
            const u = clamp(R / 160, 0.8, 1.2);
            const blues = ["#4d97ff", "#78c2ff", "#3d7cff", "#a8dcff"];

            emitSphere(rocket, {
                count: 104,
                drag: 1.55,
                reach: [0.78, 0.98],
                life: [1.15, 1.62],
                size: [7.4 * u, 10.8 * u],
                gravity: 56,
                color: () => pick(blues),
                cool: "#28418f",
                twinkle: (i) => (i % 7 === 0 ? 0.45 : 0.08),
                twSpeed: [14, 26]
            });

            emitSphere(rocket, {
                count: 34,
                drag: 2.4,
                reach: [0.34, 0.5],
                life: [0.8, 1.08],
                size: [6.2 * u, 9.0 * u],
                gravity: 42,
                color: () => pick(["#ffd67a", "#fff1c2", "#ffbf5c", "#ffe6a6"]),
                cool: "#a8622c",
                twinkle: 0.25,
                twSpeed: [18, 30]
            });

            emitRing(rocket, {
                count: 44,
                drag: 2.2,
                reach: [0.52, 0.62],
                tilt: rand(1.0, 1.3),
                roll: rand(-0.6, 0.6),
                life: [0.85, 1.15],
                size: [5.8 * u, 8.0 * u],
                gravity: 38,
                color: (i) => (i % 2 ? "#ffffff" : "#cfe6ff"),
                cool: "#6a7fb8",
                twinkle: 0.2
            });

            emitGlitter(rocket, {
                count: 46,
                spread: [0.32, 0.92],
                delay: [0.5, 0.78],
                life: [0.28, 0.55],
                size: [4.6 * u, 6.8 * u],
                colors: ["#eaf6ff", "#9fd4ff", "#ffd88a", "#ffffff"]
            });
        },

        /* Violet — brocade with gold willow: violet and rose stars,
           then long golden streamers that droop under gravity, a
           tilted teal ring and a pink-gold crackle. */
        willow(rocket, R) {
            const u = clamp(R / 160, 0.8, 1.2);
            const violets = ["#b57bff", "#d09bff", "#ff8fc7", "#a066ff"];

            emitSphere(rocket, {
                count: 86,
                drag: 1.95,
                reach: [0.82, 1.02],
                life: [1.15, 1.6],
                size: [7.2 * u, 10.4 * u],
                gravity: 48,
                color: () => pick(violets),
                cool: "#5a2a8f",
                twinkle: (i) => (i % 6 === 0 ? 0.4 : 0),
                twSpeed: [14, 24]
            });

            emitSphere(rocket, {
                count: 58,
                drag: 1.25,
                reach: [0.72, 1.04],
                life: [1.5, 2.05],
                size: [7.8 * u, 11.0 * u],
                gravity: 78,
                color: () => pick(["#ffd98a", "#ffe9b8", "#ffbd5e", "#fff3d0"]),
                cool: "#b76a2b",
                twinkle: 0.32,
                twSpeed: [9, 16]
            });

            emitRing(rocket, {
                count: 46,
                drag: 2.0,
                reach: [0.76, 0.88],
                tilt: rand(1.02, 1.22),
                roll: rand(-0.55, 0.55),
                life: [0.95, 1.3],
                size: [6.0 * u, 8.2 * u],
                gravity: 40,
                color: (i) => pick(["#7fe3d4", "#a8f3e8", "#5cd6c4"]),
                cool: "#2c7f78",
                twinkle: 0.2
            });

            emitGlitter(rocket, {
                count: 46,
                spread: [0.32, 0.93],
                delay: [0.55, 0.86],
                life: [0.3, 0.58],
                size: [4.6 * u, 6.8 * u],
                colors: ["#fff4d2", "#ffd0ea", "#c4b0ff", "#ffffff"]
            });
        }
    };

    /* The burst happens exactly where the rocket ended:
       rocket.x / rocket.y, the same pair flightPoint() writes. */
    function createExplosion(rocket) {
        const R = rocket.R;
        const def = rocket.def;
        const p = def.palette;

        /* Two flashes: a wide coloured bloom + a small white-hot core */
        flashes.push({
            x: rocket.x,
            y: rocket.y,
            radius: R * 1.22,
            life: 0.5,
            age: 0,
            colors: [p[0], p[1]]
        });
        flashes.push({
            x: rocket.x,
            y: rocket.y,
            radius: R * 0.42,
            life: 0.2,
            age: 0,
            colors: ["#fff6df", p[2]]
        });

        /* A few translucent smoke puffs, briefly lit from inside by the
           flash, that stay behind as the burst fades */
        const puffs = 6 + ((Math.random() * 6) | 0);
        for (let i = 0; i < puffs; i++) {
            const a = rand(0, TAU);
            const d = R * rand(0.1, 0.5);
            addSmoke({
                x: rocket.x + Math.cos(a) * d,
                y: rocket.y + Math.sin(a) * d,
                vx: Math.cos(a) * rand(6, 24),
                vy: Math.sin(a) * rand(6, 24) - rand(4, 16),
                radius: R * rand(0.22, 0.42),
                grow: R * rand(0.1, 0.18),
                life: rand(1.4, 2.0),
                alpha: rand(0.06, 0.11),
                color: "206,196,246",
                drag: 0.9,
                lit: rand(0.45, 0.7)
            });
        }

        const builder = SHELLS[def.shell] || SHELLS.peony;
        builder(rocket, R, def);
    }

    /* -------------------------------------
       PAD
    ------------------------------------- */

    /* World-space nose position of rocket "index" resting on the pad */
    function padNose(index, g) {
        const s = g.scale;
        const base = bundleBase(index, g.origin, s);
        const nose = rotatePoint(0, -ROCKET_LEN * s, base.angle);
        return {
            x: base.x + nose.x,
            y: base.y + nose.y,
            angle: base.angle
        };
    }

    /* Lit fuse: a small fountain of sparks and a thin wisp of smoke
       from the burning point of the active rocket. */
    function spawnFuseSparks(dt) {
        const def = ROCKET_DEFS[activeIndex];
        const rocket = rockets[activeIndex];
        if (!rocket) return;

        const s = view.scale;
        const pad = padNose(activeIndex, view);
        const burnT = clamp(
            (elapsed - phaseStart - TIMING.BURN_DELAY) / TIMING.FUSE,
            0,
            1
        );
        const local = fusePoint(def, s, burnT);
        const rot = rotatePoint(local.x, local.y, pad.angle);
        const ox = pad.x + rot.x;
        const oy = pad.y + rot.y;

        rocket.fuseAcc += dt;

        while (rocket.fuseAcc >= 0.024) {
            rocket.fuseAcc -= 0.024;

            const angle = rand(-Math.PI, 0) + rand(-0.7, 0.7);
            const speed = rand(34, 110) * s;

            addSpark({
                x: ox + rand(-1.4, 1.4) * s,
                y: oy + rand(-1.4, 1.4) * s,
                vx: Math.cos(angle) * speed + rand(-16, 16),
                vy: Math.sin(angle) * speed + rand(-20, 8),
                life: rand(0.2, 0.44),
                size: rand(3.2, 5.4) * s,
                color: pick(["#fff3c4", "#ffd27a", "#ff9a4a", "#ffffff"]),
                cool: "#c8502a",
                drag: 1.9,
                gravity: 120,
                twinkle: Math.random() < 0.45 ? 0.75 : 0,
                twSpeed: [26, 44]
            });
        }

        rocket.fuseSmokeAcc += dt;

        while (rocket.fuseSmokeAcc >= 0.07) {
            rocket.fuseSmokeAcc -= 0.07;

            addSmoke({
                x: ox + rand(-2, 2) * s,
                y: oy + rand(-2, 2) * s,
                vx: rand(-8, 10),
                vy: rand(-28, -10),
                radius: rand(4, 7) * s,
                grow: rand(12, 20) * s,
                life: rand(0.7, 1.2),
                alpha: rand(0.05, 0.1),
                color: "176,166,198",
                drag: 0.7,
                lit: 0.25
            });
        }
    }

    /* -------------------------------------
       LAUNCH & FLIGHT
    ------------------------------------- */

    function launchActive() {
        const def = ROCKET_DEFS[activeIndex];
        const rocket = rockets[activeIndex];
        const s = view.scale;
        const pad = padNose(activeIndex, view);
        const target = getTarget(activeIndex, view);

        const dx = target.x - pad.x;
        const dy = target.y - pad.y;
        const span = Math.hypot(dx, dy) || 1;
        const path = def.path;
        /* Nose direction = straight out of the pad in the launch pose */
        const dirX = Math.sin(pad.angle);
        const dirY = -Math.cos(pad.angle);

        rocket.state = "flight";
        rocket.burnT = 1;
        rocket.sx = pad.x;
        rocket.sy = pad.y;
        rocket.tx = target.x;
        rocket.ty = target.y;
        rocket.R = target.R;
        rocket.c1x = pad.x + dirX * span * path.lift;
        rocket.c1y = pad.y + dirY * span * path.lift;
        rocket.c2x = target.x - dx * path.sweep;
        rocket.c2y = target.y + span * path.arrive;
        rocket.angle = pad.angle;
        rocket.x = pad.x;
        rocket.y = pad.y;
        rocket.trailAcc = 0;
        rocket.exhaustAcc = 0;
        rocket.smokeAcc = 0;

        sound("rocketLaunch", activeIndex);

        /* Ignition: flash + shower at the pad, smoke kicked aside */
        const sinA = Math.sin(pad.angle);
        const cosA = Math.cos(pad.angle);
        const backX = -sinA;
        const backY = cosA;

        flashes.push({
            x: pad.x + backX * 14 * s,
            y: pad.y + backY * 14 * s,
            radius: 46 * s,
            life: 0.3,
            age: 0,
            colors: ["#ffe0a0", "#ff8c3a"]
        });

        for (let i = 0; i < 22; i++) {
            const a = pad.angle + rand(-0.95, 0.95);
            const sp = rand(70, 230) * s;

            addSpark({
                x: pad.x + backX * rand(4, 16) * s,
                y: pad.y + backY * rand(4, 16) * s,
                vx: Math.sin(a) * sp + backX * rand(10, 60) * s,
                vy: -Math.cos(a) * sp * rand(0.25, 0.9) + rand(0, 46),
                life: rand(0.25, 0.58),
                size: rand(4.4, 8) * s,
                color: pick(["#ffe6b0", "#ffb45a", "#ff8a3a", "#ffffff"]),
                cool: "#c8502a",
                drag: 2.4,
                gravity: 130,
                twinkle: Math.random() < 0.4 ? 0.7 : 0,
                twSpeed: [28, 46]
            });
        }

        for (let i = 0; i < 5; i++) {
            addSmoke({
                x: pad.x + rand(-14, 14) * s,
                y: pad.y + rand(-4, 14) * s,
                vx: rand(-46, 46) * s,
                vy: rand(-8, 22) * s,
                radius: rand(10, 18) * s,
                grow: rand(26, 40) * s,
                life: rand(0.9, 1.5),
                alpha: rand(0.07, 0.13),
                color: "196,186,220",
                drag: 1.6,
                lit: 0.5
            });
        }

        phase = "flight";
        phaseStart = elapsed;
    }

    function updateFlight(dt) {
        const rocket = rockets[activeIndex];
        const s = view.scale;
        const L = ROCKET_LEN * s;
        const p = clamp((elapsed - phaseStart) / TIMING.FLIGHT, 0, 1);

        const pos = flightPoint(rocket, p);
        const ahead = flightPoint(rocket, Math.min(1, p + 0.02));

        /* The body points along the tangent of the flight path */
        let dx = ahead.x - pos.x;
        let dy = ahead.y - pos.y;
        if (Math.abs(dx) + Math.abs(dy) < 0.0001) {
            dx = rocket.tx - rocket.x;
            dy = rocket.ty - rocket.y;
        }

        let targetAngle = Math.atan2(dy, dx) + Math.PI / 2;
        while (targetAngle - rocket.angle > Math.PI) targetAngle -= TAU;
        while (targetAngle - rocket.angle < -Math.PI) targetAngle += TAU;
        /* Frame-rate independent smoothing: same feel at 12 or 144 fps */
        rocket.angle +=
            (targetAngle - rocket.angle) * (1 - Math.exp(-dt * 20));

        rocket.x = pos.x;
        rocket.y = pos.y;

        if (p >= 1) {
            explodeActive();
            return;
        }

        const sinA = Math.sin(rocket.angle);
        const cosA = Math.cos(rocket.angle);
        const dirX = -sinA; // straight out of the nozzle
        const dirY = cosA;
        const tailX = rocket.x - sinA * L;
        const tailY = rocket.y + cosA * L;

        const dist = Math.hypot(rocket.tx - rocket.sx, rocket.ty - rocket.sy);
        const speed = dist / TIMING.FLIGHT;
        const kick = Math.max(70, speed * 0.34);

        /* Trail embers: hot specks shed along the exhaust path */
        rocket.trailAcc += dt;
        const trailStep = 0.014;

        while (rocket.trailAcc >= trailStep) {
            rocket.trailAcc -= trailStep;

            addSpark({
                x: tailX + rand(-2, 2) * s,
                y: tailY + rand(-2, 2) * s,
                vx: dirX * kick * rand(0.2, 0.6) + rand(-30, 30) * s,
                vy: dirY * kick * rand(0.2, 0.6) + rand(-30, 30) * s + rand(0, 24),
                life: rand(0.28, 0.62),
                size: rand(4.2, 7.4) * s,
                color: pick(["#fff1c8", "#ffd27a", "#ff9d4c", "#ff7a3a", "#ffffff"]),
                cool: "#c8502a",
                drag: 2.1,
                gravity: 72,
                twinkle: Math.random() < 0.35 ? 0.7 : 0,
                twSpeed: [28, 48]
            });
        }

        /* Exhaust sparks spat straight back out of the motor */
        rocket.exhaustAcc += dt;

        while (rocket.exhaustAcc >= 0.02) {
            rocket.exhaustAcc -= 0.02;

            const sp = rand(170, 360) * s;
            const side = rand(-0.32, 0.32);

            addSpark({
                x: tailX + dirX * rand(0, 10) * s,
                y: tailY + dirY * rand(0, 10) * s,
                vx: (dirX + side) * sp + rand(-20, 20),
                vy: (dirY + side * 0.5) * sp + rand(-20, 20),
                life: rand(0.18, 0.42),
                size: rand(4.0, 7.0) * s,
                color: pick(["#fff6dc", "#ffd27a", "#ffa14c", "#ff7a3a"]),
                cool: "#c8502a",
                drag: 2.6,
                gravity: 80,
                twinkle: Math.random() < 0.3 ? 0.6 : 0,
                twSpeed: [34, 54]
            });
        }

        /* The smoke column left hanging in the rocket's wake */
        rocket.smokeAcc += dt;

        while (rocket.smokeAcc >= 0.036) {
            rocket.smokeAcc -= 0.036;

            addSmoke({
                x: tailX + dirX * rand(2, 20) * s + rand(-3, 3) * s,
                y: tailY + dirY * rand(2, 20) * s + rand(-3, 3) * s,
                vx: rand(-14, 14) + dirX * rand(8, 30) * s,
                vy: rand(-14, 14) + dirY * rand(8, 30) * s,
                radius: rand(7, 12) * s,
                grow: rand(20, 34) * s,
                life: rand(1.1, 1.9),
                alpha: rand(0.05, 0.1) + (1 - p) * 0.03,
                color: "200,190,224",
                drag: 1.1,
                lit: 0.4
            });
        }
    }

    function explodeActive() {
        const rocket = rockets[activeIndex];
        const end = flightPoint(rocket, 1);

        rocket.x = end.x;
        rocket.y = end.y;
        rocket.state = "exploded";

        explosionCount++;
        createExplosion(rocket);
        sound("rocketBurst", activeIndex);

        phase = "burst";
        phaseStart = elapsed;
        messageShown = false;
        messageDrifting = false;
    }

    /* -------------------------------------
       SEQUENCE
    ------------------------------------- */

    function update(dt) {
        if (phase === "fuse") {
            const rocket = rockets[activeIndex];
            const t = elapsed - phaseStart;

            rocket.burnT = clamp((t - TIMING.BURN_DELAY) / TIMING.FUSE, 0, 1);

            if (t >= TIMING.BURN_DELAY) {
                spawnFuseSparks(dt);
            }

            if (t >= TIMING.BURN_DELAY + TIMING.FUSE) {
                launchActive();
            }
        } else if (phase === "flight") {
            updateFlight(dt);
        } else if (phase === "burst") {
            const since = elapsed - phaseStart;

            if (!messageShown && since >= TIMING.MSG_DELAY) {
                messageShown = true;
                messageDrifting = false;
                showMessage(rockets[activeIndex].def.message);
            }

            /* A beat after the pop the line sinks a little downward */
            if (
                messageShown &&
                !messageDrifting &&
                since >= TIMING.MSG_DELAY + TIMING.MSG_DRIFT
            ) {
                messageDrifting = true;
                messageEl?.classList.add("drifting");
            }

            if (since >= TIMING.MSG_DELAY + TIMING.MSG_HOLD) {
                if (messageShown) {
                    hideMessage();
                    messageShown = false;
                }
                phase = "gap";
                phaseStart = elapsed;
            }
        } else if (phase === "gap") {
            if (elapsed - phaseStart >= TIMING.GAP) {
                if (activeIndex < ROCKET_DEFS.length - 1) {
                    activeIndex++;

                    const next = rockets[activeIndex];
                    next.state = "fuse";
                    next.burnT = 0;
                    next.fuseAcc = 0;
                    next.fuseSmokeAcc = 0;

                    phase = "fuse";
                    phaseStart = elapsed;
                    sound("rocketFuse", TIMING.FUSE, activeIndex);
                } else {
                    phase = "finished";
                    phaseStart = elapsed;
                }
            }
        } else if (phase === "finished") {
            const since = elapsed - phaseStart;

            if (!completed && since >= TIMING.END_HOLD) {
                complete();
            }

            const empty =
                sparks.length === 0 &&
                smokes.length === 0 &&
                flashes.length === 0;

            if (empty && emptySince === null) emptySince = elapsed;

            if (since >= TIMING.END_GRACE) {
                /* Long grace is over: wipe any stragglers and leave a
                   clean, empty night sky behind the unlocked button. */
                sparks = [];
                smokes = [];
                flashes = [];
                clearLayers();
                running = false;
            } else if (
                since >= TIMING.END_HOLD &&
                emptySince !== null &&
                elapsed - emptySince >= 0.9
            ) {
                /* Every particle has faded and the light layer has had
                   time to darken: the last frame is a clean sky. */
                running = false;
            }
        }

        updateParticles(dt);
    }

    /* -------------------------------------
       DRAWING — SMOKE, LIGHT, ROCKET ART
    ------------------------------------- */

    function drawSmokes() {
        for (let i = 0; i < smokes.length; i++) {
            const sm = smokes[i];
            const t = clamp(sm.age / sm.life, 0, 1);
            const fade = Math.min(1, t / 0.12) * Math.pow(1 - t, 1.7);
            if (fade <= 0.005) continue;

            /* Fresh smoke near a flash catches a faint warm tint — it
               must stay translucent haze, never an opaque disc. */
            const warm = clamp(sm.lit * Math.max(0, 1 - t * 5.5), 0, 1);
            const c = sm.color.split(",");
            const r = Math.round(Number(c[0]) + (255 - Number(c[0])) * warm * 0.45);
            const g = Math.round(Number(c[1]) + (222 - Number(c[1])) * warm * 0.45);
            const b = Math.round(Number(c[2]) + (176 - Number(c[2])) * warm * 0.45);
            const a = clamp(sm.alpha * fade * (1 + warm * 0.35), 0, 0.5);
            const radius = sm.radius;

            const grad = ctx.createRadialGradient(
                sm.x, sm.y, radius * 0.05,
                sm.x, sm.y, radius
            );
            grad.addColorStop(0, `rgba(${r},${g},${b},${a.toFixed(3)})`);
            grad.addColorStop(0.5, `rgba(${r},${g},${b},${(a * 0.5).toFixed(3)})`);
            grad.addColorStop(1, `rgba(${r},${g},${b},0)`);

            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(sm.x, sm.y, radius, 0, TAU);
            ctx.fill();
        }
    }

    function drawFlashes(target) {
        for (let i = 0; i < flashes.length; i++) {
            const f = flashes[i];
            const t = clamp(f.age / f.life, 0, 1);
            if (t >= 1) continue;

            const k = Math.pow(1 - t, 2.0);
            const radius = f.radius * (0.55 + 0.45 * (1 - Math.pow(1 - t, 2.2)));
            const c0 = hexToRgb(f.colors[0]);
            const c1 = hexToRgb(f.colors[1]);

            const grad = target.createRadialGradient(f.x, f.y, 0, f.x, f.y, radius);
            grad.addColorStop(0, `rgba(255,252,240,${(0.72 * k).toFixed(3)})`);
            grad.addColorStop(0.18, `rgba(${c0.r},${c0.g},${c0.b},${(0.56 * k).toFixed(3)})`);
            grad.addColorStop(0.45, `rgba(${c1.r},${c1.g},${c1.b},${(0.26 * k).toFixed(3)})`);
            grad.addColorStop(1, `rgba(${c1.r},${c1.g},${c1.b},0)`);

            target.globalAlpha = 1;
            target.fillStyle = grad;
            target.beginPath();
            target.arc(f.x, f.y, radius, 0, TAU);
            target.fill();
        }
    }

    function drawSparks(target) {
        target.lineCap = "round";

        for (let i = 0; i < sparks.length; i++) {
            const p = sparks[i];
            if (p.age < 0) continue;

            const t = p.age / p.life;
            if (t >= 1) continue;

            const fade = 1 - t;
            let alpha = Math.pow(fade, 0.62) * (0.8 + 0.2 * Math.sqrt(fade));
            const radius = p.size * (0.75 + 0.35 * fade);

            /* Ignition pop: a spark flares as it is born */
            if (t < 0.06) {
                alpha *= 0.72 + 0.42 * (t / 0.06);
            }

            /* Twinkling stars / crackle dip in and out of brightness */
            if (p.twinkle > 0 && p.twSpeed > 0) {
                const s = 0.5 + 0.5 * Math.sin(p.age * p.twSpeed + p.twPhase);
                alpha *= 1 - p.twinkle * (1 - s);
            }

            const color = p.cool && t > 0.62 ? p.cool : p.color;

            /* Short motion stroke bridges frames so fast stars never
               look like dotted lines */
            const dx = p.x - p.px;
            const dy = p.y - p.py;
            const dist = Math.hypot(dx, dy);

            if (dist > radius * 0.5) {
                target.globalAlpha = clamp(alpha * 0.5, 0, 1);
                target.strokeStyle = color;
                target.lineWidth = Math.max(0.8, radius * 0.48);
                target.beginPath();
                target.moveTo(p.px, p.py);
                target.lineTo(p.x, p.y);
                target.stroke();
            }

            drawGlow(target, color, p.x, p.y, radius, alpha);
        }

        target.globalAlpha = 1;
    }

    /* The motor flame of the rocket in flight: layered additive
       strokes from the nozzle + a white-hot glow at its root. */
    function drawRocketFlame(target) {
        if (phase !== "flight") return;

        const rocket = rockets[activeIndex];
        if (!rocket || rocket.state !== "flight") return;

        const s = view.scale;
        const L = ROCKET_LEN * s;
        const sinA = Math.sin(rocket.angle);
        const cosA = Math.cos(rocket.angle);
        const dirX = -sinA;
        const dirY = cosA;
        const tailX = rocket.x - sinA * L + dirX * 4 * s;
        const tailY = rocket.y + cosA * L + dirY * 4 * s;

        const p = clamp((elapsed - phaseStart) / TIMING.FLIGHT, 0, 1);
        const flare = p < 0.12 ? 0.55 + 0.45 * (p / 0.12) : 1;

        target.lineCap = "round";

        const layers = [
            { len: rand(34, 50) * s, w: 11 * s, color: "#ff6a34", a: 0.2 },
            { len: rand(22, 34) * s, w: 6.6 * s, color: "#ffb347", a: 0.3 },
            { len: rand(11, 19) * s, w: 3.4 * s, color: "#fff3c4", a: 0.42 }
        ];

        for (let i = 0; i < layers.length; i++) {
            const ly = layers[i];
            const len = ly.len * flare;
            const wob = rand(-2.4, 2.4) * s;

            target.globalAlpha = ly.a;
            target.strokeStyle = ly.color;
            target.lineWidth = ly.w;
            target.beginPath();
            target.moveTo(tailX, tailY);
            target.quadraticCurveTo(
                tailX + dirX * len * 0.55 - dirY * wob,
                tailY + dirY * len * 0.55 + dirX * wob,
                tailX + dirX * len,
                tailY + dirY * len
            );
            target.stroke();
        }

        drawGlow(
            target, "#ffd27a",
            tailX + dirX * 5 * s,
            tailY + dirY * 5 * s,
            (24 + rand(0, 8)) * s * flare,
            0.42
        );
        drawGlow(
            target, "#fff6dc",
            tailX + dirX * 1.5 * s,
            tailY + dirY * 1.5 * s,
            13 * s * flare,
            0.5
        );

        target.globalAlpha = 1;
    }

    /* Fuse: unburnt part only, with a glowing ember at the burn point */
    function drawFuse(def, s, burnT) {
        const p0 = { x: def.fuseBase[0] * s, y: def.fuseBase[1] * s };
        const p1 = { x: def.fuseCtrl[0] * s, y: def.fuseCtrl[1] * s };
        const p2 = { x: def.fuseTip[0] * s, y: def.fuseTip[1] * s };
        const burn = clamp(burnT, 0, 1);

        if (burn < 0.995) {
            const tEnd = 1 - burn;
            const pts = [];

            for (let i = 0; i <= 8; i++) {
                pts.push(quadPoint(p0, p1, p2, (i / 8) * tEnd));
            }

            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);

            ctx.strokeStyle = "#e8d8b2";
            ctx.lineWidth = 1.7 * s;
            ctx.stroke();

            ctx.save();
            ctx.setLineDash([1.8 * s, 1.5 * s]);
            ctx.strokeStyle = "rgba(96,64,32,0.55)";
            ctx.lineWidth = 0.7 * s;
            ctx.stroke();
            ctx.restore();
        }

        if (burn > 0.01) {
            const at = quadPoint(p0, p1, p2, 1 - burn);
            const glow = ctx.createRadialGradient(
                at.x, at.y, 0,
                at.x, at.y, 8 * s
            );
            glow.addColorStop(0, "rgba(255,250,230,0.98)");
            glow.addColorStop(0.3, "rgba(255,196,96,0.82)");
            glow.addColorStop(1, "rgba(255,120,40,0)");

            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(at.x, at.y, 8 * s, 0, TAU);
            ctx.fill();

            ctx.fillStyle = "#fffaf0";
            ctx.beginPath();
            ctx.arc(at.x, at.y, 1.9 * s, 0, TAU);
            ctx.fill();
        }
    }

    function drawSparkle(x, y, r) {
        ctx.beginPath();
        ctx.moveTo(x, y - r);
        ctx.quadraticCurveTo(x + r * 0.18, y - r * 0.18, x + r, y);
        ctx.quadraticCurveTo(x + r * 0.18, y + r * 0.18, x, y + r);
        ctx.quadraticCurveTo(x - r * 0.18, y + r * 0.18, x - r, y);
        ctx.quadraticCurveTo(x - r * 0.18, y - r * 0.18, x, y - r);
        ctx.closePath();
        ctx.fill();
    }

    /* One skyrocket drawn nose-first: local origin (0,0) is the nose
       tip and +y runs down the body. The same art is used resting on
       the pad and flying, so the rocket never "changes costume". */
    function drawRocketShape(def, noseX, noseY, angle, s, burnT) {
        const L = ROCKET_LEN * s;
        const W = ROCKET_WIDTH * s;
        const R = W / 2;
        const bodyTop = L * 0.2;
        const bodyBot = L * 0.995;
        const stickX = R + 1.3 * s;
        const stickW = 3.4 * s;
        const stickTop = L * 0.38;
        const stickBottom = L * (1 + ROCKET_STICK);

        ctx.save();
        ctx.translate(noseX, noseY);
        ctx.rotate(angle);

        /* ---- wooden guide stick, tied along the right side ---- */
        const sg = ctx.createLinearGradient(stickX, 0, stickX + stickW, 0);
        sg.addColorStop(0, "#5a3a1d");
        sg.addColorStop(0.32, "#d8ab72");
        sg.addColorStop(0.62, "#b5834b");
        sg.addColorStop(1, "#6b4524");

        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.moveTo(stickX, stickTop);
        ctx.lineTo(stickX + stickW, stickTop);
        ctx.lineTo(stickX + stickW, stickBottom - stickW * 0.55);
        ctx.quadraticCurveTo(
            stickX + stickW, stickBottom,
            stickX + stickW * 0.5, stickBottom
        );
        ctx.quadraticCurveTo(
            stickX, stickBottom,
            stickX, stickBottom - stickW * 0.55
        );
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(30,16,6,0.45)";
        ctx.lineWidth = 0.7 * s;
        ctx.stroke();

        /* ---- swept fins ---- */
        const finTop = L * 0.75;
        const finBot = L * 0.985;
        const finLip = R + 8 * s;

        [-1, 1].forEach(dir => {
            const x0 = dir * R * 0.9;
            const x1 = dir * finLip;
            const fg = ctx.createLinearGradient(x0, finTop, x1, finBot);
            fg.addColorStop(0, def.finLight);
            fg.addColorStop(0.45, def.fin);
            fg.addColorStop(1, def.finDark);

            ctx.fillStyle = fg;
            ctx.beginPath();
            ctx.moveTo(x0, finTop);
            ctx.quadraticCurveTo(
                x0 + dir * 3.2 * s,
                finTop + (finBot - finTop) * 0.58,
                x1, finBot
            );
            ctx.lineTo(x0, finBot);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = "rgba(12,8,30,0.38)";
            ctx.lineWidth = 0.7 * s;
            ctx.stroke();
        });

        /* ---- paper body: horizontal cylinder shading ---- */
        const bg = ctx.createLinearGradient(-R, 0, R, 0);
        bg.addColorStop(0, def.bodyDark);
        bg.addColorStop(0.2, def.body);
        bg.addColorStop(0.4, def.bodyLight);
        bg.addColorStop(0.6, def.body);
        bg.addColorStop(1, def.bodyDark);

        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(-R, bodyTop);
        ctx.lineTo(-R, bodyBot - R * 0.55);
        ctx.quadraticCurveTo(-R, bodyBot, 0, bodyBot);
        ctx.quadraticCurveTo(R, bodyBot, R, bodyBot - R * 0.55);
        ctx.lineTo(R, bodyTop);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = "rgba(12,8,30,0.42)";
        ctx.lineWidth = 0.8 * s;
        ctx.stroke();

        /* soft specular streak down the lit side of the tube */
        ctx.fillStyle = "rgba(255,255,255,0.16)";
        ctx.beginPath();
        ctx.moveTo(-R * 0.52, bodyTop + 4 * s);
        ctx.lineTo(-R * 0.52, bodyBot - R * 0.9);
        ctx.quadraticCurveTo(-R * 0.3, bodyBot - R * 0.5, -R * 0.24, bodyBot - R * 0.9);
        ctx.lineTo(-R * 0.24, bodyTop + 4 * s);
        ctx.closePath();
        ctx.fill();

        /* ---- gold bands ---- */
        const band = (y, hgt) => {
            const bgr = ctx.createLinearGradient(-R, 0, R, 0);
            bgr.addColorStop(0, "#7d5017");
            bgr.addColorStop(0.26, "#ffe6a8");
            bgr.addColorStop(0.5, "#ffd27a");
            bgr.addColorStop(0.74, "#c98c34");
            bgr.addColorStop(1, "#734714");

            ctx.fillStyle = bgr;
            ctx.fillRect(-R, y, W, hgt);
            ctx.fillStyle = "rgba(24,12,40,0.32)";
            ctx.fillRect(-R, y, W, 0.8 * s);
            ctx.fillRect(-R, y + hgt - 0.8 * s, W, 0.8 * s);
        };

        band(L * 0.29, 4.6 * s);
        band(L * 0.455, 3.0 * s);
        band(L * 0.895, 4.2 * s);

        /* ---- emblem sparkle, glowing softly ---- */
        ctx.save();
        ctx.fillStyle = def.emblem;
        ctx.shadowColor = def.emblem;
        ctx.shadowBlur = 6 * s;
        drawSparkle(0, L * 0.635, 5.2 * s);
        ctx.restore();

        /* ---- paper seam lines (subtle wrap joints) ---- */
        ctx.fillStyle = "rgba(20,10,40,0.2)";
        ctx.fillRect(-R, L * 0.385, W, 0.7 * s);
        ctx.fillRect(-R, L * 0.79, W, 0.7 * s);

        /* ---- clay nozzle ---- */
        const nzTop = L * 0.975;
        const nzH = 7.6 * s;
        const ng = ctx.createLinearGradient(-R, 0, R, 0);
        ng.addColorStop(0, "#241a19");
        ng.addColorStop(0.34, "#7d685c");
        ng.addColorStop(0.55, "#57443c");
        ng.addColorStop(1, "#1f1615");

        ctx.fillStyle = ng;
        ctx.beginPath();
        ctx.moveTo(-R * 0.8, nzTop);
        ctx.lineTo(R * 0.8, nzTop);
        ctx.lineTo(R * 0.6, nzTop + nzH);
        ctx.lineTo(-R * 0.6, nzTop + nzH);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "rgba(0,0,0,0.6)";
        ctx.beginPath();
        ctx.ellipse(0, nzTop + nzH, R * 0.6, 1.5 * s, 0, 0, TAU);
        ctx.fill();

        /* ---- twine tying the stick to the tube ---- */
        ctx.fillStyle = "#f0cf85";
        ctx.strokeStyle = "rgba(70,40,12,0.55)";
        ctx.lineWidth = 0.6 * s;

        [L * 0.5, L * 0.835].forEach(ty => {
            ctx.beginPath();
            ctx.rect(R * 0.45, ty, stickX + stickW + 0.6 * s - R * 0.45, 2.3 * s);
            ctx.fill();
            ctx.stroke();
        });

        /* ---- nose cone ---- */
        const nw = R * 1.06;
        const ngrad = ctx.createLinearGradient(-nw, 0, nw, 0);
        ngrad.addColorStop(0, def.noseDark);
        ngrad.addColorStop(0.3, def.nose);
        ngrad.addColorStop(0.46, def.noseLight);
        ngrad.addColorStop(0.66, def.nose);
        ngrad.addColorStop(1, def.noseDark);

        ctx.fillStyle = ngrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(R * 0.42, L * 0.05, R * 1.0, L * 0.13, nw, bodyTop + 1.6 * s);
        ctx.quadraticCurveTo(0, bodyTop + 5 * s, -nw, bodyTop + 1.6 * s);
        ctx.bezierCurveTo(-R * 1.0, L * 0.13, -R * 0.42, L * 0.05, 0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(20,12,40,0.42)";
        ctx.lineWidth = 0.8 * s;
        ctx.stroke();

        /* thin gold collar where the cone meets the tube */
        ctx.fillStyle = "rgba(255,226,164,0.85)";
        ctx.fillRect(-nw, bodyTop + 1.2 * s, nw * 2, 1.6 * s);

        /* ---- fuse ---- */
        drawFuse(def, s, burnT || 0);

        ctx.restore();
    }

    /* Twine wrapped twice around the whole bundle */
    function drawBindingCord(g, minX, maxX) {
        const s = g.scale;
        const L = ROCKET_LEN * s;
        const left = minX - (ROCKET_WIDTH * s) / 2 - 5 * s;
        const right = maxX + (ROCKET_WIDTH * s) / 2 + 9 * s;

        ctx.save();
        ctx.lineCap = "round";

        [0.63, 0.8].forEach(frac => {
            const y = g.origin.y - L * (1 - frac);
            const sag = 5 * s;

            ctx.beginPath();
            ctx.moveTo(left, y);
            ctx.quadraticCurveTo((left + right) / 2, y + sag, right, y);

            ctx.strokeStyle = "rgba(52,28,8,0.6)";
            ctx.lineWidth = 3.8 * s;
            ctx.stroke();

            ctx.strokeStyle = "#f0cf85";
            ctx.lineWidth = 2.2 * s;
            ctx.stroke();

            ctx.fillStyle = "#ffe9b0";
            ctx.beginPath();
            ctx.arc(right, y, 2.3 * s, 0, TAU);
            ctx.fill();
        });

        ctx.restore();
    }

    /* Rockets still resting on the pad + the cord holding them */
    function drawBundle(g) {
        const s = g.scale;
        const resting = [];

        for (let i = 0; i < rockets.length; i++) {
            const r = rockets[i];
            if (r.state !== "idle" && r.state !== "fuse") continue;

            const pad = padNose(i, g);
            resting.push({ rocket: r, x: pad.x, y: pad.y, angle: pad.angle });
        }

        if (!resting.length) return;

        for (let i = 0; i < resting.length; i++) {
            const item = resting[i];
            drawRocketShape(
                item.rocket.def,
                item.x, item.y,
                item.angle, s,
                item.rocket.burnT || 0
            );
        }

        if (resting.length >= 2) {
            const xs = resting.map(item => item.x);
            drawBindingCord(g, Math.min(...xs), Math.max(...xs));
        }
    }

    function drawFlightRocket() {
        if (phase !== "flight") return;

        const rocket = rockets[activeIndex];
        if (!rocket || rocket.state !== "flight") return;

        drawRocketShape(
            rocket.def,
            rocket.x, rocket.y,
            rocket.angle, view.scale, 1
        );
    }

    /* Static preview: the bundle on the pad, nothing burning yet */
    function renderStatic() {
        if (!ensureCanvasSize()) return;

        view = readGeometry();

        clearLayers();
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
        drawBundle(view);
    }

    /* Advance the light layer: fade old light, add new light */
    function drawLight(dt) {
        fxCtx.save();
        fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

        fxCtx.globalCompositeOperation = "destination-out";
        fxCtx.globalAlpha = 1;

        const fade = dt <= 0 ? 0 : clamp(1 - Math.exp(-dt * LIGHT_FADE), 0, 1);
        fxCtx.fillStyle = `rgba(0,0,0,${fade.toFixed(4)})`;
        fxCtx.fillRect(0, 0, w, h);

        fxCtx.globalCompositeOperation = "lighter";

        drawRocketFlame(fxCtx);
        drawSparks(fxCtx);

        fxCtx.restore();
    }

    function render(dt) {
        if (!view) return;

        drawLight(dt);

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
        ctx.clearRect(0, 0, w, h);

        drawSmokes();
        drawBundle(view);
        drawFlightRocket();

        /* Composite the accumulated light additively over the art */
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 1;
        ctx.drawImage(fxCanvas, 0, 0);
        ctx.restore();

        /* The burst / ignition flashes are drawn straight onto the
           main canvas (not the light layer) so they stay a clean,
           controlled bloom instead of piling up frame after frame. */
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        drawFlashes(ctx);
        ctx.restore();

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
    }

    /* -------------------------------------
       LOOP & LIFECYCLE
    ------------------------------------- */

    let startTs = null;

    function loop(timestamp) {
        rafId = null;
        if (!running) return;

        if (startTs === null) startTs = timestamp;

        /* Show clocks follow wall time so the pacing is exact even
           when a slow frame draws late. */
        elapsed = Math.max(0, (timestamp - startTs) / 1000);

        const prev = lastTs === null ? timestamp : lastTs;
        lastTs = timestamp;

        let dt = (timestamp - prev) / 1000;
        if (!(dt > 0)) dt = 0.016;
        if (dt > 0.2) dt = 0.2;

        if (!ensureCanvasSize()) {
            running = false;
            return;
        }

        view = readGeometry();

        update(dt);
        render(dt);

        if (running) {
            rafId = window.requestAnimationFrame(loop);
        }
    }

    function later(ms, fn) {
        const id = window.setTimeout(() => {
            reducedTimers = reducedTimers.filter(t => t !== id);
            if (!active) return;
            fn();
        }, ms);

        reducedTimers.push(id);
    }

    /* Reduced motion: no flight, no particles — just the messages
       appearing one after another (instant fades), then completion. */
    function startReduced() {
        running = false;
        phase = "fuse";
        phaseStart = 0;
        renderStatic();

        const showStep = (delay, i) => {
            later(delay, () => {
                activeIndex = i;
                explosionCount = i + 1;
                phase = "burst";
                showMessage(MESSAGES[i]);
                sound("fireworksPing", i);
            });
            later(delay + 180, () => messageEl?.classList.add("drifting"));
            later(delay + 900, () => hideMessage());
        };

        showStep(120, 0);
        showStep(1120, 1);
        showStep(2120, 2);

        later(3400, () => {
            phase = "finished";
            complete();
        });
    }

    function start() {
        stop();

        armed = false;
        active = true;

        resetMessage();
        resetState();

        if (REDUCED_MOTION) {
            startReduced();
            return;
        }

        if (!ensureCanvasSize()) {
            startReduced();
            return;
        }

        view = readGeometry();

        phase = "fuse";
        phaseStart = 0;
        rockets[0].state = "fuse";
        sound("rocketFuse", TIMING.FUSE, 0);

        startTs = null;
        lastTs = null;
        running = true;
        rafId = window.requestAnimationFrame(loop);
    }

    function stop() {
        armed = false;
        active = false;
        running = false;

        if (rafId !== null) {
            window.cancelAnimationFrame(rafId);
            rafId = null;
        }

        reducedTimers.forEach(id => window.clearTimeout(id));
        reducedTimers = [];

        startTs = null;
        lastTs = null;

        resetMessage();
        resetState();
        clearLayers();
    }

    /* Scene 2 opens on the static bundle, waiting for the lighter */
    function arm() {
        stop();

        resetState();
        armed = true;
        phase = "idle";

        if (!ensureCanvasSize()) return;

        view = readGeometry();
        renderStatic();
    }

    /* Keep the preview / finished frame crisp after a resize or
       orientation change while the loop is not running. */
    window.addEventListener("resize", () => {
        if (!armed && !active) return;
        if (running) return;
        if (!ensureCanvasSize()) return;

        view = readGeometry();

        clearLayers();
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
        drawBundle(view);
    });

    window.Fireworks3D = Object.freeze({
        arm: arm,
        start: start,
        stop: stop,
        getActive() { return active; },
        isArmed() { return armed; },
        isCompleted() { return completed; },
        getExplosionCount() { return explosionCount; },
        getPhase() { return phase; }
    });

    console.log("[Fireworks3D] Cinematic engine ready.");
})();
