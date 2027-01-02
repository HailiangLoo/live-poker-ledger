<div align="center">
<img src="docs/icon-180.png" alt="" width="76" />

# Live Poker Ledger

Track live poker sessions, replay hands and compare results with All-in EV. Supports Hold’em, Omaha and tournaments.

**[Download Android](https://github.com/HailiangLoo/live-poker-ledger/releases/latest/download/Live-Poker-Ledger-Android.apk) · [Open on iPhone](https://hailiangloo.github.io/live-poker-ledger/) · [Release notes](https://github.com/HailiangLoo/live-poker-ledger/releases/latest)**

[繁體中文](README.md) · [简体中文](README.zh-CN.md) · [English](README.en.md) · [Tiếng Việt](README.vi.md)

</div>

## Install on your device

| Device | Getting started |
| --- | --- |
| Android | On Android 9 or newer, download the [signed APK](https://github.com/HailiangLoo/live-poker-ledger/releases/latest/download/Live-Poker-Ledger-Android.apk). To update, install it over your existing app. Keep the original installation and data. |
| iPhone | Open [the web app](https://hailiangloo.github.io/live-poker-ledger/) in Safari and add it to the Home Screen. iOS 17 or later is recommended. No ZIP file is needed. |
| Computer | Open [the web app](https://hailiangloo.github.io/live-poker-ledger/) and import a backup to review sessions on a larger screen. Each device stores its own ledger. |

### iPhone Home Screen setup

<img src="docs/install.png" alt="Scan with the iPhone camera to open the web app" width="144" align="right" />

1. Scan the QR code or open the link above. If it opens inside a messaging app, switch to Safari.
2. Tap **Share → Add to Home Screen**. If the action is missing, scroll down to **Edit Actions**.
3. Leave **Open as Web App** on if shown, then tap **Add**.
4. Open **Poker Ledger** from the new icon while online. Wait for the offline-ready indicator before logging your first session.

Safari and the installed web app can have separate storage. If you already logged sessions in Safari, export a backup there and import it after opening the Home Screen icon.

<br clear="right" />

## Your first session

Tap the gear in the top right and choose **Language**. Traditional Chinese, Simplified Chinese, English and Vietnamese are available. Devices set to Vietnamese start in Vietnamese. The default elsewhere is Traditional Chinese. Changing language preserves the currency, day boundary, player names and notes.

With an empty ledger, the quick tour shows 12 fictional sessions. Open **Ledger** to inspect a session, including its fees, payout and side pots. Use the arrows in the replay to step through a hand. Tap **Start logging** or **＋** when ready. Sample data stays out of your records and backups.

| Quick tour | Settlement | Replay |
| :--: | :--: | :--: |
| <img src="media/overview-en.png" width="245" alt="Sample dashboard" /> | <img src="media/session-en.png" width="245" alt="Payout estimate from chips" /> | <img src="media/replay-en.png" width="245" alt="Step through a hand" /> |

Coming from another app? Export your records and ask your AI assistant to convert them using the [ledger guide](format/ledger.md) or [hand format](format/README.md). In settings, choose **Import data**, select the JSON file, review the counts and tap **Merge**.

[Contact the developer](https://github.com/HailiangLoo/live-poker-ledger/issues) for help. Issues are public. Remove names and amounts from screenshots and keep backups private.

## Venues and stakes

Tap the venue in the upper left to switch between a single venue and all venues. The app remembers your choice. In the all-venues view, check the venue at the top of **＋** before creating an entry. Switching views keeps an active session at its original table. Player profiles are shared.

- Add a venue by name to record tournaments, Omaha or other income and expenses. For timed games, open **Manage** and add a stake.
- Edit the four TS Tamsui presets or create new ones. Set principal, fee, starting chips, duration, hands per hour, blind levels, ante, discounts, prize pool percentage and rounding unit. Use different short names for levels with the same price.
- You can delete unused custom venues and stakes. Archive those linked to records or drafts to keep the history and finish any active session. TS Tamsui stays available, and its built-in stakes can be archived.
- Find past sessions under all venues. Restore a venue in the venue switcher or a stake under **Manage**. Restoring a venue keeps individual stake archive settings.
- New defaults apply only to future sessions. Older entries without a venue stay under TS Tamsui. Custom structures support visual entry and local shorthand. Online chat uses the original TS structures.
- Recorded something at the wrong venue? Open it, tap **Edit** and choose another **Venue** at the top. This works for timed games, tournaments, Omaha and other income or expenses. Hands and notes of the session move with it. Amounts paid, times and the payout stay as recorded. If the new venue has no stake at that price, saving adds it.

## What to tap under ＋

| When | Choose | What to enter |
| --- | --- | --- |
| After playing | Log a finished session | Pick a stake and enter the payout. Leave both chip count and payout blank to record a bust for zero. |
| Mid-session | Session in progress | Enter the time left on the room clock if known. Record all-ins, rebuys, hands and players, then confirm duration at settlement. |
| At the start | Record from the start | Tap players for notes or hold a seat to add someone. Optional BB orbit counting estimates hands played. Tap once each time you post the big blind. |
| Omaha | Omaha | PLO5 by default, with a PLO4 switch. Set principal, fee, starting chips, rebuys and payout. |
| Tournament | Tournament | Enter the initial principal, rebuys, fees and prizes collected. |
| Other transactions | Expenses or Income | Enter a positive amount. The app applies the sign. Older deposits and withdrawals remain visible. |

### Settlement and fees

Choose the duration to work backwards from a fixed end time. Adjust by five minutes as needed. Amounts are in **NT$**. A poker day begins at **08:00 Taipei time**. The initial TS Tamsui presets are below. Custom games use the terms saved at the start.

| Buy-in | Duration | Starting chips | Principal | Standard fee | Pool deduction | Payout estimate for one stack |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,200 | 1h 30m | 40,000 | 1,000 | 200 | 12 | 1,000 |
| 2,300 | 2h | 50,000 | 2,000 | 300 | 23 | 2,000 |
| 6,600 | 2h 30m | 100,000 | 6,000 | 600 | 66 | 5,900 |
| 11,000 | 3h | 150,000 | 10,000 | 1,000 | 110 | 9,900 |

The 1,200 game has no ante and runs three 30-minute levels at 100/200, 200/300 and 300/400. For 6,600, entry or rebuy in Level 3 defaults to a 300 fee when the clock shows 50 minutes or less. Edit the actual fee if needed. Changes leave past totals intact.

For the TS presets, multiply final chips by principal and divide by starting chips. Deduct 1% of the buy-in for the prize pool, round to the nearest 100 and floor at zero. Top-three prizes are excluded from the estimate. Save it provisionally and confirm the actual payout in **Ledger** when paid. Avoid logging a prize twice.

Omaha starts with chips equal to principal unless you edit them. The deduction uses initial principal plus fee. Without a starting chip count, enter the payout directly and view EV in chips.

### Automatic club records (Android, TS Tamsui)

From 1.0.13 the Android app has a **Sessions** tab, and hands and players share one tab. Sign in to the club once, in Sessions or Settings. After that the app reads your sessions whenever it is opened.

**Sessions** shows what is on at the club, even before you sign in.

- **On now**: level, table, blinds, players left, groups and how long it has been running, with the age of the data at the top right. Open one for the countdown, late entry, average stack, prize pool, prize split and blind levels.
- **Names in this session**: once your table is open, the names are listed below it. Drag a label such as 小○ to a seat, then tap the seat: players in your library whose names begin the same come first, those you met most on top. With two tables, drag only the people at yours. The club shows only how a name begins, so you decide who it is. Labels stay on this phone. The ledger changes when you choose a player.
- **Coming up**: start time, entry, booked seats and waiting list. Once signed in, the button on the right books, joins the waiting list or cancels. It is sent only after a second tap. Tap anywhere else for the details. The booking list is under each session. It is only shown, never stored in the ledger or a backup.
- **Yours**: marked with a star, with your groups and seat. Afterwards you see your place, what you paid and the result, with a link to the ledger record, and totals for the month, the year or everything.
- Club notices, group links and the club’s messages to you are on the same page. When the notices change, the full text is shown once. While the app is open it checks more often around a booked start and near the end of a session. If the club site changes, anything unreadable is skipped and reported. The ledger is not affected.

Automatic records after signing in:

- An entry starts a table. If you signed up early, the start moves to when the club begins, unless you have changed it. Rebuys are added, and the payout and chips are filled in once the club settles. Missed sessions are added, with your place when it is known.
- Sessions you recorded yourself are only compared. If a figure differs you choose which one to keep. Nothing is changed or deleted by itself, and a session you delete does not come back.
- While the app is closed the phone reads about every 15 minutes, or less often in battery saver. The end time is when the club settled, so edit it if you left early.
- Sign-in and reading happen on your phone. The ledger is never uploaded, and your member number and name are not kept. The phone only keeps a scrambled mark, to notice when another member signs in. Automatic records then pause and ask you. **Turn off** in Settings signs out and stops reading.
- If you do not want the Sessions tab, switch it off in the club section of Settings. Hands and players are then apart again, and automatic records go on.

iPhone and the web version cannot read the club site and look the same as before. Backups still move both ways.

### Odds, EV and results

| Feature | Timed Hold’em | Omaha | Tournaments |
| --- | --- | --- | --- |
| Settlement and rebuys | Yes | Yes | Yes |
| Payout estimate | Yes | Yes | Enter prizes |
| All-in EV | Yes | PLO4, PLO5 | — |
| Visual and text entry, replay | Yes | — | Hold’em hands |

**Odds** starts in NLH. Switch to PLO4 or PLO5 as needed. Blank cards are randomized. Ranges are available for NLH. NLH and PLO4 support up to ten players, PLO5 up to nine. Omaha uses exactly two hole cards and three board cards. Each mode keeps its cards until you close the calculator.

In a player profile, save a named range with a size and tag. The slider selects strongest hands first or excludes weakest hands first. The percentage reflects 1,326 combinations. Drag to refine the grid, count sightings or undo. Observed hands are preserved.

**Share**, above the grid, sets how much of each hand to fill in: 20%, 50%, 80%, 100%, or any number from 0 to 100. Then tap or drag. A hand filled in part shows its level and percentage. Odds has the same row and weighs each hand by its share. The slider leaves hands already in the range alone and adds new ones at the current share.

Use **Log all-in** during settlement or open an existing session. Enter contributions and dead money. Automatic splitting returns unmatched excess, adds dead money only to the main pot and evaluates each pot separately. Use manual pots if players kept chips behind.

- **Overview** follows the latest matching session or day. The period you chose last, such as All or Month, is still chosen when you open the app again. Analysis remembers its own. Tap or drag across the chart, then open the card below it. Returning keeps your selection and filters. EV hourly uses adjusted profit divided by hours played.
- **Ledger** shows daily totals. Days with all-ins also show EV totals. A hand’s **EV − Actual** is a difference. Add each signed difference to actual session profit to get session EV. Expanding pot details shows both amounts. The overview’s **EV Diff** takes the opposite direction, actual minus EV. Payouts never change.
- **Analysis** compares stakes, grades, rebuys, starting time, weekday, month, year and lineup. Independent income and expenses stay outside stake-specific results.

## Record and replay a hand

**Hands → All-in Hands** lists all-ins recorded in sessions. Tap a hand to see cards and equity, then tap **Linked session** to open the session. The list uses existing records and never adds to P&L.

Tap the small grid to see counts for all 169 Hold’em starting hands. Tap a cell or a frequent hand to filter both the chart and the list. The solid line shows actual net results and the dashed line shows EV. One stake uses chips. Across stakes, results are estimated in NT$ using the original buy-in and starting chips for each session. Omaha and incomplete hands stay in the overall stats and list.

To identify an opponent who has acted, tap their seat and choose **Change player** or **Select player**. You can also hold the seat. Cards, stack and actions stay with the seat.

**Visual table** lets you choose seats, board cards, starting stacks and actions. Skipping an uninvolved preflop seat records a fold. After the flop, skipped players check when allowed. Review amounts and action order before saving.

**Text chat** accepts typing or keyboard dictation. Describe the hand in any order. State table size, stakes, positions, stacks, cards and bet sizes in chips, BB or fractions of the pot. If all you remember is `JJ`, `AQo` or `KJs`, the replay uses legal example suits marked as estimates. You can also type these into the correction fields.

For local shorthand, start actions with positions, put aliases in parentheses and give raises as the total for the street. Calls subtract chips already in.

> 8-max 200/400 Hero LJ AsKh open 2.5BB, HJ 3B 9BB, LJ C. Flop Qh7s2c, LJ X, HJ B 6BB, LJ F.

Review the action line, answer outstanding questions and check estimates. Use `~2.5BB` for an approximate open. The replay starts paused before the flop. Only saving the hand adds it to history. Verify any estimated suits or chips before using a hand for All-in EV.

The action diagram shows pots and bets by street. You can switch between chips and BB, export a PNG without aliases or private notes, copy shorthand, and edit the session link. The image includes visible cards and stacks. Action jumps skip preflop folds but keep postflop folds. The step buttons cover every action.

**Red marks what is missing.** Fields that still need a value have a red outline and dot. The line at the top counts them and jumps to the next one. Red `?` marks in the action line can be tapped too. If a river all-in has no size, a stated starting or effective stack is enough. The app subtracts earlier bets and marks the result as an estimate.

### Free notes

**Hands → Free note** keeps a hand or a thought as plain text. It does not have to be replayable. Link any number of players and one session. Known aliases in the text are linked for you and can be removed. Notes appear in hand history, player profiles and session details. Unfinished text is kept as a draft.

Open a note and choose **Turn into a replayable hand** when you want a replay. From a hand that cannot be completed, choose **Keep as a free note**. Free notes stay on the device and in your backups. They never change P&L or EV.

### Online transcription and privacy

Online chat currently uses Gemini Helium. Pressing **Send** submits this hand’s messages, table context, mentioned aliases and corrections to the service and model provider. Profile matching happens locally. Visual entry, local shorthand, all-in logging and settlement work without the model.

Once received, a task can continue while you switch apps. Reopen **Hands** to retrieve it. Results remain in server memory for 15 minutes unless the service restarts. The device holds the last pending text and table context outside backups until displayed, discarded or cleared on access after 24 hours. If a result expires, resend the saved text. Keep task codes private.

During testing, the server retains submitted conversations, questions, estimates and results to improve transcription and follow-ups. Only host administrators can review or delete these records. Clearing phone data leaves the server record intact. Use aliases and omit personal details. Unsent text and later edits in the saved hand stay local.

## Backups, updates and moving devices

**Export a full JSON backup before updating.** Sessions, players, hands and free notes stay on the device. GitHub Pages delivers the app and updates. It does not receive your ledger. Optional usage analytics are off by default and exported separately.

1. In **Settings & backup**, choose **Export backup**. On iPhone, use **Save to Files** and keep a copy in iCloud Drive, or download the JSON and check Downloads.
2. On Android install the latest APK over the existing app. On iPhone open the original icon online and use **Check for updates**. Save pending work, close all ledger windows and reopen the same icon. Check the version in settings.
3. Select the JSON file under **Import data**. **Merge** keeps local records with matching IDs. Players with matching names stay separate unless you confirm a match. History files only support merging. A full backup also offers **Replace entire ledger…**. To restore it, first back up this device, compare the counts and confirm **Replace**.

Custom venues and stakes use backup format v3, supported from 0.9.38. Earlier v1 and v2 ledgers can still be imported. Imported sessions retain their historical terms.

**Automatic restore points (from 1.0.7).** The app keeps a copy of the ledger in its own space on the device after an update, when first opened each day, after changes and before an import. Copies stay daily for a week, then weekly and monthly, up to about 24. Open **Restore points** in **Settings & backup** and tap **Restore** to merge a copy or replace the ledger. If a copy cannot be stored, the ledger still saves and settings asks you to export.

Restore points live on the same device. Removing the app or clearing site data deletes them.

**Automatic backup on Android (from 1.0.8).** On Android 10 and later, the ledger is also saved to `Download/Live Poker Ledger`. There is no folder to choose and no permission to grant. A new record or hand is saved right away. Other edits wait up to three hours of use, or until you open the app the next day. Every backup is a new file. The app never replaces or deletes an older one, and a backup never replaces your ledger by itself. Delete files yourself if they pile up. Names start with the date and time. The files stay after an uninstall. To restore, reinstall, tap **Import data** and pick a file. They are not encrypted, so anyone who can open that folder can read them. Keep this in mind if you lend the phone or sync your downloads. Home only asks for a backup when the automatic one fails. A lost phone takes these files with it, so save a copy to a computer or cloud drive now and then.

**iPhone.** A web app cannot write to iCloud by itself, so Home reminds you at most once a month to save a backup to iCloud Drive. The reminder stays for one day and never appears right after an update.

The app keeps separate local copies before an upgrade and before a full restore where storage permits. Download these copies in settings. A later operation can replace them. If records disappear, check the original browser, device and icon. Avoid clearing site data, removing the app or overwriting a good backup. Save any unreadable original separately. An empty or damaged file cannot reconstruct missing records.

## Developers and data conversion

[Ledger format](format/ledger.md) · [Hand guide](format/README.md) · [JSON Schema](format/hand-history.schema.json) · [Fictional example](format/example.json) · [Validator](format/check-hands.cjs)

<details>
<summary>Self-hosting the optional transcription service</summary>

Run [hand_service.py](server/hand_service.py) with Python 3 alongside [hand_terms.md](server/hand_terms.md) and [hand_names.txt](server/hand_names.txt). The default listener is `127.0.0.1:8765/hand`. Put it behind HTTPS for web and Android. Set `HAND_PROVIDER` to `gemini` or `deepseek` and configure the matching server-side `GEMINI_API_KEY` or `DEEPSEEK_API_KEY`. Alternatively use `ollama` with `HAND_OLLAMA_PORT` (default 11434). Set `HAND_MODEL` and the build label `LPL_HAND_MODEL` as needed. Never package credentials.

For `helium`, the [isolated worker](server/hand_helium.py) alone receives model credentials over its service configuration. The API communicates through a Unix socket. Up to two idle conversations can resume for ten minutes. Expired conversations use the prior messages and reviewed draft. Provider cache hits are optional. Gemini cache metrics can be enabled with `HAND_CACHE_STATS=1`. See [Gemini caching](https://ai.google.dev/gemini-api/docs/caching).

POST a random 32-character lowercase hex `task` and messages. After HTTP 202, poll with the task ID alone. For follow-ups supply a new task and `previousTask`. Polls do not count against model limits. Default rolling limits are 60 model calls per process and 45 per source network through local Tailscale Funnel. Configure `HAND_LIMIT_PER_HOUR` and `HAND_LIMIT_PER_SOURCE`. Rate limits do not authenticate callers.

For private history, run [hand_archive.py](server/hand_archive.py) with `serve` under a separate Linux account with private storage and a restricted systemd socket. Point `HAND_ARCHIVE_SOCKET` to it. Keep database read permissions away from the API. Without this socket the optional archive is disabled.

</details>

Serve `docs/` over HTTPS with relative paths and `sw.js` intact. The Web ZIP contains the static app. For Android, package the site files at the root of `assets/` in the WebView project under `android/`. Signing material is private.

## License

The source code, documentation and fictional examples use the [MIT License](LICENSE).
