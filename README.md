# Happy New Year 2027 💙

A romantic, interactive eight-scene New Year surprise — sky lantern, canvas fireworks, wishes, a champagne toast, a pull-and-reveal photograph, a memory gallery and a layered final message — wrapped in the original royal-blue / violet / gold night sky.

Built with plain **HTML + CSS + vanilla JavaScript**. No frameworks, no build step, no bundler, no new libraries.

---

## 1. Run it

Any static file server works. From the project folder:

```powershell
cd C:\newyear
python -m http.server 8765 --bind 127.0.0.1
```

Then open **http://127.0.0.1:8765/index.html** in a modern browser (Chrome, Edge, Firefox or Safari).

- Opening `index.html` by double-click usually works too, but a local server is recommended so relative asset paths and audio behave the same as on the web.
- Music starts on the first click (**"Start your year with me"**) because browsers only allow audio after a user gesture.
- Fonts (Playfair Display, Great Vibes, Poppins) are loaded from Google Fonts, so the first load needs an internet connection; offline the page falls back to system serif/sans fonts.
- Best experienced with sound on, on desktop or phone.

---

## 2. The experience

| # | Scene (`data-scene`) | Section id | What happens | Unlock condition |
|---|---|---|---|---|
| 0 | Welcome | `#welcome-screen` | Title, subtitle, message and the **"Start your year with me"** button fade in over the animated night sky. Clicking it also starts the background music. | Button is available immediately. |
| 1 | Lantern & note | `#note-screen` | Detailed rice-paper Kongming lantern fades in, its flame ignites, warm light spreads, then it rises with gentle sway, wind drift, scaling and fading while three small lanterns cross the sky. Only after the flight ends does the personal note appear. | `newyear:lanterncomplete` (≈ 8.8 s; 0.7 s under reduced motion). |
| 2 | Fireworks | `#fireworks-screen` | **"A LITTLE MAGIC FOR YOU" / "Beautiful beginnings"** and a **"Light the rockets 🚀"** button sit over the rocket stage, which shows the three decorated rockets resting on the pad (static preview, nothing auto-starts). Pressing the button fades the heading and the button out and lights the show: three rockets fire **one at a time** — fuse → ignition → fast powered flight with flame, ember trail and smoke → a realistic shell burst at the rocket's exact final point → a glowing message in the **upper band** (where the heading was). Messages: *"Here's to all the beautiful days ahead ♡"*, *"May all your little dreams come true ✨"*, *"And may you always have a reason to smile ♡"*. | `newyear:fireworkscomplete` (8.16 s nominal after the click; measured 8.26–8.49 s; always ≤ 10 s) — only after the third message; *Continue our story ✨* then fades in. |
| 3 | Wishes & promises | `#promise-screen` | Sequential visual-novel lines, then the closing wish block. | Button **"One more surprise"** unlocks at 6.75 s, after the CSS timeline has finished; it leads to the champagne toast. |
| 4 | Champagne toast | `#toast-screen` | Glass 1 appears near the middle, glass 2 glides in from the right, both move together, rims clink at a measured contact point with golden sparkles + flash, both recoil and settle, bubbles keep rising and the toast message appears. | `newyear:champagnecomplete` (≈ 4.65 s) → button **"Something I saved for you"** leads to the pull-and-reveal. |
| 5 | Pull & reveal | `#reveal-screen` | **"I SAVED SOMETHING FOR YOU" / "A little piece of you"**. A card hangs from a heart and thread, gently swaying. Pull it down (mouse, touch or keyboard): the thread stretches, goes taut, vibrates; at the threshold it snaps, the card falls and flips to reveal `assets/images/reveal-photo.jpg`. | Continue **"More of these, in 2027"** enables 1 s after the snap (after the fall + flip); on short screens the scene auto-scrolls to bring the button into view. It leads to the memory gallery. |
| 6 | Memories | `#gallery-screen` | **"WHAT I'M MANIFESTING" / "More of these, in 2027"**. Six Polaroid memory cards + a hanging featured card, caption *"Here's to making a thousand more memories."*; clicking/tapping a card opens a lightbox. | Button **"Read my last message"** unlocks 3.3 s after entering (stagger + settle); it leads to the final message. |
| 7 | Final message | `#final-screen` | Layered cinematic reveal: *"You are my 2027."* → *"You are my love."* → *"Walking into 2027 by your side is the best thing on my list."* → *"— your person"* → glowing SVG heart → *"Happy New Year, cutiee."* | Plays automatically; re-entering replays it. |

Every scene is **restartable**: leaving a scene stops its loop, clears its timers and resets its visuals, and re-entering starts it cleanly from the beginning.

---

## 3. Project structure

```
C:\newyear
├── index.html              markup for all 8 scenes + the music element (the lightbox is built by gallery.js)
├── css/
│   ├── style.css           palette/root variables, layout, all static visuals + fallbacks + reduced-motion base rule
│   ├── animations.css      scene 0 welcome, scene 3 wishes timeline, scene 7 final timeline, lightbox & scene transitions
│   ├── lantern.css         rice-paper lantern model (gated by #lantern-stage.is-active)
│   ├── champagne.css       glasses, liquid, bubbles, sparkles, impact flash + reduced-motion block
│   └── responsive.css      breakpoints: large/small desktop, tablet, mobile, small phones, short screens, landscape, touch, high-DPI
├── js/
│   ├── particles.js        background stars / golden dust / lantern-night particles canvas (pauses when tab is hidden)
│   ├── lantern.js          LanternFX — scene 1 flight engine
│   ├── champagne.js        ChampagneFX — scene 4 toast engine
│   ├── fireworks.js        Fireworks3D — scene 2 all-in-one canvas engine (arm = preview, start = show)
│   ├── gallery.js          MemoryGallery — scene 6 cards, lightbox, focus handling, image fallbacks
│   ├── navigation.js       SceneNavigator — 8-scene transitions + `newyear:scenechange` event
│   └── main.js             orchestrator, music, button unlocking, promises/gallery/final timing, pull-and-reveal state machine
├── assets/
│   ├── images/             empty — add your photos here (see §5)
│   ├── audio/              empty — add background-music.mp3 here (see §5)
│   ├── fonts/              empty & unused (fonts come from Google Fonts)
│   └── icons/              empty & unused
└── README.md
```

Script load order in `index.html` matters and is kept: `particles → lantern → champagne → fireworks → gallery → navigation → main` (all `defer`).

---

## 4. How it works (animation architecture)

### 4.1 One orchestrator, one owner per animation

- **`navigation.js` (`SceneNavigator`)** owns *transitions* between the eight `.scene` sections. It fades the old scene out (`.scene-exit`, 0.9 s), moves the new scene in, locks navigation for 1.1 s, resets the new scene's `scrollTop` to 0 and dispatches **`newyear:scenechange`** with `{ from, to }` on `window`. It also exposes `goTo`, `next`, `previous`, `getCurrentScene`, `isTransitioning`.
- **`main.js` (`NewYearExperience`)** is the **only scene orchestrator**. It listens to `newyear:scenechange` and calls `leaveScene(from)` → `enterScene(to)`:
  - `leaveScene()` clears every timer created through `schedule()` and calls `stop()` on whichever module was running, then resets scene-specific classes (`note-visible`, `animate`, `.visible`, `.playing`).
  - `enterScene()` starts exactly one module / timeline for the new scene and disables its Continue button again.
- **Scene modules** never start themselves and never listen to `newyear:scenechange`. They expose a small frozen API on `window`:

  | Module | Global | API |
  |---|---|---|
  | `lantern.js` | `LanternFX` | `start()`, `stop()`, `getActive()`, `isCompleted()`, `getElapsed()` |
  | `fireworks.js` | `Fireworks3D` | `arm()`, `start()`, `stop()`, `getActive()`, `isArmed()`, `isCompleted()`, `getExplosionCount()`, `getPhase()` |
  | `champagne.js` | `ChampagneFX` | `start()`, `stop()`, `getActive()`, `isCompleted()` |
  | `gallery.js` | `MemoryGallery` | `initialize()`, `play()`, `stop()`, `open()`, `close()`, `isOpen()`, `getMemories()` |
  | `particles.js` | `Particles3D` | `start()`, `stop()`, `refresh()`, `getScene()` |
  | `navigation.js` | `SceneNavigator` | `goTo()`, `next()`, `previous()`, `getCurrentScene()`, `getTotalScenes()`, `isTransitioning()` |
  | `main.js` | `NewYearExperience` | `initialize()`, `navigateTo()`, `getCurrentScene()`, `getState()`, `cleanup()` |

- **Completion is event-driven.** Modules dispatch `newyear:lanterncomplete`, `newyear:fireworkscomplete`, `newyear:champagnecomplete`. `main.js` listens and unlocks the matching Continue button (the lantern handler also reveals the note). A button can therefore never unlock before its animation has actually finished.
- Only `particles.js` (to swap the ambient sky treatment for the lantern scene) and `main.js` (lifecycle) react to `newyear:scenechange`. `navigation.js` itself only dispatches it.
- Background music is an `<audio id="background-music" loop>` in `index.html`; `main.js` starts it once from the Start-button click, keeps it playing across scenes and catches `play()` rejection (e.g. missing file or blocked autoplay) with a console warning only. The music element is never removed.

### 4.2 Scene 2 — Fireworks (`fireworks.js` + `main.js`, canvas)

**What you see.** The scene opens on `#fireworks-top` holding **"A LITTLE MAGIC FOR YOU" / "Beautiful beginnings"** (`#fireworks-intro`) and, underneath it in the same grid cell, the message slot (`#fireworks-message`). `#rocket-stage` anchors the sky and the rocket pad at the bottom, and `#fireworks-actions` stacks two buttons in one cell: **"Light the rockets 🚀"** (`#fireworks-light-button`, visible on entry) and **"Continue our story ✨"** (`#fireworks-next-button`, disabled and hidden until the show completes). Nothing moves until the visitor presses **"Light the rockets"**.

**Flow (`main.js`):**
- `enterFireworksScene()` disables Continue, removes `.is-hidden` from `#fireworks-intro`, enables `#fireworks-light-button` and calls `Fireworks3D.arm()` — which draws the static preview of the three-rocket bundle on the pad (no timers, no loop). The intro stays in the layout when hidden, so nothing shifts when it fades.
- `lightFireworks()` (button click) adds `.is-hidden` to the intro (0.55 s fade, `visibility: hidden` via delayed transition), disables the light button (`.primary-button:disabled` fades it out over 0.7 s) and calls `Fireworks3D.start()`. If the engine is unavailable the fallback unlocks Continue after 1.2 s.
- `newyear:fireworkscomplete` → `setButtonEnabled(ELEMENTS.fireworksButton, true)`; Continue fades in at the same spot the light button occupied.

**Engine (`js/fireworks.js`, `Fireworks3D`):**
- **Two canvases, one visible.** `#fireworks-canvas` is DPR-aware (`width/height = CSS size × dpr`, re-measured every frame and on `resize`). A second off-screen "light layer" (`fxCanvas`) accumulates all luminous strokes with `globalCompositeOperation = "lighter"` and is faded a little each frame with `destination-out` (`1 − exp(−dt × 5.0)`); it is then composited additively over the main canvas. Old light lingers and decays, which produces the long, soft streak trails of a long-exposure firework photograph. The main canvas itself holds the smoke haze, the resting rockets and the flying rocket. Burst / ignition **flashes are drawn straight onto the main canvas** after the composite so they stay a clean bloom instead of saturating the light layer.
- **Rocket art** (`drawRocketShape`, sized by `ROCKET_LEN = 96`, `ROCKET_WIDTH = 15.5`, spacing 31): swept fins, a paper tube with horizontal cylinder shading + specular streak, three gold bands, a soft glowing emblem, a clay nozzle, a pointed nose cone with gold collar, and a curved fuse whose burnt part is consumed as an ember travels to the tip. A wooden **guide stick** is tied along the right side with twine, and a golden **binding cord** holds the bundle together (drawn across the rockets still on the pad, only while at least two remain). The same art is used for the preview, the flight and the launch, so the rocket never "changes costume". Each rocket has its own colours (ruby, royal, violet), fuse shape and tilt (−11.5° / 0° / +11.5°).
- **One at a time:** `idle → fuse → flight → burst → gap → … → finished`. Fuse sparks from the burning point + a thin wisp of smoke; ignition flash, spark shower and kicked-up smoke at the pad; fast powered flight (ease-out cubic, slight arc, rocket rotates to follow the tangent) with a 3-layer exhaust flame drawn on the light layer, trail embers, exhaust sparks and a drifting smoke column.
- **Single source of truth:** each rocket's position lives only in `rocket.x / rocket.y`. The flight path ends exactly on `flightPoint(rocket, 1)` (its target), the rocket is removed as the burst is created at `(rocket.x, rocket.y)`, and the burst reads that same position. Nothing else animates the rocket — no DOM rocket exists. `#rocket-stage` is just an invisible layout anchor measured into canvas CSS pixels every frame; `readGeometry()` puts the pad at 80 % of the stage height and sets `skyTop` just below the text band, so bursts always happen in the free sky between the message and the rockets.
- **Targets & sizes:** `{x, yFrac}` ruby 0.23 / 0.60, royal 0.50 / 0.48, violet 0.77 / 0.57; radius `clamp(min(W × 0.24, H × 0.225, skyHeight × 0.5), 52, 168) × radiusFactor` (1.0 / 1.08 / 0.98), with `x` clamped inside the viewport and `y` clamped between the top of the sky and the space above the rockets, so bursts never collide with the message text.
- **Shells** (`SHELLS`): stars are placed on a Fibonacci sphere, rotated randomly and projected to 2D with depth-dependent size and life (nearer stars bigger and longer-lived); exponential drag gives each star a gliding reach `v0 / drag` measured as a fraction of the burst radius `R`; gravity pulls the stars down as they fade.
  - **ruby → red peony:** dense crimson sphere + warm golden pistil + a short red/gold delayed crackle.
  - **royal → blue chrysanthemum:** low-drag blue stars with long glowing trails + gold pistil + crisp white/pale inner ring + cool electric crackle.
  - **violet → brocade with gold willow:** violet/rose stars + long golden willow streamers that droop under gravity + tilted teal ring + pink-gold crackle.
  - Every burst also gets two flashes (wide coloured bloom + small white-hot core) and a few very translucent, briefly lit smoke puffs.
- **Messages:** exact text (in `MESSAGES` here and mirrored in `main.js`): `"Here's to all the beautiful days ahead ♡"`, `"May all your little dreams come true ✨"`, `"And may you always have a reason to smile ♡"`. Each is written into `#fireworks-message-text` and shown in the **upper band** where the heading was: cream `#fff6dc` (`clamp(22px, 2.9vw, 36px)`), a 6-layer `text-shadow` (white core → gold halos → dark base for legibility) and the `fireworksTextGlow` animation (1.5 s alternate infinite) which only runs while the message has `.visible`. It enters from `translateY(-14px) scale(.96) blur(6px)` in 0.3 s and leaves in 0.5 s (with delayed `visibility`). `#fireworks-message` is `width: min(100%, 700px)` with `min-height: clamp(74px, 13vh, 118px)` so the line never shifts the rocket stage.
- **Pacing (`TIMING`):** `BURN_DELAY 0.08`, `FUSE 0.56`, `FLIGHT 0.76`, `MSG_DELAY 0.08`, `MSG_HOLD 1.02`, `GAP 0.10`, `END_HOLD 0.36`, `END_GRACE 2.2` seconds. Nominal timeline: bursts at **1.40 / 4.00 / 6.60 s**, messages visible **1.48–2.50 / 4.08–5.10 / 6.68–7.70 s**, `finished` at 7.80 s, `newyear:fireworkscomplete` at **8.16 s** (≈ 8.2 s; measured 8.36–8.48 s wall-clock at 1200 × 800 and 8.26–8.49 s across phone/tablet/landscape/laptop viewports in slow headless software rendering, across two full runs — always under the 10 s budget; a 60 fps browser should land closer to the nominal 8.2 s). The show clock follows wall time from the first animation frame; `dt` (only used for particle integration) is clamped to 0.2 s.
- **End of show:** after `finished`, `newyear:fireworkscomplete` fires once at `END_HOLD`. The rAF loop then keeps drawing until every particle has faded **and** the light layer has had at least 0.9 s to darken, so the final frame is a clean, empty night sky behind the unlocked Continue button; a hard cap (`END_GRACE = 2.2 s`) clears any stragglers and stops the loop regardless.
- **Reset / replay:** `stop()` cancels the animation frame and every reduced-motion timer, clears both canvases and message, and resets state to `idle`; `main.js` calls it on scene leave. `start()` calls `stop()` first, so re-entering and pressing *Light the rockets* again replays the whole show from zero. `arm()` also begins with `stop()` and only then paints the preview. A `resize` listener redraws the preview (or the finished frame) whenever the loop is not running.
- **Reduced motion:** `startReduced()` skips flight and particles — the static bundle stays in the preview pose, the three messages appear at 120 / 1120 / 2120 ms (each hidden 900 ms later), `explosionCount` steps 1 → 2 → 3, phase becomes `finished` and `newyear:fireworkscomplete` fires at **3.4 s**.
- If the canvas is missing, `arm()`/`start()` fall back to dispatching `newyear:fireworkscomplete` after 0.8 s so the story can still move on.

### 4.3 Scene 1 — Lantern (`lantern.js` + `lantern.css`)

- `lantern.css` paints the physical lantern: translucent rice-paper envelope with vertical seams and horizontal hoops, warm core light, heart, open mouth, bamboo frame, wires, fuel cell and flame, outer halo and three small distant lanterns. Nothing in CSS animates the lantern unless `#lantern-stage.is-active` — `lantern.js` adds/removes that class.
- `lantern.js` runs a single rAF loop driven by one clock: appear (0–1.15 s) → ignite (`--ignite` 0→1, 1.0–2.25 s, flame flicker + warm light spreading through the paper) → rise (2.3–8.8 s) using a buoyancy curve (slow acceleration, gentle terminal drift), layered sine sway, slow wind drift, restrained rotation, gradual scale-down and opacity fade. Small lanterns follow their own paths, speeds, delays and lateral drift, all on independent trajectories.
- At 8.8 s it dispatches `newyear:lanterncomplete`; `main.js` reveals the note (`.note-visible`) and enables **"Make a wish"**. `stop()` cancels rAF and resets every inline variable + class; re-entry starts from zero.
- **Reduced motion:** completes after 0.7 s; the lantern is shown in a static lit pose and the note appears.

### 4.4 Scene 5 — Pull & reveal (state machine inside `main.js`)

- **State:** `pull`, `target`, `velocity`, `keyboardTarget`, `manualHold`, `mode` (`idle | drag | spring | auto | snap | done`), snap/done timers.
- **Metrics are read from the live layout** (`readRevealMetrics`): `threshold = clamp(cardH × 0.62, 84, 118) px`, `maxPull = max(threshold + 26, clamp(cardH × 0.86, 120, 160))`.
- **Interaction:**
  - Mouse/touch/pen: `pointerdown` on the heart handle starts the drag — nothing moves until the pointer actually moves, so the card never snaps on press. `setPointerCapture` keeps the drag alive outside the element; CSS `touch-action: none` on the handle stops the browser from scrolling the page during the pull. Only downward movement counts (`pull = max(0, dragStartPull + (y − startY))`), clamped to `maxPull`.
  - Keyboard: focus the handle, hold **ArrowDown** to pull (+20 px steps that bleed off after ~1.15 s, so you can hold or tap repeatedly), **ArrowUp** to ease back, **Enter/Space** for a 0.6 s auto-pull (instant snap under reduced motion). `role="button"`, `tabindex="0"`, `aria-label` and `aria-describedby` describe the control; the instruction text updates when the photo is revealed.
  - Below the threshold, releasing lets the spring (`k = 190`, `c = 17`, sub-stepped) pull the card back up and the thread relaxes.
- **Feel:** while hanging, an rAF loop adds a gentle idle sway; while pulling, the card's `translate3d`/`rotate` and the thread's height + angle are derived every frame from `pull`, a pendulum tilt grows with tension, and the thread gains `.taut` past 62 % of the threshold. Above 55 % tension the loop adds a small high-frequency shimmer to the card/thread so the cord looks like it is straining and starting to vibrate. The stage height always equals `baseHeight + pull`, so the falling card never overlaps the instruction below.
- **Snap & flip:** once `pull ≥ threshold`, `triggerSnap()` sets `revealed`, releases pointer capture, marks the thread `.snapped` + stage `.thread-snapped`, and runs the fall (0.3 s downward release) + cinematic `rotateX` flip revealing `.reveal-card-back img` + rebound (0.55 s). The stage's height is driven per frame by JS (`baseHeight + max(0, pull | y)` after release) so the falling card is never clipped, and it is cleared on reset.
- **Continue button ("More of these, in 2027"):** enabled 1000 ms after the snap via `schedule()` (immediately in reduced motion) and navigates to the memory gallery (scene 6). On short viewports (landscape phones) the grown stage can push the button below the fold, so `scrollRevealButtonIntoView()` scrolls `#reveal-screen` just enough to bring it into view (smooth, or instant under reduced motion). Navigation resets the next scene's `scrollTop` to 0, so re-entry always starts at the top.
- `resetReveal()` restores the resting pose, empty inline styles, button disabled, initial instruction and `aria-label`; it runs on both leave and re-entry.
- **Image fallback:** `setupRevealImageFallback()` marks `.reveal-card-back` with `.image-unavailable` if `assets/images/reveal-photo.jpg` fails to load, showing the gradient + ♡ placeholder instead of a broken image.

### 4.5 Scene 3 — Wishes & promises, Scene 7 — Final message (CSS timelines + `main.js`)

- Both are pure CSS keyframe timelines in `css/animations.css`, restarted by `main.js` removing and re-adding a trigger class after a forced reflow (`.promise-content.animate`, `#final-content.playing`). Leaving removes the class, so the timeline resets.
- **Promises:** subtitle 0.15 s, title 0.35 s, the wish lines at 0.9 / 1.7 / 2.5 / 3.3 s, the ending at 4.4 s, the closing block at 5.15 s; the button **"One more surprise"** unlocks at 6.75 s (`CONFIG.timings.promisesButton`) and leads to the champagne toast.
- **Final:** golden decoration 0.2 s, subtitle 0.4 s, *"You are my 2027."* 1.0 s (Playfair Display), *"You are my love."* 3.0 s (Great Vibes), the *"Walking into 2027…"* paragraph 5.5 s, *"— your person"* 7.7 s, the glowing gradient SVG heart 9.1 s (then a slow pulse from 10.8 s), the watermark year 9.6 s and *"Happy New Year, cutiee."* 10.4 s. Fade + blur + subtle scale/translate on every layer; timing comes from the CSS keyframe delays.
- **Reduced motion:** global rule in `css/style.css` collapses all animation/transition durations to 0.01 ms and delays to 0 ms with a single iteration; because the keyframes use `both`/`forwards` fill, every layer ends in its final visible state immediately.

### 4.6 Scene 6 — Memory gallery (`gallery.js` + `style.css` + `responsive.css`)

- `CONFIG.memories` in `gallery.js` defines the six Polaroid cards (`assets/images/memory-1.jpg` … `memory-6.jpg`, caption, date). The featured hanging card uses `assets/images/memory-1.jpg`.
- The grid is CSS (single row of 6 on desktop/laptop, 6 on tablet widths, 3 columns × 2 rows on phones, 6 on landscape phones; the featured tag hides on very short landscape screens). `play()` staggers cards in and starts the featured card's sway; `stop()` clears stagger timers and stops the sway.
- **Lightbox:** click/tap or Enter/Space on a card opens a modal built by `gallery.js` (`.lightbox-photo img` + `.lightbox-fallback`), traps Tab inside, closes on Escape or backdrop click, and returns focus to the card that opened it. Leaving the scene while the lightbox is open closes it and stops the sway.
- **Fallbacks:** cards, featured card and lightbox show a gradient + ♡ panel when an image fails to load (`error` listener adds `.image-unavailable`; the `img` is hidden by CSS).
- The scene sits after the pull-and-reveal. Its Continue button **"Read my last message"** unlocks 3.3 s after entering (`CONFIG.timings.galleryButton`) and leads to the final message (scene 7).

### 4.7 Scene 4 — Champagne toast (`champagne.js` + `champagne.css`)

- CSS paints the glass shell, bowl, golden liquid, rising bubbles, highlights, reflections and stem; `champagne.js` creates 18 `.glass-bubble` elements (9 per glass) inside `.glass-bubbles` and 22 `.toast-sparkle` elements (8 are stars) inside `#toast-sparkles`, plus one `.champagne-impact` flash element.
- One rAF loop interpolates every pose from a single clock:
  - glass 1 fades/slides in near the middle (0.15–1.0 s),
  - glass 2 glides in from the right (0.7–1.6 s),
  - both ease back slightly (anticipation, to 1.95 s) then move toward each other (1.95–2.85 s),
  - **clink** at 2.85 s: the contact point is computed from the two rims' geometry, the impact flash and sparkles fire there, and `#toast-message` gets `.visible` at that same moment,
  - recoil (2.85–3.3 s), settle (to 3.95 s), sparkles clear by ~4.25 s, bubbles stay active,
  - `newyear:champagnecomplete` at 4.65 s → **"Something I saved for you"** button unlocks and leads to the pull-and-reveal (scene 5).
- Exact text in `index.html`: *"My first toast of 2027 is to you, cutiee."* / *"And to every dream I have for us in 2027."*
- `stop()` cancels rAF and removes `.visible`, clears sparkles/impact, bubbles and all inline styles; re-entry recreates everything from scratch.
- **Reduced motion:** glasses rest in the final clinked pose, message visible immediately, complete event at 0.55 s.

### 4.8 Background & performance (`particles.js`)

- `particles.js` renders three decorative layers on DPR-aware canvases: twinkling stars (100), floating golden dust (42) and extra lantern-night particles (35) while scene 1 is active. It re-measures on `resize`, pauses on `visibilitychange` when the tab is hidden and resumes when visible; under reduced motion the particles are drawn without twinkle or drift.
- Every continuous animation is a single `requestAnimationFrame` loop that is cancelled in `stop()`; every one-shot timeout goes through `schedule()` in `main.js` and is cleared in `clearTimers()` on scene leave. No module starts another module's animation.
- **`prefers-reduced-motion: reduce`** is respected globally (CSS rule) and per module (lantern 0.7 s, fireworks static preview + timer sequence at 120 / 1120 / 2120 ms completing at 3.4 s, champagne rest pose, reveal instant snap, gallery/promises/final static end states, no parallax/sway).

### 4.9 Responsive layout & accessibility notes

- `responsive.css` covers: default desktop (> 1200 px), `≤ 1200` laptop, `≤ 1024` tablet / landscape iPad, `≤ 768` and `≤ 480` phones (gallery switches to 3 columns), `≤ 360` small phones, `≤ 380 × 700` short phones (e.g. 360 × 640 — compact gallery so everything fits without scrolling), `≤ 720` px height desktop/tablet (compact layout), `≤ 520` px height landscape (6-column gallery, compact lantern/note/fireworks/reveal, featured card hidden, auto-scroll on reveal), `(hover: none) and (pointer: coarse)` (hover-only transforms neutralised) and `min-resolution: 2dppx` (high-DPI tweaks).
- `#app` is sized to the viewport (`100vh`, upgraded to `100svh` where supported) and each scene fills it, with overflow managed so there is **no horizontal overflow** at the tested sizes; interactive buttons stay inside the viewport and hit-testable.
- Native `<button>` elements for navigation, `aria-live` on the fireworks message, labelled `role="button"` on the reveal handle, focus-visible outlines, `aria-hidden` on decorative layers.

---

## 5. Assets you still need to provide

The four folders under `assets/` exist but are **empty**. The site runs without them and degrades gracefully, but for the finished experience add:

| File | Used by | If missing |
|---|---|---|
| `assets/images/memory-1.jpg` … `memory-6.jpg` | Scene 4 gallery cards; `memory-1.jpg` is also the featured hanging card | Card / featured shows a violet-gold gradient + ♡ placeholder; lightbox shows the same fallback panel |
| `assets/images/reveal-photo.jpg` | Scene 6 card back | Card flips to a gradient + ♡ placeholder (`.image-unavailable`) |
| `assets/audio/background-music.mp3` | Background music (loops; starts on "Start your year with me") | Starts silently; a console warning is logged, everything else works |
| `assets/fonts/`, `assets/icons/` | — | Unused (fonts come from Google Fonts) |

Keep the exact file paths/names above (or edit the paths in `index.html` for the featured/reveal images and in `CONFIG.memories` inside `js/gallery.js` for the gallery cards). No other asset is required.

---

## 6. Dependencies

**None added.** The project uses only:

- the browser's HTML, CSS and vanilla JavaScript (ES2017+; no modules, no transpiler, no polyfills),
- Google Fonts via `<link>` in `index.html`: **Playfair Display**, **Great Vibes**, **Poppins** (the only network request).

---

## 7. Testing

### 7.1 Manual test checklist

Serve the folder (§1), open the page in a desktop browser at a comfortable size (e.g. 1200 × 800) and walk through:

1. **Welcome** — content fades in; click *Start your year with me* → music (if file present) starts, scene 2 appears after the transition.
2. **Lantern** — lantern appears, flame ignites, warm glow spreads, it rises/sways/drifts/shrinks/fades while small lanterns cross; the note is hidden and *Make a wish* disabled until the flight ends; then the note appears verbatim and the button enables. Go back (via the console `NewYearExperience.navigateTo(0)` or by reloading and re-entering) and confirm a clean replay; leave mid-flight and confirm nothing keeps animating.
3. **Fireworks** — the scene opens on **"A LITTLE MAGIC FOR YOU" / "Beautiful beginnings"**, the **"Light the rockets 🚀"** button and three detailed rockets (gold bands, nose cones, guide sticks, fuses and a twine binding cord) resting quietly on the pad — wait a few seconds and confirm nothing fires by itself. Press **Light the rockets**: the heading and the button fade out, the first fuse burns down with sparks, rocket 1 lifts off with a flame, ember trail and smoke, and the burst starts **exactly where the rocket disappears** (not before, not at a fixed corner). A glowing message appears in the **upper band** where the heading was; then rocket 2 (long-trailing blue chrysanthemum) → message 2; then rocket 3 (violet/gold willow with a teal ring) → message 3 (*"Here's to all the beautiful days ahead ♡"*, *"May all your little dreams come true ✨"*, *"And may you always have a reason to smile ♡"*). *Continue our story ✨* stays hidden until the third message has been shown and hidden, then fades in where the light button was — the whole show takes about 8–9 seconds. Leave mid-show and confirm nothing fires afterwards; re-enter → the preview and heading are back, and pressing *Light the rockets* replays everything from zero.
4. **Wishes & promises** — lines appear one by one, closing block last, then *One more surprise* enables (~6.75 s); clicking it opens the champagne toast.
5. **Champagne** — glass 1 appears near the middle, glass 2 from the right, they move together, rims clink with a golden sparkle + flash, both recoil, the message appears at that moment with the exact text, bubbles keep rising; *Something I saved for you* enables only after the sequence; clicking it opens the pull-and-reveal.
6. **Pull & reveal** — the screen reads *"I SAVED SOMETHING FOR YOU"* / *"A little piece of you"*. The card hangs and sways. Drag the heart down slowly: card follows, thread stretches and goes taut with a little vibration, nothing snaps early; release before the threshold → springs back. Pull past the threshold → thread snaps, card drops and flips to the photo, instruction changes, *More of these, in 2027* enables about a second later and opens the memory gallery. Also test the keyboard: focus the heart, hold ArrowDown (5 steps do not snap, a 6th does), release → springs back; Enter/Space auto-pulls. On a phone in landscape, after the flip the page should glide so the button is visible.
7. **Memories** — *"WHAT I'M MANIFESTING"* / *"More of these, in 2027"*: six cards + hanging featured card, caption *"Here's to making a thousand more memories."*; click one (or Tab + Enter) → lightbox opens, Tab stays inside, Escape/backdrop closes and returns focus; no layout overflow. Once the cards have settled (~3.3 s) *Read my last message* enables and opens the final scene.
8. **Final message** — layers arrive one at a time with generous spacing (heading → love → paragraph → signature → glowing heart → year → *Happy New Year, cutiee.*); re-entering replays.
9. **Reduced motion** — enable the OS "reduce motion" setting (or DevTools → Rendering → Emulate CSS media feature `prefers-reduced-motion: reduce`) and reload: every scene reaches its final state quickly with static/animated-off visuals and buttons still unlock.
10. **Devices** — use DevTools device mode at 390 × 844, 360 × 640 and 844 × 390 (and a real phone if available): no horizontal scroll, no clipped text, touch pull works and does not scroll the page while dragging, all buttons are tappable.

Useful debug handles in the console: `NewYearExperience.getState()`, `NewYearExperience.navigateTo(n)`, `Fireworks3D.getPhase()`, `Fireworks3D.isArmed()`, `Fireworks3D.isCompleted()`, `LanternFX.getElapsed()`, `SceneNavigator.isTransitioning()`.

### 7.2 Automated verification actually performed

During the fix, the site was exercised in **headless Chrome 159 via the Chrome DevTools Protocol** against `http://127.0.0.1:8765`, with fresh pages loaded from the real files in this folder. The temporary scripts live outside the project (in `…\Temp\opencode\newyear-tests\`) and are not needed to run the site. The first group of runs below was made before the memory gallery was moved behind the reveal scene; the **Reordered flow** bullet records the fresh end-to-end re-verification after that change. The fireworks details in those two bullets describe the earlier auto-start fireworks scene; the **Fireworks rework** bullet records the newer click-to-light show and is the current reference for scene 2. What was run and observed:

- **Desktop, 1200 × 800, DPR 1** — lantern flight and note reveal (~5.7–6 s wall in software rendering; note text/signature/PS verbatim; button disabled before, enabled after; leave resets, re-entry replays, mid-flight leave stops the loop), fireworks (three phases with exact messages in order, button disabled until the third, loop stops on leave, re-entry replays, burst count 3), champagne (glass positions, rim contact point from geometry at ~2.85 s, 22 sparkles active, 18 bubbles, message visible at contact, button enabled at ~5.0 s, leave resets, re-entry replays, mid-flight leave stops), promises/gallery (6/6 cards, featured card, lightbox open/close/Escape/Tab trap/focus restore, leave-with-lightbox-open closes and stops sway), reveal (rest sway, pointer capture, sub-threshold pull follows with taut thread and no early snap, spring back, snap at threshold, flip matrix, enable delay ≈ 1.0 s, keyboard ArrowDown/Enter, mid-pull leave resets, re-entry resets), final (the 9 layers first appear in order at ≈ 0.30 / 0.52 / 1.10 / 3.10 / 5.60 / 7.80 / 9.20 / 9.70 / 10.51 s, ending at full opacity; Playfair Display + Great Vibes + Poppins loaded; SVG gradient heart; content fits 800 px; replay works). Zero uncaught exceptions; the only console errors were the expected 404s for the missing photos, music and `favicon.ico`.
- **Reordered flow** (after moving the memory gallery behind the reveal scene and renaming its heading) — the full story was walked end-to-end at 1200 × 800 in headless Chrome with trusted mouse clicks / keyboard input, in both normal motion and emulated reduced motion: DOM and `data-scene` order `welcome 0 → lantern 1 → fireworks 2 → promises 3 → champagne 4 → reveal 5 → gallery 6 → final 7`; reveal heading *"A little piece of you"* (old *"…of us"* gone); button chain *One more surprise* → champagne, *Something I saved for you* → reveal, *More of these, in 2027* → gallery, *Read my last message* → final; every Continue button stayed disabled until its own scene completed; reveal via Enter auto-pull/snap; gallery settle + lightbox open/Escape in its new position; final layers complete; re-entering the gallery and the reveal from the final scene resets and replays correctly. All checks passed, zero exceptions, only the expected asset 404s.
- **Layout sweep** at 1920 × 1080, 1024 × 768, 768 × 1024, 390 × 844, 360 × 640 and 844 × 390 (no horizontal overflow, scene heights equal viewport where expected, buttons reachable).
- **Mobile end-to-end runs** at **390 × 844 (DPR 3)**, **360 × 640 (DPR 2)** and **844 × 390 landscape (DPR 2)** with touch emulation: the whole story was driven with real touch taps (`Input.dispatchTouchEvent`) and a real touch drag on the reveal heart, with screenshots reviewed at each scene. All three viewports passed: every scene fits without horizontal overflow (`sh === ch`), buttons are inside the viewport and hit-testable, the reveal drag holds below threshold / springs back / snaps at the viewport-specific threshold (115 px / 104 px / 84 px on the 844 × 390 card), and in landscape the scene auto-scrolls ~95 px after the snap so *Read my last message* is fully visible and tappable.
- **Reduced motion** (emulated `prefers-reduced-motion: reduce`, 1200 × 800): welcome visible immediately; lantern note shown by ~0.7 s; fireworks static preview with the same three messages and button at ~3.4 s after pressing *Light the rockets* (zero explosions — see the Fireworks rework bullet for the new timings); promises/gallery static; champagne message visible immediately, complete by ~0.6 s; reveal Enter triggers an instant reveal and enabled button; final layers all visible at full opacity; no errors.
- **Tab visibility**: with `document.hidden` the particle canvas paused (identical frames over 600 ms) and resumed on visible; `Particles3D.getScene()` follows `newyear:scenechange`.
- **Fireworks rework (current engine, supersedes the fireworks checks listed above)** — the scene was rebuilt and re-verified from scratch in headless Chrome 159 (real files served from `http://127.0.0.1:8765`, cache disabled, fresh page load per run) with two new temporary scripts:
  - `test-fw-v2.mjs` — **67/67 checks pass** at 1200 × 800: entry is armed with the heading, *Light the rockets 🚀* enabled, Continue hidden, preview drawn on the canvas and nothing auto-starts over 2.6 s; a trusted click fades the heading (class set in ≈ 2 ms, opacity < 0.02 by ≈ 0.6 s) and the light button (hidden by ≈ 0.1 s), the engine becomes active; message 1 matches exactly, sits in the upper band (rect 36–140 px of 800), is cream at 34.8 px with a 6-layer text-shadow and `fireworksTextGlow` running infinite; bursts detected at **1.461 / 4.136 / 6.837 s**, messages shown at 1.56 / 4.235 / 6.942 s and held 1.03–1.05 s each; Continue stays disabled and hidden after burst 2 and burst 3 until the third message has gone; `newyear:fireworkscomplete` fires once at **8.42 s** (button enabled at 8425 ms, under 10 s); final state `count 3, completed, phase finished`, next button visible, message/intro/light hidden, glow animation `none`, canvas self-clears to an empty sky; Continue leads to scene 3; leaving resets the engine to `idle` with a blank canvas and no extra complete events; re-entering restores the preview, heading and light button; leaving mid-show (after burst 1) produces no further bursts or clicks; a full replay completes in **8.47 s** with the same 3 bursts and 3 messages in order (total complete events 2) and the canvas clears itself. Zero exceptions, zero console errors/warnings, only the expected log line.
  - `test-fw-v2-layout.mjs` — **155/155 checks pass** across `phone-390x844` (DPR 2, mobile), `phone-360x640`, `landscape-844x390`, `tablet-768x1024` and `laptop-1366x768`: at every size the preview is drawn, the canvas backing store equals CSS size × DPR (e.g. 780 × 1688 at 390 × 844 @2), the heading and *Light the rockets* button are visible/hittable inside the viewport, Continue is hidden, there is no horizontal overflow, the order top → stage → actions holds, message 1 is verbatim in the upper band (≤ 35 % of viewport height), unclipped and glowing, the heading/light button are gone and the message sits above the rockets; burst 2 is inside the sky window with **0 bright pixels in the text band** and its centroid centred on the middle of the screen; Continue never unlocks early; completion measured at **8434.5 / 8274.4 / 8257.8 / 8387.8 / 8429.4 ms** respectively with 3 bursts and 3 messages in order. Resizing while armed (1200 × 800 → 900 × 700 @2) resizes the canvas to 1800 × 1400 and redraws the preview. Under emulated reduced motion the preview is static, a click hides the heading and light button immediately, the messages appear at 0.135 / 1.155 / 2.134 s in order with the glow, and completion arrives at **3406.5 ms**. Zero exceptions.
  - Both scripts were then re-run once more on the final files and passed again (67/67 and 155/155): desktop complete 8.40 s and replay 8.36 s; viewports 8457.6 / 8321.0 / 8331.9 / 8386.0 / 8490.1 ms; reduced motion 3404.5 ms.
  - Visual review of screenshots at each moment (preview bundle, burning fuse, liftoff with flame/embers/smoke, each burst, message frames, final frame, portrait phone preview and burst) confirmed the rocket art, the three shell types, the upper glowing message and the clean final sky. `node --check` passes on all seven JS files.
  - The older temporary scripts `test-fireworks.mjs`, `test-reduced-motion.mjs` and `test-reorder.mjs` were written for the previous auto-start fireworks engine; they are superseded by the two scripts above for the fireworks scene and would need to click `#fireworks-light-button` before the show to pass again. Web search was unavailable during this work (requests failed), so the pyrotechnic look was tuned by hand from firework references and checked visually frame by frame rather than cited.
- **Not performed:** no real-device (physical phone/tablet) testing, no Safari/Firefox automation, no audio playback test (the mp3 is missing, so only the rejection path was exercised), and no automated screen-reader audit. Those remain for manual verification once assets are added.

---

## 8. Customising

- **Messages / note / final lines**: edit the text in `index.html` (all personal wording lives there verbatim, and the fireworks messages also in `MESSAGES` in `js/fireworks.js` / `main.js` if you change them).
- **Photos / music**: drop the files listed in §5 into place with the same names.
- **Gallery captions**: `CONFIG.memories` in `js/gallery.js`.
- **Timings**: `CONFIG.timings` in `js/main.js` (promises button 6750 ms, gallery button 3300 ms, reveal button delay 1000 ms), `TIMING` in `js/fireworks.js`, `T` in `js/champagne.js`, `CONFIG` in `js/lantern.js`, and the keyframe delays in `css/animations.css`.
- **Palette / typography**: `:root` variables at the top of `css/style.css`.

Made with love, for cutiee. Happy New Year 2027. 💙✨
