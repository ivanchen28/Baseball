import type { PlateAppearance } from "./gameLog";

export interface Counts {
  PA: number;
  AB: number;
  /** RBI for a hitter, runs allowed for a pitcher. */
  R: number;
  H: number;
  "2B": number;
  "3B": number;
  HR: number;
  BB: number;
  K: number;
  HBP: number;
  SF: number;
  GIDP: number;
  /** Air outs, including sac flies. */
  AO: number;
  /** Ground outs, including double plays. */
  GO: number;
  outs: number;
}

export interface Line extends Counts {
  AVG: number;
  OBP: number;
  SLG: number;
  OPS: number;
  "BB%": number;
  "K%": number;
  ISO: number;
  "GO/AO": number;
  BABIP: number;
  wOBA: number;
  "OPS+": number;
  "wRC+": number;
  IP: number;
  ERA: number;
  WHIP: number;
  FIP: number;
  "BB/9": number;
  "K/9": number;
}

/** wOBA weights, as in the sheet's newest rows (Aug 3, 2026 on). Older rows weigh singles at 0.89. */
const WOBA = { walk: 0.69, hitByPitch: 0.73, single: 0.97, double: 1.27, triple: 1.61, homeRun: 2.08 };

export type Role = "batter" | "pitcher";

const noCounts = (): Counts => ({
  PA: 0,
  AB: 0,
  R: 0,
  H: 0,
  "2B": 0,
  "3B": 0,
  HR: 0,
  BB: 0,
  K: 0,
  HBP: 0,
  SF: 0,
  GIDP: 0,
  AO: 0,
  GO: 0,
  outs: 0,
});

/** Adds one plate appearance to a running count. */
function tally(c: Counts, pa: PlateAppearance) {
  c.PA++;
  c.R += pa.runs;
  switch (pa.outcome) {
    case "single":
      c.H++;
      break;
    case "double":
      c.H++;
      c["2B"]++;
      break;
    case "triple":
      c.H++;
      c["3B"]++;
      break;
    case "homeRun":
      c.H++;
      c.HR++;
      break;
    case "walk":
      c.BB++;
      break;
    case "hitByPitch":
      c.HBP++;
      break;
    case "strikeout":
      c.K++;
      c.outs++;
      break;
    case "sacFly":
      c.SF++;
      c.AO++;
      c.outs++;
      break;
    case "airOut":
      c.AO++;
      c.outs++;
      break;
    case "groundout":
      c.GO++;
      c.outs++;
      break;
    case "doublePlay":
      c.GIDP++;
      c.GO++;
      c.outs += 2;
      break;
  }
  c.AB = c.PA - c.BB - c.HBP - c.SF;
}

export function count(pas: readonly PlateAppearance[]): Counts {
  const c = noCounts();
  for (const pa of pas) tally(c, pa);
  return c;
}

/**
 * Rates come out as NaN or Infinity when there is nothing to divide by; the UI shows those as a dash.
 * The formulas and baselines are the ones from our spreadsheet.
 */
export const line = (pas: readonly PlateAppearance[]): Line => rates(count(pas));

function rates(c: Counts): Line {
  const { PA, AB, R, H, HR, BB, K, HBP, SF, AO, GO, outs } = c;
  const doubles = c["2B"];
  const triples = c["3B"];
  const singles = H - doubles - triples - HR;

  const AVG = H / AB;
  const OBP = (H + BB + HBP) / PA;
  // With no at-bats there are no total bases either: treat it as 0 so OPS still counts the walks.
  const SLG = AB === 0 ? 0 : (singles + 2 * doubles + 3 * triples + 4 * HR) / AB;
  const wOBA =
    (WOBA.walk * BB +
      WOBA.hitByPitch * HBP +
      WOBA.single * singles +
      WOBA.double * doubles +
      WOBA.triple * triples +
      WOBA.homeRun * HR) /
    (AB + BB + HBP);
  const IP = outs / 3;

  return {
    ...c,
    AVG,
    OBP,
    SLG,
    OPS: OBP + SLG,
    "BB%": BB / PA,
    "K%": K / PA,
    ISO: SLG - AVG,
    "GO/AO": GO / AO,
    BABIP: (H - HR) / (AB - K - HR + SF),
    wOBA,
    "OPS+": 100 * (OBP / 0.315 + SLG / 0.395 - 1),
    "wRC+": (((wOBA - 0.318) / 1.23 + 0.12) / 0.117) * 100,
    IP,
    ERA: (9 * R) / IP,
    WHIP: (H + BB) / IP,
    FIP: (13 * HR + 3 * (BB + HBP) - 2 * K) / IP + 3.2,
    "BB/9": (9 * BB) / IP,
    "K/9": (9 * K) / IP,
  };
}

/** OPS+ measured against our own games rather than MLB: 100 is the average of everyone who played. */
export function adjustedOpsPlus(player: Line, everyone: Line): number {
  return 100 * (player.OBP / everyone.OBP + player.SLG / everyone.SLG - 1);
}

/** The share of everyone's plate appearances a player needs to count as qualified, batting and pitching separately. */
export const QUALIFYING_SHARE = 0.15;
export const isQualified = (player: Counts, everyone: Counts) => player.PA >= everyone.PA * QUALIFYING_SHARE;

/** How many plate appearances a rolling value can cover. */
export const ROLLING_WINDOWS = [50, 100, 250] as const;
export type RollingWindow = (typeof ROLLING_WINDOWS)[number];
export const DEFAULT_ROLLING_WINDOW: RollingWindow = 100;

export type TrendMode = "cumulative" | "everyPa" | "rolling";

export interface TrendPoint {
  date: string;
  /** The player's plate appearance number on the year, in the role being plotted. */
  number: number;
  /** Null when there aren't enough plate appearances yet to fill the rolling window. */
  value: number | null;
}

/**
 * Cumulative: one point per game day the player took part in, using everything up to and including that day.
 * Every PA: the same running value, with one point per plate appearance.
 * Rolling: one point per plate appearance, using it and the ones just before it whatever day they came on.
 */
export function trend(
  pas: readonly PlateAppearance[],
  role: Role,
  player: string,
  stat: keyof Line,
  mode: TrendMode,
  rollingWindow: RollingWindow = DEFAULT_ROLLING_WINDOW,
): TrendPoint[] {
  const own = pas.filter((pa) => pa[role] === player);
  const points: TrendPoint[] = [];
  const soFar = noCounts();
  own.forEach((pa, i) => {
    const { date, number: numbers } = pa;
    const number = numbers[role];
    const end = i + 1;
    if (mode === "rolling") {
      const full = end >= rollingWindow;
      points.push({ date, number, value: full ? line(own.slice(end - rollingWindow, end))[stat] : null });
    } else {
      tally(soFar, pa);
      if (mode === "cumulative" && own[end]?.date === date) return; // not the last plate appearance of the day
      points.push({ date, number, value: rates(soFar)[stat] });
    }
  });
  // Some averages don't exist yet, like the AVG of a batter who has only walked.
  return points.map((point) => (Number.isFinite(point.value) ? point : { ...point, value: null }));
}
