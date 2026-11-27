# Deploy

Two Vultr machines on one VPC, both Ubuntu 24.04, created from code:

- **control VM**: runs the switchboard, the agent service, mission control and Caddy. [DEPLOY.md](../DEPLOY.md) steps 5 to 8 set it up.
- **sandbox host**: runs Docker with gVisor (`runsc`), sandboxd and fakenet. `sandbox-host.sh` sets it up.

## Create the machines

```sh
FG_SSH_PUBKEY=<path to the public key the machines should trust> node switchboard/deploy/provision.ts
```

It reads `VULTR_API_KEY` and `VULTR_REGION` from `.env`, then finds or creates an SSH key, a VPC and the two instances, all tagged `fools-gold`. If the region lacks a plan it falls back to `ams`. It refuses to go past three tagged instances. Running it again only adds what's missing. The result, with public and private addresses, goes to `switchboard/deploy/data/hosts.json`, which git ignores.

## Deploy the sandbox host

```sh
FG_SSH_KEY=<path to the matching private key> switchboard/deploy/sandbox-host.sh [git ref, default HEAD]
```

This ships the committed `switchboard/` folder over SSH (`git archive`, so the machine needs no GitHub access) and runs `setup-sandbox-host.sh` there, which installs Docker, gVisor, Node 24 and ufw. It sets up fakenet, builds `fg-sandbox:latest` from `switchboard/images/base`, writes `/etc/fools-gold/sandboxd.env` from `SANDBOXD_TOKEN` in `.env`, and restarts `sandboxd` and `fakenet`. Every step is safe to run twice. The setup restarts Docker, though, which ends any attempt in progress, so don't run it during play.

The firewall allows SSH from anywhere and sandboxd's port only from the VPC range.

For the full control VM setup and live runbook, see [DEPLOY.md](../DEPLOY.md).
