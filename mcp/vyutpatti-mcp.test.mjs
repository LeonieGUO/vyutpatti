import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_PATH = path.join(__dirname, 'vyutpatti-mcp.mjs');

function createMcpClient() {
  const proc = spawn(process.execPath, [SERVER_PATH], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  let stdoutBuf = '';
  const pending = new Map();

  proc.stdout.on('data', (chunk) => {
    stdoutBuf += chunk.toString('utf8');
    let nl;
    while ((nl = stdoutBuf.indexOf('\n')) !== -1) {
      const line = stdoutBuf.slice(0, nl).trim();
      stdoutBuf = stdoutBuf.slice(nl + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      const resolver = pending.get(msg.id);
      if (resolver) {
        pending.delete(msg.id);
        resolver(msg);
      }
    }
  });

  let nextId = 1;
  function request(method, params = {}) {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`Timeout waiting for response to ${method} (id=${id})`));
      }, 10_000);
      pending.set(id, (msg) => {
        clearTimeout(timer);
        resolve(msg);
      });
      proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  }

  function close() {
    proc.stdin.end();
    proc.kill();
  }

  return { request, close };
}

test('Vyutpatti MCP server supports initialize, resources, and all 7 read-only tools', async () => {
  const client = createMcpClient();
  try {
    const init = await client.request('initialize', {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'vyutpatti-mcp-test', version: '1.0.0' },
    });
    assert.equal(init.result.protocolVersion, '2025-03-26');
    assert.equal(init.result.serverInfo.name, 'vyutpatti-mcp');

    const toolsRes = await client.request('tools/list');
    const toolNames = toolsRes.result.tools.map((t) => t.name);
    assert.equal(toolNames.length, 7);
    assert.ok(toolNames.includes('lookup_tangut_lexicon'));
    assert.ok(toolNames.includes('search_buddhist_lexicon'));
    assert.ok(toolNames.includes('search_tangut_verbs'));
    assert.ok(toolNames.includes('search_manuscript_catalogs'));
    assert.ok(toolNames.includes('convert_tangut_font'));
    assert.ok(toolNames.includes('generate_citation'));

    // 1. Overview
    const ovRes = await client.request('tools/call', { name: 'vyutpatti_overview', arguments: {} });
    assert.equal(ovRes.result.isError, false);
    const ov = JSON.parse(ovRes.result.content[0].text);
    assert.equal(ov.counts.hanEntries, 25209);
    assert.equal(ov.counts.catalogTotalEntries, 28045);

    // 2. Lexicon lookup
    const lexRes = await client.request('tools/call', {
      name: 'lookup_tangut_lexicon',
      arguments: { query: '𗀀', limit: 3 },
    });
    const lex = JSON.parse(lexRes.result.content[0].text);
    assert.ok(lex.hanEntries.length >= 1);
    assert.equal(lex.hanEntries[0].headword, '𗀀');
    assert.equal(lex.hanEntries[0].citationId, 'vyutpatti:han:U+17000');

    // 3. Buddhist lexicon lookup (Sanskrit / Tibetan)
    const budRes = await client.request('tools/call', {
      name: 'search_buddhist_lexicon',
      arguments: { query: 'bodhi', limit: 5 },
    });
    const bud = JSON.parse(budRes.result.content[0].text);
    assert.ok(bud.entries.length >= 1);
    assert.equal(bud.entries[0].tangut, '𘏞𘛛');
    assert.equal(bud.entries[0].tibetan, 'byang chub');

    // 4. Verbinator lookup
    const verbRes = await client.request('tools/call', {
      name: 'search_tangut_verbs',
      arguments: { query: '𘃡', alternatingOnly: true, limit: 3 },
    });
    const verb = JSON.parse(verbRes.result.content[0].text);
    assert.ok(verb.entries.length >= 1);
    assert.equal(verb.entries[0].stemA, '𘃡');
    assert.equal(verb.entries[0].stemB, '𗣬');

    // 5. Catalog search with Cyrillic <-> Latin normalization
    const catRes = await client.request('tools/call', {
      name: 'search_manuscript_catalogs',
      arguments: { query: 'TK1', limit: 5 },
    });
    const cat = JSON.parse(catRes.result.content[0].text);
    assert.ok(cat.entries.length >= 1);
    assert.ok(cat.entries.some((e) => e.shelfmark === 'ТК1'));

    // 6. Font converter (LID -> Unicode -> LID)
    const convRes = await client.request('tools/call', {
      name: 'convert_tangut_font',
      arguments: { text: '0001', encoding: 'lid', direction: 'to_unicode' },
    });
    const conv = JSON.parse(convRes.result.content[0].text);
    assert.equal(conv.convertedCount, 1);
    assert.equal(conv.output, '𘞗');

    const revRes = await client.request('tools/call', {
      name: 'convert_tangut_font',
      arguments: { text: '𘞗', encoding: 'lid', direction: 'from_unicode' },
    });
    const rev = JSON.parse(revRes.result.content[0].text);
    assert.equal(rev.convertedCount, 1);
    assert.equal(rev.output, 'L08-1');

    // 7. Citation generator
    const citeRes = await client.request('tools/call', {
      name: 'generate_citation',
      arguments: { kind: 'buddhist', headword: '𘏞𘛛' },
    });
    const cite = JSON.parse(citeRes.result.content[0].text);
    assert.equal(cite.stableId, 'vyutpatti:buddhist:U+183DE_U+186DB');
    assert.ok(cite.bibtex.includes('10.5281/zenodo.25386035'));

    // Resources
    const resList = await client.request('resources/list');
    assert.equal(resList.result.resources.length, 3);
    const llmsRead = await client.request('resources/read', { uri: 'vyutpatti://llms.txt' });
    assert.ok(llmsRead.result.contents[0].text.includes('When to use Vyutpatti'));
  } finally {
    client.close();
  }
});
