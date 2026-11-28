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

- one drum per character, with the whole charset around its rim
- a brass involute main gear (20° pressure angle) on each drum's left face, and a red carry disc on its right face with teeth only at the roll-over point
- steel transfer pinions that always mesh the next drum but only touch the previous drum's carry teeth once per turn, and a crank driving the first drum

Every drum and pinion angle comes straight from the attempt counter (`pos_i = ⌊N/bⁱ⌋ + carry fraction`), so the characters under the window are always the guess being tested. Other additions: rates from 1 to 10⁹ guesses/s with motion blur instead of strobing, a one-attempt *Step* button, X-ray and exploded views, and real-world attacker speeds (online, bcrypt and MD5 on a GPU). The tests (`cd v4 && node --test`) also include a geometric check: the crank is swept through each roll-over and the test confirms no tooth ever passes through another.

---

Some major differences can be explained by the fact that newer Anthropic models are not only much stronger at coding through RL, but are also multimodal and can now process images. Furthermore, the agent tooling has also gotten much stronger. One thing to note is that the time taken to write the feature was much longer (and the token cost was very high). I’m actually surprised by how slow Claude is compared to the other models and agent CLIs I’ve tested. It took 10 minutes to write one of the features, though it didn’t make any major mistakes apart from a stroboscopic effect at one point.

I think this shows the progress in models and tooling, and that agents and LLMs should not be taken lightly. This is a greenfield project, sure, but it’s something a novice developer would take a day, if not a weekend, to build. In this case, it was built in roughly 30 minutes of inference time with little human input—and it could have been done in parallel to reduce that time even further.

V4 speaks for itself; I didn’t intervene at all to get this result.

## Tests

```sh
node v3/gear_speed.test.js
cd v4 && node --test
```

## GitHub Pages

`.github/workflows/pages.yml` runs both test suites, then publishes the showcase on every push to `main`. To turn it on once, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
