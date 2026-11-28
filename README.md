# Brute-Force Gears

The same task, a password brute-force attack shown as a train of gears, built by four generations of AI coding agents.

**Live showcase:** https://tallec-scott.github.io/brute_force_gears/ (all versions side by side, each runnable in the browser)

| Folder | Version | Run locally |
| --- | --- | --- |
| [`v1/`](v1/) | July 2025, Claude | open `v1/index.html` |
| [`v2/`](v2/) | mid 2025, ChatGPT GUI agent | open `v2/index.html` |
| [`v3/`](v3/) | March 2026, Claude Code (Sonnet/Opus 4.6) | open `v3/index.html` |
| [`v4/`](v4/) | November 2026, Claude Code (Opus 5.5) | serve the repo, e.g. `python3 -m http.server`, then open `/v4/` (ES modules need a server) |

## v1 — July 2025 (Claude, first attempt)
![demo v1](assets/demo_v1.gif)

## v2 — ChatGPT GUI agent (0-shot)
![output](https://github.com/user-attachments/assets/03c60030-da7b-4505-bc4d-5d12adbba17f)

## v3 — March 2026 (Claude Code, Sonnet/Opus 4.6)
![demo v3](assets/demo_v3.gif)

## v4 — November 2026 (Claude Code, Opus 5.5)
![demo v4](assets/demo_v4.gif)

This project tracks how AI coding agents have evolved over time at the same task.

**v1** was the first Claude attempt few-shot in July 2025.

**v2** was built using ChatGPT's GUI agent shortly after it launched (0-shot with a very detailed prompt). The agent iterated against itself by testing the GUI, producing an impressive result.

**v3** was built in March 2026 with Claude Code running Claude Sonnet/Opus 4.6 — 8 months later. The model now generates a physically correct SVG gear train: proper tooth geometry, correct meshing, gear sizes derived from mechanical coupling (`N_i = N_0 × (i+1)`), speed ratios that follow from tooth counts (`ω_i = ω_0 × N_0/N_i`), and unit tests. It requires considerably more back-and-forth than a 0-shot GUI agent and I ran out of credits before the session ended, but the mechanical correctness is a clear step change.

**v4** was built in November 2026 with a 0-shot Claude Code running Claude Opus 5.5 . It fixes the part v3 still faked. v3's gear train spins at a ratio of `1/(i+1)`, chosen to look good, while the characters come from a separate counter. A brute-force counter needs each position to advance once per *full revolution* of the previous one, which is an intermittent carry, not a continuous gear train. v4 models the real mechanism used in odometers and Veeder-Root counters, in 3D (three.js):

Yeah ... coding is dead
