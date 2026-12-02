# ASTRA DNS RESILIENCE Ω v0.1

Recovery policy, not a DNS server. No DNS override, proxy evasion, TLS downgrade, new hosting or paid API.

## Incident contract

1. Test direct HTTPS once with bounded timeout. If unavailable, use an already-authorized connector (for GitHub: fetch_file, pinned commit SHA, exact path).
2. Export UTF-8 content and trusted blob SHA into a snapshot record keyed by path: {repo, commit, sha, content}. Never accept a mutable branch as the pinned commit. Do not copy secrets or private code into public snapshots.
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

v0.1 supports text snapshots; automatic connector-to-runtime transfer, complete repository materialization, persistent cache across sessions and global invocation remain UNVERIFIED. Snapshot is manually transferred in the demonstrated experiment. SHA-1 is Git's blob identity, not a substitute for trusted provenance or a signed commit. No guarantee that all network channels remain available. No production modification. Cost: zero additional spend.
