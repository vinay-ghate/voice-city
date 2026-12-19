import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Keeps the docs that AI assistants and developers rely on in step with the code.
const root = path.resolve(__dirname, '../../..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');
const DOCS = ['AGENTS.md', 'README.md', 'docs/ARCHITECTURE.md', 'docs/CONTRIBUTING.md', 'docs/PROTOCOL.md', 'docs/TESTING.md', 'docs/DEPLOY.md'];

/** Paths in backticks such as `packages/client/src/main.ts`, `e2e/phone.ts`, `docs/DEPLOY.md`. */
function pathsIn(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/`((?:packages|e2e|docs|\.kiro|\.github)\/[\w./-]+\.(?:ts|md|json|yml|css|html))`/g)) out.add(m[1]);
  return [...out];
}

/** Bare file names in a table cell next to a known folder, e.g. `hub.ts` under packages/server/src. */
function resolveShort(name: string): boolean {
  for (const dir of ['packages/shared/src', 'packages/server/src', 'packages/client/src', 'e2e', 'docs', 'packages/client']) {
    if (fs.existsSync(path.join(root, dir, name))) return true;
  }
  return false;
}

describe('docs stay true to the code', () => {
  it('every doc exists and is not empty', () => {
    for (const d of DOCS) expect(read(d).length, d).toBeGreaterThan(200);
  });

  it('every file path named in the docs exists', () => {
    const missing: string[] = [];
    for (const d of DOCS) for (const p of pathsIn(read(d))) if (!p.includes('<') && !fs.existsSync(path.join(root, p))) missing.push(`${d}: ${p}`);
    expect(missing).toEqual([]);
  });

  it('every module listed in ARCHITECTURE.md exists, and every source module is listed', () => {
    const arch = read('docs/ARCHITECTURE.md');
    const listed = [...arch.matchAll(/^\| `([\w.]+\.(?:ts|css))`/gm)].flatMap((m) => m[1]);
    const cells = [...arch.matchAll(/^\| ([^|]+) \|/gm)].map((m) => m[1]);
    const named = new Set(cells.flatMap((c) => [...c.matchAll(/`([\w./]+\.(?:ts|css|html))`/g)].map((m) => path.basename(m[1]))));
    for (const f of listed) expect(resolveShort(f), f).toBe(true);
    const missing: string[] = [];
    for (const pkg of ['shared', 'server', 'client']) {
      for (const f of fs.readdirSync(path.join(root, 'packages', pkg, 'src'))) {
        if (f === 'index.ts' && pkg === 'shared') continue;           // re-exports only
        if (f.endsWith('.d.ts')) continue;
        if (!named.has(f)) missing.push(`packages/${pkg}/src/${f}`);
      }
    }
    expect(missing, 'add these to docs/ARCHITECTURE.md').toEqual([]);
  });

  it('every protocol message type is documented in PROTOCOL.md', () => {
    const src = read('packages/shared/src/protocol.ts');
    const doc = read('docs/PROTOCOL.md');
    const block = (start: string, end: string) => src.slice(src.indexOf(start), src.indexOf(end, src.indexOf(start)));
    const types = (s: string) => [...s.matchAll(/t: '(\w+)'/g)].map((m) => m[1]);
    const client = types(block('export type ClientMsg', '/** Snapshot row'));
    const server = types(block('export type ServerMsg', 'const num'));
    expect(client.length).toBeGreaterThan(5);
    expect(server.length).toBeGreaterThan(10);
    const undocumented = [...new Set([...client, ...server])].filter((t) => !doc.includes(`| \`${t}\``));
    expect(undocumented, 'add these message types to docs/PROTOCOL.md').toEqual([]);
  });

  it('every skill has a name and description, and every agent file is valid', () => {
    const skills = fs.readdirSync(path.join(root, '.kiro/skills'));
    expect(skills.length).toBeGreaterThanOrEqual(6);
    for (const s of skills) {
      const md = read(`.kiro/skills/${s}/SKILL.md`);
      expect(md, s).toMatch(new RegExp(`^---\\s*\\nname: ${s}\\ndescription: .+\\n---`, 'm'));
    }
    for (const a of fs.readdirSync(path.join(root, '.kiro/agents')).filter((f) => f.endsWith('.json'))) {
      const j = JSON.parse(read(`.kiro/agents/${a}`));
      expect(j.name, a).toBe(a.replace('.json', ''));
      expect(j.prompt, a).toContain('AGENTS.md');
    }
  });

  it('the commands in AGENTS.md exist in package.json', () => {
    const scripts = Object.keys(JSON.parse(read('package.json')).scripts);
    for (const m of read('AGENTS.md').matchAll(/npm (?:run )?([\w:]+)/g)) {
      const s = m[1];
      if (s === 'install' || s === 'test') continue;
      expect(scripts, `npm run ${s}`).toContain(s);
    }
  });
});

