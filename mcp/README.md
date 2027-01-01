# Vyutpatti Read-Only MCP Server

A zero-dependency, strictly read-only **Model Context Protocol (MCP)** stdio server for **Vyutpatti**—giving AI agents (**Claude Code**, **Claude Desktop**, **Cursor**, **Codex**, **Gemini CLI**, **Antigravity**) direct, citation-grounded access to Tangut (Xixia) dictionaries, Buddhist terminology, Verbinator, 11 extant manuscript catalogs, and legacy Tangut font conversion.

- **Requirements:** Node.js `>= 22.13` (zero extra `npm install` needed)
- **Privacy & Safety:** 100% local, zero network calls, zero telemetry, zero write/mutating tools
- **Data Source:** Reads directly from Vyutpatti's sanitized open datasets under `docs/webdata/`

---

## Quick Setup

```bash
git clone --depth=1 https://github.com/LeonieGUO/vyutpatti.git
```

### Claude Code

```bash
claude mcp add vyutpatti -- node /path/to/vyutpatti/mcp/vyutpatti-mcp.mjs
```

### Claude Desktop / Cursor / Gemini CLI / Other JSON MCP Clients

```json
{
  "mcpServers": {
    "vyutpatti": {
      "command": "node",
      "args": ["/path/to/vyutpatti/mcp/vyutpatti-mcp.mjs"]
    }
  }
}
```

Or run directly from inside the repository:

```bash
npm run mcp
```

---

## Available Read-Only Tools (7)

| Tool | Description | Example Arguments |
| --- | --- | --- |
| `vyutpatti_overview` | Live dataset counts, versions, DOI (`10.5281/zenodo.25386035`), and direct web URLs | `{}` |
| `lookup_tangut_lexicon` | Unified lookup across Han Xiaomang (`25,209`), Tangut characters (`6,175`), and compounds (`19,850`) | `{"query": "𗀀", "limit": 5}` or `{"query": "poison"}` |
| `search_buddhist_lexicon` | Search *Tangut Buddhist Lexicon* (`1,937` entries) by Tangut, Chinese, Tibetan Wylie, Sanskrit IAST, category, or translation style | `{"query": "bodhi"}` or `{"category": "tantra", "limit": 10}` |
| `search_tangut_verbs` | Search *Tangut Verbinator* (`837` verbs) by glyph, meaning, Tibetan parallel, volitionality, transitivity, or Stem A/B alternation | `{"query": "𘃡"}` or `{"alternatingOnly": true, "volitionality": "autonomous"}` |
| `search_manuscript_catalogs` | Search `28,045` shelfmarks across 11 international catalogs with automatic Cyrillic↔Latin normalization | `{"query": "Tang. 165"}` or `{"query": "TK1"}` |
| `convert_tangut_font` | Lossless bidirectional conversion across `jys`, `tw_tangut`, `xmxh`, `lid` ↔ `unicode` (`V1.5.1`) | `{"text": "0001", "encoding": "lid", "direction": "to_unicode"}` |
| `generate_citation` | Generate canonical English, Chinese, and BibTeX citations with stable `vyutpatti:<kind>:<id>` identifiers | `{"kind": "buddhist", "headword": "𘏞𘛛"}` |

## Available Read-Only Resources (3)

- `vyutpatti://llms.txt` — Curated overview for LLMs
- `vyutpatti://stats` — Live dataset counts and SHA-256 hashes (`docs/webdata/project_stats.json`)
- `vyutpatti://citation-guide` — Full `DATA_CITATION.md`

## Automated Verification

```bash
npm run test:mcp
```
