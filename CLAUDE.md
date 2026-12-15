# CLAUDE.md: dream-of-the-earth

Jason's open-world game: a flock of creatures on a real Earth, peer to peer over iroh. **Read
`docs/design.md` before changing anything.** It holds Jason's decisions verbatim and the reasoning behind
each part. (First draft, written 2026-11-07 by Claude; Jason sets the rules here.)

## Session start
Load the memory substrate:
```bash
git clone https://github.com/jedelman/claude-memory.git /tmp/claude-memory 2>/dev/null \
  || git -C /tmp/claude-memory pull
```
Then read `/tmp/claude-memory/context/user.md`, `context/projects.md` (the "Dream of the Earth" entry) and
the latest file in `conversations/`.

## Principles that constrain the code
- **Leave no trace.** No world state on any server, and nothing a player does changes the world. If a feature
  seems to need stored shared state, stop and ask Jason.
  - **The one exception, artifacts (Jason, 11-08):** "I know we said leave no trace but let's use atproto back
    links to host artifacts for mutuals to discover." Things players leave live as records in their *own* Bluesky
    repos, found through a backlink index (Constellation) and shown only to mutuals; they fade after a lunar month
    unless renewed. Our Worker still stores nothing, and the computed world (terrain, plants, sky) never changes.
    Records from other players are untrusted input: parse them against hard caps (`parseArtifact`). See
    "Artifacts" in `docs/design.md`.
  - **Presence by intents (Jason, 11-08):** "And we only keep current intent in the repo, just overwrite; and we only
    ever show data from mutuals. Let's respect Bluesky mod and block norms. Should keep everything light." One
    record per player (`org.jason-edelman.dream.intent/self`), overwritten, deleted when they leave or switch it
    off; everyone computes where the creature is from it. Never accumulate intent records.
  - **Your creature (Jason, 11-09):** "Yes! Your creature should follow you." One record per player
    (`org.jason-edelman.dream.creature/self`: seed, stats, genes, when it was changed), overwritten, so a creature
    follows its player to any device. It's read only from the player's own repo, never indexed or shown to others
    (mutuals see your creature through your intent).
  - **What you carry (Jason, 11-09):** items live in the player's own repo: one record,
    `org.jason-edelman.dream.inventory/self` (counts by kind, and the last new moon that gave a moonseed), overwritten.
    Read only from the player's own repo. Honour system: nothing referees it (no scores, no races).
  - **Pigeons (Jason, 11-09):** "item exchange between repos - via pigeon", and "give people reasons to collaborate". A
    pigeon is a record in the sender's repo (`org.jason-edelman.dream.pigeon/<tid>`: to whom, what, where it set off,
    when), found by the recipient through the backlink index, only from mutuals (`allowed()`), parsed against hard caps
    (`parsePigeon`). The recipient's inventory keeps which pigeons it has had; the sender's game clears its pigeons
    after a lunar month. Nothing stored by our Worker.
    What you wear (at most two things) is in the same record, and travels in your intent as names, never geometry.
    So is your rhizome (its seed and which slot holds which gem): the rules are re-checked against the rhizome
    grown from the seed (`cleanFilled`), and its looks travel in the intent as names.
  - **Your atlas (Jason, 11-09):** "I'm okay with publishing the atlas to the repo! I guess it means bots can wall hack
    but what's the point of cheating at a cozy exploration game?" One record per player
    (`org.jason-edelman.dream.atlas/self`: the shrines, ley nodes and landmarks you've been to), overwritten, merged across devices. Read only
    from the player's own repo, never indexed or shown to others by the game.
  - **Whose things we show:** `allowed()` in `intents.js`, for cairns and creatures alike: mutuals only, no block
    either way (direct or by list), accounts Bluesky still serves, nothing Bluesky's moderation hides
    (`!hide`/`!takedown`/`!suspend`), nothing you've muted.
  - **Public buildings (Jason, 12-15):** "let's (a) allow buildings to be shared to publicly and (b) create a page
    (html/js) of public buildings." The one place that isn't mutuals only: a building site staked for "Everyone", and
    every record on it, is shown to anyone who may see its makers (`passes()`: no block, served, not hidden, not
    muted), signed out too, and on `/buildings`. Each record on a public site declares it (`public`), so each maker
    chooses it; a site's choice can't change after staking. On a public site a move counts only while its maker's own
    repo vouches for it (`vouchedChain`). See "Public buildings" in `docs/design.md`.
- **The world is computed.** The same data plus the same seed gives the same world on every phone. Nothing
  random without a place-derived seed, and no `Math.random` in world generation.
- **Untrusted peers.** Avatars, voices and datagrams from other players are parsed against hard caps (256
  triangles per avatar) and rejected if over.
- **No location permission, ever.** Creature coordinates are never the player's.
- **Signed bundles.** The kernel runs only code signed with the bundle key. Never weaken that check.

## Data and credit discipline
- Every dataset and every vendored piece of code goes in the credits table in `docs/design.md`, with its
  license confirmed on the source's own site. Not WorldClim (non-commercial, no redistribution).
- Dependencies come from npm, pinned and vendored or locked (three.js, wrangler). Don't run other code
  fetched from the internet (a repo's scripts, say) without Jason's approval; read it instead.
- Mark anything not verified in the current session as **(unverified)**.

## Deploys and tests
- Cloudflare Workers Builds deploys every push to `main` (Jason connected it on 2026-11-07). There's no
  GitHub Actions deploy. The deploy command is `npm run deploy`, so after a merge
  `https://dream-of-the-earth.jason-edelman.org/healthz` should report the merged commit.
- `npm test` runs the unit tests; CI runs them plus `npm run check` on every PR and push.
- Check visual changes in headless Chromium (screenshots) before merging. Tiles come from AWS, so a
  sandbox needs the session proxy.

## Builds
- Release builds by default; debug only for a real debugger session (the atproto-iroh experience: debug
  Android builds fill a sandbox's disk).
- A Claude cloud sandbox can't reach iroh's relays. Test networking on loopback there, and on real networks
  only on Jason's machines.

## Git
Claude Code Remote's global git config carries Claude's signed identity. Don't set a repo-local
`user.email`/`user.name`.

**Merge authority (Jason, 2026-11-07):** "For this repo go ahead and merge away. We'll add discipline when we
have users." Claude may merge its own PRs to `main` without waiting. Keep work on a branch with a PR, so the
history explains itself. Revisit this once there are users.
