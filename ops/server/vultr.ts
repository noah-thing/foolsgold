// The fleet as Vultr itself reports it. Only labels, plans, states and dollars leave this
// file: instance ids, addresses and the inference key are dropped here.

import type { Fleet, FleetInstance } from '../src/lib/wire.ts';

const API = 'https://api.vultr.com/v2';
const CACHE_MS = 15_000;
// Vultr bills by the hour up to the monthly cap; 730 hours is its own conversion.
const HOURS_PER_MONTH = 730;

interface VultrInstance {
  label: string;
  status: string;
  power_status: string;
  plan: string;
  region: string;
  vcpu_count: number;
  ram: number;
  date_created: string;
  tags?: string[];
}

interface VultrPlan {
  id: string;
  monthly_cost: number;
}

export class VultrFleet {
  private cached: Fleet | null = null;
  private cachedAt = 0;
  private inflight: Promise<Fleet> | null = null;
  private planCost = new Map<string, number>();

  private readonly apiKey: string;
  private readonly tag: string;

  constructor(apiKey: string, tag: string) {
    this.apiKey = apiKey;
    this.tag = tag;
  }

  get(): Promise<Fleet> {
    if (this.cached && Date.now() - this.cachedAt < CACHE_MS) return Promise.resolve(this.cached);
    this.inflight ??= this.load().finally(() => (this.inflight = null));
    return this.inflight;
  }

  private async call<T>(path: string): Promise<T> {
    const res = await fetch(`${API}${path}`, {
      headers: { authorization: `Bearer ${this.apiKey}` },
      signal: AbortSignal.timeout(6_000),
    });
    if (res.status === 401 || res.status === 403) throw new Error('the Vultr key refused this machine (not on its access list?)');
    if (res.status === 429) throw new Error('Vultr rate limit, retrying shortly');
    if (!res.ok) throw new Error(`Vultr ${path.split('?')[0]} answered ${res.status}`);
    return (await res.json()) as T;
  }

  private async load(): Promise<Fleet> {
    if (!this.apiKey) return this.keep({ ok: false, error: 'VULTR_API_KEY is not set on the ops server' });
    try {
      const [inst, account, inference] = await Promise.all([
        this.call<{ instances: VultrInstance[] }>('/instances?per_page=100'),
        this.call<{ account: { pending_charges?: number } }>('/account'),
        this.call<{ subscriptions?: { pending_charges?: number }[] }>('/inference').catch(() => null),
      ]);
      if (this.planCost.size === 0) {
        const plans = await this.call<{ plans: VultrPlan[] }>('/plans?per_page=500').catch(() => ({ plans: [] }));
        for (const p of plans.plans) this.planCost.set(p.id, p.monthly_cost);
      }
      const ours = inst.instances.filter((i) => !this.tag || (i.tags ?? []).includes(this.tag));
      const instances: FleetInstance[] = ours.map((i) => {
        const monthly = this.planCost.get(i.plan);
        return {
          label: i.label,
          status: i.status,
          power: i.power_status,
          plan: i.plan,
          region: i.region,
          vcpus: i.vcpu_count,
          ramMb: i.ram,
          createdAt: i.date_created,
          tags: i.tags ?? [],
          hourlyUsd: monthly === undefined ? null : monthly / HOURS_PER_MONTH,
        };
      });
      const priced = instances.filter((i) => i.hourlyUsd !== null);
      const burn = priced.length ? priced.reduce((s, i) => s + i.hourlyUsd!, 0) : null;
      const now = Date.now();
      const spend = priced.length
        ? priced.reduce((s, i) => s + i.hourlyUsd! * Math.ceil(Math.max(0, now - Date.parse(i.createdAt)) / 3_600_000), 0)
        : null;
      const inferencePending = inference?.subscriptions?.reduce((s, x) => s + (x.pending_charges ?? 0), 0) ?? null;
      return this.keep({
        ok: true,
        fetchedAt: new Date().toISOString(),
        instances,
        pendingUsd: account.account.pending_charges ?? null,
        inferencePendingUsd: inferencePending,
        burnUsdPerHour: burn,
        fleetSpendUsd: spend,
      });
    } catch (err) {
      return this.keep({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  }

  /** On failure, keep the last good numbers and say why they're old. */
  private keep(next: Partial<Fleet> & { ok: boolean }): Fleet {
    const base: Fleet = this.cached ?? { ok: false, fetchedAt: null, instances: [], pendingUsd: null, inferencePendingUsd: null, burnUsdPerHour: null, fleetSpendUsd: null };
    const fleet: Fleet = next.ok ? ({ ...base, ...next } as Fleet) : { ...base, ok: false, error: next.error ?? 'unknown error' };
    if (next.ok) delete fleet.error;
    this.cached = fleet;
    // A failure is cached too, or a refusing key would be asked on every request.
    this.cachedAt = Date.now();
    return fleet;
  }
}
