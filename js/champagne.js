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
    const leftGlass = stage ? stage.querySelector(".glass-left") : null;
    const rightGlass = stage ? stage.querySelector(".glass-right") : null;
    const messageEl = document.getElementById("toast-message");
    const sparklesEl = document.getElementById("toast-sparkles");
    const bubbleContainers = stage
        ? Array.from(stage.querySelectorAll(".glass-bubbles"))
        : [];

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

        lastTs = timestamp;
        elapsed = Math.max(0, (timestamp - startTs) / 1000);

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
            startReduced();
            return;
        }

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
