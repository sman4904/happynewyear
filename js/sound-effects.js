/* =========================================================
   NEW YEAR 2027 — GENUINE FOLEY SOUND EFFECTS (SoundFX)

   Every sound is synthesized locally via the Web Audio API
   using organic white, pink and brown noise textures plus
   physically-inspired transients — no audio files, no external
   API, no network, and no synthetic bell/chime presets.

   Timing: the animation engines call SoundFX directly at the
   exact frame each visual event happens (fuse lit, launch,
   burst, glass collision, card flick, card land, lantern ...).
   ========================================================= */

(() => {
    "use strict";

    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    const STORAGE_KEY = "newyear2027.soundEnabled";

    const state = {
        ctx: null,
        master: null,
        compressor: null,
        noiseWhite: null,
        noisePink: null,
        noiseBrown: null,
        enabled: true,
        unlocked: false,
        failed: false,
        toggle: null,
        events: []
    };

    /* -------------------------------------
       PREFERENCES
    ------------------------------------- */

    function readPreference() {
        try {
            const saved = window.localStorage.getItem(STORAGE_KEY);
            if (saved === "0") state.enabled = false;
        } catch (error) {
            /* storage can be blocked — default stays on */
        }
    }

    function savePreference() {
        try {
            window.localStorage.setItem(STORAGE_KEY, state.enabled ? "1" : "0");
        } catch (error) {
            /* ignore */
        }
    }

    function logEvent(name, detail) {
        state.events.push({
            name,
            at: performance.now(),
            detail: detail === undefined ? null : detail
        });

        if (state.events.length > 240) state.events.shift();
    }

    /* -------------------------------------
       NOISE TEXTURE GENERATORS
    ------------------------------------- */

    function createNoiseBuffers(ctx) {
        const length = Math.floor(ctx.sampleRate * 1.4);

        /* White noise: crisp snaps, fuse sizzle, glass contact ticks */
        const white = ctx.createBuffer(1, length, ctx.sampleRate);
        const wData = white.getChannelData(0);
        for (let i = 0; i < length; i++) {
            wData[i] = Math.random() * 2 - 1;
        }

        /* Pink noise (-3 dB/oct): natural paper, breeze, flame, air */
        const pink = ctx.createBuffer(1, length, ctx.sampleRate);
        const pData = pink.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < length; i++) {
            const x = wData[i];
            b0 = 0.99886 * b0 + x * 0.0555179;
            b1 = 0.99332 * b1 + x * 0.0750759;
            b2 = 0.96900 * b2 + x * 0.1538520;
            b3 = 0.86650 * b3 + x * 0.3104856;
            b4 = 0.55000 * b4 + x * 0.5329522;
            b5 = -0.7616 * b5 - x * 0.0168980;
            pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + x * 0.5362) * 0.11;
            b6 = x * 0.115926;
        }

        /* Brown noise (-6 dB/oct): firework rumble, echo, soft table thuds */
        const brown = ctx.createBuffer(1, length, ctx.sampleRate);
        const brData = brown.getChannelData(0);
        let last = 0;
        for (let i = 0; i < length; i++) {
            last = (last + 0.03 * wData[i]) / 1.03;
            brData[i] = last * 3.4;
        }

        return { white, pink, brown };
    }

    /* -------------------------------------
       CONTEXT + MASTER CHAIN
    ------------------------------------- */

    function ensureContext() {
        if (state.ctx || state.failed || !AudioCtor) return state.ctx;

        try {
            const ctx = new AudioCtor();

            const master = ctx.createGain();
            master.gain.value = 0.72;

            const compressor = ctx.createDynamicsCompressor();
            compressor.threshold.value = -12;
            compressor.knee.value = 20;
            compressor.ratio.value = 5;
            compressor.attack.value = 0.003;
            compressor.release.value = 0.2;

            master.connect(compressor);
            compressor.connect(ctx.destination);

            const buffers = createNoiseBuffers(ctx);

            state.ctx = ctx;
            state.master = master;
            state.compressor = compressor;
            state.noiseWhite = buffers.white;
            state.noisePink = buffers.pink;
            state.noiseBrown = buffers.brown;
        } catch (error) {
            state.failed = true;
            state.ctx = null;
            console.warn("[SoundFX] Web Audio is unavailable; running silently.");
        }

        return state.ctx;
    }

    function unlock() {
        state.unlocked = true;

        const ctx = ensureContext();
        if (!ctx) return false;

        if (ctx.state === "suspended") {
            try {
                const resumed = ctx.resume();
                if (resumed && typeof resumed.catch === "function") {
                    resumed.catch(() => {});
                }
            } catch (error) {
                /* resume is best-effort */
            }
        }

        return true;
    }

    function ready() {
        if (!state.enabled) return null;
        if (!state.ctx && !state.unlocked) return null;

        const ctx = ensureContext();
        if (!ctx || !state.master) return null;

        if (ctx.state === "suspended") {
            try {
                ctx.resume().catch(() => {});
            } catch (error) {
                /* ignore */
            }
        }

        return ctx;
    }

    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

    function getBuffer(color) {
        if (color === "pink") return state.noisePink;
        if (color === "brown") return state.noiseBrown;
        return state.noiseWhite;
    }

    function makePan(ctx, pan) {
        if (!pan || typeof ctx.createStereoPanner !== "function") return null;

        const node = ctx.createStereoPanner();
        node.pan.value = clamp(pan, -1, 1);
        return node;
    }

    function connectOut(ctx, node, pan) {
        const panner = makePan(ctx, pan);

        if (panner) {
            node.connect(panner);
            panner.connect(state.master);
            return panner;
        }

        node.connect(state.master);
        return null;
    }

    function disconnectNodes(...nodes) {
        nodes.forEach(node => {
            if (!node) return;
            try {
                node.disconnect();
            } catch (error) {
                /* already disconnected */
            }
        });
    }

    /* -------------------------------------
       FOLEY PRIMITIVES
    ------------------------------------- */

    /* Short damped body resonance (wood tap, card thud, blast punch, glass mode). */
    function tone(ctx, options) {
        const {
            when = 0,
            freq,
            freqEnd = null,
            type = "sine",
            gain = 0.1,
            attack = 0.002,
            decay = 0.18,
            pan = 0,
            detune = 0
        } = options;

        const start = ctx.currentTime + Math.max(0, when);
        const atk = Math.max(0.002, attack);
        const end = start + atk + decay;
        const peak = Math.max(0.0003, gain);

        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(Math.max(20, freq), start);

        if (freqEnd) {
            osc.frequency.exponentialRampToValueAtTime(
                Math.max(20, freqEnd),
                end
            );
        }

        if (detune) osc.detune.setValueAtTime(detune, start);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, start);
        env.gain.exponentialRampToValueAtTime(peak, start + atk);
        env.gain.exponentialRampToValueAtTime(0.0001, end);

        osc.connect(env);
        const panner = connectOut(ctx, env, pan);

        osc.start(start);
        osc.stop(end + 0.04);
        osc.onended = () => disconnectNodes(osc, env, panner);
    }

    /* Filtered noise burst using white, pink, or brown noise buffer. */
    function noise(ctx, options) {
        const {
            when = 0,
            dur = 0.25,
            gain = 0.12,
            color = "white",
            type = "bandpass",
            freq = 1200,
            freqEnd = null,
            q = 1,
            attack = 0.006,
            pan = 0
        } = options;

        const buf = getBuffer(color);
        if (!buf) return;

        const start = ctx.currentTime + Math.max(0, when);
        const atk = Math.max(0.002, Math.min(attack, dur * 0.85));
        const end = start + Math.max(dur, atk + 0.015);
        const peak = Math.max(0.0003, gain);

        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = type;
        filter.frequency.setValueAtTime(Math.max(30, freq), start);
        filter.Q.value = q;

        if (freqEnd) {
            filter.frequency.exponentialRampToValueAtTime(
                Math.max(30, freqEnd),
                end
            );
        }

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, start);
        env.gain.exponentialRampToValueAtTime(peak, start + atk);
        env.gain.exponentialRampToValueAtTime(0.0001, end);

        src.connect(filter);
        filter.connect(env);
        const panner = connectOut(ctx, env, pan);

        src.start(start, Math.random() * 0.9);
        src.stop(end + 0.05);
        src.onended = () => disconnectNodes(src, filter, env, panner);
    }

    /* Dry irregular spark / fuse / firework crackle pops. */
    function crackle(ctx, options) {
        const {
            when = 0,
            window: span = 0.5,
            count = 10,
            gain = 0.055,
            low = 2400,
            high = 6800,
            pan = 0
        } = options;

        for (let i = 0; i < count; i++) {
            noise(ctx, {
                when: when + Math.random() * span,
                dur: 0.012 + Math.random() * 0.028,
                gain: gain * (0.4 + Math.random() * 0.85),
                color: "white",
                type: "bandpass",
                freq: low + Math.random() * (high - low),
                q: 1.4 + Math.random() * 1.5,
                attack: 0.002,
                pan: pan + (Math.random() - 0.5) * 0.45
            });
        }
    }

    /* -------------------------------------
       UI — TACTILE BUTTON & ENVELOPE
    ------------------------------------- */

    /* Soft physical click (no tonal beep). */
    function click() {
        logEvent("click");
        const ctx = ready();
        if (!ctx) return;

        noise(ctx, {
            dur: 0.024,
            gain: 0.08,
            color: "pink",
            type: "bandpass",
            freq: 1650,
            q: 1.8,
            attack: 0.002
        });
        tone(ctx, {
            freq: 210,
            freqEnd: 95,
            type: "sine",
            gain: 0.045,
            decay: 0.032,
            attack: 0.002
        });
    }

    /* Opening a keepsake letter: soft tactile tap + gentle paper brush. */
    function uiStart() {
        logEvent("uiStart");
        const ctx = ready();
        if (!ctx) return;

        noise(ctx, {
            when: 0,
            dur: 0.035,
            gain: 0.075,
            color: "pink",
            type: "bandpass",
            freq: 1200,
            q: 1.2,
            attack: 0.003
        });
        noise(ctx, {
            when: 0.02,
            dur: 0.34,
            gain: 0.07,
            color: "pink",
            type: "bandpass",
            freq: 480,
            freqEnd: 1180,
            q: 0.85,
            attack: 0.09
        });
        noise(ctx, {
            when: 0.14,
            dur: 0.24,
            gain: 0.035,
            color: "white",
            type: "bandpass",
            freq: 2400,
            freqEnd: 1400,
            q: 1.1,
            attack: 0.05
        });
    }

    /* -------------------------------------
       GALLERY — REAL PLAYING-CARD FOLEY
    ------------------------------------- */

    /* Setting a cardstock box onto a table. */
    function cardAppear(index = 0) {
        logEvent("cardAppear", index);
        const ctx = ready();
        if (!ctx) return;

        const jitter = ((index % 5) - 2) * 18;

        noise(ctx, {
            dur: 0.068,
            gain: 0.11,
            color: "brown",
            type: "lowpass",
            freq: 520 + jitter,
            freqEnd: 190,
            q: 0.7,
            attack: 0.004
        });
        noise(ctx, {
            dur: 0.055,
            gain: 0.065,
            color: "pink",
            type: "bandpass",
            freq: 1950 + jitter * 4,
            freqEnd: 1100,
            q: 1.2,
            attack: 0.003
        });
        tone(ctx, {
            freq: 155 + jitter * 0.4,
            freqEnd: 74,
            type: "sine",
            gain: 0.065,
            decay: 0.055,
            attack: 0.002
        });
    }

    /* Authentic card flick & turn: thumb snap → air swoosh → crisp settle. */
    function cardFlip() {
        logEvent("cardFlip");
        const ctx = ready();
        if (!ctx) return;

        /* Thumb edge flick */
        noise(ctx, {
            when: 0,
            dur: 0.032,
            gain: 0.13,
            color: "white",
            type: "bandpass",
            freq: 3100,
            q: 1.6,
            attack: 0.002
        });
        /* Turning through air */
        noise(ctx, {
            when: 0.02,
            dur: 0.21,
            gain: 0.095,
            color: "pink",
            type: "bandpass",
            freq: 760,
            freqEnd: 2150,
            q: 1.15,
            attack: 0.035
        });
        /* Paper snap as card bends flat */
        noise(ctx, {
            when: 0.18,
            dur: 0.042,
            gain: 0.14,
            color: "white",
            type: "bandpass",
            freq: 2350,
            freqEnd: 1150,
            q: 1.7,
            attack: 0.003
        });
        tone(ctx, {
            when: 0.18,
            freq: 190,
            freqEnd: 88,
            type: "sine",
            gain: 0.06,
            decay: 0.045,
            attack: 0.002
        });
    }

    /* Card sliding into the fanned row & softly landing on the table. */
    function cardCollect(index = 0) {
        logEvent("cardCollect", index);
        const ctx = ready();
        if (!ctx) return;

        const pan = clamp((index - 2.5) * 0.12, -0.35, 0.35);
        const pitchOffset = ((index % 6) - 2.5) * 55;

        /* Soft slide */
        noise(ctx, {
            when: 0,
            dur: 0.095,
            gain: 0.075,
            color: "pink",
            type: "bandpass",
            freq: 2100 + pitchOffset,
            freqEnd: 1150,
            q: 1.25,
            attack: 0.01,
            pan
        });
        /* Muted landing thud */
        noise(ctx, {
            when: 0.03,
            dur: 0.065,
            gain: 0.12,
            color: "brown",
            type: "lowpass",
            freq: 430,
            freqEnd: 160,
            q: 0.7,
            attack: 0.004,
            pan
        });
        tone(ctx, {
            when: 0.03,
            freq: 142 + (index % 3) * 8,
            freqEnd: 66,
            type: "sine",
            gain: 0.075,
            decay: 0.06,
            attack: 0.002,
            pan
        });
    }

    /* Deck riffle: rapid fan of cardstock snaps + clean table pat. */
    function galleryComplete() {
        logEvent("galleryComplete");
        const ctx = ready();
        if (!ctx) return;

        const count = 7;
        for (let i = 0; i < count; i++) {
            const when = i * 0.042 + Math.random() * 0.008;
            const pan = -0.3 + (i / (count - 1)) * 0.6;
            noise(ctx, {
                when,
                dur: 0.026,
                gain: 0.11 + (i === count - 1 ? 0.03 : 0),
                color: "white",
                type: "bandpass",
                freq: 2200 + i * 190 + Math.random() * 140,
                q: 1.7,
                attack: 0.002,
                pan
            });
            noise(ctx, {
                when,
                dur: 0.045,
                gain: 0.055,
                color: "pink",
                type: "bandpass",
                freq: 920 + i * 65,
                q: 1.1,
                attack: 0.003,
                pan
            });
        }

        /* Clean final settle pat */
        noise(ctx, {
            when: count * 0.042 + 0.04,
            dur: 0.09,
            gain: 0.11,
            color: "brown",
            type: "lowpass",
            freq: 380,
            freqEnd: 140,
            attack: 0.004
        });
    }

    /* -------------------------------------
       FIREWORKS — REAL OUTDOOR PYROTECHNICS
    ------------------------------------- */

    /* Burning black-powder fuse: dry sizzle + irregular pops. */
    function rocketFuse(duration = 0.56, index = 0) {
        logEvent("rocketFuse", { duration, index });
        const ctx = ready();
        if (!ctx) return;

        const pan = (index - 1) * 0.16;

        noise(ctx, {
            dur: duration + 0.05,
            gain: 0.09,
            color: "white",
            type: "bandpass",
            freq: 2700,
            freqEnd: 3500,
            q: 0.75,
            attack: 0.025,
            pan
        });
        noise(ctx, {
            dur: duration + 0.04,
            gain: 0.055,
            color: "pink",
            type: "bandpass",
            freq: 760,
            q: 0.9,
            attack: 0.03,
            pan
        });

        const pops = 10 + ((Math.random() * 5) | 0);
        crackle(ctx, {
            window: duration * 0.94,
            count: pops,
            gain: 0.065,
            low: 2900,
            high: 7200,
            pan
        });
    }

    /* Skyrocket motor ignition: tube thump + rushing upward whoosh. */
    function rocketLaunch(index = 0) {
        logEvent("rocketLaunch", index);
        const ctx = ready();
        if (!ctx) return;

        const pan = (index - 1) * 0.14;

        /* Ignition air-pressure pop */
        tone(ctx, {
            freq: 132,
            freqEnd: 40,
            type: "sine",
            gain: 0.28,
            decay: 0.26,
            attack: 0.003,
            pan: pan * 0.6
        });
        noise(ctx, {
            dur: 0.12,
            gain: 0.22,
            color: "brown",
            type: "lowpass",
            freq: 780,
            freqEnd: 190,
            attack: 0.003,
            pan: pan * 0.6
        });

        /* Hollow rocket whoosh climbing into the sky */
        noise(ctx, {
            when: 0.01,
            dur: 0.42,
            gain: 0.2,
            color: "pink",
            type: "bandpass",
            freq: 300,
            freqEnd: 1750,
            q: 0.85,
            attack: 0.025,
            pan
        });
        noise(ctx, {
            when: 0.05,
            dur: 0.62,
            gain: 0.1,
            color: "white",
            type: "bandpass",
            freq: 2600,
            freqEnd: 920,
            q: 0.7,
            attack: 0.04,
            pan
        });

        crackle(ctx, {
            when: 0.02,
            window: 0.36,
            count: 9,
            gain: 0.055,
            low: 2400,
            high: 6000,
            pan
        });
    }

    /* Authentic aerial firework shell burst: crack → deep boom → distant echo → crackle. */
    function rocketBurst(style = 0) {
        logEvent("rocketBurst", style);
        const ctx = ready();
        if (!ctx) return;

        const variant = ((style % 3) + 3) % 3;
        const pan = variant === 0 ? -0.22 : variant === 2 ? 0.22 : 0;
        const depth = variant === 1 ? 1.14 : 1.0;

        /* Sharp initial air crack */
        noise(ctx, {
            dur: 0.065,
            gain: 0.34,
            color: "white",
            type: "bandpass",
            freq: 1180,
            freqEnd: 340,
            q: 0.7,
            attack: 0.002,
            pan
        });

        /* Heavy concussive boom */
        tone(ctx, {
            freq: 98 * (variant === 1 ? 0.92 : 1),
            freqEnd: 28,
            type: "sine",
            gain: 0.48,
            decay: 0.62 * depth,
            attack: 0.003,
            pan: pan * 0.5
        });
        noise(ctx, {
            dur: 1.05 * depth,
            gain: 0.44,
            color: "brown",
            type: "lowpass",
            freq: 960,
            freqEnd: 92,
            q: 0.6,
            attack: 0.004,
            pan
        });

        /* Distant sky rolling echo */
        noise(ctx, {
            when: 0.22,
            dur: 1.15,
            gain: 0.2,
            color: "brown",
            type: "lowpass",
            freq: 360,
            freqEnd: 78,
            q: 0.5,
            attack: 0.14,
            pan: -pan * 0.35
        });

        /* Dry aerial star crackles */
        const pops = variant === 0 ? 22 : variant === 1 ? 14 : 18;
        crackle(ctx, {
            when: 0.07,
            window: 0.78,
            count: pops,
            gain: 0.072,
            low: 2500,
            high: variant === 0 ? 7400 : 6200,
            pan
        });

        /* Faint dissipating hiss tail */
        noise(ctx, {
            when: 0.09,
            dur: 0.9,
            gain: 0.045,
            color: "pink",
            type: "bandpass",
            freq: 1900,
            freqEnd: 520,
            q: 0.6,
            attack: 0.06,
            pan
        });
    }

    /* Reduced-motion fireworks: soft muffled distant burst. */
    function fireworksPing(index = 0) {
        logEvent("fireworksPing", index);
        const ctx = ready();
        if (!ctx) return;

        const pan = (index - 1) * 0.16;

        noise(ctx, {
            dur: 0.55,
            gain: 0.18,
            color: "brown",
            type: "lowpass",
            freq: 420,
            freqEnd: 110,
            attack: 0.02,
            pan
        });
        crackle(ctx, {
            when: 0.04,
            window: 0.3,
            count: 5,
            gain: 0.035,
            low: 2400,
            high: 5400,
            pan
        });
    }

    /* -------------------------------------
       LANTERN — MATCH, FLAME & BREEZE
    ------------------------------------- */

    /* Match strike + soft hollow flame catching inside rice paper. */
    function lanternIgnite() {
        logEvent("lanternIgnite");
        const ctx = ready();
        if (!ctx) return;

        /* Dry match scratch */
        noise(ctx, {
            when: 0,
            dur: 0.085,
            gain: 0.095,
            color: "white",
            type: "bandpass",
            freq: 3100,
            freqEnd: 5100,
            q: 1.5,
            attack: 0.008
        });
        /* Small flare catch */
        noise(ctx, {
            when: 0.075,
            dur: 0.07,
            gain: 0.11,
            color: "pink",
            type: "bandpass",
            freq: 1100,
            freqEnd: 460,
            q: 0.9,
            attack: 0.006
        });
        /* Warm hollow flame breathing inside the paper dome */
        noise(ctx, {
            when: 0.11,
            dur: 1.05,
            gain: 0.13,
            color: "brown",
            type: "lowpass",
            freq: 280,
            freqEnd: 540,
            q: 0.6,
            attack: 0.24
        });
        noise(ctx, {
            when: 0.16,
            dur: 0.9,
            gain: 0.042,
            color: "pink",
            type: "bandpass",
            freq: 620,
            freqEnd: 920,
            q: 0.85,
            attack: 0.28
        });
        crackle(ctx, {
            when: 0.14,
            window: 0.65,
            count: 5,
            gain: 0.025,
            low: 1700,
            high: 4200
        });
    }

    /* Warm night breeze & gentle flame flutter as the lantern lifts. */
    function lanternRise() {
        logEvent("lanternRise");
        const ctx = ready();
        if (!ctx) return;

        noise(ctx, {
            dur: 2.0,
            gain: 0.085,
            color: "brown",
            type: "lowpass",
            freq: 320,
            freqEnd: 560,
            q: 0.6,
            attack: 0.58
        });
        noise(ctx, {
            when: 0.1,
            dur: 1.85,
            gain: 0.045,
            color: "pink",
            type: "bandpass",
            freq: 460,
            freqEnd: 980,
            q: 0.8,
            attack: 0.65
        });
    }

    /* Soft paper-note unfold as the personal message appears (no bell chime). */
    function lanternChime() {
        logEvent("lanternChime");
        const ctx = ready();
        if (!ctx) return;

        noise(ctx, {
            when: 0,
            dur: 0.24,
            gain: 0.07,
            color: "pink",
            type: "bandpass",
            freq: 1450,
            freqEnd: 880,
            q: 1.0,
            attack: 0.055
        });
        noise(ctx, {
            when: 0.06,
            dur: 0.18,
            gain: 0.032,
            color: "white",
            type: "bandpass",
            freq: 2600,
            freqEnd: 1600,
            q: 1.1,
            attack: 0.04
        });
    }

    /* -------------------------------------
       CHAMPAGNE — TWO GLASSES COLLIDING
    ------------------------------------- */

    function champagneGlide() {
        logEvent("champagneGlide");
        const ctx = ready();
        if (!ctx) return;

        noise(ctx, {
            when: 0.02,
            dur: 0.42,
            gain: 0.014,
            color: "pink",
            type: "bandpass",
            freq: 850,
            freqEnd: 1380,
            q: 1.0,
            attack: 0.16,
            pan: 0.2
        });
    }

    /* Strikes one crystal flute using inharmonic shell modes plus a
       slightly detuned twin on the fundamental for natural glass beating. */
    function strikeGlass(ctx, when, baseFreq, strength, pan) {
        const modes = [
            { ratio: 1.0,    gain: 0.20,  decay: 1.38 },
            { ratio: 1.0029, gain: 0.11,  decay: 1.20 },
            { ratio: 1.522,  gain: 0.072, decay: 0.92 },
            { ratio: 2.294,  gain: 0.048, decay: 0.60 },
            { ratio: 3.085,  gain: 0.026, decay: 0.34 }
        ];

        modes.forEach((m, i) => {
            const freq = baseFreq * m.ratio;
            if (freq > ctx.sampleRate * 0.45) return;

            tone(ctx, {
                when,
                freq,
                type: "sine",
                gain: m.gain * strength,
                decay: m.decay,
                attack: 0.002,
                pan,
                detune: i === 1 ? 2.5 : 0
            });
        });
    }

    /* Hard glass-on-glass contact transient ("tink"). */
    function glassImpact(ctx, when, strength, pan) {
        noise(ctx, {
            when,
            dur: 0.018,
            gain: 0.24 * strength,
            color: "white",
            type: "bandpass",
            freq: 4850,
            q: 2.6,
            attack: 0.002,
            pan
        });
        noise(ctx, {
            when,
            dur: 0.014,
            gain: 0.15 * strength,
            color: "white",
            type: "highpass",
            freq: 6400,
            q: 0.9,
            attack: 0.002,
            pan
        });
        tone(ctx, {
            when,
            freq: 1520,
            freqEnd: 880,
            type: "triangle",
            gain: 0.09 * strength,
            decay: 0.024,
            attack: 0.002,
            pan
        });
    }

    function champagneClink() {
        logEvent("champagneClink");
        const ctx = ready();
        if (!ctx) return;

        glassImpact(ctx, 0, 1.0, 0);
        strikeGlass(ctx, 0,     2360, 1.0,  -0.16);
        strikeGlass(ctx, 0.002, 2790, 0.88,  0.16);

        /* Subtle micro-rebound tap as the rims kiss and recoil */
        glassImpact(ctx, 0.032, 0.28, 0.04);
        strikeGlass(ctx, 0.032, 2360, 0.22, -0.14);
        strikeGlass(ctx, 0.034, 2790, 0.19,  0.14);
    }

    /* -------------------------------------
       PULL & REVEAL — THREAD SNAP & CARD DROP
    ------------------------------------- */

    function revealSnap() {
        logEvent("revealSnap");
        const ctx = ready();
        if (!ctx) return;

        /* Crisp taut thread snapping */
        noise(ctx, {
            when: 0,
            dur: 0.03,
            gain: 0.18,
            color: "white",
            type: "bandpass",
            freq: 3100,
            freqEnd: 920,
            q: 1.8,
            attack: 0.002
        });
        tone(ctx, {
            when: 0,
            freq: 620,
            freqEnd: 240,
            type: "triangle",
            gain: 0.08,
            decay: 0.034,
            attack: 0.002
        });
        /* Hanging photo turning / settling in air */
        noise(ctx, {
            when: 0.035,
            dur: 0.22,
            gain: 0.085,
            color: "pink",
            type: "bandpass",
            freq: 760,
            freqEnd: 1620,
            q: 1.0,
            attack: 0.035
        });
        noise(ctx, {
            when: 0.24,
            dur: 0.06,
            gain: 0.09,
            color: "brown",
            type: "lowpass",
            freq: 460,
            freqEnd: 170,
            attack: 0.004
        });
    }

    /* -------------------------------------
       SOUND TOGGLE BUTTON
    ------------------------------------- */

    function updateToggleButton() {
        const button = state.toggle;
        if (!button) return;

        button.classList.toggle("is-muted", !state.enabled);
        button.setAttribute("aria-pressed", String(state.enabled));
        button.setAttribute(
            "aria-label",
            state.enabled
                ? "Sound effects on — tap to mute"
                : "Sound effects muted — tap to turn on"
        );
        button.setAttribute(
            "title",
            state.enabled ? "Sound effects on" : "Sound effects off"
        );
    }

    function setEnabled(enabled) {
        const next = Boolean(enabled);
        if (next === state.enabled) {
            updateToggleButton();
            return state.enabled;
        }

        state.enabled = next;
        savePreference();
        updateToggleButton();

        if (state.enabled) {
            unlock();
            click();
        }

        return state.enabled;
    }

    function toggle() {
        return setEnabled(!state.enabled);
    }

    function initialize() {
        readPreference();

        state.toggle = document.getElementById("sound-toggle");

        if (state.toggle) {
            state.toggle.addEventListener("click", event => {
                event.preventDefault();
                toggle();
            });
        }

        updateToggleButton();

        const gesture = () => {
            unlock();
            if (state.ctx && state.ctx.state === "running") {
                window.removeEventListener("pointerdown", gesture, true);
                window.removeEventListener("keydown", gesture, true);
                window.removeEventListener("touchstart", gesture, true);
            }
        };
        window.addEventListener("pointerdown", gesture, {
            capture: true,
            passive: true
        });
        window.addEventListener("keydown", gesture, {
            capture: true,
            passive: true
        });
        window.addEventListener("touchstart", gesture, {
            capture: true,
            passive: true
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initialize, { once: true });
    } else {
        initialize();
    }

    window.SoundFX = Object.freeze({
        unlock,
        click,
        uiStart,
        cardAppear,
        cardFlip,
        cardCollect,
        galleryComplete,
        rocketFuse,
        rocketLaunch,
        rocketBurst,
        fireworksPing,
        lanternIgnite,
        lanternRise,
        lanternChime,
        champagneGlide,
        champagneClink,
        revealSnap,
        setEnabled,
        toggle,
        isEnabled() {
            return state.enabled;
        },
        isSupported() {
            return Boolean(AudioCtor);
        },
        getEventLog() {
            return state.events.slice();
        },
        clearEventLog() {
            state.events.length = 0;
        },
        getState() {
            return {
                supported: Boolean(AudioCtor),
                enabled: state.enabled,
                unlocked: state.unlocked,
                failed: state.failed,
                contextState: state.ctx ? state.ctx.state : "none",
                events: state.events.length
            };
        }
    });

    console.log("[SoundFX] Genuine foley Web Audio engine ready.");
})();
