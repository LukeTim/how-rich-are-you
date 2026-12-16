/**
 * Composition root: the only place that knows which concrete pieces make up
 * the app. Everything else receives its collaborators.
 */
import { createComparisons, createRegionalBreakdowns } from './comparisons/catalogue.js';
import { ComparisonEngine } from './comparisons/ComparisonEngine.js';
import { TAX_RULES } from './config/taxRules.js';
import { loadOnsData } from './data/loadOnsData.js';
import { loadMapShapes } from './data/loadMapShapes.js';
import { householdTakeHome } from './domain/takeHome.js';
import { App } from './ui/App.js';
import { FactsView } from './ui/FactsView.js';
import { HeadlineView } from './ui/HeadlineView.js';
import { HouseholdIncomeFields } from './ui/HouseholdIncomeFields.js';
import { ProfileForm } from './ui/ProfileForm.js';
import { RegionMap } from './ui/RegionMap.js';
import { REGION_MAP_CONFIGS, SECTION_CONFIGS } from './ui/sections.js';
import { SectionView } from './ui/SectionView.js';
import { SourcesView } from './ui/SourcesView.js';

const DATA_URL = new URL('../data/ons-snapshot.json', import.meta.url);
const MAP_URL = new URL('../data/uk-regions.json', import.meta.url);
const LOCAL_MAP_URL = new URL('../data/gb-local-authorities.json', import.meta.url);

async function main() {
  const [data, shapes] = await Promise.all([
    loadOnsData(DATA_URL),
    loadMapShapes(MAP_URL).catch((error) => {
      console.warn(error); // the rest of the app works without the map
      return null;
    }),
  ]);
  const regionMap = shapes && new RegionMap(document.querySelector('#region-map'), { shapes, configs: REGION_MAP_CONFIGS });

  const sections = new Map(
    SECTION_CONFIGS.map((config) => [config.id, new SectionView(document.querySelector(`[data-section="${config.id}"]`), config)]),
  );

  const form = document.querySelector('#profile');
  const householdIncome = new HouseholdIncomeFields(form, (household) => householdTakeHome(household, TAX_RULES));

  new App({
    engine: new ComparisonEngine(createComparisons(data)),
    form: new ProfileForm(form, householdIncome),
    headline: new HeadlineView(document.querySelector('#headline'), SECTION_CONFIGS),
    sections,
    regions: regionMap && { breakdowns: createRegionalBreakdowns(data), view: regionMap },
  }).start();

  // Local authorities are only needed once a region is opened, so they load after everything else.
  if (regionMap) loadMapShapes(LOCAL_MAP_URL).then((local) => regionMap.addLocalAreas(local), console.warn);

  new FactsView(document.querySelector('#facts')).render(data);
  new SourcesView(document.querySelector('#sources')).render(data, TAX_RULES);
}

main().catch((error) => {
  console.error(error);
  const message = document.querySelector('#load-error');
  message.textContent = `Sorry — the ONS figures could not be loaded. ${error.message}`;
  message.hidden = false;
});
