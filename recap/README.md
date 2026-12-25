# Cycling recap engine

Turns a year of Strava rides into a vertical, music-synchronised recap Reel (1080x1920, 30 fps, H.264).
Nothing is specific to one rider or year: each recap is a folder in `members/`.

**This repository is public.** `members/` (ride data, GPS, footage, music, renders) and `models/` are git-ignored. Keep it that way.

## Setup

    python3 -m venv .venv && .venv/bin/pip install -r requirements.txt     # also needs ffmpeg
    apt-get install libegl1 libgl1                                         # Linux servers only

Segmentation model: ISNet general-use, ONNX, 1024 px input, saved as `models/isnet-medium.onnx`.
The `@imgly/background-removal-node` npm package ships it in chunks: join the ones listed under
`/models/medium` in `dist/resources.json`. That package is AGPL-licensed, so check the terms before
offering this as a hosted service.

## Making a recap

1. Create `members/<name>-<year>/raw/` and save there every page of the rider's own Strava activities, as JSON,
   from the Strava MCP `search_activities` tool (cycling `sport_types`, `include_polyline` and `include_tags` true,
   100 per page). The connection only sees the account that authorised it, so each member connects their own.
2. Put `footage.mp4` and `soundtrack.wav` in `members/<name>-<year>/media/`.
3. Optional: `members/<name>-<year>/config.json` overrides any value of `config.default.json`
   (year, colours, audio start, impact time, file names...).
4. Run the stages:

| Stage | Result in `build/` |
|---|---|
| `recap.py dataset <m>` | `dataset.csv`, `dataset.json`: de-duplicated rides and totals |
| `recap.py routes <m>` | `svg/route-NNN.svg` (transparent), `routes.json` |
| `recap.py sheet <m>` | `contact-sheet.png` and `.svg` |
| `recap.py audio <m>` | `cues.json`: hits, beats, energy, transitions, impact |
| `recap.py matte <m>` | `matte/`: rider cut-out per frame (about 2 s per frame on CPU) |
| `recap.py render <m> --stills 2,8,13` | check frames |
| `recap.py render <m>` | `recap-<year>.mp4` |

Rerun `audio` after changing the audio window or impact, then `matte` if the footage timing changed.

## Rules built in

- **Duplicates:** recordings sharing at least half of the shorter one's clock time are one ride; the longest is kept.
- **Totals:** indoor rides count in the closing statistics, never as routes or in the running counter.
- **Privacy:** places where 5+ rides start or end become exclusion zones with a hidden random offset, and every ride loses
  its first and last 300 m. Exports hold only shape, distance and month. A ride that never leaves a zone is counted but not
  drawn. A distinctive shape could still be matched to a map by someone who knows the area.
- **Sync:** routes start drawing only on detected sounds; louder hits bring more routes. There is no fixed interval.
- **Choreography:** the year fills from white to orange with the outdoor distance; all routes flash on the strong hit before
  the impact, collapse into the year on it, and the totals (indoor included) land on the hits that follow.
  Set `audio.impact` by ear when the automatic pick is not the moment you want.
- **Layout:** routes are packed by their real shapes around the year and the rider, longer rides slightly larger.
- **No footage yet?** Set `media.footage` to `null` for a neutral background and skip `matte`.
