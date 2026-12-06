# ASTRA DNS RESILIENCE Ω v0.2

Recovery policy, not a DNS server. No DNS override, proxy evasion, TLS downgrade, new hosting or paid API.

## Incident contract

1. Test direct HTTPS once with bounded timeout. If unavailable, use an already-authorized connector (for GitHub: fetch_file, pinned commit SHA, exact path).
2. Export UTF-8 or base64 content and trusted blob SHA into a snapshot record keyed by path: {repo, commit, sha, encoding, content}. Omit encoding for legacy UTF-8. Binary files require exact base64 from the authorized connector; decoded blobs are limited to 8 MiB. Never accept a mutable branch as the pinned commit. Do not copy secrets or private code into public snapshots.
3. In the runtime, run `python resilience.py snapshot.json --cache ./cache`. Verify bytes using Git blob SHA, then write only into the local cache. If direct and snapshot fail, try the cache for the same repo, commit, path and hash.
4. Re-run the originally blocked test with recovered files. Distinguish partial snapshot, complete checkout, build and test. If all permitted channels fail, report FAIL without fabricating a result.
5. For large repos, obtain a complete manifest via authorized repository tooling; do not silently omit files, dependencies, binary objects or submodules. Keep a verified offline dependency cache where permitted.

## Evidence (2026-12-02)

- Direct git ls-remote: Could not resolve host github.com.
- Authorized GitHub fetch_file of package.json at commit 7d894dc3e4e232238ad8289e367a919221b93ff7: PASS.
- Actual HTTPS request failed with URLError; recovery from manually transferred connector snapshot succeeded; Git blob SHA 3ea4f17ab8aab0b3a2f959e33d5900e8c865b69b matches.
- Python unittest: 8/8 PASS. Simulated DNS failure, verified offline cache, corrupt direct response, corrupt snapshot/cache, wrong commit, path traversal, all channels unavailable.
- Local source and tests match persisted Git blobs.

## Reproduce

```sh
cd tools/dns_resilience
python -m unittest -v
python resilience.py snapshot.json --cache ./cache
```

## Boundaries

v0.2 supports verified UTF-8 and base64 binary snapshots up to 8 MiB; automatic connector-to-runtime transfer, complete repository materialization, persistent cache across sessions and global invocation remain UNVERIFIED. Snapshot is manually transferred in the demonstrated experiment. SHA-1 is Git's blob identity, not a substitute for trusted provenance or a signed commit. No guarantee that all network channels remain available. No production modification. Cost: zero additional spend.

## Evidence (2026-12-06)

- Six local DNS resolutions failed with temporary name resolution errors (GitHub, API, raw GitHub, Avocat Belgique, Wine Else Insights, example.com).
- 13/13 local Python tests PASS (8 original + 5 added); real HTTPS URLError followed by successful pinned text snapshot recovery.
- Binary connector acquisition: Avocat Belgique WebP at Dr-starck66/indexation commit 79178e6408a1d44070d63c9055428e6ec8f0e50d, path sites/avocat-belgique/editorial-assets/astra-nl-huurcontract-opzeggen-belgie-2026-detail.webp. 98,780 decoded bytes, RIFF/WEBP header, independently recomputed Git blob SHA b47e0d8158cc449010bfb7add18db63db8f65400. Connector-to-Python transfer of this real binary was not tested; binary runtime tests use a deterministic fixture.
- Tested local source and test Git blob hashes match the committed versions (3c99f95c40036d81e10ec5fe2bfc6a0187ef1de6 and 2a936ec5773e3c23f0e3e385761638fb78d3ebd4).
- Global activation, automatic transfer, durable cross-session cache, arbitrary large datasets and native editorial deployment remain UNVERIFIED. No DNS/TLS change, no new hosting or expense.
