/**
 * Income tax, employee National Insurance and Child Benefit for the current
 * tax year, as published on GOV.UK (see `sources`). Update these each April;
 * nothing else needs to change.
 *
 * Income tax bands are on taxable income, i.e. income above the Personal
 * Allowance, so they stay right when the allowance is tapered away. GOV.UK
 * quotes them with the allowance added back on, as noted beside each one.
 */

const freezeDeep = (value) => {
  if (value && typeof value === 'object') Object.values(value).forEach(freezeDeep);
  return Object.freeze(value);
};

const WEEKS_A_YEAR = 52;

export const TAX_RULES = freezeDeep({
  taxYear: '2026/27',

  /** Shrinks by £1 for every £2 of income over £100,000: none left from £125,140. */
  personalAllowance: { amount: 12_570, taperFrom: 100_000, taperRate: 0.5 },

  incomeTax: {
    /** England, Wales and Northern Ireland. */
    rest: [
      { from: 0, rate: 0.2 }, //        basic:      £12,571 to £50,270
      { from: 37_700, rate: 0.4 }, //   higher:     £50,271 to £125,140
      { from: 125_140, rate: 0.45 }, // additional: over £125,140
    ],
    scotland: [
      { from: 0, rate: 0.19 }, //       starter:      £12,571 to £16,537
      { from: 3_967, rate: 0.2 }, //    basic:        £16,538 to £29,526
      { from: 16_956, rate: 0.21 }, //  intermediate: £29,527 to £43,662
      { from: 31_092, rate: 0.42 }, //  higher:       £43,663 to £75,000
      { from: 62_430, rate: 0.45 }, //  advanced:     £75,001 to £125,140
      { from: 125_140, rate: 0.48 }, // top:          over £125,140
    ],
  },

  /** Employees' Class 1 contributions (category A), on pay. */
  nationalInsurance: [
    { from: 12_570, rate: 0.08 },
    { from: 50_270, rate: 0.02 },
  ],

  childBenefit: {
    eldest: 27.05 * WEEKS_A_YEAR,
    additional: 17.9 * WEEKS_A_YEAR,
  },

  /** The higher earner repays 1% of Child Benefit for every £200 of income over `from`: all of it by `to`. */
  highIncomeChildBenefitCharge: { from: 60_000, to: 80_000 },

  sources: [
    { title: 'Income Tax rates and allowances', url: 'https://www.gov.uk/income-tax-rates' },
    { title: 'Scottish Income Tax', url: 'https://www.gov.uk/scottish-income-tax' },
    { title: 'National Insurance rates', url: 'https://www.gov.uk/national-insurance-rates-letters' },
    { title: 'Child Benefit rates', url: 'https://www.gov.uk/child-benefit/what-youll-get' },
    { title: 'High Income Child Benefit Charge', url: 'https://www.gov.uk/child-benefit-tax-charge' },
  ],
});
