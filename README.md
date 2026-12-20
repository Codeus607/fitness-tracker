# Fitness tracker

A small self-hosted workout log, installable on your phone as a web app (PWA).
Log workouts set by set, and track load, PRs, monthly stats and 1RM goals.
Runs on any PHP host with SQLite: no framework, no build step, no database server.

Live instance: https://fitness.simonsmind.com (private, password protected).

## Features

- **Workout logging** in the style of Strong/Hevy:
  - pick exercises by body part
  - one row per set (kg × reps), with a "previous" column showing last session's numbers
  - tick ✓ to save a set; empty fields reuse last time's numbers
  - warm-up sets, rest timer, notes, and backdating workouts
  - a workout you forget to finish closes itself 2 hours after its last set, so its duration stays right
- **PR detection** 🏆 the moment a set beats your history.
- **Stats per month:**
  - workouts, active days, total load, working sets, exercises per day
  - a load-per-month chart and sets per muscle group
- **Body maps (front and back):**
  - *trained, last 7 days*: muscles turn darker red the more working sets they got, with recent sets weighing more (secondary muscles count half)
  - *size vs goals*: muscles turn darker green the closer your latest tape measurement is to its target (≤75% = palest; waist is inverted: at or under target = darkest, 10 cm over = palest)
- **Body measurements:** log shoulders, chest, biceps, waist, thighs, forearms and calves (cm) with targets, shown on a spiderweb chart of latest vs target and included in the `Fitness.md` backup
  - exercise → muscle mapping lives in `EX_MUSCLES` in `app.js`; exercises not listed there are guessed from their name or body part
- **Body weight:** log your weight (kg, one per day) from the stats tab and follow it on a graph, with the change over the last ~30 days; all entries are on their own page and in the `Fitness.md` backup
- **Best performance summary:**
  - best set, estimated 1RM, last set
  - days since last done, colour-coded (≤3d / ≤7d / older)
  - progress towards your goal
- **Exercise pages:** progress chart (est. 1RM / heaviest / load), rep records, goal progress, full history.
- **Programs:** write your training programs in `programs.md` (program → days → exercises with set × rep targets). The program tab lists them, marks the next day to do and when each day was last done, and starts a workout from a day with its exercises and target sets pre-loaded. Add `(archived)` after a program's name to move it to the archived section at the bottom of the program tab (folded): it stays viewable (and its old workouts stay linked) but no longer counts as your program.
- **Year grid:** the history tab opens on a square for every day of the year (one row per week, January at the top, Monday to Sunday across), shaded by that day's load, with a bar per week for its load and number of sessions, with the number of training days, this week's count and the longest run. It starts fresh every 1 January; the arrows show past years. Tap a training day to open its workout.
- **Habit tracker link (optional):** with the companion habit tracker on the same server, a day with a working set ticks its "Fitness" habit (set `HABITS_DB` and `HABIT_NAME` in `config.php`, see below).
- **Rest timer:** after each new set a timer counts down from 2:00 at the top of the screen; when it runs out it turns red, beeps (and vibrates where the phone allows) and counts the extra time. Tap it to hide it. `REST_SECS` in `app.js` sets the duration.
- **Sets per muscle per week:** a stats card with this week's (or last week's) hard sets per muscle against a 10–20 set target, with the week before as a tick. A set counts fully for the muscles an exercise mainly trains and half for the ones it helps.
- **Ranks:** the ranks tab gives the five main barbell lifts (`BB Bench Press`, `BB Squat`, `BB Deadlift`, `BB Overhead Press`, `BB Row`) a rank from Iron to Bronze, Silver, Gold, Platinum, Diamond and Champion, plus an overall rank (their average). Each lift shows a badge, the progress bar to the next rank and how many kg are left. The body figure is coloured by rank, tapping a lift opens its rank ladder, and a set that ranks a lift up pops up a celebration.
- **Monthly report by email:** on the 1st, last month's report is emailed to you and saved in your notes: load summary, month-to-month comparison, load per body part, personal records, and what went well / what to improve (fixed rules: consistency vs your program, load trend, stalled lifts, low-volume body parts, long breaks).
- **Plain-text backup:** after every save the server writes `Fitness.md` (a best-lifts table plus every workout), ready to sync into a notes app such as Obsidian.
- **Exercise list in markdown:** edit `exercises.md` to add exercises. No admin UI needed.
- **Programs in markdown:** edit `programs.md`, see `programs.example.md` for the format.

## How it computes things

- **Load** = reps × kg, summed over working sets. Warm-ups and timed exercises don't count.
- **Est. 1RM** uses the Brzycki formula: kg × 36 / (37 − reps).
- **`(bw)` bodyweight exercises:** kg is the *extra* weight only. Sets are ranked by extra weight, then reps, and goals are set in max reps.
- **Ranks:** a lift's rank comes from its best est. 1RM of the **last 12 months**, so a rank drops once the set that earned it is a year old (the app warns 6 weeks ahead). Thresholds are bodyweight multiples (`RANK_LIFTS` in `public/ranks.js`) applied to your **average bodyweight of the last 6 months** (the latest weigh-in if there is none, 84 kg if you never logged one), rounded to 2.5 kg. The overall score is the average of the five lifts, each counted as its rank plus its progress towards the next.
- **`(sec)` timed exercises:** you log seconds instead of reps.

## Layout

| Path | What |
|---|---|
| `public/` | the app: upload this to your web folder |
| `public/api.php` | JSON API (PHP + SQLite), also writes the `Fitness.md` backup |
| `public/ranks.js` | ranks tab: thresholds, rank maths, SVG badges |
| `public/report.php` | monthly report, command line only (`php report.php [YYYY-MM] [--send]`) |
| `server/setpass.sh`, `setpass.php` | set the login password (run on the server) |
| `sync/` | optional laptop ↔ server sync: script + systemd user units |
| `deploy.sh` | rsync `public/` to the server over SSH |
| `exercises.example.md` | starter exercise list |
| `programs.example.md` | starter program (optional) |

## Host it on your own website

**You need:** a web host with **PHP 8.1+** and the **pdo_sqlite** extension (most shared hosting has both), **HTTPS**, and SSH access (FTP works for uploading, but setting the password needs SSH).

1. **Upload the app.** Copy everything in `public/` to a web folder, e.g. a subdomain like `fitness.example.com`.
2. **Create a private data folder** *outside* the public web root, e.g. `~/fitness-data`, so nobody can download your database. Copy `server/setpass.php` and `server/setpass.sh` into it.
3. **Point the app at that folder.** Create `config.php` next to `api.php`:
   ```php
   <?php
   define("DATA_DIR", "/home/you/fitness-data");   // absolute path to the data folder
   define("TIMEZONE", "Europe/Brussels");          // your timezone
   ```
4. **Add your exercise list.** Copy `exercises.example.md` to the data folder as `exercises.md` and edit it. The format is `## Body part` headings with `- Exercise` items, and optional `(bw)` / `(sec)` / `(sec, bw)` tags. Optionally copy `programs.example.md` as `programs.md` too: `# Program`, `## Day`, `- Exercise: 4×6-8`.
5. **Set your password:** `ssh -t yourserver bash fitness-data/setpass.sh`. Running it again changes the password and logs out all devices. After 5 wrong logins, login is locked for 15 minutes.
6. **Install on your phone:** open the site, log in, then use "Add to Home Screen".

**Web server notes:**
- **Apache / LiteSpeed** hosts (Hostinger, most shared hosting) use the included `.htaccess`, which blocks `config.php` and forces HTTPS.
- **nginx** ignores `.htaccess`, so add `location = /config.php { deny all; }` yourself.

**Moving to a new host:** set it up as above, then copy `fitness.sqlite` into the new data folder. That one file holds your whole history.

## Optional: tick a habit in the habit tracker

If the habit tracker runs on the same server, add to the fitness app's `config.php`:

```php
define("HABITS_DB", "/home/you/habits-data/habits.sqlite");
define("HABIT_NAME", "Fitness"); // as written in your habit list
```

After every save, each day with at least one working set gets that habit ticked. Days ticked this way are listed in `habit-sync.json` in the data folder, so deleting a workout unticks its day again; a tick you set yourself in the habit tracker is never removed. To backfill existing workouts once: `php -r 'define("FITNESS_CLI", true); require "api.php"; sync_habit();'` in the app folder.

## Optional: monthly report by email

`report.php` builds the report of a month. It only runs from the command line (the web server refuses it).

1. Add the addresses to `config.php` on the server. Send from an address on your own domain, or the mail may land in spam:
   ```php
   define("REPORT_EMAIL", "you@example.com");     // where the report goes
   define("REPORT_FROM", "fitness@example.com");  // sender
   ```
2. Try it: `ssh yourserver php <web folder>/report.php 2026-10` prints the report; add `--send` to email it.
3. Schedule it from your laptop with `sync/fitness-report.sh`, which runs `report.php --send` for last month and saves the markdown as `Fitness Reports/YYYY-MM.md` in your notes folder. A month that already has a saved report is skipped (no second email), unless you pass `--force`.
   ```sh
   cp sync/fitness-report.{service,timer} sync/fitness-failed@.service ~/.config/systemd/user/
   mkdir -p ~/.config/systemd/user/fitness-report.service.d
   printf '[Service]\nEnvironment="FITNESS_NOTES_DIR=%%h/Notes/Fitness"\n' > ~/.config/systemd/user/fitness-report.service.d/local.conf
   systemctl --user daemon-reload
   systemctl --user enable --now fitness-report.timer
   ```
   It runs on the 1st at 09:00, or at the next boot or resume if the laptop was off. It waits up to 3 minutes for the network, and a failed run is retried every 15 minutes for about 2 hours; the failure popup only shows once all retries have failed. Shared hosting with cron access can run `report.php --send` directly instead.

## Deploying updates

Set `HOST` (an SSH alias from `~/.ssh/config`) and `WEB` (the web folder) in `deploy.sh`, then run `./deploy.sh`.
It uploads `public/` and bumps the service-worker cache so phones pick up the new version. On first run it also creates the data folder and `config.php`.

## Optional: sync with your notes + local backups

`sync/fitness-sync.sh` does three things:
- pushes `Fitness Exercises.md` and `Fitness Programs.md` from your notes folder to the server as `exercises.md` and `programs.md`
- pulls `Fitness.md` back into your notes folder
- saves a consistent snapshot of the database to `~/.local/share/fitness-tracker/`: the latest copy plus one per day, kept for 30 days

You configure it with environment variables: `FITNESS_NOTES_DIR`, `FITNESS_OUTPUT_DIR` (where `Fitness.md` and `Fitness Reports/` are written; defaults to the notes folder), `FITNESS_BACKUP_DIR` and `FITNESS_HOST`.

To run it automatically on Linux with systemd:

```sh
cp sync/fitness-sync.{service,timer,path} sync/fitness-failed@.service ~/.config/systemd/user/
# point it at your notes folder (kept out of the repo, in drop-ins)
mkdir -p ~/.config/systemd/user/fitness-sync.{service,path}.d
printf '[Service]\nEnvironment="FITNESS_NOTES_DIR=%%h/Notes/Fitness"\n' > ~/.config/systemd/user/fitness-sync.service.d/local.conf
printf '[Path]\nPathChanged=\nPathChanged=%%h/Notes/Fitness/Fitness Exercises.md\nPathChanged=%%h/Notes/Fitness/Fitness Programs.md\n' > ~/.config/systemd/user/fitness-sync.path.d/local.conf
systemctl --user daemon-reload
systemctl --user enable --now fitness-sync.timer fitness-sync.path
```

Once enabled:
- The timer syncs every 10 minutes.
- The path unit pushes the exercise list and programs as soon as you save them.
- A run that fails or hangs (5 minute limit) shows a desktop notification (`notify-send`), and the next tick tries again.
- To sync right away: `systemctl --user start fitness-sync`

**Restoring from a snapshot:** copy it to the server as `fitness-data/fitness.sqlite`.
