# Save Salman

Drive through Valley Railway, collect three exam keys and free Salman before Rayyan and Umair’s train arrives. Built with Three.js and Cannon.

[Screenshots and verification](docs/verification.md) · [Illustrated character](art/salman.png)

## Play locally

Use Node 22 and run `npm ci`, then `npm run dev`. Open http://127.0.0.1:5173. Local, branch and PR builds use public synthetic practice content. No credentials required.

- Start the clock, follow the yellow beacon to Signal Point, then return to the Answer Station in the south. Repeat for Water Tower and Depot Yard. Stop at Rescue Siding to free Salman.
- WASD or arrows drive, Space brakes, Shift boosts, R resets, H honks, L toggles sound and E interacts. The first visit opens a quest automatically.
- On touch, drag in the direction of travel. Drag behind the car to reverse. Pinch and rotate with two fingers. Tap the car to hop. Use the brake, boost and reset buttons.
- Six minutes cover the entire practice run, including the film and reading time. A confirmed examiner review freezes an assessed run. Retry keeps earned keys and gives a fresh time budget. A new run clears progress.
- Practice progress stays in this browser. Practice is designed for self-study and does not provide assessment security. Clear site data on a shared device.

## Development

Run `npm test`, `npm run build`, then `npm run preview`. The GitHub browser workflow runs synthetic journeys in Chromium, Firefox and WebKit. Use its pinned Playwright version and test flags locally for qa/browser.mjs. The test fixture is available only in explicit test builds on loopback. Never use those flags in deployment.

Question changes use [the private import workflow](GOOGLE_SHEETS_SETUP.md). Read [release checks](RELEASE.md), [progress](PROGRESS.md), [agent instructions](AGENTS.md) and [attribution](THIRD_PARTY_NOTICES.md). No production transition is authorized.

## Rendering and profiling

Hardware-accelerated browsers use WebGL 2. Without acceleration, the game can draw the same 3D scene into a 2D canvas using a CPU depth buffer. This mode uses flat lighting, simpler contact shadows and a lightweight locomotive. It keeps the driving controls, physics, questions and clock unchanged. Use `?renderer=cpu` to test software drawing, or `?renderer=webgl` to request WebGL for comparison. If WebGL is unavailable the software path remains active. The canvas has a data-renderer attribute for checking which mode started.

The performance workflow runs separate 1280 × 720 and 390 × 844 profiles and records the renderer, backing resolution, actual rendered frame count, frame intervals, and five cold and warm load trials. Browser viewport tests are separate from physical-device sign-off.
