import { EarningsData } from './EarningsData.js';
import { HouseholdIncomeData } from './HouseholdIncomeData.js';
import { WealthData } from './WealthData.js';

/** Wraps a parsed ONS snapshot (see scripts/update-data.js) in its data-access objects. */
export function createOnsData(snapshot) {
  return Object.freeze({
    generatedAt: snapshot.generatedAt,
    earnings: new EarningsData(snapshot.earnings),
    householdIncome: new HouseholdIncomeData(snapshot.householdIncome),
    wealth: new WealthData(snapshot.wealth),
    sources: [snapshot.earnings, snapshot.householdIncome, snapshot.wealth].flatMap((section) => section.sources),
  });
}

export async function loadOnsData(url, fetchImpl = globalThis.fetch) {
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error(`Could not load ONS data (${url}): HTTP ${response.status}`);
  return createOnsData(await response.json());
}
