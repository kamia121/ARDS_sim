# ARDS Sim

[Open the simulator](https://kamia121.github.io/ARDS_sim/)

An educational simulator of ARDS mechanics for trainees, in two pages.

**Lung simulator** (`index.html`, `lab.css`, `src/lab/`). The front page is a challenge: the player sets PEEP and tidal volume for five fictional patients, commits, and then sees the lung beside the best setting the model found. Eight lessons apply one change to two patients and cover recruitability, excessive PEEP, the baby lung, APRV by recruitability, release time and chest wall, a stiff chest wall and EIT-guided PEEP. Each lung has 16,000 units drawn as an axial slice. The Guide page explains the terms for students and residents, and the Evidence page gives sources, assumptions and limits.

| File | Contents |
| --- | --- |
| `engine.js` | Opening and closing kinetics, stress and strain, volume control and APRV |
| `eit.js` | Simulated EIT image and falling PEEP trial |
| `foam.js`, `shape.js` | WebGL 2 lung picture |
| `charts.js`, `main.js`, `worker.js` | Charts, page and background computation |
| `scenarios.js` | Lesson settings and text; `tests/lab.test.mjs` checks the claims |
| `cases.js`, `cases.data.js`, `play.js` | Challenge patients, scoring and page logic. Run `node scripts/cases.mjs` after any change to the lung model or the cases; `tests/play.test.mjs` fails if the table is out of date |

**Workbench** (`workbench.html`, `src/app.js`). The original explorer, kept with its lessons, benchmarks and shared links. Its two ARDS lungs double their gas volume at about 4 cmH2O of transpulmonary pressure, whereas the measured value is about 13.5 cmH2O, so the lung simulator is the better teaching page. The rest of this section describes the workbench.

Guided lessons compare a baseline with one ventilator adjustment and explain the model tradeoffs. Compare seeded patients, recruitment history, chest-wall load, and regional distension under the same ventilator settings. This release is an uncalibrated educational model, not a patient-specific predictor or a PEEP optimizer.

The lung maps replay a computed breath with pause, phase stops and a scrubber. Ventilator controls stay visible beside the models (docked above them on small screens). Student, resident and fellow/instructor prompts support predict → apply → check activities; feedback is scored against this educational model's actual response, not clinical outcomes. Recruitment mode remains quasi-static. Choose **Airflow & emptying** for computed resistance-driven flow with aeration held fixed: airway pressure changes at expiration onset while gas volume empties continuously. Inspect a region for flow, intrinsic local RC and fraction of excess gas emptied. This is an uncalibrated frozen-chord experiment, not fully coupled dynamic recruitment.

## Run locally (Mac or Windows)

Install Node.js 22 or newer. In this folder:

```sh
npm ci
npm test
npm start
```

Open http://127.0.0.1:5173. No API keys or cloud inference are needed. Do not open index.html with file:// because the module worker requires HTTP.

```sh
npm run bench
npx playwright install chromium
npm run bench:browser
npm run test:teaching-browser
npm run test:replay-browser
npm run test:airflow-browser
npm run build
```

The browser has its own device benchmark and JSON export. The static release is built in `dist/`. GitHub Actions workflows verify and deploy that directory after Pages is configured to use GitHub Actions.

## Repository and deployment contents

The static build includes only `index.html`, `workbench.html`, styles, local fonts/assets, application modules and `.nojekyll`. Model assumptions and equations are available in the app. Source, tests, executable benchmark harnesses, package files and GitHub Actions remain tracked for reproducible development and deployment.

Agent handoffs/reviews, the local `docs/` folder, `.codex/` preferences, preview images and generated benchmark results are ignored and are not deployed. Existing local copies are retained; a fresh clone does not require them. Run the included harnesses to regenerate local results.

Runtime code is original and has no production dependencies. Explain was tested separately as an upstream reference; it is not bundled in this release. The app contains no clinical records. MIT license.
