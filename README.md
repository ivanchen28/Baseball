# Basedball

Stats for our 3- to 4-player mini baseball games: a trend chart plus batting and pitching tables, filterable by year, date, player and split.

## Run it

```bash
npm install
npm run dev
```

`npm test` checks the calculations against `totals.csv`, and `npm run build` writes the site to `dist/`.

## Add a game

Add the day's four rows to `inputs.csv` and push. The site calculates everything from that file; `totals.csv` is only used by the tests, which compare whichever game days it contains.

If it wasn't at Aldergrove, also add the date to `AWAY_GAMES` in `src/locations.ts`, since the log doesn't record where we played.

A new year's games go in the same file. The year appears in the Year dropdown by itself, and the site opens on the latest one. Plate appearance numbers and periods start over with it.

An outcome code or run value the site can't read fails the tests, with its date and column, before anything is deployed.

## Deploy

Pushing to `main` runs `.github/workflows/deploy.yml`, which tests, builds and publishes to GitHub Pages. Turn it on once in the GitHub repo under **Settings → Pages → Source: GitHub Actions**.

## How stats are calculated

Formulas are in `src/stats.ts`. A few choices worth knowing:

- **AO** (air outs) counts `FO`, `Fly`, `LO`, `Pop` and `SF`. `totals.csv` leaves out the 18 outs logged as `Fly`, so AO and GO/AO differ slightly from it.
- **GO** (ground outs) counts `GO` and `GIDP`. A double play is two outs for innings pitched.
- **wOBA** (and wRC+, which is built on it) weighs singles at 0.97, as the newest daily rows in `totals.csv` do. Its season rows and the days before August 3 use 0.89, so those come out lower there.
- **Gold** marks the best value in each table column: the lowest for stats that are bad to pile up (`LOWER_IS_BETTER` in `src/columns.ts`), otherwise the highest. Only qualified players can get it, meaning at least 15% of everyone's plate appearances with the current filters, counted separately for batting and pitching (`QUALIFYING_SHARE` in `src/stats.ts`). Other rows are slightly muted.
- **W** goes to the pitcher who gave up the fewest runs that day and **L** to the one who gave up the most. If the fewest is a tie, everyone level gets a **WT** instead, and the total counts that day once, so W and WT add up to the number of game days. If the most is a tie, nobody gets the L. Only innings every pitcher got to are compared, and anyone with fewer than three is left out. Innings we stopped before the third out count as whole ones. They cover whole days, so splits within a game show a dash. The rules are in `src/decisions.ts`.
- **aOPS+** compares a player with everyone who played within the selected dates and split, including players who aren't selected.
- **Splits** rely on details the log leaves out, so `src/situations.ts` works them out from the plays. A pitcher's turn lasts three outs. A new inning starts when someone who already pitched in the current one pitches again. Runners on base are everyone who reached, minus runs scored and double plays. Batting order is a batter's place among those facing that pitcher that inning.
- **To PA** is the same running value as To date, with a point for every plate appearance instead of every game day. Averages swing wildly at first, so the chart's height ignores each player's first 25 plate appearances and the line can run off the edge there.
- **Rolling** values use a player's latest 100 plate appearances inside the selected date range (or 50 or 250, from the chart's settings menu), with one point per plate appearance. They only apply to averages: counting stats always show running totals. Players are lined up by game day: each day is as wide as the busiest player's plate appearances, and everyone else is centred in it. Turn that off in the same menu to plot by plate appearance number on the year instead. The faint dotted lines are each player's average over the full season, within the split if there is one, whatever dates are selected.
