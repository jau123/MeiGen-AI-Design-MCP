import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import initModule from '../src/cli/init.js'

const { updateMcpConfig } = initModule
const platform = { wrapperKey: 'mcpServers', needsType: false }
function fixture(t, raw) {
  const directory = fs.realpathSync.native(fs.mkdtempSync(join(tmpdir(), 'meigen-init-')))
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }))
  const file = join(directory, 'mcp.json')
  if (raw !== undefined) fs.writeFileSync(file, raw, { mode: 0o640 })
  return { directory, file }
}

function runInit(directory, client) {
  const initPath = fileURLToPath(new URL('../src/cli/init.ts', import.meta.url))
  const script = 'require(process.argv[1]).init(process.argv.slice(2))'
  return spawnSync(process.execPath, ['--import', import.meta.resolve('tsx'), '-e', script, initPath, client], {
    cwd: directory, encoding: 'utf8',
  })
}

const directoryLink = process.platform === 'win32' ? 'junction' : 'dir'

for (const client of ['cursor', 'vscode']) {
  for (const raw of [undefined, '{"other":"preserve-this"}\n']) {
    test(`init ${client} refuses a linked directory with ${raw ? 'an existing config' : 'no config'}`, t => {
      const project = fixture(t)
      const target = fixture(t, raw)
      const folder = `.${client}`
      fs.symlinkSync(target.directory, join(project.directory, folder), directoryLink)
      const result = runInit(project.directory, client)
      assert.equal(result.status, 1)
      assert.match(result.stderr, /linked config directory/i)
      assert.doesNotMatch(result.stdout + result.stderr, /preserve-this|configured for/)
      assert.deepEqual(fs.readdirSync(target.directory), raw ? ['mcp.json'] : [])
      if (raw) assert.equal(fs.readFileSync(target.file, 'utf8'), raw)
      assert.deepEqual(fs.readdirSync(project.directory), [folder])
    })
  }
}

test('init refuses a dangling directory link without creating its target', t => {
  const { directory } = fixture(t)
  const target = join(directory, 'missing')
  fs.mkdirSync(target)
  fs.symlinkSync(target, join(directory, '.cursor'), directoryLink)
  fs.rmdirSync(target)
  const result = runInit(directory, 'cursor')
  assert.equal(result.status, 1)
  assert.match(result.stderr, /linked config directory/i)
  assert.deepEqual(fs.readdirSync(directory), ['.cursor'])
})

test('init checks every directory before reading config or creating nested folders', t => {
  const { directory } = fixture(t)
  const target = fixture(t)
  fs.symlinkSync(target.directory, join(directory, 'linked'), directoryLink)
  assert.throws(() => updateMcpConfig('linked/nested/mcp.json', platform, directory), /linked config directory/i)
  assert.deepEqual(fs.readdirSync(target.directory), [])
})

test('init rejects paths outside the given project and non-directory parents', t => {
  const { directory, file } = fixture(t, '{}')
  const target = fixture(t)
  assert.throws(() => updateMcpConfig(target.file, platform, directory), /inside the project/)
  assert.throws(() => updateMcpConfig(join(file, 'config.json'), platform, directory), /not a directory/)
  assert.deepEqual(fs.readdirSync(target.directory), [])
  assert.equal(fs.readFileSync(file, 'utf8'), '{}')
})

test('init stops before backup when the original directory is replaced after reading', t => {
  const { directory } = fixture(t)
  const folder = join(directory, '.cursor')
  const file = join(folder, 'mcp.json')
  const moved = join(directory, 'moved')
  fs.mkdirSync(folder)
  fs.writeFileSync(file, '{}')
  const read = fs.readFileSync
  const mock = t.mock.method(fs, 'readFileSync', (...args) => {
    const content = read(...args)
    if (args[0] === file) {
      fs.renameSync(folder, moved)
      fs.mkdirSync(folder)
    }
    return content
  })
  assert.throws(() => updateMcpConfig(file, platform, directory), /directory changed during setup/)
  mock.mock.restore()
  assert.deepEqual(fs.readdirSync(folder), [])
  assert.deepEqual(fs.readdirSync(moved), ['mcp.json'])
  assert.equal(fs.readFileSync(join(moved, 'mcp.json'), 'utf8'), '{}')
})

test('a project opened through an alias still supports normal merge, backup and repeat init', t => {
  const { directory } = fixture(t)
  const alias = join(fixture(t).directory, 'project')
  fs.symlinkSync(directory, alias, directoryLink)
  const folder = join(directory, '.cursor')
  fs.mkdirSync(folder)
  const file = join(folder, 'mcp.json')
  const raw = '{"mcpServers":{"other":{"command":"keep"}}}\n'
  fs.writeFileSync(file, raw)
  const { backupPath } = updateMcpConfig('.cursor/mcp.json', platform, alias)
  assert.equal(fs.readFileSync(backupPath, 'utf8'), raw)
  if (process.platform !== 'win32') assert.equal(fs.statSync(backupPath).mode & 0o777, 0o600)
  const updated = fs.readFileSync(file, 'utf8')
  assert.deepEqual(JSON.parse(updated).mcpServers, {
    other: { command: 'keep' },
    meigen: { type: 'http', url: 'https://www.meigen.ai/api/mcp' },
  })
  const result = runInit(alias, 'cursor')
  assert.equal(result.status, 0, result.stderr)
  assert.equal(fs.readFileSync(file, 'utf8'), updated)
  assert.equal(fs.readdirSync(folder).length, 2)
})

test('init claude still rejects a linked config file in the project root', t => {
  const { directory, file } = fixture(t, '{}\n')
  const linked = join(directory, '.mcp.json')
  if (process.platform === 'win32') fs.symlinkSync(fixture(t).directory, linked, 'junction')
  else fs.symlinkSync(file, linked)
  const result = runInit(directory, 'claude')
  assert.equal(result.status, 1)
  assert.match(result.stderr, /regular file/)
  assert.equal(fs.readFileSync(file, 'utf8'), '{}\n')
  assert.deepEqual(fs.readdirSync(directory).sort(), ['.mcp.json', 'mcp.json'])
})

test('init preserves existing local credentials and options until migration is explicit', t => {
  const raw = JSON.stringify({ mcpServers: { meigen: { command: 'npx', args: ['meigen@3.4.0'], env: { MEIGEN_API_TOKEN: 'private-fixture' }, timeout: 240000 } } });
  const { file, directory } = fixture(t, raw);
  assert.throws(() => updateMcpConfig(file, platform, directory), /existing MeiGen connection/);
  assert.equal(fs.readFileSync(file, 'utf8'), raw);
  assert.deepEqual(fs.readdirSync(directory), ['mcp.json']);
});

test('init keeps an existing remote connection and its auth settings byte identical', t => {
  const raw = JSON.stringify({ mcpServers: { meigen: { type: 'http', url: 'https://www.meigen.ai/api/mcp', headers: { Authorization: 'private-fixture' } } } }, null, 4);
  const { file, directory } = fixture(t, raw);
  assert.deepEqual(updateMcpConfig(file, platform, directory), {});
  assert.equal(fs.readFileSync(file, 'utf8'), raw);
  assert.deepEqual(fs.readdirSync(directory), ['mcp.json']);
});

test('new VS Code config uses servers and native HTTP without a backup', t => {
  const { directory } = fixture(t)
  const file = join(directory, '.vscode', 'mcp.json')
  assert.deepEqual(updateMcpConfig(file, { wrapperKey: 'servers', needsType: true }, directory), {})
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { servers: { meigen: { type: 'http', url: 'https://www.meigen.ai/api/mcp' } } })
})

test('adding MeiGen preserves existing servers and top-level client settings', t => {
  const original = { settings: { unknown: true }, servers: { other: { command: 'existing' } } }
  const { file, directory } = fixture(t, JSON.stringify(original))
  updateMcpConfig(file, { wrapperKey: 'servers', needsType: true }, directory)
  const updated = JSON.parse(fs.readFileSync(file, 'utf8'))
  assert.deepEqual(updated.settings, original.settings)
  assert.deepEqual(updated.servers.other, original.servers.other)
  assert.equal(updated.servers.meigen.type, 'http')
})

for (const [kind, raw] of [
  ['malformed JSON', '{"mcpServers": {'],
  ['JSONC comments', '{\n // Keep this personal configuration\n "mcpServers": {}\n}'],
  ['JSONC trailing comma', '{"mcpServers": {},}'],
  ['empty file', ''],
  ['null root', 'null'],
  ['array root', '[]'],
  ['null server map', '{"mcpServers": null}'],
  ['array server map', '{"mcpServers": []}'],
  ['invalid MeiGen entry', '{"mcpServers":{"meigen":"keep-me"}}'],
  ['null MeiGen entry', '{"mcpServers":{"meigen":null}}'],
]) {
  test(`init fails closed for ${kind} without changing bytes or creating a backup`, t => {
    const { file, directory } = fixture(t, raw)
    assert.throws(() => updateMcpConfig(file, platform, directory), /Nothing was changed|Nothing was overwritten/i)
    assert.equal(fs.readFileSync(file, 'utf8'), raw)
    assert.deepEqual(fs.readdirSync(directory), ['mcp.json'])
  })
}

test('a failed atomic replacement leaves the original and backup intact and removes the temp file', t => {
  const raw = '{"mcpServers":{"other":{"command":"keep"}}}\n'
  const { file, directory } = fixture(t, raw)
  const rename = t.mock.method(fs, 'renameSync', () => { throw new Error('fixture rename failure') })
  assert.throws(() => updateMcpConfig(file, platform, directory), /fixture rename failure/)
  rename.mock.restore()
  assert.equal(fs.readFileSync(file, 'utf8'), raw)
  const files = fs.readdirSync(directory)
  assert.equal(files.some(name => name.endsWith('.tmp')), false)
  assert.equal(fs.readFileSync(join(directory, files.find(name => name.endsWith('.bak'))), 'utf8'), raw)
})

for (const [kind, entry] of [
  ['stdio OAuth mcp-remote wrapper', { type: 'stdio', command: 'npx', args: ['-y', 'mcp-remote', 'https://www.meigen.ai/api/mcp'] }],
  ['shell wrapper', { command: 'sh', args: ['-c', 'npx -y meigen@2.0.2'] }],
  ['environment wrapper', { command: '/usr/bin/env', args: ['npx', '-y', 'meigen@2.0.2'] }],
  ['URL argument', { command: 'npx', args: ['-y', 'meigen@2.0.2', 'https://www.meigen.ai/api/mcp'] }],
  ['arbitrary node program', { command: 'node', args: ['/custom/meigen-proxy.js'] }],
  ['unknown npm package', { command: 'npx', args: ['-y', 'other-meigen@2.0.2'] }],
  ['package URL', { command: 'npx', args: ['meigen@https://example.test/package.tgz'] }],
  ['npm alias', { command: 'npx', args: ['meigen@npm:other-package'] }],
  ['npx proxy flags', { command: 'npx', args: ['--package=mcp-remote', 'meigen'] }],
  ['relative executable', { command: './npx', args: ['meigen'] }],
  ['unsupported npm exec wrapper', { command: 'npm', args: ['exec', '--', 'meigen@2.0.2'] }],
  ['unsupported pnpm dlx wrapper', { command: 'pnpm', args: ['dlx', 'meigen@2.0.2'] }],
  ['local subcommand', { command: 'npx', args: ['meigen@2.0.2', 'gen'] }],
  ['missing invocation', {}],
]) {
  test(`init preserves ${kind} without writing files`, t => {
    const config = { mcpServers: { meigen: { ...entry, env: { PRIVATE_SETTING: 'keep-private' }, timeout: 240000 }, other: { command: 'other-server' } } }
    const raw = JSON.stringify(config, null, 4) + '\n'
    const { file, directory } = fixture(t, raw)
    assert.throws(() => updateMcpConfig(file, platform, directory), /existing MeiGen connection.*Nothing was changed/)
    assert.equal(fs.readFileSync(file, 'utf8'), raw)
    assert.deepEqual(fs.readdirSync(directory), ['mcp.json'])
  })
}

for (const [command, args] of [
  ['npx', ['meigen']],
  ['npx', ['-y', 'meigen@2.0.2']],
  ['npx', ['--yes', 'meigen@latest']],
  ['npx', ['meigen@3.0.0-rc.1']],
  ['/opt/homebrew/bin/npx', ['-y', 'meigen@2.0.2']],
  ['npx.cmd', ['--yes', 'meigen@2.0.2']],
  ['C:\\Program Files\\nodejs\\npx.cmd', ['meigen@2.0.2']],
]) {
  test(`init refuses to replace ${command} ${args.join(' ')} implicitly`, t => {
    const entry = { command, args, env: { MEIGEN_API_TOKEN: 'fixture' }, timeout: 240000 }
    const { file, directory } = fixture(t, JSON.stringify({ mcpServers: { meigen: entry } }))
    assert.throws(() => updateMcpConfig(file, platform, directory), /existing MeiGen connection/)
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).mcpServers.meigen, entry)
  })
}

test('init refuses a concurrent config change instead of overwriting it', t => {
  const { file, directory } = fixture(t, '{}\n')
  const read = fs.readFileSync
  let reads = 0
  const mock = t.mock.method(fs, 'readFileSync', (...args) => {
    if (args[0] === file && ++reads === 2) fs.writeFileSync(file, '{"concurrent":true}\n')
    return read(...args)
  })
  assert.throws(() => updateMcpConfig(file, platform, directory), /changed during setup/)
  mock.mock.restore()
  assert.equal(fs.readFileSync(file, 'utf8'), '{"concurrent":true}\n')
  assert.equal(fs.readdirSync(directory).some(name => name.endsWith('.tmp')), false)
})

test('init help explains native remote OAuth without reading credentials', t => {
  const output = []
  t.mock.method(console, 'log', line => output.push(line ?? ''))
  initModule.init(['--help'])
  assert.match(output.join('\n'), /Native remote OAuth/)
  assert.match(output.join('\n'), /linked config files or directories/)
  assert.doesNotMatch(output.join('\n'), /Get one at|Settings > API Keys|meigen@4\.0\.0 init/)
})

test('the CLI exits unsuccessfully on JSONC and never prints a credential or destroys the config', t => {
  const { directory } = fixture(t)
  const configDirectory = join(directory, '.cursor')
  fs.mkdirSync(configDirectory)
  const file = join(configDirectory, 'mcp.json')
  const raw = '{ // existing config\n "mcpServers": {"meigen":{"env":{"MEIGEN_API_TOKEN":"secret-fixture"}}}\n}'
  fs.writeFileSync(file, raw)
  const result = runInit(directory, 'cursor')
  assert.equal(result.status, 1)
  assert.match(result.stderr, /not valid strict JSON/)
  assert.doesNotMatch(result.stdout + result.stderr, /secret-fixture/)
  assert.equal(fs.readFileSync(file, 'utf8'), raw)
})
