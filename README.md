# Squeeze

You’ll fit. Probably. A browser driving game where you are a different driver every day, for phone, tablet and desktop.

![The title page, with a picture of every job](docs/evidence/S2/title-page.jpg)

| Job | The day |
|---|---|
| Taxi driver | fares across town or over the pass, with a passenger who has opinions |
| Lorry driver | sixteen metres of lorry up four hairpins |
| Office commuter | rush hour with a full cup of coffee |
| Courier | five parcels, one small truck |
| School bus driver | three stops, then school, and nobody falls over |
| Ambulance driver | get there fast, come back gently |
| Long-haul driver | eighteen metres of low loader with a digger, bulldozer, road roller, bus or another lorry chained on |
| Car transporter driver | new cars from the port to three showrooms up the mountain, two decks, not a scratch |

![New cars leaving the port](docs/evidence/S2/port.jpg)

![Filling up at a truck stop](docs/evidence/S2/truck-stop.jpg)

Every job has a working week, Monday to Friday, with several drives a day and a story that runs through it. The commuter goes to the office, out to a client and home again in the dark. What you do carries on: licence points, dents and lateness from the morning are still there in the evening, and repairs come out of your pay. Close the page and your place is kept. For a single drive, press **Quick drive**.

![A working day on the menu](docs/evidence/S2/working-day.jpg)

Every shift calls at a fuel station or a car park. You turn off the road, stop at the pump or in a bay, and pull back out into the traffic. Long-haul drivers do both.

The weather can be sunny, wet, snowy, windy, misty, dark or thundery. Rain and snow make stopping longer, gusts push tall vehicles about, and the windscreen needs its wipers. Change the weather on the menu if you like.

With the window up you hear your engine and the spoken directions. Wind it down and the street comes in: traffic, birds, a dog, church bells, other drivers' horns. In the mountains it is a stream and cowbells. A horn is also drawn above whoever sounded it.

![A van behind sounds its horn, drawn in all three mirrors](docs/evidence/S2/horn.jpg)

![Rain on the windscreen](docs/evidence/S2/wipers.jpg)

Every day picks a job, a place, the weather and some trouble. You can also pick any job yourself, or one of nine tight streets. A crash costs 12 seconds, then you drive on.

Every job also teaches one real habit, such as braking before a bend or keeping two seconds back. You are told how before you set off, reminded as it comes up, and scored on what you did.

You start each shift with 12 points on your licence. Speeding, the wrong side of the road, the pavement, swerving and hitting things all cost points and pay. Lose all 12 and you are pulled over, unpaid.

**Play online:** <https://gokuljeyapaul.github.io/squeeze/>.

**Play locally:** `node scripts/serve.mjs`, then open the printed address. There is no build step.

| Key | Does |
|---|---|
| Arrows or WASD | steer, go, brake then reverse. Tap for a small correction, hold for a bend |
| Game controller | left stick steers, right trigger goes, left trigger brakes then reverses |
| Space | brake |
| V | seat view, chase view, top view |
| H, or tap the wheel | horn |
| M, or click the phone | open the map and choose where to go |
| Q, E, or drag | look around |
| L | headlights |
| F | wipers: auto, fast, off |
| O | window up or down |
| R | restart, or carry on after a crash |

On a phone or tablet, held either way: wheel on the left, pedals on the right.

The road comes first. The mirrors sit above the horizon and the navigation phone stands on the dashboard below it. Tap it for the map. `tests/sight.test.mjs` measures how much of your lane anything hides, in every vehicle on every screen.

![The view from the lorry: clear road, mirrors above, phone below](docs/evidence/S2/clear-view.jpg)

Judge the gaps as you would in your own car. You sit where the driver sits, and see the windscreen in true proportion. Two yellow tabs on the dashboard mark the sides of the vehicle: keep the kerb or the line outside the tab and you clear it. A smaller screen shows the same view, smaller. `tests/gauge.test.mjs` puts a post 6 cm either side of each tab, in every vehicle, and drives past it.

![The car's seat view, with a yellow tab for each side](docs/evidence/S2/both-sides.jpg)

## On a phone, without an app store

Open the page and choose **Install** on the title page. On an iPhone, use Share, then Add to Home Screen. It gets its own icon, opens full screen and works with no signal. A job is saved the first time you play it, or choose **Save all** in the installed app.

`web/sw.js` holds the list of files with a fingerprint for each. After changing anything under `web/`, run `node scripts/build_offline.mjs`.

## Add a story pack

New days are released as packs. A story pack is one JSON file in `web/packs/`, named under `stories` in `index.json`. No code changes. Its days come after the ones a player has already finished.

```json
{
  "id": "my-story", "name": "My story",
  "days": [{
    "id": "long-monday", "job": "commuter", "on": "Monday", "title": "A long Monday", "seed": 3,
    "end": { "good": "Said after a day without repairs.", "fair": "Said after a decent one.", "rough": "Said after a bad one." },
    "legs": [{
      "at": "08:10", "title": "To the office", "map": "town", "weather": "rain", "twist": "jam",
      "from": "10n", "stops": ["rest", "1s"], "pay": 25,
      "story": "Said before you set off.",
      "orders": ["Get to the office"], "arrive": ["Parked."], "done": "Said when you get there."
    }]
  }]
}
```

- **Jobs:** `taxi lorry commuter courier bus ambulance haul transporter`. **Weather:** `clear dusk rain night mist storm snow wind`. **Twist:** `works cows jam`, or leave it out.
- **Town places** are a block from 0 to 11 (4 across, 3 down) and a side: `10n` is the north side of block 10. **Mountain places**, in driving order: `bottom low mid high top`. `"down": true` drives the road the other way. `fuel` and `rest` are on both maps.
- `orders` and `arrive` have one line for each stop that is not `fuel` or `rest`.
- `on` is the day of the week. `extra` on a drive adds seconds to its clock. `week`, on the last day of a week, has the same three texts as `end` and sums up the days since Monday.
- **Driving school** days use the jobs `learn-car learn-bus learn-lorry learn-ambulance`. Each drive has `says`, the first line from the instructor, and one of: `"teach"` with a habit (`smooth gap look kerb start bends wide pass`), `"exam": true`, or `"solo": true` with a habit to practise.
- **Loads** for `haul`: `"load": "digger"`, or `roller dozer bus tractor`. For `transporter`: `"port": true`, and `"dropped"` is how many deliveries came before this drive (9 is empty).

Then run `node --test tests/stories.test.mjs`. It checks that each drive starts where the last one ended, checks the wording, and drives every one of them itself, with a tenth of the clock to spare.

## Add to the garage

Savings are spent in the garage, and finishing a job's week leaves a souvenir on the dashboard. Both come from a file named under `garage` in `index.json`, with `items` and `finds`.

- An **item** has `id`, `name`, `what`, `price` and `does`: `spare` seconds on every clock, `repair` and `care` to multiply repair costs and bumps (0.5 is half), `grip` from 0 to 1 on wet and snowy roads, or `tune`, a horn as `[hertz, seconds]` notes.
- A **find** has `id`, `name`, `what`, `job`, `after` (`pack id/day id`) and `parts`: `["box", colour, size, place, turn]` in metres. Shapes are `box ball cone can`.

Keep released ids: what players own is saved under them. Then run `node --test tests/garage.test.mjs`.

## Add a tight street

Packs are JSON files in `web/packs/`, listed in `index.json`. Metres; `+x` is right, `-z` is up in the top view; `r` is degrees, 0 facing up, positive turning left.

```json
{
  "id": "my-pack", "name": "My pack",
  "levels": [{
    "id": "first", "name": "First", "vehicle": "hatch", "brief": "Park by the wall.", "par": 30, "theme": "street",
    "start": { "x": 0, "z": 8, "r": 0 },
    "goal": { "type": "park", "x": 0, "z": -6, "w": 2.6, "l": 5, "r": 0 },
    "ground": [{ "t": "road", "x": 0, "z": 0, "w": 8, "l": 30 }],
    "zones": [{ "t": "breaker", "x": 0, "z": 2, "w": 8, "l": 0.9 }],
    "props": [{ "t": "wall", "x": 0, "z": -9.5, "w": 6, "l": 0.3, "h": 1.6 }],
    "movers": [{ "t": "auto", "path": [[-20, 5], [20, 5]], "speed": 4, "wait": 3, "wrap": true }]
  }]
}
```

- **Vehicles:** `hatch`, `suv`, `van` and the others in `web/js/core.js`. **Themes:** `street`, `lot`, `basement`, `wet`, `night`, `storm`.
- **Goals:** `park` (stop inside; `"nose": true` also fixes the direction) or `reach`.
- **Props:** `car suv auto bike cow tree cone bin bollard pillar lamp brazier`, plus `wall kerb building` with `w`, `l` (and `h`).
- **Zones:** `breaker pothole water gravel`. **Movers** walk their path and wait for you.
- **Traffic:** `"traffic": [{ "path": [[45, 3.6], [-45, 3.6]], "speed": 6, "every": 15, "mix": ["car", "auto"], "colors": ["#fff"] }]` fills a lane with a vehicle every 15 m. They keep their distance and queue behind you.

Then run `bash scripts/demo.sh`. It works one round of shifts and drives every street itself and fails if one cannot be finished without a scratch.

## How it is built

Driving, contact, parking, traffic and debris rules are written in [Blood](https://github.com/anomalyco/blood) (`core/sim.blood`) and compiled to a 29 KB WebAssembly module with no imports. JavaScript and [three.js](https://threejs.org) (MIT) draw the rest. The cars, buildings and trees are other people’s models, used under CC BY: see [CREDITS.md](CREDITS.md). Plan: [docs/BUILD_PLAN.md](docs/BUILD_PLAN.md). Status: [docs/status.md](docs/status.md).
