
/* =========================================
   NEW YEAR 2027 — SCENE NAVIGATION
   8-scene cinematic navigation controller
========================================= */

(() => {
    "use strict";

    const CONFIG = {
        totalScenes: 8,
        transitionDuration: 1100,
        sceneSelector: ".scene"
    };

    const scenes = Array.from(
        document.querySelectorAll(CONFIG.sceneSelector)
    );

    if (!scenes.length) {
        console.error("[Navigation] No scenes found.");
        return;
    }

    let currentScene = scenes.findIndex(scene =>
        scene.classList.contains("active")
    );

    if (currentScene < 0) currentScene = 0;

    let isTransitioning = false;
    let transitionTimer = null;

    const prefersReducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    /* -------------------------------------
       INITIAL SETUP
    ------------------------------------- */

    function initialize() {
        scenes.forEach((scene, index) => {
            const isActive = index === currentScene;

            scene.classList.toggle("active", isActive);
            scene.classList.remove("scene-enter", "scene-exit");

            scene.setAttribute(
                "aria-hidden",
                String(!isActive)
            );

            scene.dataset.scene = index;
        });

        document.documentElement.style.setProperty(
            "--scene-transition-duration",
            prefersReducedMotion
                ? "0ms"
                : `${CONFIG.transitionDuration}ms`
        );

        console.log(
            `[Navigation] Initialized at scene ${currentScene + 1}/${CONFIG.totalScenes}`
        );
    }

    /* -------------------------------------
       SCENE TRANSITION
    ------------------------------------- */

    function goTo(targetIndex) {
        const nextIndex = Number(targetIndex);

        if (!Number.isInteger(nextIndex)) {
            console.warn("[Navigation] Invalid scene index.");
            return false;
        }

        if (
            nextIndex < 0 ||
            nextIndex >= scenes.length
        ) {
            console.warn(
                `[Navigation] Scene ${nextIndex} does not exist.`
            );
            return false;
        }

        if (isTransitioning || nextIndex === currentScene) {
            return false;
        }

        const previousIndex = currentScene;
        const previousScene = scenes[previousIndex];
        const nextScene = scenes[nextIndex];

        isTransitioning = true;

        clearTimeout(transitionTimer);

        /* Reset previous transition classes */
        scenes.forEach(scene => {
            scene.classList.remove("scene-enter", "scene-exit");
        });

        /* Determine transition direction */
        const direction = nextIndex > previousIndex
            ? "forward"
            : "backward";

        /* Prepare destination scene */
        nextScene.classList.add("active", "scene-enter");
        nextScene.setAttribute("aria-hidden", "false");

        nextScene.dataset.transitionDirection = direction;

        /* Start outgoing transition */
        previousScene.classList.add("scene-exit");
        previousScene.setAttribute("aria-hidden", "true");

        /*
           Force browser to register initial classes
           before applying the final transition state.
        */
        void nextScene.offsetWidth;

        nextScene.classList.remove("scene-enter");

        /* Update active scene */
        currentScene = nextIndex;

        /*
           Notify main.js and other scene systems.
           This is the single navigation event.
        */
        window.dispatchEvent(
            new CustomEvent("newyear:scenechange", {
                detail: {
                    from: previousIndex,
                    to: nextIndex,
                    direction
                }
            })
        );

        /* Finish transition */
        transitionTimer = window.setTimeout(() => {
            previousScene.classList.remove(
                "active",
                "scene-exit"
            );

            nextScene.classList.remove("scene-enter");

            isTransitioning = false;

            /*
               Reset scroll position when entering
               a new scene.
            */
            nextScene.scrollTop = 0;

            console.log(
                `[Navigation] Scene ${previousIndex + 1} → ${nextIndex + 1}`
            );

        }, prefersReducedMotion ? 0 : CONFIG.transitionDuration);

        return true;
    }

    /* -------------------------------------
       NEXT / PREVIOUS
    ------------------------------------- */

    function next() {
        if (currentScene >= scenes.length - 1) {
            return false;
        }

        return goTo(currentScene + 1);
    }

    function previous() {
        if (currentScene <= 0) {
            return false;
        }

        return goTo(currentScene - 1);
    }

    /* -------------------------------------
       PUBLIC API
    ------------------------------------- */

    window.SceneNavigator = Object.freeze({
        goTo,
        next,
        previous,

        getCurrentScene() {
            return currentScene;
        },

        getTotalScenes() {
            return scenes.length;
        },

        isTransitioning() {
            return isTransitioning;
        }
    });

    /* -------------------------------------
       START
    ------------------------------------- */

    initialize();

})();
