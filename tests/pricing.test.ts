import { describe, expect, it } from 'vitest';
import { defaults, type Leg, type Listing } from '../src/core/models.js';
import {
  compareRoadPolicies,
  computeRentalLegCosts,
  DEFAULT_PRICING,
  estimateFuelCost,
  estimateTollCost,
  rentalBaseFee,
  summarizePlanCosts,
} from '../src/core/pricing.js';

const mockListing = {
  id: 'l1',
  vehicle: 'crown-crossover',
  series: 'crown',
  label: 'クラウン クロスオーバー',
  power: 'HEV',
  efficiency: null,
} as Listing;

describe('Pricing Engine', () => {
  it('calculates 24h, 48h, and >48h unknown base fees accurately', () => {
    expect(rentalBaseFee(12 * 60, DEFAULT_PRICING)).toEqual({ yen: 2200, kind: 'official', hoursTier: 24 });
    expect(rentalBaseFee(24 * 60, DEFAULT_PRICING)).toEqual({ yen: 2200, kind: 'official', hoursTier: 24 });
    expect(rentalBaseFee(30 * 60, DEFAULT_PRICING)).toEqual({ yen: 4400, kind: 'official', hoursTier: 48 });
    expect(rentalBaseFee(50 * 60, DEFAULT_PRICING).yen).toBeNull();
  });

  it('calculates fuel cost with vehicle default and user override', () => {
    const auto = estimateFuelCost(200, mockListing, { fuelPrice: 175, kmPerL: null });
    expect(auto.kind).toBe('estimate');
    expect(auto.yen).toBeGreaterThan(1000);

    const custom = estimateFuelCost(200, mockListing, { fuelPrice: 180, kmPerL: 20 });
    expect(custom.kind).toBe('input');
    expect(custom.yen).toBe(1800);
  });

  it('computes highway toll across policies and supports manual override', () => {
    const exp = estimateTollCost(300, 'express', null);
    const mix = estimateTollCost(300, 'mixed', null);
    const loc = estimateTollCost(300, 'local', null);
    expect(exp.yen!).toBeGreaterThan(mix.yen!);
    expect(loc.yen).toBe(0);

    const override = estimateTollCost(300, 'express', 3500);
    expect(override).toEqual({ label: '高速道路料金（手入力）', yen: 3500, kind: 'input' });
  });

  it('aggregates multi-leg costs, separates official/estimate/input, and splits per person', () => {
    const criteria = { ...defaults, people: 4, budget: 10000, waiver: true, hotel: 12000 };
    const leg1Costs = computeRentalLegCosts(mockListing, 10 * 60, { km: 200, minutes: 180, source: 'estimate' }, criteria, DEFAULT_PRICING);
    const leg2Costs = computeRentalLegCosts(mockListing, 30 * 60, { km: 250, minutes: 220, source: 'estimate' }, criteria, DEFAULT_PRICING);

    const legs = [
      { mode: 'rental', costs: leg1Costs } as Leg,
      { mode: 'rental', costs: leg2Costs } as Leg,
    ];
    const summary = summarizePlanCosts(legs, criteria);
    expect(summary.officialTotal).toBe(2200 + 1100 + 4400 + 2200); // 24h+waiver + 48h+2d waiver = 9,900
    expect(summary.inputTotal).toBe(12000);
    expect(summary.estimateTotal).toBeGreaterThan(0);
    expect(summary.total).toBe(summary.officialTotal + summary.estimateTotal + summary.inputTotal);
    expect(summary.perPerson).toBe(Math.ceil(summary.total! / 4));
    expect(summary.budgetRemaining).toBe(10000 - summary.perPerson!);
  });

  it('handles unknown costs gracefully when road distance is unavailable', () => {
    const legCosts = computeRentalLegCosts(mockListing, 8 * 60, null, defaults, DEFAULT_PRICING);
    expect(legCosts.some(c => c.kind === 'unknown' && c.yen === null)).toBe(true);
  });

  it('compares road policies with clear time-vs-cost tradeoff', () => {
    const cmp = compareRoadPolicies(400, mockListing, defaults);
    expect(cmp).toHaveLength(3);
    expect(cmp[0]!.minutes).toBeLessThan(cmp[2]!.minutes);
    expect(cmp[0]!.tollYen).toBeGreaterThan(cmp[2]!.tollYen);
  });
});
