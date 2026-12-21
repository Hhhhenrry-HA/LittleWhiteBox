import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { cleanRevision, installCandidate } from './build/cloud-package.mjs';

const root = path.resolve(import.meta.dirname, '..');
const repository = 'Hhhhenrry-HA/LittleWhiteBox';
const branch = () => execFileSync('git', ['branch', '--show-current'], { cwd: root, encoding: 'utf8' }).trim();
const gh = (...args) => execFileSync('gh', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });

async function waitForBuild(ref, sha) {
    const query = new URLSearchParams({ branch: ref, head_sha: sha, event: 'push', per_page: '1' });
    const endpoint = `repos/${repository}/actions/workflows/check.yml/runs?${query}`;
    for (let attempt = 0; attempt < 360; attempt++) {
        if (attempt) await wait(10000);
        const [run] = JSON.parse(gh('api', '--hostname', 'github.com', endpoint)).workflow_runs;
        if (!run) {
            if (attempt >= 3) throw new Error('小号没有这次提交的开发构建，请确认已获准推送到开发分支。');
            continue;
        }
        if (run.head_sha !== sha || run.head_branch !== ref || run.event !== 'push'
            || run.path !== '.github/workflows/check.yml' || run.repository.full_name.toLowerCase() !== repository.toLowerCase()) {
            throw new Error('云端任务与本次开发提交不匹配。');
        }
        if (run.status !== 'completed') {
            if (attempt % 6 === 0) console.log(`等待云端验证：${run.html_url}`);
            continue;
        }
        if (run.conclusion !== 'success') throw new Error(`云端验证未通过（${run.conclusion}）：${run.html_url}`);
        return run;
    }
    throw new Error('等待超时。可稍后再次运行 npm run cloud:receive。');
}

async function receive() {
    const ref = branch();
    if (!ref.startsWith('codex/') || ref.startsWith('codex/release-')) {
        throw new Error('请在获准推送的小号 codex/ 开发分支上接收产物。');
    }
    const sha = cleanRevision(root);
    console.log(`核对小号开发分支 ${ref}，提交 ${sha}`);
    const run = await waitForBuild(ref, sha);
    const name = `littlewhitebox-${sha}-${run.run_attempt}`;
    fs.mkdirSync(path.join(root, 'output'), { recursive: true });
    const directory = fs.mkdtempSync(path.join(root, 'output/cloud-receive-'));
    gh('run', 'download', String(run.id), '--repo', `github.com/${repository}`, '--name', name, '--dir', directory);
    if (branch() !== ref) throw new Error('本地分支已切换，原有产物保持不变。');
    const recovery = installCandidate(root, directory, sha);
    console.log(`已安装 ${sha} 的云端产物，刷新酒馆即可使用。原版本保存在 ${recovery}`);
}

try {
    await receive();
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
