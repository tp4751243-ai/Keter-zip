/**
 * v0.10.61 (client item 43) — MCP: external AI agents (Claude Desktop,
 * Claude Code, or any MCP client) inspect, format and edit the book that is
 * open in Keter.
 *
 * Two halves, one file:
 *
 *  - In the running app (`createBridgeHost`): a local channel — a named
 *    pipe on Windows, a Unix socket elsewhere — that exists only while the
 *    user has turned on "Allow AI agents (MCP)" in the AI settings. Every
 *    connection must first present a random token, kept in a file in the
 *    user's own app-data folder (rewritten each time it is turned on,
 *    deleted when it is turned off). A request is passed to the page, which
 *    applies it like any other edit (one undo step each).
 *
 *  - `Keter.exe --mcp` (`runMcpStdio`): no window. An MCP server on
 *    stdin/stdout whose tools forward to the running app over that channel.
 *    An MCP client is configured with:
 *        { "command": "<path to Keter.exe>", "args": ["--mcp"] }
 *
 * Nothing here listens on a network port.
 */
const net = require('node:net');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const MAX_LINE = 16 * 1024 * 1024;

function pipePath(userDataDir) {
  const tag = crypto.createHash('sha256').update(String(userDataDir)).digest('hex').slice(0, 16);
  return process.platform === 'win32' ? `\\\\.\\pipe\\keter-mcp-${tag}` : path.join(userDataDir, 'keter-mcp.sock');
}
const tokenFile = userDataDir => path.join(userDataDir, 'mcp-token');

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/** Newline-delimited JSON reader for a socket. */
function onLines(sock, cb) {
  let buf = '';
  sock.setEncoding('utf8');
  sock.on('data', chunk => {
    buf += chunk;
    if (buf.length > MAX_LINE) {
      sock.destroy();
      return;
    }
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      if (!line.trim()) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        sock.destroy();
        return;
      }
      cb(msg);
    }
  });
}

/* ------------------------------------------------------------------ */
/* App side                                                            */
/* ------------------------------------------------------------------ */

/**
 * @param {{ userDataDir: string, forward: (tool: string, args: unknown) => Promise<unknown> }} opts
 */
function createBridgeHost({ userDataDir, forward }) {
  let server = null;
  let token = null;
  const sockets = new Set();

  async function enable() {
    if (server) return;
    token = crypto.randomBytes(32).toString('hex');
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.writeFileSync(tokenFile(userDataDir), token, { mode: 0o600 });
    const p = pipePath(userDataDir);
    if (process.platform !== 'win32') {
      try {
        fs.unlinkSync(p);
      } catch {
        // no stale socket
      }
    }
    const srv = net.createServer(sock => {
      sockets.add(sock);
      sock.on('close', () => sockets.delete(sock));
      sock.on('error', () => {});
      let authed = false;
      onLines(sock, msg => {
        if (!authed) {
          if (msg && safeEqual(msg.token, token)) {
            authed = true;
            sock.write(JSON.stringify({ hello: true, ok: true }) + '\n');
          } else {
            sock.end(JSON.stringify({ ok: false, error: 'unauthorized' }) + '\n');
          }
          return;
        }
        const id = msg && (typeof msg.id === 'number' || typeof msg.id === 'string') ? msg.id : null;
        const tool = msg && typeof msg.tool === 'string' && msg.tool.length <= 64 ? msg.tool : '';
        if (id === null || !tool) {
          sock.write(JSON.stringify({ id, ok: false, error: 'bad request' }) + '\n');
          return;
        }
        Promise.resolve()
          .then(() => forward(tool, msg.args ?? {}))
          .then(
            result => sock.writable && sock.write(JSON.stringify({ id, ok: true, result }) + '\n'),
            err => sock.writable && sock.write(JSON.stringify({ id, ok: false, error: String((err && err.message) || err) }) + '\n')
          );
      });
    });
    await new Promise((resolve, reject) => {
      srv.once('error', reject);
      srv.listen(p, () => {
        srv.off('error', reject);
        resolve();
      });
    });
    if (process.platform !== 'win32') {
      try {
        fs.chmodSync(p, 0o600);
      } catch {
        // best effort
      }
    }
    server = srv;
  }

  function disable() {
    if (server) {
      server.close();
      server = null;
    }
    for (const s of sockets) s.destroy();
    sockets.clear();
    token = null;
    try {
      fs.unlinkSync(tokenFile(userDataDir));
    } catch {
      // already gone
    }
  }

  return { enable, disable, isEnabled: () => !!server };
}

/* ------------------------------------------------------------------ */
/* `Keter.exe --mcp` side                                              */
/* ------------------------------------------------------------------ */

function createAppClient(userDataDir) {
  let sock = null;
  let ready = null;
  let seq = 0;
  const pending = new Map();

  function connect() {
    if (ready) return ready;
    ready = new Promise((resolve, reject) => {
      let token;
      try {
        token = fs.readFileSync(tokenFile(userDataDir), 'utf8').trim();
      } catch {
        reject(new Error('Keter is not running, or "Allow AI agents (MCP)" is off in its AI settings. Open Keter, open the book, and turn it on.'));
        return;
      }
      const s = net.createConnection(pipePath(userDataDir));
      let greeted = false;
      s.on('error', err => {
        if (!greeted) reject(new Error(`Cannot reach Keter (${err.code || err.message}). Is it running with "Allow AI agents (MCP)" on?`));
      });
      s.on('close', () => {
        sock = null;
        ready = null;
        for (const [, p] of pending) p.reject(new Error('Keter closed the connection.'));
        pending.clear();
        if (!greeted) reject(new Error('Keter refused the connection (turn "Allow AI agents (MCP)" off and on again).'));
      });
      onLines(s, msg => {
        if (!greeted) {
          if (msg && msg.hello) {
            greeted = true;
            sock = s;
            resolve(s);
          } else {
            reject(new Error('Keter refused the connection (turn "Allow AI agents (MCP)" off and on again).'));
          }
          return;
        }
        const p = pending.get(msg && msg.id);
        if (!p) return;
        pending.delete(msg.id);
        if (msg.ok) p.resolve(msg.result);
        else p.reject(new Error(msg.error || 'error'));
      });
      s.on('connect', () => s.write(JSON.stringify({ token }) + '\n'));
    });
    ready.catch(() => {
      ready = null;
    });
    return ready;
  }

  async function call(tool, args) {
    const s = await connect();
    const id = ++seq;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      s.write(JSON.stringify({ id, tool, args }) + '\n');
    });
  }

  return { call };
}

/** The tools an MCP client sees. Each one runs in the open Keter window. */
function registerTools(server, z, call) {
  const run = async (tool, args) => {
    try {
      const result = await call(tool, args);
      if (result && typeof result === 'object' && result.__image && typeof result.data === 'string') {
        const { data, mimeType, __image, ...meta } = result;
        return { content: [{ type: 'image', data, mimeType: mimeType || 'image/png' }, { type: 'text', text: JSON.stringify(meta) }] };
      }
      return { content: [{ type: 'text', text: typeof result === 'string' ? result : JSON.stringify(result, null, 2) }] };
    } catch (err) {
      return { isError: true, content: [{ type: 'text', text: String((err && err.message) || err) }] };
    }
  };
  const role = z
    .enum(['main_source', 'regular_paragraph', 'chapter', 'heading', 'subheading', 'primary_comment', 'secondary_comment', 'tertiary_comment', 'footnote', 'introduction', 'verse', 'bold_special'])
    .describe('Paragraph type (role).');

  server.registerTool(
    'get_document_info',
    { description: 'The open book: title, layout type, paragraph counts by type, page count, current page, indexes and front pages.', inputSchema: {} },
    () => run('get_document_info', {})
  );
  server.registerTool(
    'list_paragraphs',
    {
      description: 'List paragraphs (content units) in book order: id, type, and the start of the text. Page through with offset/limit.',
      inputSchema: {
        offset: z.number().int().min(0).optional(),
        limit: z.number().int().min(1).max(500).optional(),
        role: role.optional(),
      },
    },
    args => run('list_paragraphs', args)
  );
  server.registerTool(
    'get_paragraph',
    { description: 'The full text and type of one paragraph.', inputSchema: { id: z.string() } },
    args => run('get_paragraph', args)
  );
  server.registerTool(
    'find_text',
    {
      description: 'Find paragraphs containing a text (nikud is ignored in the match). Returns ids and the context.',
      inputSchema: { query: z.string().min(1).max(200), limit: z.number().int().min(1).max(200).optional() },
    },
    args => run('find_text', args)
  );
  server.registerTool(
    'set_paragraph_text',
    { description: 'Replace the text of a paragraph (one undo step in Keter).', inputSchema: { id: z.string(), text: z.string().min(1).max(200000) } },
    args => run('set_paragraph_text', args)
  );
  server.registerTool(
    'set_paragraph_type',
    { description: 'Change the type (role) of a paragraph, e.g. make it a heading.', inputSchema: { id: z.string(), role } },
    args => run('set_paragraph_type', args)
  );
  server.registerTool(
    'insert_paragraph',
    {
      description: 'Insert a new paragraph after another one.',
      inputSchema: { afterId: z.string(), text: z.string().min(1).max(200000), role: role.optional() },
    },
    args => run('insert_paragraph', args)
  );
  server.registerTool(
    'delete_paragraph',
    { description: 'Delete a paragraph.', inputSchema: { id: z.string() } },
    args => run('delete_paragraph', args)
  );
  server.registerTool(
    'get_page',
    {
      description: 'The text on one page of the laid-out book (1-based page number), stream by stream, with its folio.',
      inputSchema: { pageNumber: z.number().int().min(1) },
    },
    args => run('get_page', args)
  );
  server.registerTool(
    'render_page',
    {
      description: 'A picture of one page of the laid-out book (1-based page number) as the printer draws it, as a PNG. scale 1.5 ≈ 110 dpi (0.5–3).',
      inputSchema: { pageNumber: z.number().int().min(1), scale: z.number().min(0.5).max(3).optional() },
    },
    args => run('render_page', args)
  );
  server.registerTool(
    'get_design_settings',
    {
      description: 'The book design: page size, margins, columns, fonts and sizes per paragraph type, spacing, headers. Optionally one top-level section (e.g. "roleStyles", "pageGeometry").',
      inputSchema: { section: z.string().max(64).optional() },
    },
    args => run('get_design_settings', args)
  );
  server.registerTool(
    'get_design_patch_reference',
    { description: 'The fields update_design_settings and switch_font accept, with their allowed values.', inputSchema: {} },
    () => run('get_design_patch_reference', {})
  );
  server.registerTool(
    'update_design_settings',
    {
      description: 'Change the design with a validated patch (see get_design_patch_reference), e.g. {"margins":{"top":54},"columnCount":2}. Out-of-range or unknown values are refused.',
      inputSchema: { patch: z.record(z.string(), z.unknown()) },
    },
    args => run('update_design_settings', args)
  );
  server.registerTool(
    'switch_font',
    {
      description: 'Set the font of a paragraph type to an installed or imported font.',
      inputSchema: { fontFamily: z.string().max(120), role: role.optional() },
    },
    args => run('switch_font', args)
  );
  server.registerTool(
    'build_index',
    {
      description: 'Build an AI index (sources / subjects / names) with the AI provider set in Keter, and set it at the end of the book. Takes a while on a long book.',
      inputSchema: { kind: z.enum(['sources', 'subjects', 'names']) },
    },
    args => run('build_index', args)
  );
  server.registerTool(
    'undo',
    { description: 'Undo the last change in Keter.', inputSchema: {} },
    () => run('undo', {})
  );
  server.registerTool(
    'save_project',
    { description: 'Save the book to its project file (like Ctrl+S). Fails if the book was never saved to a file.', inputSchema: {} },
    () => run('save_project', {})
  );
}

/** `Keter.exe --mcp`: the MCP server on stdio. Resolves when stdin closes. */
async function runMcpStdio({ userDataDir, version }) {
  const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
  const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
  const z = require('zod');
  const client = createAppClient(userDataDir);
  const server = new McpServer(
    { name: 'keter', version: version || '0.0.0' },
    {
      instructions:
        'Keter is a Hebrew sefarim typesetter. These tools act on the book open in the Keter window: read paragraphs and pages, edit text and paragraph types, change the design, build indexes. Every change is one undo step in Keter. Text is Hebrew; keep nikud and punctuation as they are unless asked.',
    }
  );
  registerTools(server, z, (tool, args) => client.call(tool, args));
  const transport = new StdioServerTransport();
  await server.connect(transport);
  await new Promise(resolve => {
    process.stdin.once('end', resolve);
    process.stdin.once('close', resolve);
    transport.onclose = resolve;
  });
}

module.exports = { createBridgeHost, runMcpStdio, pipePath };
