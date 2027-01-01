# BailsUp

A free cricket scoring app for club, gully and friendly matches. It runs in the browser on a phone, tablet or computer, needs no account, and works without internet once it has been opened.

**Open the app:** https://ganeshnikat.github.io/BailsUp/

## Contents

- [Quick start](#quick-start)
- [App flow](#app-flow)
- [Features](#features)
- [How to use it](#how-to-use-it)
  - [1. Set up a match](#1-set-up-a-match)
  - [2. Toss](#2-toss)
  - [3. Choose batters and bowler](#3-choose-batters-and-bowler)
  - [4. Score each ball](#4-score-each-ball)
  - [5. Wickets](#5-wickets)
  - [6. Fix a mistake](#6-fix-a-mistake)
  - [7. End of an innings](#7-end-of-an-innings)
  - [8. Result and sharing](#8-result-and-sharing)
  - [9. Super over](#9-super-over)
  - [10. Series](#10-series)
  - [11. Past matches, saved teams and backup](#11-past-matches-saved-teams-and-backup)
- [Install it and use it offline](#install-it-and-use-it-offline)
- [Scoring rules the app follows](#scoring-rules-the-app-follows)
- [Where your data is kept](#where-your-data-is-kept)
- [Common questions](#common-questions)
- [For developers](#for-developers)

## Quick start

1. Open the app and enter the two team names.
2. Set the overs and the players per side.
3. Tap **Continue to toss**, flip the coin, then tap **Start match**.
4. Tap the runs for every ball.
5. When the match ends, tap **Share scorecard**.

Player names are optional. Without them the app keeps the team score only. With them you also get batting and bowling figures.

## App flow

```mermaid
flowchart TD
    A[New match: teams, overs, players] --> B[Toss]
    B --> C[Choose batters and bowler]
    C --> D[Score each ball]
    D -->|Over ends or wicket falls| C
    D -->|First innings ends| E[Start second innings]
    E --> C
    D -->|Second innings ends| F[Result and scorecard]
    D -->|Rain or other reason| G[Abandon: no result]
    G --> F
    F -->|Match tied| H[Super over]
    H --> F
    F -->|Series has more matches| I[Start next match]
    I --> C
    F --> J[Share scorecard]
    F -->|New match| K[Saved to Past matches]
    K --> A
```

The "Choose batters and bowler" step is skipped when no player names are entered.

## Features

**Scoring**
- Dot, 1, 2, 3, 4, 6, and **5 / other** for 5, 7, 8, 9, 10 or 11 runs
- Wides, no-balls, byes and leg byes, including byes and leg byes off a no-ball
- Six ways to be out: bowled, caught, LBW, run out, stumped and hit wicket
- Strike changes automatically on odd runs and at the end of an over
- Free hit reminder after a no-ball
- Retired hurt, with the option to come back later
- Undo, ball by ball, as far back as you need
- Accidental double taps are ignored

**Match types**
- 1 to 50 overs, and 1 to 30 players per side
- A single match or a series of up to 15 matches
- Chase-only mode, when you only need to score the second innings
- Last player bats alone, on or off
- Your own run values for wides and no-balls
- Overs limit per bowler
- Super over after a tie, repeated if that is tied too
- Abandoned matches recorded as no result

**Figures and sharing**
- Live run rate, target, runs needed and required rate
- Batting: runs, balls, fours, sixes, strike rate and how out
- Bowling: overs, maidens, runs, wickets and economy
- Extras, and every over ball by ball
- Live view with commentary, milestones and hat-tricks
- Suggested player of the match and player of the series, which you can change
- Top run scorers and wicket takers across a series
- Scorecard shared as a picture or as text

**Keeping your data**
- Saved after every ball, so you can close the app and carry on later
- Past matches you can reopen, share or finish
- Saved teams, so you type the names only once
- Backup to a file, and restore on the same or another device

**Ease of use**
- Works offline and can be added to the home screen
- Light and dark mode, following the device setting
- Keeps the screen on while scoring, where the browser allows it

## How to use it

### 1. Set up a match

On **New match**:

1. Type the names of **Team A** and **Team B**.
2. Add players if you want individual figures:
   - Type a name and tap **Add**, or press Enter.
   - To add several at once, paste a list with one name per line, or separate the names with commas.
   - Use **Edit** or **Delete** beside a name to change it.
   - If you have played before, choose **Use a saved team** to fill in the team and its players.
3. Set **Overs per innings**, or tap 5, 6, 10 or 20.
4. Check **Players per side**. It follows the number of names you add, unless you set it yourself.
5. Open **Match rules** if you need to change any of these:

| Setting | What it does | Starts as |
|---|---|---|
| Matches in series | Number of matches between the two teams | 1 |
| Runs for a wide | Runs added for each wide | 1 |
| Runs for a no-ball | Runs added for each no-ball | 1 |
| Overs limit per bowler | Most overs one bowler can bowl. Needs player names | None |
| Last player bats alone | The last batter carries on without a partner | On |
| Free hit after a no-ball | Shows a reminder and allows only a run out | On |
| Chasing only: target | Skips the first innings and starts the chase | None |

6. Tap **Continue to toss**. If something is missing or wrong, a message says what to change.

### 2. Toss

1. Choose which team calls, and **Heads** or **Tails**.
2. Tap **Flip coin**.
3. The winner chooses **Bat** or **Bowl**.
4. Tap **Start match**.

Already had a real toss? Skip the coin and choose the team under **Batting first**.

### 3. Choose batters and bowler

With player names entered, the app asks who is on strike, who is the non-striker and who is bowling. It asks again after a wicket and at the end of each over.

- The bowler of the last over is not offered, because nobody can bowl two overs in a row.
- With an overs limit, each bowler shows overs used, such as "(1 of 2)".
- If you close the list, tap **Choose players** to open it again.

To change someone during an over, open **Change batter or bowler**. You can also tap **Swap strike** there.

### 4. Score each ball

| What happened | What to tap |
|---|---|
| No run | **Dot** |
| Runs off the bat | **1**, **2**, **3**, **4** or **6** |
| 5 runs, or more than 6 | **5 / other**, then the number |
| Wide | **Wide**, then the extra runs taken (**Dot** for none) |
| No-ball | **No ball**, then the runs off the bat (**Dot** for none) |
| Byes off a no-ball | **No ball**, then **Bye** or **Leg bye**, then the runs |
| Byes | **Bye**, then the runs |
| Leg byes | **Leg bye**, then the runs |

For wides and no-balls, tap only the runs actually taken. The app adds the penalty run itself.

A short message above the buttons says what to tap next. Tapped Wide, No ball, Bye or Leg bye by mistake? Tap it again to cancel.

The circles show the current over. Dashed circles are the balls still to come.

### 5. Wickets

**With player names**

1. Tap **Wicket**. For a wicket on a wide or no-ball, tap **Wide** or **No ball** first.
2. Choose how the batter was out.
3. Choose the fielder for a catch, stumping or run out.
4. For a run out, also choose who is out and the runs completed.
5. Tap **Save wicket**, then choose the next batter.

**Without player names**

Tap **Wicket**, then the runs taken (**Dot** for none). Tap **Wide** or **No ball** first if it was one.

**Retired hurt**

Open **Change batter or bowler** and tap **Striker retired hurt** or **Non-striker retired hurt**. The player stays in the batter list marked "(retired hurt)", so they can be chosen again later.

### 6. Fix a mistake

- **Undo** removes the last ball. Tap it again to go further back.
- Undo also reverses a retirement, an ended innings, an abandoned match and a finished match. From the summary, tap **Back to scoring** first.
- To correct a name, open **Match options**, then **Edit player names**. Scores stay with the right player.

An abandoned super over cannot be brought back.

### 7. End of an innings

An innings ends by itself when the overs are finished, the team is all out, or the target is reached. Tap **Start second innings** to continue.

Under **Match options** you can also:

- **End innings** early, for example after a declaration
- **Abandon (no result)**, for example when it rains

### 8. Result and sharing

The summary opens when the match ends. From there you can:

- **Share scorecard** as a picture, for WhatsApp and other apps. Where sharing is not available, it downloads instead
- **Share as text**, or copy the text where sharing is not available
- Change the **Player of the match**. The suggestion gives 1 point per run and 20 per wicket
- Open **Match details** for every over
- Go **Back to scoring** to fix something
- Start a **New match**, which saves this one to Past matches

### 9. Super over

1. When a match is tied, the summary shows **Play super over**. You can also leave it as a tie.
2. Each side gets one over and two wickets. The team that batted second goes first.
3. If the super over is tied as well, you can play another.

The winner is given the match. Super over runs and wickets do not count towards player figures or awards.

### 10. Series

1. Set **Matches in series** under Match rules before you start.
2. After each match, choose who bats first and tap **Start next match**.
3. The summary shows wins, ties, no results, and the top run scorers and wicket takers.
4. After the last match you can choose the **Player of the series**.

### 11. Past matches, saved teams and backup

Open the **Past matches** tab on the first screen.

- **Past matches:** tap **Open** to view, share or carry on with a match. A match is saved here when you tap **New match**.
- **Saved teams:** a team is saved when you start a match with its player names. It keeps the last line-up used. Teams still called "Team A" or "Team B" are not saved.
- **Save backup file:** downloads your past matches and saved teams. The match in progress is not included until you tap **New match**.
- **Restore from file:** adds anything missing. It never replaces what is already on the device.

**Live view** shows the score, both batters, the bowler and the commentary. It is on the scoring screen, and appears beside the scoring buttons on a wide screen.

## Install it and use it offline

Open the app once with internet and wait for "Ready to use offline on this device" on the first screen. After that it opens with no signal.

- **Android (Chrome):** open the menu, then tap **Add to Home screen** or **Install app**.
- **iPhone (Safari):** tap **Share**, then **Add to Home Screen**.

When a new version is released, the app downloads it the next time it is opened online and shows it the time after that.

## Scoring rules the app follows

- Six legal balls make an over. Wides and no-balls are bowled again.
- A wide or no-ball counts against the bowler. Byes and leg byes do not.
- Byes and leg byes off a no-ball count as byes and leg byes. The bowler is charged only for the no-ball.
- Only a run out is allowed off a no-ball.
- Off a wide, only run out, stumped and hit wicket are allowed.
- On a free hit, only a run out is allowed. A wide does not use up the free hit. Without player names the app shows a reminder only.
- A run out is not credited to the bowler.
- Part of an over counts as a whole over towards the overs limit. If nobody else can bowl, the limit is relaxed so the match can continue.

It does not include DLS or other rain-adjusted targets, or powerplay field limits.

## Where your data is kept

Everything stays in the browser on your device. There is no account and nothing is sent to a server.

- Clearing the browser's site data deletes your matches.
- Safari on iPhone can clear a website's data after about a week without use. Add the app to the home screen and save a backup now and then.
- Matches do not move between devices by themselves. Use backup and restore.

## Common questions

**Can other people follow the score on their own phones?**
Not at the moment. Live view works only on the device that is scoring. You can share the scorecard at any time after the match.

**The run buttons are greyed out. Why?**
The batters or bowler have not been chosen, the wicket form is open, or the innings is over.

**Why does a bowler not appear in the list?**
They bowled the last over, or have reached the overs limit.

**I added one player and "Players per side" became 1. Is that right?**
Yes. It follows the names you add. Add the rest, or type the number yourself.

**I updated the site but my phone shows the old version.**
Open the app twice while online.

**Can I use it in two tabs?**
Yes. Both tabs follow the same match.

## For developers

Plain HTML, CSS and JavaScript, with no build step and no dependencies.

| File | Purpose |
|---|---|
| `index.html` | Every screen of the app |
| `style.css` | Design, light and dark mode, and animations |
| `app.js` | Scoring, saving, sharing and screens |
| `sw.js` | Offline support |
| `manifest.webmanifest` | Home screen name, icon and colours |
| `icon-192.png`, `icon-512.png` | App icons |

**Run it on your computer.** Opening `index.html` directly is enough to try the scoring. Offline use needs a web server:

```
python -m http.server 8000
```

Then open http://localhost:8000.

**Publish it with GitHub Pages.** Upload all the files above together to the main folder of the repository. Offline use will not turn on if one is missing. If you add a file that the app needs, add it to the `FILES` list in `sw.js` too.

**How a match is stored.** Every ball is added to a log, and scores, figures and results are worked out from that log each time. That is what keeps Undo and saved matches accurate. The browser's local storage holds three items: `cricketMatch.v3` (current match), `cricketPast.v1` (past matches) and `cricketTeams.v1` (saved teams). Keep these names, or existing users will lose sight of their matches.

**Live link (switched off).** `app.js` contains code to share a live score through a Firebase Realtime Database. It stays hidden while `LIVE_DB` is empty. Before turning it on, set database rules that stop viewers from reading the scorer's write key.
