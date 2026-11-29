import { getLiveOdds } from "../api_football.ts";
import { getStrategyLogger } from "../../config/logger.ts";

export interface FulltimeGoalOdds {
  over15: number | null;
  over25: number | null;
}

const asNumber = (value: unknown): number | null => {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const handicapFromValue = (value: string): number | null => {
  const match = value.match(/(\d+(?:\.\d+)?)/);
  if (!match) {
    return null;
  }
  return Number.parseFloat(match[1]!);
};

const betPriority = (bet: unknown): number => {
  const betId = (bet as { id?: unknown }).id;
  const betName = String((bet as { name?: string }).name ?? "");
  if (
    (betId !== undefined && betId !== null && Number(betId) === 25) ||
    betName === "Match Goals"
  ) {
    return 0;
  }
  if (
    (betId !== undefined && betId !== null && Number(betId) === 36) ||
    betName === "Over/Under Line"
  ) {
    return 1;
  }
  return 2;
};

const findOverUnderOdd = (bets: unknown[], handicap: number): number | null => {
  const sortedBets = [...bets].sort((a, b) => betPriority(a) - betPriority(b));
  for (const bet of sortedBets) {
    const betId = (bet as { id?: unknown }).id;
    const betName = String((bet as { name?: string }).name ?? "");
    const isFullTime =
      (betId !== undefined && betId !== null && Number(betId) === 25) ||
      betName === "Match Goals" ||
      (betId !== undefined && betId !== null && Number(betId) === 36) ||
      betName === "Over/Under Line";
    if (!isFullTime) {
      continue;
    }
    const values = (bet as { values?: unknown[] }).values ?? [];
    for (const v of values) {
      const val = v as { value?: string; odd?: string | number; handicap?: unknown };
      if (val.value !== "Over") {
        continue;
      }
      let h: number | null = null;
      if (val.handicap !== undefined && val.handicap !== null) {
        h = asNumber(val.handicap);
      } else {
        h = handicapFromValue(String(val.value ?? ""));
      }
      if (h === null || h !== handicap) {
        continue;
      }
      return asNumber(val.odd);
    }
  }
  return null;
};

export const fetchFulltimeGoalOdds = async (
  fixtureId: number,
): Promise<FulltimeGoalOdds> => {
  try {
    const odds = await getLiveOdds(fixtureId);
    const allBets = odds.flatMap((o) => o.odds ?? []);
    const result = {
      over15: findOverUnderOdd(allBets, 1.5),
      over25: findOverUnderOdd(allBets, 2.5),
    };
    getStrategyLogger().info(
      { fixtureId, over15: result.over15, over25: result.over25 },
      "fulltime goal odds resolved",
    );
    return result;
  } catch (exc) {
    getStrategyLogger().error(
      { err: exc, fixtureId },
      "fulltime goal odds lookup failed",
    );
    return { over15: null, over25: null };
  }
};
