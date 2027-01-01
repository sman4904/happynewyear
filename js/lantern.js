/* =========================================================
   NEW YEAR 2027 — SKY LANTERN ENGINE (LanternFX)

   Owns the whole lantern journey on scene 1:
     appear → ignition → buoyant rise, wind drift, rotation,
     scale / fade of the main Kongming lantern, plus ten small
     lanterns (near, mid and far layers) crossing the sky on
     independent paths.

   CSS (lantern.css) only paints the lantern and reads --ignite.
   main.js calls start() / stop() and reacts to
   "newyear:lanterncomplete".

   Sound: SoundFX.lanternIgnite() fires the frame the flame catches,
   SoundFX.lanternRise() when the lantern lifts off, and
   SoundFX.lanternChime() as the note is revealed.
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
        appearDuration: 1.15,
        igniteStart: 1.0,
        igniteDuration: 1.25,
        riseStart: 2.3,
        riseEnd: 8.8,
        reducedDuration: 700
    };

    const stage = document.getElementById("lantern-stage");
    const mainLantern = document.getElementById("main-lantern");
    const smallLanterns = Array.from(
        document.querySelectorAll("#lantern-stage .small-lantern")
    );

    const REDUCED_MOTION = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    /* -------------------------------------
       SMALL LANTERNS
       Positions are fractions of the stage; each lantern has its
       own start, exit, speed (period), delay and lateral drift.
    ------------------------------------- */

    /* Order matches the HTML: left, middle, right, far ×4, mid ×3.
       Far lanterns are small + slow, mid lanterns a little closer. */
    const SMALL_CONFIG = [
        /* near layer (original three) */
        {
            startX: 0.1, startY: 0.92, endX: 0.3, endY: -0.16,
            period: 17, delay: 0.5, sway: 30, phase: 0.4, scale: 1
        },
        {
            startX: 0.5, startY: 1.0, endX: 0.41, endY: -0.18,
            period: 21.5, delay: 3.1, sway: 38, phase: 1.9, scale: 1.1
        },
        {
            startX: 0.86, startY: 0.88, endX: 0.69, endY: -0.16,
            period: 15, delay: 1.7, sway: 24, phase: 4.1, scale: 0.94
        },

        /* far layer — tiny lights drifting high in the distance */
        {
            startX: 0.04, startY: 0.98, endX: 0.22, endY: -0.2,
            period: 27, delay: 0.9, sway: 20, phase: 2.2, scale: 0.62
        },
        {
            startX: 0.32, startY: 1.04, endX: 0.42, endY: -0.22,
            period: 31, delay: 4.2, sway: 26, phase: 0.8, scale: 0.58
        },
        {
            startX: 0.66, startY: 1.0, endX: 0.58, endY: -0.2,
            period: 29, delay: 2.4, sway: 22, phase: 3.6, scale: 0.64
        },
        {
            startX: 0.94, startY: 0.96, endX: 0.8, endY: -0.18,
            period: 25, delay: 5.8, sway: 20, phase: 5.1, scale: 0.6
        },

        /* mid layer — between the far lights and the main lantern */
        {
            startX: 0.24, startY: 0.9, endX: 0.34, endY: -0.18,
            period: 19, delay: 3.9, sway: 34, phase: 1.2, scale: 0.82
        },
        {
            startX: 0.74, startY: 0.94, endX: 0.64, endY: -0.2,
            period: 20.5, delay: 5.4, sway: 30, phase: 2.8, scale: 0.86
        },
        {
            startX: 0.56, startY: 1.02, endX: 0.5, endY: -0.22,
            period: 23, delay: 6.3, sway: 36, phase: 4.6, scale: 0.78
        }
    ];

    let active = false;
    let completed = false;
    let ignited = false;
    let risen = false;
    let rafId = null;
    let reducedTimer = null;
    let lastTs = null;
    let elapsed = 0;

    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
    const smooth = value => value * value * (3 - 2 * value);

    function dispatchComplete() {
        window.dispatchEvent(new CustomEvent("newyear:lanterncomplete"));
    }

    /* -------------------------------------
       FALLBACK IF MARKUP IS MISSING
    ------------------------------------- */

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
       MAIN LANTERN POSE
    ------------------------------------- */

    function updateMainLantern(time) {
        const stageW = stage.clientWidth || window.innerWidth;
        const stageH = stage.clientHeight || window.innerHeight;

        const appear = clamp(time / CONFIG.appearDuration, 0, 1);
        const appearEase = 1 - Math.pow(1 - appear, 3);

        const igniteLinear = clamp(
            (time - CONFIG.igniteStart) / CONFIG.igniteDuration,
            0,
            1
        );
        const ignite = smooth(igniteLinear);

        const rise = clamp(
            (time - CONFIG.riseStart) / (CONFIG.riseEnd - CONFIG.riseStart),
            0,
            1
        );
        const riseEase = 1 - Math.pow(1 - rise, 2.2);

        const riseDistance = Math.min(stageH * 0.48, 440);
        const windDrift = Math.min(stageW * 0.05, 60);

        const floatY =
            Math.sin(time * 0.95) * (4 + 5 * rise) * (0.5 + 0.5 * appearEase);
        const y =
            (1 - appearEase) * 24 - riseEase * riseDistance + floatY;

        const x =
            Math.sin(time * 0.55 + 0.4) * 9 * (0.35 + riseEase) +
            windDrift * riseEase * riseEase +
            Math.sin(time * 1.3 + 1.1) * 2.5;

        const rotation =
            Math.sin(time * 0.85 + 0.6) * (2.2 + 2.4 * riseEase) +
            Math.sin(time * 1.75) * 0.8;

        /* Heat swell, then gentle shrink as it climbs away */
        let scale = 0.86 + 0.14 * appearEase;
        scale *= 1 + 0.045 * Math.sin(Math.PI * clamp(rise * 1.15, 0, 1));

        const shrink = clamp((rise - 0.52) / 0.48, 0, 1);
        scale *= 1 - 0.6 * smooth(shrink);

        /* Fade in, stay bright, fade out on the way up */
        let opacity = clamp(appear * 2.2, 0, 1);
        const fade = clamp((rise - 0.7) / 0.3, 0, 1);
        opacity *= 1 - smooth(fade);
        if (time >= CONFIG.riseEnd) opacity = 0;

        mainLantern.style.setProperty("--ignite", ignite.toFixed(3));
        mainLantern.style.transform =
            `translate(calc(-50% + ${x.toFixed(2)}px), ` +
            `calc(-50% + ${y.toFixed(2)}px)) ` +
            `rotate(${rotation.toFixed(2)}deg) ` +
            `scale(${scale.toFixed(3)})`;
        mainLantern.style.opacity = opacity.toFixed(3);
    }

    /* -------------------------------------
       SMALL LANTERNS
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

            const progress =
                (localTime % config.period) / config.period; // 0 → 1

            const fadeIn = clamp(progress / 0.14, 0, 1);
            const fadeOut = clamp((1 - progress) / 0.2, 0, 1);
            const opacity = fadeIn * fadeOut;

            const swayX =
                Math.sin(progress * Math.PI * 2.2 + config.phase) *
                config.sway;
            const bobY =
                Math.sin(progress * Math.PI * 3.0 + config.phase) *
                config.sway * 0.35;

            const x =
                (config.startX + (config.endX - config.startX) * progress) *
                stageW + swayX;
            const y =
                (config.startY + (config.endY - config.startY) * progress) *
                stageH + bobY;

            const rotation =
                Math.sin(progress * Math.PI * 3.1 + config.phase) * 7;
            const scale = config.scale * (0.82 + 0.3 * progress);

            element.style.opacity = opacity.toFixed(3);
            element.style.transform =
                `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) ` +
                `rotate(${rotation.toFixed(2)}deg) ` +
                `scale(${scale.toFixed(3)})`;
        });
    }

    /* -------------------------------------
       FRAME LOOP
    ------------------------------------- */

    function frame(timestamp) {
        if (!active) return;

        if (lastTs === null) lastTs = timestamp;

        const dt = Math.min((timestamp - lastTs) / 1000, 0.05);
        lastTs = timestamp;
        elapsed += dt;

        updateMainLantern(elapsed);
        updateSmallLanterns(elapsed);

        /* Flame catches → warm ignition swell, exactly when --ignite starts */
        if (!ignited && elapsed >= CONFIG.igniteStart) {
            ignited = true;
            sound("lanternIgnite");
        }

        /* Lantern lifts off the ground → airy rise shimmer */
        if (!risen && elapsed >= CONFIG.riseStart) {
            risen = true;
            sound("lanternRise");
        }

        if (!completed && elapsed >= CONFIG.riseEnd) {
            completed = true;
            sound("lanternChime");
            dispatchComplete();
        }

        rafId = requestAnimationFrame(frame);
    }

    /* -------------------------------------
       REDUCED MOTION PATH
    ------------------------------------- */

    function startReduced() {
        mainLantern.style.setProperty("--ignite", "1");
        mainLantern.style.transform = "translate(-50%, -50%)";
        mainLantern.style.opacity = "1";

        smallLanterns.forEach(element => {
            element.style.opacity = "0";
            element.style.transform = "";
        });

        sound("lanternIgnite");

        reducedTimer = window.setTimeout(() => {
            reducedTimer = null;
            if (!active) return;
            completed = true;
            mainLantern.style.opacity = "0";
            sound("lanternChime");
            dispatchComplete();
        }, CONFIG.reducedDuration);
    }

    /* -------------------------------------
       PUBLIC API
    ------------------------------------- */

    function stop() {
        active = false;
        completed = false;
        ignited = false;
        risen = false;
        elapsed = 0;
        lastTs = null;

        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }

        if (reducedTimer !== null) {
            window.clearTimeout(reducedTimer);
            reducedTimer = null;
        }

        stage.classList.remove("is-active");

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
        completed = false;
        ignited = false;
        risen = false;
        elapsed = 0;
        lastTs = null;

        stage.classList.add("is-active");

        if (REDUCED_MOTION) {
            startReduced();
            return;
        }

        updateMainLantern(0);
        updateSmallLanterns(0);
        rafId = requestAnimationFrame(frame);
    }

    window.LanternFX = Object.freeze({
        start,
        stop,
        getActive() { return active; },
        isCompleted() { return completed; },
        getElapsed() { return elapsed; }
    });

    console.log("[LanternFX] Sky lantern engine ready.");
})();
