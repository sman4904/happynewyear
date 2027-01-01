
/* =========================================
   NEW YEAR 2027 — PARTICLE SYSTEM
   Stars • Golden Dust • Lantern Atmosphere
========================================= */

(() => {
    "use strict";

    const CONFIG = {
        /* A fuller, brighter sky of lights for the luminous night theme */
        starCount: 160,
        dustCount: 64,
        lanternParticleCount: 52,

        starSpeed: 0.12,
        dustSpeed: 0.32,

        starOpacity: 0.92,
        dustOpacity: 0.88,

        lanternSceneIndex: 1
    };

    const starContainer = document.getElementById("stars-container");
    const particleContainer = document.getElementById("particles-container");
    const goldenContainer = document.getElementById("golden-particles");

    if (!starContainer || !particleContainer || !goldenContainer) {
        console.warn("[Particles] Required containers are missing.");
        return;
    }

    const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let currentScene = 0;
    let animationFrame = null;
    let lastTime = 0;

    const stars = [];
    const dust = [];
    const lanternParticles = [];

    /* -------------------------------------
       CANVAS SETUP
    ------------------------------------- */

    function createCanvas(container, className) {
        const canvas = document.createElement("canvas");

        canvas.className = className;
        canvas.setAttribute("aria-hidden", "true");

        Object.assign(canvas.style, {
            position: "absolute",
            inset: "0",
            width: "100%",
            height: "100%",
            pointerEvents: "none"
        });

        container.appendChild(canvas);

        const context = canvas.getContext("2d");

        return { canvas, context };
    }

    const starLayer = createCanvas(
        starContainer,
        "particle-canvas star-canvas"
    );

    const dustLayer = createCanvas(
        particleContainer,
        "particle-canvas dust-canvas"
    );

    const lanternLayer = createCanvas(
        goldenContainer,
        "particle-canvas lantern-canvas"
    );

    /* -------------------------------------
       RANDOM HELPERS
    ------------------------------------- */

    const random = (min, max) =>
        Math.random() * (max - min) + min;

    /* Star / dust tints: warm gold, pale lavender and crisp white lights */
    const STAR_TINTS = ["255, 255, 255", "255, 236, 190", "224, 214, 255"];
    const DUST_TINTS = ["255, 216, 136", "255, 226, 168", "228, 208, 255"];

    function createStar() {
        return {
            x: random(0, width),
            y: random(0, height),
            radius: random(0.6, 2.1),
            opacity: random(0.35, 0.95),
            tint: STAR_TINTS[(Math.random() * STAR_TINTS.length) | 0],
            phase: random(0, Math.PI * 2),
            speed: random(0.0005, 0.0018)
        };
    }

    function createDust() {
        return {
            x: random(0, width),
            y: random(0, height),
            radius: random(0.9, 2.5),
            opacity: random(0.3, 0.85),
            tint: DUST_TINTS[(Math.random() * DUST_TINTS.length) | 0],
            speedX: random(-0.12, 0.12),
            speedY: random(-0.28, -0.06),
            phase: random(0, Math.PI * 2),
            wobble: random(0.3, 1.1)
        };
    }

    function createLanternParticle() {
        return {
            x: random(0, width),
            y: random(0, height),
            radius: random(1.1, 3.1),
            opacity: random(0.4, 1),
            tint: Math.random() < 0.3 ? "255, 238, 196" : "255, 211, 126",
            speedX: random(-0.35, 0.35),
            speedY: random(-0.7, -0.15),
            phase: random(0, Math.PI * 2),
            wobble: random(0.4, 1.4)
        };
    }

    /* -------------------------------------
       INITIALIZE PARTICLES
    ------------------------------------- */

    function initializeParticles() {
        stars.length = 0;
        dust.length = 0;
        lanternParticles.length = 0;

        for (let i = 0; i < CONFIG.starCount; i++) {
            stars.push(createStar());
        }

        for (let i = 0; i < CONFIG.dustCount; i++) {
            dust.push(createDust());
        }

        for (let i = 0; i < CONFIG.lanternParticleCount; i++) {
            lanternParticles.push(createLanternParticle());
        }
    }

    /* -------------------------------------
       RESIZE
    ------------------------------------- */

    function resizeCanvas(layer) {
        const { canvas, context } = layer;

        const pixelRatio = Math.min(
            window.devicePixelRatio || 1,
            1.5
        );

        canvas.width = width * pixelRatio;
        canvas.height = height * pixelRatio;

        context.setTransform(
            pixelRatio,
            0,
            0,
            pixelRatio,
            0,
            0
        );
    }

    function handleResize() {
        width = window.innerWidth;
        height = window.innerHeight;

        resizeCanvas(starLayer);
        resizeCanvas(dustLayer);
        resizeCanvas(lanternLayer);

        initializeParticles();
        renderStaticFrame();
    }

    /* -------------------------------------
       STAR BACKGROUND
    ------------------------------------- */

    function drawStars(time) {
        const ctx = starLayer.context;

        ctx.clearRect(0, 0, width, height);

        stars.forEach(star => {
            const twinkle = reducedMotion
                ? 1
                : Math.sin(time * star.speed + star.phase);

            const opacity = star.opacity *
                (0.65 + twinkle * 0.35);

            ctx.beginPath();
            ctx.arc(
                star.x,
                star.y,
                star.radius,
                0,
                Math.PI * 2
            );

            ctx.fillStyle =
                `rgba(${star.tint},${opacity * CONFIG.starOpacity})`;

            ctx.fill();

            /* Soft star glow */
            if (star.radius > 1.15) {
                ctx.beginPath();
                ctx.arc(
                    star.x,
                    star.y,
                    star.radius * 3,
                    0,
                    Math.PI * 2
                );

                ctx.fillStyle =
                    `rgba(${star.tint},${opacity * 0.13})`;

                ctx.fill();
            }
        });
    }

    /* -------------------------------------
       GOLDEN DUST
    ------------------------------------- */

    function drawDust(time, delta) {
        const ctx = dustLayer.context;

        ctx.clearRect(0, 0, width, height);

        dust.forEach(particle => {
            if (!reducedMotion) {
                particle.x += particle.speedX * delta;
                particle.y += particle.speedY * delta;

                particle.x +=
                    Math.sin(time * 0.0007 + particle.phase) *
                    particle.wobble * 0.12;

                if (particle.y < -10) {
                    particle.y = height + 10;
                    particle.x = random(0, width);
                }

                if (particle.x < -10) particle.x = width + 10;
                if (particle.x > width + 10) particle.x = -10;
            }

            const shimmer = 0.75 +
                Math.sin(time * 0.001 + particle.phase) * 0.25;

            ctx.beginPath();
            ctx.arc(
                particle.x,
                particle.y,
                particle.radius,
                0,
                Math.PI * 2
            );

            ctx.fillStyle =
                `rgba(${particle.tint},${particle.opacity * shimmer * CONFIG.dustOpacity})`;

            ctx.fill();

            /* Warm pollen halo on the larger motes */
            if (particle.radius > 1.7) {
                ctx.beginPath();
                ctx.arc(
                    particle.x,
                    particle.y,
                    particle.radius * 2.8,
                    0,
                    Math.PI * 2
                );

                ctx.fillStyle =
                    `rgba(${particle.tint},${particle.opacity * shimmer * 0.12})`;

                ctx.fill();
            }
        });
    }

    /* -------------------------------------
       LANTERN ATMOSPHERE
    ------------------------------------- */

    /* Pre-rendered golden glow sprite (replaces expensive per-particle shadowBlur) */
    const moteSprite = (() => {
        const size = 48;
        const c = document.createElement("canvas");
        c.width = size;
        c.height = size;
        const g = c.getContext("2d");
        const half = size / 2;
        const grad = g.createRadialGradient(half, half, 0, half, half, half);
        grad.addColorStop(0, "rgba(255, 246, 210, 1)");
        grad.addColorStop(0.28, "rgba(255, 208, 118, 0.72)");
        grad.addColorStop(0.65, "rgba(255, 180, 78, 0.2)");
        grad.addColorStop(1, "rgba(255, 170, 68, 0)");
        g.fillStyle = grad;
        g.fillRect(0, 0, size, size);
        return c;
    })();

    let cachedLantern = null;
    let lastLanternRead = -1000;

    function getLanternPosition(time) {
        if (cachedLantern && time - lastLanternRead < 120) {
            return cachedLantern;
        }
        lastLanternRead = time;

        const lantern = document.getElementById("main-lantern");

        if (!lantern) {
            cachedLantern = {
                x: width / 2,
                y: height * 0.43,
                radius: Math.min(width, height) * 0.23
            };
            return cachedLantern;
        }

        const rect = lantern.getBoundingClientRect();

        cachedLantern = {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
            radius: Math.max(rect.width, rect.height) * 1.15
        };
        return cachedLantern;
    }

    function drawLanternParticles(time, delta) {
        const ctx = lanternLayer.context;

        ctx.clearRect(0, 0, width, height);

        if (currentScene !== CONFIG.lanternSceneIndex) {
            return;
        }

        const lantern = getLanternPosition(time);

        /* Soft golden glow around the lantern */
        const glow = ctx.createRadialGradient(
            lantern.x,
            lantern.y,
            2,
            lantern.x,
            lantern.y,
            lantern.radius
        );

        glow.addColorStop(0, "rgba(255,208,114,0.26)");
        glow.addColorStop(0.42, "rgba(255,176,78,0.12)");
        glow.addColorStop(1, "rgba(255,173,68,0)");

        ctx.fillStyle = glow;
        ctx.fillRect(
            lantern.x - lantern.radius,
            lantern.y - lantern.radius,
            lantern.radius * 2,
            lantern.radius * 2
        );

        /* Hot inner heart right around the paper shell */
        const inner = ctx.createRadialGradient(
            lantern.x,
            lantern.y,
            1,
            lantern.x,
            lantern.y,
            lantern.radius * 0.55
        );
        inner.addColorStop(0, "rgba(255,238,192,0.3)");
        inner.addColorStop(0.55, "rgba(255,206,116,0.12)");
        inner.addColorStop(1, "rgba(255,190,90,0)");

        ctx.fillStyle = inner;
        ctx.fillRect(
            lantern.x - lantern.radius * 0.55,
            lantern.y - lantern.radius * 0.55,
            lantern.radius * 1.1,
            lantern.radius * 1.1
        );

        lanternParticles.forEach(particle => {
            if (!reducedMotion) {
                particle.x += particle.speedX * delta;
                particle.y += particle.speedY * delta;

                particle.x +=
                    Math.sin(time * 0.001 + particle.phase) *
                    particle.wobble * 0.2;

                if (
                    particle.y < lantern.y - lantern.radius ||
                    particle.y < -10
                ) {
                    particle.x = lantern.x + random(
                        -lantern.radius * 0.7,
                        lantern.radius * 0.7
                    );

                    particle.y = lantern.y + random(
                        lantern.radius * 0.35,
                        lantern.radius
                    );
                }
            }

            const opacity = particle.opacity *
                (0.7 + Math.sin(
                    time * 0.0015 + particle.phase
                ) * 0.3);

            const size = particle.radius * 7.5;
            ctx.globalAlpha = opacity;
            ctx.drawImage(
                moteSprite,
                particle.x - size / 2,
                particle.y - size / 2,
                size,
                size
            );
        });
        ctx.globalAlpha = 1;
    }

    /* -------------------------------------
       RENDER
    ------------------------------------- */

    function renderStaticFrame() {
        drawStars(0);
        drawDust(0, 0);
        drawLanternParticles(0, 0);
    }

    function animate(time) {
        if (!lastTime) lastTime = time;

        const delta = Math.min(
            (time - lastTime) / 16.67,
            2
        );

        lastTime = time;

        drawStars(time);
        drawDust(time, delta);
        drawLanternParticles(time, delta);

        animationFrame = requestAnimationFrame(animate);
    }

    let pausedByVisibility = false;

    function start() {
        if (animationFrame !== null) return;

        renderStaticFrame();

        if (!reducedMotion) {
            lastTime = 0;
            animationFrame = requestAnimationFrame(animate);
        }
    }

    function stop() {
        if (animationFrame !== null) {
            cancelAnimationFrame(animationFrame);
            animationFrame = null;
        }

        lastTime = 0;
    }

    /* -------------------------------------
       TAB VISIBILITY PAUSE / RESUME
    ------------------------------------- */

    function handleVisibilityChange() {
        if (document.hidden) {
            if (animationFrame !== null) {
                pausedByVisibility = true;
                stop();
            }
            return;
        }

        if (pausedByVisibility) {
            pausedByVisibility = false;
            start();
        }
    }

    /* -------------------------------------
       SCENE CHANGE LISTENER
    ------------------------------------- */

    window.addEventListener(
        "newyear:scenechange",
        event => {
            currentScene = event.detail.to;

            /*
               Refresh lantern position when its scene
               becomes active.
            */
            if (currentScene === CONFIG.lanternSceneIndex) {
                lanternParticles.forEach(particle => {
                    particle.x = random(
                        width * 0.3,
                        width * 0.7
                    );

                    particle.y = random(
                        height * 0.35,
                        height * 0.8
                    );
                });
            }

            renderStaticFrame();
        }
    );

    /* -------------------------------------
       PUBLIC API
    ------------------------------------- */

    window.Particles3D = Object.freeze({
        start,
        stop,

        refresh() {
            handleResize();
        },

        getScene() {
            return currentScene;
        }
    });

    /* -------------------------------------
       STARTUP
    ------------------------------------- */

    window.addEventListener("resize", handleResize);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    initializeParticles();
    handleResize();
    start();

    console.log("[Particles] Background and lantern atmosphere ready.");

})();
