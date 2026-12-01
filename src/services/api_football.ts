const API_FOOTBALL_BASE_URL = "https://v3.football.api-sports.io";

import { getStrategyLogger } from "../config/logger.ts";

export interface ApiFootballFixture {
  fixture: { id: number; date: string; status: { short: string; elapsed?: number | null } };
  league: { id: number; name: string; country: string };
  teams: { home: { id: number; name: string }; away: { id: number; name: string } };
  goals: { home: number | null; away: number | null };
  score: {
    halftime: { home: number | null; away: number | null };
    fulltime: { home: number | null; away: number | null };
  };
  direttaMatch?: import("../scraper/models.ts").Match;
}

const apiKey = (): string => process.env.API_FOOTBALL_KEY ?? "";

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

const httpGet = async (path: string): Promise<unknown> => {
  const maxRetries = 3;
  let lastError: unknown = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const res = await fetch(`${API_FOOTBALL_BASE_URL}${path}`, {
      headers: { "x-apisports-key": apiKey() },
    });
    if (res.status === 429) {
      await res.text();
      const retryAfter = res.headers.get("retry-after");
      const wait = retryAfter ? Number.parseInt(retryAfter, 10) * 1000 : Math.min(1000 * 2 ** attempt, 15000);
      lastError = new Error(`API-Football rate limited (429), retry ${attempt + 1}/${maxRetries + 1} after ${wait}ms`);
      await sleep(wait);
      continue;
    }
    if (!res.ok) {
      lastError = new Error(`API-Football ${res.status}`);
      throw lastError;
    }
    const text = await res.text();
    return JSON.parse(text);
  }
  throw lastError;
};

export const listTodayFixtures = async (date: string): Promise<ApiFootballFixture[]> => {
  const season = process.env.API_FOOTBALL_CURRENT_SEASON ?? "2026";
  const data = (await httpGet(`/fixtures?date=${date}&season=${season}&timezone=Europe/Rome`)) as { response?: ApiFootballFixture[] };
  return data.response ?? [];
};

export interface ApiFootballOddValue {
  value: string;
  odd: string | number;
  handicap: string | number;
  main?: boolean;
  suspended?: boolean;
}

export interface ApiFootballBet {
  id: number;
  name: string;
  values: ApiFootballOddValue[];
}

export interface ApiFootballOdd {
  fixture: { id: number; status: { long: string; elapsed: number; seconds: string } };
  league: { id: number; season: number };
  teams: { home: { id: number; goals: number }; away: { id: number; goals: number } };
  status: { stopped: boolean; blocked: boolean; finished: boolean };
  update: string;
  odds: ApiFootballBet[];
}

export const getLiveOdds = async (fixtureId: number): Promise<ApiFootballOdd[]> => {
  try {
    const data = (await httpGet(`/odds/live?fixture=${fixtureId}`)) as { response?: ApiFootballOdd[] };
    const odds = data.response ?? [];
    getStrategyLogger().info(
      { fixtureId, odds },
      "api-football live odds response",
    );
    return odds;
  } catch {
    return [];
  }
};

export interface ApiFootballEvent {
  time: { elapsed: number | null; extra: number | null };
  team: { id: number; name: string };
  player: { id: number | null; name: string | null };
  assist: { id: number | null; name: string | null };
  type: string;
  detail: string;
}

export const getFixtureEvents = async (fixtureId: number): Promise<ApiFootballEvent[]> => {
  try {
    const data = (await httpGet(`/fixtures/events?fixture=${fixtureId}`)) as { response?: ApiFootballEvent[] };
    return data.response ?? [];
  } catch {
    return [];
  }
};

export const listLiveFixtures = async (): Promise<ApiFootballFixture[]> => {
  try {
    const data = (await httpGet("/fixtures?live=all")) as { response?: ApiFootballFixture[] };
    return data.response ?? [];
  } catch {
    return [];
  }
};
