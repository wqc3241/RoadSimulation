# Road Simulation

[中文操作与实验说明](Drive/README.md) · [收取及导出数据](Drive/COLLECT.md) · [两条路线的重建依据](Drive/GEOGRAPHY.md)

The WebGL 2 simulator in **Drive** reimplements the original driving experiment with fixed sign stations, paired digital and static speed limits, a separate in-place digital change task, and local or researcher-hosted data collection. The original Unity project is preserved alongside it.

Version 2.2 defaults to driver-controlled steering and pedals, a stationary start and an automatic transmission. It includes unrecorded practice, a rolling takeover option, assisted cruise, a left-hand-drive cockpit modeled after US Civic Touring cabin photos, three live mirrors, lane changes, reactive traffic, surface and vehicle sound, controller enrollment and a 25-column motion log. See the [driver guide](Drive/README.md) for calibration, experimental conditions and limitations.

| Grand River Ave · 990 m | US-127 · 840 m |
| --- | --- |
| ![Urban static sign](Drive/previews/Grand-River.jpg) | ![Freeway electronic sign](Drive/previews/US-127.jpg) |

Both views were captured directly from the simulator in Chrome. They show different routes and distances. The mixed study presents both sign types on each route.

Use Node.js 22 or later. No package install is needed.

```sh
cd Drive
node --test tests/*.test.mjs
node build.mjs
```

Open the generated **RoadSimulation.html** in a desktop browser. For centralized collection, run `node server.mjs` in the same directory, then use the URL it prints. Run `node server.mjs export` to export sessions, responses and driving telemetry. Never commit participant data or join tokens.

The two routes follow Grand River Avenue eastbound through East Lansing and US-127 northbound from the I-496 interchange. They are approximate 3D reconstructions for controlled trials. Rendering supports 3840 × 2160. Calibrate end-to-end input and display latency on your study hardware before collecting research data.

