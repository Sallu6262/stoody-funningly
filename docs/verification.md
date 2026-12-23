# Verification record

The release branch uses synthetic data. All links below refer to the pull request, GitHub Actions or public game assets. Original reference photos, private papers and real responses are excluded.

[Phone title](screens/portrait.jpg) · [Victory on mobile](screens/won.jpg) · [Character illustration](../art/salman.png)

## Browser evidence

| Desktop | Touch |
|---|---|
| ![Title screen](screens/start.jpg) | ![Touch HUD](screens/mobile.jpg) |
| ![Rescue close-up](screens/rescue.jpg) | ![Practice question](screens/quest.jpg) |

- [Baseline](https://github.com/Sallu6262/stoody-funningly/actions/runs/51337516729) checked the earlier game on loopback with outbound access blocked. Chromium and Firefox lost the retry action on refresh. WebKit timed out reloading. This was a targeted baseline. It did not cover every branch of the old workflow.
- [Browser matrix](https://github.com/Sallu6262/stoody-funningly/actions/runs/51342451408) checked the updated build in Chromium, Firefox and WebKit at 1280 × 720, 390 × 844, 844 × 390 and 320 × 640. Full game journeys use 1280 and 390 widths. The other sizes cover the start, brief and driving controls. Keyboard drive to Signal Point uses normal input. The longer journeys place the vehicle near destinations, then go through normal game events, forms, clocks, retry and recovery. These tests do not prove a complete unaided human playthrough. The deployed practice check exercises real keyboard movement and blocks non-game requests.
- [Content and physics](https://github.com/Sallu6262/stoody-funningly/actions/runs/51342451504) includes grading, 30 independent simulated clients, an Apps Script workbook double, activation, rollback, retained versions, examiner decisions, session isolation and three refresh rates. The simulation exercises the gateway with in-process service calls and does not measure Google concurrency limits.
- [Release checks](../RELEASE.md) remain mandatory. Real reference devices, physical touch behavior and isolated hosted workbook certification remain outstanding.

- [Additional coverage](https://github.com/Sallu6262/stoody-funningly/actions/runs/51343020006) verified touch travel to the first site, pointer cancellation and the assessed interface in Chromium. The test intercepts all gateway calls, disables storage, blocks optional media and drops a submission response. Recovery finds the pending submission, a rejection resumes the timer and a later approval earns one key. [13 tests and build](https://github.com/Sallu6262/stoody-funningly/actions/runs/51343019979) also checked Cannon approaches to all stops and both crossings.

## Performance

[Five-minute profiles](https://github.com/Sallu6262/stoody-funningly/actions/runs/51342451353) on d6d8574. Ubuntu GitHub Actions, headless Chromium with SwiftShader software WebGL, DPR 1. Five fresh contexts with immediate warm reloads over a gzip loopback server throttled to 10 Mbps and 100 ms using DevTools. Readiness waits for a game frame and one further animation callback. Warm reloads include the cost of disposing the old WebGL page. After loading, a repeatable steering and acceleration loop resets the vehicle every 4.5 seconds. This measures sustained rendering, not route completion.

| Viewport | Initial bytes | Median cold | Median warm | FPS | p95 frame |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1280 × 720 | 215,632 | 706 ms | 2,087 ms | 31.8 | 66.7 ms |
| 390 × 844 | 215,632 | 588 ms | 587 ms | 58.9 | 16.8 ms |

Initial transfer and cold readiness met the 750 KB and 3 s budgets. Mobile viewport met 30 FPS and 35 ms p95. Desktop missed 60 FPS and 20 ms p95. [Before batching](https://github.com/Sallu6262/stoody-funningly/actions/runs/51340871537) the desktop and mobile runs averaged 18.7 and 26.9 FPS. Hosted CPU performance varies, and the earlier readiness probe sampled one callback sooner. No results here establish physical device performance. Repeat on agreed desktop, iPhone and Android hardware before sign-off. The reported revision precedes final presentation, crossing and retry adjustments.

## Review disposition

The PR's automatic reviewer identified Netlify preview scope, the old retry assertion, active session recovery, stale victory callbacks, missing audio permissions in the smoke check and a failed retry after a network interruption. The branch addresses each. Verify the current jobs on the PR before release. See [progress](../PROGRESS.md).

## Software renderer follow-up

[Five-minute profiles at fa9c720](https://github.com/Sallu6262/stoody-funningly/actions/runs/51410198539) used the same driving pattern and network settings on GitHub-hosted Linux runners. With SwiftShader available the game selected the CPU renderer. The HUD stays at display resolution. The 3D scene uses flat lighting and a capped drawing buffer. FPS counts drawn frames. The p95 column measures the 95th percentile of animation callback intervals.

| Viewport | Scene buffer | Initial bytes | Median cold | Median warm | FPS | p95 interval |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1280 × 720 | 742 × 418 | 218,691 | 498 ms | 248 ms | 60.0 | 16.7 ms |
| 390 × 844 | 378 × 819 | 218,691 | 562 ms | 280 ms | 60.0 | 16.7 ms |

Both viewport runs met the frame, transfer and loading budgets on those runners. A separate 1920 × 1080 local Chromium route used the practice build without test globals. A controller followed the minimap and speedometer using keyboard events. It reached victory. Direct canvas writes sampled with the dialog closed had a 16.7 ms median and 24 ms p95, including transitions. This shorter test exceeded 20 ms p95 and used a different measurement method. Physical hardware and hosted workbook checks are still open.

[Browser jobs](https://github.com/Sallu6262/stoody-funningly/actions/runs/51410198361) passed on Chromium, Firefox and WebKit. [CI](https://github.com/Sallu6262/stoody-funningly/actions/runs/51410198631) passed 16 tests and the assessed build. Additional local Chromium runs with WebGL disabled successfully drove the route using keyboard events and emulated touch. A separate WebGL run connected the assessed build to a loopback gateway and the Apps Script code using an in-memory workbook. It verified the secure HttpOnly cookie, progress through reload and a three-key win using position fixtures.
