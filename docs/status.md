# squeeze — delivery status

- **Phase:** `BUILDING`. **S0**, **S1** and **S2** are built. The game moved here from the owner's `smll` repository.
- **Next:** owner plays it (O01, O02, O04, O05), then S3.

| Slice | Status | Evidence |
|---|---|---|
| S0 Playable first pack | BUILT | [evidence/S0](evidence/S0): `red.log`, `green.log`, `verify.log`, `demo.log`, screenshots |
| S1 Spectacle and Night shift | BUILT | [evidence/S1](evidence/S1): `red.log`, `green.log`, `verify.log`, `demo.log`, `layout-red.log`, screenshots |
| S2 A different driver every day | BUILT | [evidence/S2](evidence/S2): `red.log` (6 of 7 shift tests failing on stubs), `red-licence.log`, `red-licence-ui.log`, `red-satnav.log`, `red-phone.log`, `red-phone-view.log`, `red-sound.log`, `red-lessons.log`, `red-stations.log`, `red-weather.log`, `red-layout-wet.log`, `red-intro.log`, `red-stories.log`, `red-phone.log`, `red-window.log`, `red-sight.log`, `red-gauge.log`, `red-app.log`, `red-feel.log`, `red-school.log`, `red-title.log`, `green.log`, `verify.log`, `demo.log`, `summary.json`, screenshots |
| S3–S5 | NOT_STARTED | - |

A01–A10 and A14–A65 `PASS`; A11–A13 `NOT_RUN`.

## Known limits
- RED evidence for S2 covers jobs, shifts and hills. The licence was tested first; the new hands and drawing tests were written with the code, not before it. `red-lessons.log` fails because the lesson and long-haul code did not exist yet, not on an assertion; `red-sound.log` shows real failed assertions, some for sounds that already existed in the new engine.
- **Frame rate was not measured on real hardware.** Tests used software rendering, where a town frame takes about half a second. A town frame is roughly 0.5 to 1 million triangles at the lower settings. Phones start on the second-lowest setting, and the game steps down by itself when frames are slow. Firefox and Safari are untested.
- The first shift downloads several megabytes of models; `web/` is about 19 MB in all, and each job fetches only what it needs.
- Phone and tablet layouts were checked at emulated sizes, not on devices. Sound was measured from recordings of the game's own output, not listened to. Spoken directions use a voice already on the device and stay silent where there is none; they were tested with a stand-in voice.
- Lorry, bus, ambulance and mini truck borrow the taxi's dashboard; their own models have no inside.
- Beatability is shown for 24 sample shifts, eight hard-weather shifts and the nine streets, not for every possible day.
- Shifts keep right, the nine tight streets keep left.
- S1's hand-made cars and generated buildings are replaced by real models; the S1 screenshots show the old look.
- Traffic gives way and makes room but does not overtake, and there are no traffic lights or people on foot.
- Points are taken for what the car does, not for ignoring right of way: there is no red light or give-way offence. Driving manners do not count in the nine tight spots.
- The phone's map shows the game's own streets; it is not connected to any real map service. On the mountain pass you can only choose places between you and the next stop, because the road goes one way.
- Breakage and fire are for show: rubble does not stop the car.
- Live at <https://gokuljeyapaul.github.io/squeeze/>.
- The long-haul jobs only run on the mountain road; the town's corners are too tight for them. The load is not simulated: it does not shift or fall off.
- Stations are procedural shapes with invented signs. Filling up takes a few seconds and there is no fuel gauge: you cannot run dry. Rain still falls under the canopy.
- Weather stays the same for a whole shift. Grip and wind change your vehicle only; other traffic drives as it does in the dry. Snow does not settle on vehicles and there are no snow chains or ploughs.
- `red-stations.log` and `red-weather.log` were run before the code. The browser tests for snow, glass and wipers (`sky.test`) were written with it.
- The title page waits for "Get in". Its pictures are stills taken from the game and do not change by themselves when the game does. Tests skip it unless they ask for `?title`.
- **Driving school:** four courses of three days (36 drives). The tests are inspired by real ones, not copied from any country's rules, and do not teach you to drive. There is no theory test, no reversing exercise and no signalling to judge. The instructor and examiner are heard and read, not seen.
- The instructor looks ahead with the game's own physics and brakes for what is in front; they do not steer, and do not brake for something coming from the side. On the mountain they brake only for other vehicles, not for walls.
- `red-school.log` and `red-title.log` were run before the code; the second was stopped after 60 s. `learner.test` was written with the code.
- There are five working days per job, in two story packs: 40 days, 120 drives, and the driving school on top. After them the job offers quick drives, or the same day again.
- The garage has five things to buy. Once they are all bought, savings only add up. Fuel is a stop in the story, not a gauge.
- A drive never starts with fewer than 4 licence points, and lateness takes at most 15% (30 s) off the next clock, so a bad morning does not make the evening impossible.
- `red-stories.log` was run before the code. The browser tests (`days.test`) were written with it, and `garage.test` with the garage.
- The outdoor recordings were chosen by label, level and spectrum, and measured in the mix. Nobody has listened to the result yet.
- Wipers, indicators, parking sensors and your own horn belong to the cab, so they are heard with the window shut.
- Lessons are judged by simple rules (a speed, a distance, a look to the left). They are a game's version of good habits, not driving tuition.
- **How it drives was tuned against figures and a simulated keyboard driver, not by a person.** Turning circles sit inside ranges typical of each class of vehicle; they are not measurements of a particular model. Steering force, suspension and tyres are simplified: there is no force feedback, tyre load or roll-over.
- "Steady hands" (on unless you choose otherwise on the menu) lines the car up with the road when no steering key is held, with at most 0.12 g, and never at junctions. The nine tight spots do not have it.
- **As an app:** it is a website you can install, not in any store. It was tested in desktop Chromium with phone-sized screens; the iPhone instructions were tested by pretending to be one. Installing, offline play and storage on a real phone are untested. A browser can clear saved files when space is short, and iPhones may after weeks without use; progress kept in the browser goes with them.
- Players who come back get a new version at the opening after it was downloaded. Lettering now comes with the game, in the characters the game uses.
- After any change under `web/`, run `node scripts/build_offline.mjs`. `verify.sh` and the Pages deploy refuse a stale list.
- **Judging the gaps by eye:** the yellow tabs are exact on a flat road, driving straight on. In a bend the back wheels cut inside them, and an articulated trailer more so. On an upright phone the far ends of the windscreen are off the screen. The seat view is as wide as the windscreen on a flat monitor, so things in the middle look smaller than through a real windscreen. The cab's dashboard hides the vehicle's own front corners, as it does in many real cars.
- `red-gauge.log` is the first version of the test, run before the code. The checks that nothing covers the tabs and that they agree with what the vehicle hits were added with the code.
- A game controller works through the browser's standard mapping. It was tested with made-up input, not a real controller; most real steering wheels do not report that mapping.
- Contact counts your own speed, not that of the car that hits you. A car that brushes you while you stand still costs nothing.
- Town shifts got longer clocks, because cars no longer corner like race cars. The cow in "After the rain" walks 1.5 m further down the street.
- `red-feel.log` is the new test run on the game as it was before, with its old limit on the wheel copied in from `main.js`. The bend test in `effects.test` was written with the code.
- The brake now builds up over about half a second, so a quick tap is gentle and an emergency stop takes slightly longer.
