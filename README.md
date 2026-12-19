# How rich are you?

Compare your pay, household income and wealth with the rest of the UK, using official
figures from the Office for National Statistics (ONS), with one table from the Department
for Work and Pensions (DWP) to place household incomes by region. Plain JavaScript: no
frameworks, no dependencies. Needs Node 20 or later.

```bash
npm start            # serve the app at http://localhost:8080
npm run update-data  # download the latest releases into data/ons-snapshot.json
npm run update-map   # download the latest boundaries into data/uk-regions.json and data/gb-local-authorities.json
npm test             # run the tests
```

Everything you type stays in your browser. The app is hosted on GitHub Pages at
https://luketim.github.io/how-rich-are-you/, published from the `main` branch.

## What it compares

| Section | Your figure | Compared with | Source |
|---|---|---|---|
| Pay | Gross annual salary | All UK employees; full-time or part-time employees; your age group; your region; on the map, each local authority in Great Britain | Annual Survey of Hours and Earnings (ASHE) tables 1, 6 and 8 — *Annual pay, gross* |
| Household income | Household take-home income, given directly or worked out from each adult's salary | Everyone in the UK; people your age; people in your region | ONS *Effects of taxes and benefits on household income: disposable income estimate*; for regions, DWP *Households Below Average Income* table 3.2db |
| Wealth | Property + pensions + savings + possessions, minus debts | All households in Great Britain; households of people your age; your region | Wealth and Assets Survey, *Total wealth: wealth in Great Britain* |

It also shows the median, the thresholds for the top 10% and top 1%, how much more would
take you into the next bracket, and a few facts about inequality from the same releases.

A map of the UK's 12 regions and nations compares you with each one's typical (median)
resident, for pay, household income or wealth. Hover over a region, tap it or tab to it to
see the figures; otherwise the panel beside the map compares you with the UK as a whole
(Great Britain for wealth). With your figure entered, regions are coloured by where you would rank
there: blue where you are better off than the typical resident, red where you are worse
off, grey within the middle fifth. Without it, they are coloured by how each region's
typical figure compares with the national one. A table gives the same figures.

For pay, click or tap a region (or press Enter on it) to open it and see its local
authorities, coloured the same way: 350 councils across Great Britain, with figures for 346
of them for full-time pay and 293 for part-time pay. ONS publishes no local figures for
Northern Ireland, and none for household income or wealth below region. "All regions" or
Escape goes back.

## Where the data comes from

`npm run update-data` finds the newest release of each dataset, downloads the
spreadsheets, and extracts the figures into a single small file, `data/ons-snapshot.json`,
which the app loads. ONS releases are found through the JSON twin every ONS page has at
`<page>/data`; the DWP release through the GOV.UK content API (`/api/content/<page>`). The
snapshot in this folder was built on 15 December 2026 from:

- ASHE 2026 provisional (released October 2026), including table 8's local authorities
- Household disposable income, financial year ending 2025 (released October 2026)
- Households Below Average Income, financial year ending 2025 (DWP, released March 2026):
  regional figures averaged over 2022/23 to 2024/25
- Wealth and Assets Survey, April 2020 to March 2022 (released January 2025)

The download step runs in Node because the ONS file server does not allow browsers on
other sites to fetch its files.

A GitHub Action, `.github/workflows/update-data.yml`, runs both update scripts and the tests
on the 2nd of each month (or when started from the Actions tab). If anything changed beyond
the download date, it opens one pull request, from the `data-update` branch, listing the new
releases; merging it publishes them. `node scripts/describe-data-changes.js` prints the same
list locally. GitHub pauses scheduled workflows in a public repository after 60 days with no
commits, and emails a warning first; re-enable it from the Actions tab.

`npm run update-map` takes the newest boundaries from the
[ONS Open Geography Portal](https://geoportal.statistics.gov.uk/), in British National Grid
metres, and draws two maps:

- `data/uk-regions.json` (about 20 KB): England's regions and the UK's countries, from the
  ultra-generalised boundaries, with islets under 30 km² dropped, outlines simplified to
  within 900 m and Shetland moved into a box.
- `data/gb-local-authorities.json` (about 155 KB): each region of Great Britain on its own,
  with its local authorities, from the super-generalised local authority boundaries and the
  ONS lookup from English local authorities to regions. Each region is drawn as wide as the
  UK map, and its outlines are simplified to the same on-screen detail. The app loads this
  file after everything else.

Paths use relative coordinates, which keeps the files small. Built on 15 December 2026 from
the December 2025 region and country boundaries, the May 2026 local authority boundaries and
the 2025 lookup. Source: Office for National Statistics licensed under the Open Government
Licence v.3.0. Contains OS data © Crown copyright and database right 2026.

### Licence and credit

Every source is published under the
[Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/),
which allows the figures and boundaries to be copied, adapted and republished, here and on
the hosted page. It asks for two things: each publisher is credited with its own statement,
or the licence's default one, with a link to the licence where possible; and nothing
suggests official status or endorsement. ONS's
[terms](https://www.ons.gov.uk/help/termsandconditions) also need permission before a site
says it is associated with or endorsed by ONS. The page gives these credits, each linked to
the licence:

- ONS statistics and boundaries, in ONS's
  [wording](https://www.ons.gov.uk/methodology/geography/licences): "Source: Office for
  National Statistics licensed under the Open Government Licence v.3.0."
- Boundaries, under the map: "Contains OS data © Crown copyright and database right 2026."
- DWP figures and GOV.UK tax rates, which give no wording of their own: "Contains public
  sector information licensed under the Open Government Licence v3.0."

The masthead and the sources section say it is an independent tool, not made by,
associated with or endorsed by ONS or any other part of government, and that its rankings
and estimates are its own. The licence does not cover logos or crests; the page uses none.

## Method

ONS publishes distributions as percentile points (deciles, quartiles, band boundaries),
not individual records. The app treats them as follows:

- **Between published points** it interpolates in a straight line.
- **Above the highest published point** (the 90th percentile for pay and income) it fits a
  Pareto curve through the top two points. This is the standard model for top incomes,
  and the results agree with other sources: the top 1% of earners start at about £191,000.
  Charts fade this part of the line and label figures from it as estimates.
- **Pay by local authority.** ASHE table 8 lists each region and then the local
  authorities in it, which is where the app gets each authority's region. ONS withholds
  the percentiles it can't estimate reliably from a small sample, often the 80th and 90th,
  and part-time figures more often. So each authority's curve takes its region's shape and
  is rescaled to pass through every percentile published for the authority. Where your
  rank falls outside them, the map says it is an estimate.
- **Household income.** ONS publishes incomes equivalised with the modified OECD scale,
  rescaled so that a couple without children counts as 1: 0.67 for the first adult, 0.33
  for each other person aged 14 or over, and 0.2 for each child under 14. Rather than
  adjust your income, the app restates the whole distribution for a household the size of
  yours (multiplying it by your household's factor). Your rank is the same either way, but
  the chart, median and milestones then show amounts you can compare with what you earn.
  - **Take-home from pay.** You can give your household's take-home income, or each
    adult's salary before tax. Income tax is charged per person, not per household, so a
    single household total before tax can't be converted: £90,000 earned by one person
    takes home about £9,100 less than two people earning £45,000 each. The app applies the
    current tax year's income tax (Scottish rates in Scotland) and employee National
    Insurance to each salary, adds Child Benefit less any High Income Child Benefit Charge
    and any other income, and takes off council tax, which is what ONS counts as disposable
    income. It assumes employees under State Pension age with a standard tax code and no
    salary sacrifice. The rates live in `src/config/taxRules.js`; update them each April.
  - **By age**, ONS publishes the median for each age group (0 to 17, 18 to 24, ... 85 and
    over); the app scales the UK curve to pass through it.
  - **By region**, ONS publishes nothing, so the app uses DWP's table of the share of each
    region's people in each fifth of the UK income distribution (before housing costs,
    three-year average). The UK curve is rescaled so that each region crosses the UK's
    quintile boundaries (from ONS) at those shares.
- **Wealth** for all households combines the share of households in each wealth band, the
  quartiles within each band, and the overall quartiles. Wealth by age uses that age
  group's shares of the bands; wealth by region rescales the national curve so that it
  passes through the region's published quartiles. The survey covers Great Britain only,
  so there is no regional wealth comparison for Northern Ireland.

## Code structure

```
index.html, styles.css     the page; colours, type and spacing are tokens at the top of styles.css,
                           with dark-mode values alongside (system fonts only, nothing downloaded)
.github/workflows/         the monthly check for new ONS figures
src/
  main.js                  composition root: the only place that wires concrete classes together
  config/regions.js        UK regions and their ONS codes (shared with the data scripts)
  config/taxRules.js       this tax year's income tax, National Insurance and Child Benefit rates
  domain/                  pure logic, no DOM, no I/O
    Distribution.js        percentile model: interpolation, Pareto tail, rescaling
    bandedDistribution.js  band shares + within-band quartiles -> percentile points
    household.js           household-size (equivalence) factors
    takeHome.js            take-home income from pay: tax, National Insurance, Child Benefit
    profile.js, ageBands.js
  comparisons/
    DistributionComparison.js  ranks one of your measures within a population
    measures.js            what of yours is compared (pay, household income, wealth)
    catalogue.js           the list of comparisons: add one here, nothing else changes
    RegionalBreakdown.js   one measure across every region (and local authority, for pay), for the map
    ComparisonEngine.js    runs whichever comparisons apply to your profile
  data/                    wraps each section of the snapshot as Population objects
  ui/                      views (form, headline, sections, chart, region map, facts, sources) and formatting
    RegionMap.js           the map: measures, regions, opening a region, detail panel, legend, table
    MapLayer.js            one level of the map (regions, or one region's local authorities) as SVG
scripts/
  update-data.js           CLI: fetch, extract, write the snapshot
  update-map.js            CLI: fetch, simplify and project the region and local authority boundaries
  describe-data-changes.js CLI: what changed in data/ since a commit, ignoring the download date
  sources.js               which datasets each snapshot section needs, and its extractor
  WorkbookFetcher.js       finds a dataset's newest release, downloads and opens it
  publishers/              ONS website, GOV.UK and ONS Geoportal clients, each finding releases its own way
  extractors/              turn ONS and DWP spreadsheet tables into plain data
  lib/                     dependency-free ZIP, XLSX and ODS readers; a polite HTTP client; geometry;
                           compact JSON for the data files; describing data changes
  serve.js                 static file server for local use
test/                      node:test suites, including one against the committed snapshot
```

Design notes, following SOLID:

- **Single responsibility.** Fetching, unzipping, spreadsheet parsing, table extraction,
  statistical modelling, comparison and rendering each live in their own module.
- **Open/closed.** A new comparison is one entry in `comparisons/catalogue.js`; a new data
  section is one entry in `scripts/sources.js` plus its extractor. A new publisher is a
  client with `latestRelease` and `download`; a new spreadsheet format is a reader in
  `lib/openWorkbook.js`. The engine, pipeline and views do not change. The comparisons
  and the region map share one definition of who you are compared with in each region,
  so the two always agree.
- **Liskov substitution.** Every comparison is a `DistributionComparison`, every population
  has the same `{ label, distribution, period, sources, note? }` shape, and XLSX and ODS
  workbooks offer the same `sheetNames`/`sheet(name)` interface, so the code using them
  never asks which kind it has.
- **Interface segregation.** Comparisons only need `percentileOf`/`valueAt`; views only
  receive result objects, never the data layer.
- **Dependency inversion.** Dependencies are passed in through constructors: comparisons
  get their populations, `App` gets its engine and views, the fetcher gets its publisher
  clients and the clients get their HTTP client. The take-home calculator gets the tax
  rules, and the form gets the calculator. Tests use the same seams, with in-memory
  workbooks, fake HTTP and stub data objects.
