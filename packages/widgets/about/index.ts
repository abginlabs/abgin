// Written by scripts/build.ts from the files in this folder.
import type { About } from "./types.ts";
import number from "./number.ts";
import numberBefore from "./number-before.ts";
import numberBig from "./number-big.ts";
import numberCounter from "./number-counter.ts";
import numberFour from "./number-four.ts";
import numberTrio from "./number-trio.ts";
import gauge from "./gauge.ts";
import gaugeNeedle from "./gauge-needle.ts";
import gaugeScale from "./gauge-scale.ts";
import gaugeTicks from "./gauge-ticks.ts";
import goal from "./goal.ts";
import goalClimb from "./goal-climb.ts";
import goalWater from "./goal-water.ts";
import goalWay from "./goal-way.ts";
import goalWeek from "./goal-week.ts";
import levels from "./levels.ts";
import levelsBatteries from "./levels-batteries.ts";
import levelsTiles from "./levels-tiles.ts";
import rings from "./rings.ts";
import ringsArches from "./rings-arches.ts";
import ringsBars from "./rings-bars.ts";
import ringsPills from "./rings-pills.ts";
import trend from "./trend.ts";
import trendCandles from "./trend-candles.ts";
import trendEdge from "./trend-edge.ts";
import trendRange from "./trend-range.ts";
import trendTwo from "./trend-two.ts";
import trendWatch from "./trend-watch.ts";
import bars from "./bars.ts";
import barsHours from "./bars-hours.ts";
import barsMirror from "./bars-mirror.ts";
import barsPairs from "./bars-pairs.ts";
import barsStacked from "./bars-stacked.ts";
import barsTracks from "./bars-tracks.ts";
import breakdown from "./breakdown.ts";
import breakdownBlocks from "./breakdown-blocks.ts";
import breakdownDonut from "./breakdown-donut.ts";
import breakdownDots from "./breakdown-dots.ts";
import funnel from "./funnel.ts";
import funnelFlow from "./funnel-flow.ts";
import funnelStairs from "./funnel-stairs.ts";
import heatMap from "./heat-map.ts";
import heatMapClock from "./heat-map-clock.ts";
import heatMapMonth from "./heat-map-month.ts";
import heatMapYear from "./heat-map-year.ts";
import ranking from "./ranking.ts";
import rankingBoard from "./ranking-board.ts";
import rankingBubbles from "./ranking-bubbles.ts";
import rankingPodium from "./ranking-podium.ts";
import list from "./list.ts";
import activity from "./activity.ts";
import agenda from "./agenda.ts";
import alert from "./alert.ts";
import checklist from "./checklist.ts";
import inbox from "./inbox.ts";
import serviceStatus from "./service-status.ts";
import tracker from "./tracker.ts";
import analogClock from "./analog-clock.ts";
import countdown from "./countdown.ts";
import digitalClock from "./digital-clock.ts";
import month from "./month.ts";
import worldClocks from "./world-clocks.ts";
import weather from "./weather.ts";
import sunMoon from "./sun-moon.ts";
import photo from "./photo.ts";
import memo from "./memo.ts";
import player from "./player.ts";
import story from "./story.ts";
import quickActions from "./quick-actions.ts";
import people from "./people.ts";
import switches from "./switches.ts";

export const ABOUTS = {
  number,
  "number-before": numberBefore,
  "number-big": numberBig,
  "number-counter": numberCounter,
  "number-four": numberFour,
  "number-trio": numberTrio,
  gauge,
  "gauge-needle": gaugeNeedle,
  "gauge-scale": gaugeScale,
  "gauge-ticks": gaugeTicks,
  goal,
  "goal-climb": goalClimb,
  "goal-water": goalWater,
  "goal-way": goalWay,
  "goal-week": goalWeek,
  levels,
  "levels-batteries": levelsBatteries,
  "levels-tiles": levelsTiles,
  rings,
  "rings-arches": ringsArches,
  "rings-bars": ringsBars,
  "rings-pills": ringsPills,
  trend,
  "trend-candles": trendCandles,
  "trend-edge": trendEdge,
  "trend-range": trendRange,
  "trend-two": trendTwo,
  "trend-watch": trendWatch,
  bars,
  "bars-hours": barsHours,
  "bars-mirror": barsMirror,
  "bars-pairs": barsPairs,
  "bars-stacked": barsStacked,
  "bars-tracks": barsTracks,
  breakdown,
  "breakdown-blocks": breakdownBlocks,
  "breakdown-donut": breakdownDonut,
  "breakdown-dots": breakdownDots,
  funnel,
  "funnel-flow": funnelFlow,
  "funnel-stairs": funnelStairs,
  "heat-map": heatMap,
  "heat-map-clock": heatMapClock,
  "heat-map-month": heatMapMonth,
  "heat-map-year": heatMapYear,
  ranking,
  "ranking-board": rankingBoard,
  "ranking-bubbles": rankingBubbles,
  "ranking-podium": rankingPodium,
  list,
  activity,
  agenda,
  alert,
  checklist,
  inbox,
  "service-status": serviceStatus,
  tracker,
  "analog-clock": analogClock,
  countdown,
  "digital-clock": digitalClock,
  month,
  "world-clocks": worldClocks,
  weather,
  "sun-moon": sunMoon,
  photo,
  memo,
  player,
  story,
  "quick-actions": quickActions,
  people,
  switches,
} as const satisfies Readonly<Record<string, About>>;
export type WidgetName = keyof typeof ABOUTS;
export type { About, Follow, Setting } from "./types.ts";
