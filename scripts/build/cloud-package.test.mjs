import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { cleanRevision, exportCandidate, installCandidate } from './cloud-package.mjs';
import { outputFiles } from './artifacts.mjs';
import { generated } from './targets.mjs';

function checkout(t) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lwb-receive-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const git = (...args) => execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', ...args], { cwd: root });
    const write = (file, text) => {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, text);
    };
    git('init', '--quiet');
    write(path.join(root, '.gitignore'), '/output/\n');
    write(path.join(root, 'source.js'), 'source');
    write(path.join(root, 'dist/old.js'), 'old');
    write(path.join(root, generated.identity), 'old');
    git('add', '.');
    git('commit', '--quiet', '--no-gpg-sign', '-m', 'fixture');
    const sha = cleanRevision(root);
    const stage = path.join(root, 'output/stage');
    const directory = path.join(root, 'output/cloud-package');
    const targets = ['dist/manifest.json', 'dist/host/plugin.js', 'dist/server/runtime.json', ...Object.values(generated)];
    for (const file of targets) write(path.join(stage, file), 'new');
    exportCandidate(root, stage, outputFiles(stage));
    return { root, directory, sha, targets, write, git };
}

// Contract: a clean checkout receives the entire matching build, with the old
// files recoverable. Mixing old chunks and a new entry breaks the installed app.
test('a verified package replaces dist and only generator-owned files', t => {
    const { root, directory, sha, targets } = checkout(t);
    const backup = installCandidate(root, directory, sha);
    for (const file of targets) assert.equal(fs.readFileSync(path.join(root, file), 'utf8'), 'new');
    assert.equal(fs.existsSync(path.join(root, 'dist/old.js')), false);
    assert.equal(fs.readFileSync(path.join(backup, 'dist/old.js'), 'utf8'), 'old');
    assert.equal(fs.readFileSync(path.join(backup, generated.identity), 'utf8'), 'old');
    assert.equal(fs.readFileSync(path.join(root, 'source.js'), 'utf8'), 'source');
});

// Contract: interrupted downloads, wrong versions and concurrent edits must
// preserve both the running build and the user's work.
test('a stale, modified or out-of-scope package stops before installation', t => {
    const { root, directory, sha, write, git } = checkout(t);
    const receive = () => installCandidate(root, directory, sha);
    assert.throws(() => installCandidate(root, directory, 'wrong'));
    const entry = path.join(directory, 'files/dist/host/plugin.js');
    write(entry, 'corrupt');
    assert.throws(receive);
    write(entry, 'new');
    const extra = path.join(directory, 'files/source.js');
    write(extra, 'unexpected');
    assert.throws(receive);
    fs.unlinkSync(extra);
    const draft = path.join(root, 'draft.js');
    write(draft, 'draft');
    assert.throws(receive);
    git('add', 'draft.js');
    assert.throws(receive);
    git('commit', '--quiet', '--no-gpg-sign', '-m', 'next');
    assert.throws(receive);
    assert.equal(fs.readFileSync(draft, 'utf8'), 'draft');
    assert.equal(fs.readFileSync(path.join(root, 'dist/old.js'), 'utf8'), 'old');
    assert.equal(fs.readFileSync(path.join(root, generated.identity), 'utf8'), 'old');
    assert.equal(fs.readFileSync(path.join(root, 'source.js'), 'utf8'), 'source');
});
