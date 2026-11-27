// Creates (or finds) the Fool's Gold machines on Vultr: one VPC, one SSH key,
// a control VM and a sandbox host. Safe to run again; it only adds what is missing.
//
//   node switchboard/deploy/provision.ts
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { hostsFile, loadEnv, need } from "./env.ts";
import { sleep, vultr, type Instance, type Vultr, type Vpc } from "./vultr.ts";

const TAG = "fools-gold";
const MAX_INSTANCES = 3;
const UBUNTU_2404 = 2284;
const SSH_KEY_PATH = process.env.FG_SSH_PUBKEY ?? "";

interface Role {
  label: string;
  plans: string[];
}

const roles: Record<"control" | "sandbox", Role> = {
  control: { label: "fg-control", plans: ["vhp-2c-4gb-amd", "vhp-2c-4gb-intel", "vc2-2c-4gb"] },
  sandbox: { label: "fg-sandbox", plans: ["vhp-4c-12gb-amd", "vhp-4c-12gb-intel", "vhp-8c-16gb-amd", "vc2-6c-16gb"] },
};

export interface HostRecord {
  id: string;
  label: string;
  plan: string;
  publicIp: string;
  privateIp: string;
}

export interface Hosts {
  region: string;
  vpc: { id: string; subnet: string };
  control: HostRecord;
  sandbox: HostRecord;
}

async function pickRegion(api: Vultr): Promise<{ region: string; plans: Record<string, string> }> {
  const preferred = process.env.VULTR_REGION ?? "sto";
  for (const region of [preferred, "ams"]) {
    const available = new Set(await api.regionPlans(region));
    const plans: Record<string, string> = {};
    for (const [name, role] of Object.entries(roles)) {
      const plan = role.plans.find((p) => available.has(p));
      if (plan) plans[name] = plan;
    }
    if (plans.control && plans.sandbox) return { region, plans };
    console.log(`${region} lacks a plan we need, trying the next region`);
  }
  throw new Error("no region has the plans we need");
}

async function ensureSshKey(api: Vultr): Promise<string> {
  if (!SSH_KEY_PATH || !existsSync(SSH_KEY_PATH)) throw new Error("set FG_SSH_PUBKEY to the public key the machines should trust");
  const pub = readFileSync(SSH_KEY_PATH, "utf8").trim();
  const existing = (await api.sshKeys()).find((k) => k.name === TAG);
  if (existing) {
    if (existing.ssh_key.trim().split(" ")[1] !== pub.split(" ")[1]) {
      throw new Error(`a Vultr SSH key named ${TAG} exists with different contents; remove it or rename yours`);
    }
    return existing.id;
  }
  const created = await api.createSshKey(TAG, pub);
  console.log(`ssh key ${created.id} created`);
  return created.id;
}

async function ensureVpc(api: Vultr, region: string): Promise<Vpc> {
  const existing = (await api.vpcs()).find((v) => v.region === region && v.description === TAG);
  if (existing) return existing;
  const vpc = await api.createVpc(region, TAG);
  console.log(`vpc ${vpc.id} created in ${region}`);
  return vpc;
}

async function ensureInstance(
  api: Vultr,
  role: Role,
  plan: string,
  region: string,
  sshKeyId: string,
  vpcId: string,
  ours: Instance[],
): Promise<Instance> {
  const existing = ours.find((i) => i.label === role.label);
  if (existing) return existing;
  if (ours.length >= MAX_INSTANCES) throw new Error(`already ${ours.length} ${TAG} instances; refusing to create more`);
  const inst = await api.createInstance({
    region,
    plan,
    os_id: UBUNTU_2404,
    label: role.label,
    hostname: role.label,
    tags: [TAG],
    sshkey_id: [sshKeyId],
    attach_vpc: [vpcId],
    backups: "disabled",
    enable_ipv6: false,
  });
  ours.push(inst);
  console.log(`${role.label} ${inst.id} created (${plan})`);
  return inst;
}

async function waitReady(api: Vultr, id: string, vpcId: string): Promise<{ inst: Instance; privateIp: string }> {
  const deadline = Date.now() + 10 * 60_000;
  while (Date.now() < deadline) {
    const inst = await api.instance(id);
    if (inst.status === "active" && inst.power_status === "running" && inst.main_ip !== "0.0.0.0") {
      const vpc = (await api.instanceVpcs(id)).find((v) => v.id === vpcId);
      if (vpc?.ip_address) return { inst, privateIp: vpc.ip_address };
    }
    await sleep(5000);
  }
  throw new Error(`instance ${id} not ready after 10 minutes`);
}

function planOrThrow(plan: string | undefined): string {
  if (!plan) throw new Error("no plan picked");
  return plan;
}

async function main(): Promise<void> {
  loadEnv();
  const api = vultr(need("VULTR_API_KEY"));
  const { region, plans } = await pickRegion(api);
  const sshKeyId = await ensureSshKey(api);
  const vpc = await ensureVpc(api, region);
  const ours = await api.instances(TAG);

  const control = await ensureInstance(api, roles.control, planOrThrow(plans.control), region, sshKeyId, vpc.id, ours);
  const sandbox = await ensureInstance(api, roles.sandbox, planOrThrow(plans.sandbox), region, sshKeyId, vpc.id, ours);

  const [c, s] = await Promise.all([waitReady(api, control.id, vpc.id), waitReady(api, sandbox.id, vpc.id)]);
  const record = (r: { inst: Instance; privateIp: string }): HostRecord => ({
    id: r.inst.id,
    label: r.inst.label,
    plan: r.inst.plan,
    publicIp: r.inst.main_ip,
    privateIp: r.privateIp,
  });
  const hosts: Hosts = {
    region,
    vpc: { id: vpc.id, subnet: `${vpc.v4_subnet}/${vpc.v4_subnet_mask}` },
    control: record(c),
    sandbox: record(s),
  };
  mkdirSync(dirname(hostsFile), { recursive: true });
  writeFileSync(hostsFile, JSON.stringify(hosts, null, 2) + "\n");
  console.log(JSON.stringify(hosts, null, 2));
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
