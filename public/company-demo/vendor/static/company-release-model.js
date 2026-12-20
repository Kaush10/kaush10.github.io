import { activeRequest, clock, recentFailure, waitText, who } from './company-release-status.js';
const STALL_MS = 5 * 60e3;
const RESTART = { 'validate selection/imports': 'Check the selection and imports', 'verify selected snapshot': 'Verify the selected files', 'link server imports': 'Link server imports', 'read managed release history': 'Read release history', 'hand over beside the serving release': 'Start beside the running server', 'list managed processes': 'List KaushOS processes', 'stop managed processes': 'Stop the old server', 'restart scheduled task': 'Restart the scheduled task', 'wait for selected health': 'Wait for the new server' };
const count = n => Number(n).toLocaleString('en-US');
const at = ms => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const stamp = ms => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true }).replace(/\s?[AP]M$/i, '');
const usualText = ms => Number.isFinite(ms) ? clock(ms) : '';
const todo = (id, name, extra = {}) => ({ id, name, state: 'todo', time: '', ms: null, stages: [], rows: [], ...extra });
const firstProof = r => r.testFirst?.status === 'passed' && r.testFirst.target === r.integration?.commit ? r.testFirst : null;
const firstStep = r => {
    const p = firstProof(r), ms = p.finishedAt - p.startedAt;
    return { id: 'tests', name: 'Tests', state: 'done', time: Number.isFinite(ms) ? clock(ms) : 'Passed', ms: Number.isFinite(ms) ? ms : null,
        say: `${p.completed} files checked on ${p.target.slice(0, 9)} before integration. Merged candidate tests were skipped by your delivery setting.`,
        rows: [['Source', p.target.slice(0, 9)], ['Checked before integration', `${p.completed} files`], ['Merged candidate tests', 'Skipped']] };
};
const PASSES = 1;
function verifyStep(r, now, usual) {
    const passes = r.verify?.passes || [], live = passes.length && !passes.at(-1).endedAt ? passes.at(-1) : null, done = passes.filter(p => p.endedAt).length;
    const first = passes[0]?.startedAt, last = passes.at(-1), ms = first ? (last.endedAt && done >= PASSES ? last.endedAt : now) - first : null;
    const share = passes.length ? Math.min(1, (done + (live?.total ? live.done / live.total : 0)) / Math.max(PASSES, passes.length)) : 0;
    const stages = passes.map((p, i) => ({ name: p.mine ? (passes.length > 1 ? `This release, pass ${i + 1}` : 'This release') : 'Previous release, for rollback', state: p.endedAt ? 'done' : 'run', value: p.total ? p.done / p.total : 0, time: p.endedAt ? clock(p.endedAt - p.startedAt) : `${count(p.done)} of ${count(p.total)}` }));
    return { id: 'verify', name: 'Verify', ms, usualMs: usual, usual: usualText(usual), share, stages, live, done };
}
function restartStep(r, now, usual) {
    const stages = r.restart?.stages || [], seen = stages.some(s => s.stage === 'list managed processes'), total = seen ? 9 : 6, ended = stages.filter(s => s.endedAt && !s.failed).length;
    const first = stages[0]?.startedAt, live = stages.find(s => !s.endedAt), failed = stages.find(s => s.failed);
    return { id: 'restart', name: 'Restart', ms: first ? (stages.at(-1).endedAt ?? now) - first : null, usualMs: usual, share: ended / total, total, ended, live, failed,
        stages: stages.map(s => ({ name: RESTART[s.stage] || s.stage, state: s.failed ? 'bad' : s.endedAt ? 'done' : 'run', time: s.endedAt ? clock(s.endedAt - s.startedAt) : '' })) };
}
const testHolder = d => { const row = d.waits?.rows?.find(x => ['tests', 'focusedTests'].includes(x.kind) && x.job); return row ? [row.who?.name, row.job].filter(Boolean).join('’s ').replace('’s Test run', '’s test run') : ''; };
function runningSteps(r, d, now) {
    const usual = r.usual || {}, going = r.step === 'going live', p = r.testProgress, skipped = r.checks?.status === 'skipped', testingSource = r.testFirst?.enabled && r.integration?.status === 'waiting';
    const waited = Math.max(0, r.startedAt - (r.queuedAt ?? r.at ?? r.startedAt));
    const line = { id: 'line', name: 'In line', state: 'done', time: clock(waited), ms: waited, say: `Waited ${clock(waited)}.`, rows: [['Handed in', at(r.queuedAt ?? r.at ?? r.startedAt)], ['Went first', at(r.startedAt)], ...(d.lastLiveAt ? [['Last confirmed live', at(d.lastLiveAt)]] : [])] };
    const builtAt = r.build?.endedAt, buildMs = (builtAt ?? now) - r.startedAt;
    const built = builtAt || going || !!p;
    const build = { id: 'build', name: 'Build', state: testingSource ? 'todo' : built ? 'done' : 'run', value: null, time: testingSource ? '' : builtAt || !built ? clock(buildMs) : '', ms: testingSource ? null : builtAt || !built ? buildMs : null, usualMs: usual.build, stages: [{ name: `Copy commit ${r.commit || ''}`, state: testingSource ? 'todo' : builtAt ? 'done' : 'run', time: builtAt ? clock(buildMs) : '' }, ...(r.build?.files ? [{ name: `${count(r.build.files)} files`, state: 'done' }] : [])] };
    const tests = skipped && firstProof(r) ? firstStep(r) : skipped ? { id: 'tests', name: 'Tests', state: 'skip', time: 'Skipped', say: 'Skipped by your direct delivery setting. Health checks and rollback stay on.', rows: r.checks?.testCount ? [['Would have run', `${count(r.checks.testCount)} files`]] : [] }
        : r.step === 'test capacity' ? { id: 'tests', name: 'Tests', state: 'wait', value: null, time: clock(now - (r.stepAt || now)), ms: now - (r.stepAt || now), usualMs: usual.tests, say: `${testHolder(d) || 'Another check'} has the test slot. This release goes before new background checks.`, rows: [] }
            : p ? { id: 'tests', name: 'Tests', state: going || p.finishedAt ? (p.failures && !going ? 'slow' : 'done') : 'run', value: p.completed / p.total, time: p.failures ? `${p.failures} failing` : going || p.finishedAt ? clock((p.finishedAt || now) - p.startedAt) : `${p.completed} of ${p.total}`, ms: (p.finishedAt || now) - p.startedAt, usualMs: usual.tests, say: `${p.completed} of ${p.total} test files.`, rows: [['Passed', `${p.completed - (p.failures || 0)} files`], ['Failing', String(p.failures || 0)], ['Left', `${p.total - p.completed} files`], ...(Number.isFinite(usual.tests) ? [['Usually takes', clock(usual.tests)]] : [])], failures: (r.checks?.newFailures || r.checks?.failures || []).slice(0, 12).map(f => `${f.file}: ${f.name}`) }
                : { ...todo('tests', 'Tests'), state: going ? 'done' : 'run', value: null, say: 'Getting the tests ready.' };
    const v = verifyStep(r, now, usual.verify), s = restartStep(r, now, usual.restart);
    const health = r.healthProgress?.steps?.find(x => x.id === 'health'), restarted = r.healthProgress?.steps?.find(x => x.id === 'restart');
    const verify = { ...v, state: s.stages.length || restarted?.startedAt ? 'done' : going ? 'run' : 'todo', value: going ? v.share : null, time: v.ms == null ? '' : clock(v.ms) };
    const restart = { ...s, state: s.failed ? 'bad' : s.stages.length ? (restarted?.state === 'passed' ? 'done' : 'run') : 'todo', value: s.share, time: !s.stages.length ? '' : restarted?.state === 'passed' ? clock(s.ms) : `${s.ended} of ${s.total}` };
    const healthMs = health?.startedAt ? (health.endedAt ?? now) - health.startedAt : null;
    const healthStep = { id: 'health', name: 'Health', state: health?.state === 'failed' ? 'bad' : health?.state === 'passed' ? 'done' : health?.state === 'running' ? 'run' : 'todo', value: health?.state === 'running' ? null : undefined, time: healthMs == null ? '' : health?.state === 'failed' ? 'Failed' : clock(healthMs), ms: healthMs, usualMs: usual.health, stages: [{ name: 'Restart answered', state: restarted?.state === 'passed' ? 'done' : restarted?.state === 'failed' ? 'bad' : 'todo' }, { name: 'Health and release identity', state: health?.state === 'passed' ? 'done' : health?.state === 'failed' ? 'bad' : health?.state === 'running' ? 'run' : 'todo' }] };
    return [line, build, tests, verify, restart, healthStep, todo('live', 'Live', { say: 'Comes up when health passes.' })];
}
function floodSteps(r, now, usual = {}) {
    const f = r.flood, ended = r.outcome != null, failed = ended && r.outcome !== 'shipped', merging = !ended && r.step === 'merge', going = !ended && r.step === 'going live';
    const mergeMs = merging ? now - r.startedAt : f.mergeMs ?? null, p = r.phases || {}, lost = f.mergeMs || 0;
    const v = verifyStep(r, now, usual.verify), s = restartStep(r, now, usual.restart);
    const health = r.healthProgress?.steps?.find(x => x.id === 'health'), restarted = r.healthProgress?.steps?.find(x => x.id === 'restart');
    const built = ended ? !['merge', 'build'].includes(r.failedStep) : !!r.build?.endedAt || going;
    const buildMs = ended ? (Number.isFinite(p.build) ? p.build - lost : null) : merging ? null : (r.build?.endedAt ?? now) - r.startedAt - lost;
    const left = f.left?.length || 0, bad = failed && r.failedStep === 'going live', swapping = s.stages.length > 0 || !!restarted?.startedAt;
    const goMs = ended ? (p.restart ?? 0) + (p.health ?? 0) || null : swapping ? (s.ms ?? 0) + (health?.startedAt ? (health.endedAt ?? now) - health.startedAt : 0) : null;
    const rows = [['Merged', count(f.merged || 0)], ...(f.already ? [['Already in', count(f.already)]] : []), ...(left ? [['Left out', count(left)]] : [])];
    return [
        { ...todo('merge', 'Merge'), state: merging ? 'run' : 'done', value: merging ? f.done / Math.max(1, f.total) : undefined, time: merging ? `${f.done} of ${f.total}` : mergeMs == null ? '' : clock(mergeMs), ms: mergeMs, say: 'One merge of everything in line. Anything that won’t merge goes back to its owner, and the rest carry on.', rows },
        { ...todo('build', 'Build'), state: merging ? 'todo' : built ? 'done' : failed ? 'bad' : 'run', value: null, time: buildMs == null ? '' : clock(buildMs), ms: buildMs, stages: [{ name: `Copy commit ${r.commit || ''}`, state: built ? 'done' : 'run', time: '' }, ...(r.build?.files ? [{ name: `${count(r.build.files)} files`, state: 'done', time: '' }] : [])] },
        { ...v, name: 'File check', state: ended ? (built && (!failed || bad) ? 'done' : 'todo') : swapping ? 'done' : going ? 'run' : 'todo', value: going && !swapping ? v.share : null, time: ended ? (Number.isFinite(p.verify) ? clock(p.verify) : '') : v.ms == null ? '' : clock(v.ms) },
        { ...todo('golive', 'Going live'), state: bad ? 'bad' : ended ? (failed ? 'todo' : 'done') : health?.state === 'failed' || s.failed ? 'bad' : health?.state === 'passed' ? 'done' : swapping ? 'run' : 'todo', value: swapping && !ended ? s.share : undefined, time: bad ? 'Failed' : goMs == null ? '' : clock(goMs), ms: goMs, stages: [...s.stages, ...(health?.startedAt ? [{ name: 'Health check', state: health.state === 'failed' ? 'bad' : health.state === 'passed' ? 'done' : 'run', time: '' }] : [])] },
        { ...todo('live', 'Live', { say: 'Comes up when health passes.' }), ...(ended && !failed ? { state: 'done', time: at(r.liveAt || r.at), say: 'Live. Tonight’s tests will cover it.' } : {}) }
    ];
}
function floodState(r, steps, now) {
    const current = steps.find(s => ['run', 'bad'].includes(s.state)) || steps.find(s => s.state === 'todo');
    if (/restoring previous/i.test(r.stage || ''))
        return { tone: 'back', state: 'Rolling back' };
    if (r.beatAt && now - r.beatAt > STALL_MS && current?.state === 'run')
        return { tone: 'stall', state: `No progress for ${clock(now - r.beatAt)}` };
    return { tone: 'run', state: current?.id === 'merge' ? `Merging ${r.flood.done} of ${r.flood.total}` : ({ build: 'Building', verify: 'Checking files', golive: 'Going live' })[current?.id] || 'Running' };
}
function floodCard(r, base, steps, st, trail) {
    const n = r.flood.riding?.length || r.flood.total;
    return { ...base(r), model: '', head: st.head || 'Flood', title: 'Everything in line, as one release', sub: `${n} ${n === 1 ? 'item' : 'items'}`, tone: st.tone, state: st.state, clock: st.clock, since: st.since, steps, trail };
}
function runningState(r, steps, now, pc) {
    const current = steps.find(s => ['run', 'wait'].includes(s.state)) || steps.findLast(s => s.state === 'slow') || steps.find(s => s.state === 'todo');
    const restoring = /restoring previous/i.test(r.stage || ''), spent = current?.ms;
    if (restoring)
        return { tone: 'back', state: 'Rolling back', current };
    if (r.beatAt && now - r.beatAt > STALL_MS && current?.state === 'run')
        return { tone: 'stall', state: `No progress for ${clock(now - r.beatAt)}`, current };
    if (current?.state === 'wait')
        return { tone: 'wait', state: 'Waiting for a test slot', current };
    if (steps.some(s => s.id === 'tests' && s.state === 'slow' && s.failures?.length) && r.step === 'tests')
        return { tone: 'slow', state: `${steps[2].time} · checking`, current: steps[2] };
    if (Number.isFinite(spent) && Number.isFinite(current?.usualMs) && spent > current.usualMs)
        return { tone: 'slow', state: `Over by ${clock(spent - current.usualMs)}`, current };
    if (Number.isFinite(spent) && Number.isFinite(current?.usualMs)) {
        const left = current.usualMs - spent;
        return { tone: 'run', state: left < 60e3 ? `About ${Math.max(5, Math.round(left / 5e3) * 5)}s left` : `About ${Math.round(left / 60e3)} min left`, current };
    }
    return { tone: 'run', state: ({ build: 'Building', tests: 'Running tests', verify: 'Verifying files', restart: 'Restarting', health: 'Checking health' })[current?.id] || 'Running', current };
}
function nowLine(r, steps, st, pc, d = {}) {
    const c = st.current, v = steps[3], s = steps[4];
    const load = pc && (pc.disk >= 85 || pc.cpu >= 85) ? ` · ${pc.disk >= 85 ? `disk ${pc.disk}%` : `CPU ${pc.cpu}%`}${pc.top?.[0]?.cpu >= 10 ? `, ${pc.top[0].name} ${pc.top[0].cpu}%` : ''}${d.waits?.heavy?.length ? ` · alongside ${d.waits.heavy.join(', ')}` : ''}` : '';
    if (st.tone === 'back')
        return ['restoring the previous release'];
    if (c?.id === 'verify' && v.live)
        return [`verifying ${v.live.mine ? 'this release' : 'the previous release'}`, ` · ${count(v.live.done)} of ${count(v.live.total)}${load}`];
    if (c?.id === 'restart' && s.live)
        return [(RESTART[s.live.stage] || s.live.stage).toLowerCase(), ` · ${s.ended + 1} of ${s.total}`];
    if (c?.id === 'tests' && r.step === 'hand-in' && r.testProgress)
        return ['checking hand-in', ` · ${r.testProgress.completed} of ${r.testProgress.total} files${r.handIn?.active ? ` · ${r.handIn.active}` : ''}${load}`];
    if (c?.id === 'tests' && r.testProgress)
        return ['running tests', ` · ${r.testProgress.completed} of ${r.testProgress.total}${r.testProgress.failures ? `, ${r.testProgress.failures} failing` : ', none failing'}${load}`];
    if (c?.id === 'health')
        return ['asking the new server who it is'];
    if (c?.state === 'wait' && testHolder(d))
        return [`waiting for ${testHolder(d)}`];
    return [(r.stage || c?.name || 'working').toLowerCase(), load];
}
const lineHtml = ([b, rest = ''], esc) => `<b>${esc(b)}</b>${esc(rest)}`;
export function liveModel(d, { pc = null, now = Date.now(), esc = String, tickets = null, people = () => [], modelName = () => '' } = {}) {
    const r = activeRequest(d), base = (row) => ({ faces: people(row), model: modelName(row) || '', commit: row.commit || '', commits: row.commits || 0, sub: row.commits ? `${row.commits} ${row.commits === 1 ? 'commit' : 'commits'}` : '', title: row.tickets?.[0]?.title || 'A change', changes: tickets?.(row) || row.tickets || [], count: row.ticketPage?.counts?.tickets ?? row.tickets?.length ?? 0, pc });
    if (r?.flood) {
        const steps = floodSteps(r, now, r.usual), st = floodState(r, steps, now);
        return floodCard(r, base, steps, { ...st, clock: clock(now - r.startedAt), since: r.startedAt }, (r.trail || []).map(l => ({ at: stamp(l.at), text: l.text, tone: l.tone || '' })));
    }
    if (r) {
        const steps = runningSteps(r, d, now), st = runningState(r, steps, now, pc), line = nowLine(r, steps, st, pc, d);
        const trail = (r.trail || []).map(l => ({ at: stamp(l.at), text: l.text, tone: l.tone || '' }));
        const text = line.join('');
        if (trail.at(-1)?.text !== text)
            trail.push({ at: stamp(now), text, tone: st.tone, html: lineHtml(line, esc) });
        return { ...base(r), head: `${who(r)} is releasing`, tone: st.tone, state: st.state, clock: clock(now - r.startedAt), since: r.startedAt, steps, trail };
    }
    const last = (d.history || []).find(h => h.outcome === 'shipped');
    const landed = last && now - last.at < 20e3;
    const queued = d.waiting?.[0];
    const ran = last ? doneSteps(last) : [];
    const trail = (last?.trail || []).map(l => ({ at: stamp(l.at), text: l.text, tone: l.tone || '' }));
    const rest = ['line:In line', 'build:Build', 'tests:Tests', 'verify:Verify', 'restart:Restart', 'health:Health', 'live:Live'].map(x => todo(...x.split(':')));
    if (d.live?.pending)
        return { ...base({ commit: d.live.commit }), head: 'Activation needs recovery.', tone: 'stall', state: 'Health unconfirmed', clock: '', title: queued ? waitText(queued) : 'The selected version has no final health receipt.', steps: rest, trail: [{ at: stamp(now), text: 'the selected version has no final health receipt', tone: 'stall', html: lineHtml(['the selected version has no final health receipt'], esc) }] };
    const fail = recentFailure(d);
    const ended = row => floodCard(row, base, floodSteps(row, now), row.outcome === 'shipped' ? { head: 'Flood released', tone: 'done', state: 'Live', clock: row.ms ? clock(row.ms) : '' } : { head: row.outcome === 'rolled back' ? 'Flood rolled back' : 'Flood stopped', tone: row.outcome === 'rolled back' ? 'back' : 'stall', state: row.outcome === 'rolled back' ? 'All back in line' : 'Stopped', clock: row.ms ? clock(row.ms) : '' }, (row.trail || []).map(l => ({ at: stamp(l.at), text: l.text, tone: l.tone || '' })));
    if (fail?.flood)
        return ended(fail);
    if (last?.flood && landed)
        return ended(last);
    if (fail && !queued)
        return { ...base(fail), head: 'Last release didn’t ship.', tone: 'stall', state: 'Stopped', clock: '', steps: fail.failedStep ? doneSteps(fail).map((s, i, all) => { const at = ({ tests: 2, 'test capacity': 2, 'going live': 3 })[fail.failedStep] ?? 1; return i < at ? s : i === at ? { ...s, state: 'bad', value: 1, time: 'Failed' } : { ...s, state: 'todo', time: '' }; }) : rest, trail: [{ at: stamp(fail.at), text: fail.message || fail.outcome, tone: 'stall', html: lineHtml([String(fail.message || fail.outcome).slice(0, 120)], esc) }] };
    if (queued && !landed) {
        const held = queued.held === 'game';
        return { ...base(queued), head: `${who(queued)} is next`, tone: held ? 'hold' : 'wait', state: held ? 'Held for your game' : waitText(queued), clock: clock(now - (queued.queuedAt ?? queued.at)), since: queued.queuedAt ?? queued.at, steps: [{ ...todo('line', 'In line'), state: held ? 'hold' : 'wait', value: null, time: clock(now - (queued.queuedAt ?? queued.at)), say: waitText(queued), rows: [['Handed in', at(queued.queuedAt ?? queued.at)]] }, ...['build:Build', 'tests:Tests', 'verify:Verify', 'restart:Restart', 'health:Health', 'live:Live'].map(x => todo(...x.split(':')))], trail: [{ at: stamp(now), text: waitText(queued).toLowerCase(), tone: held ? 'hold' : 'wait', html: lineHtml([waitText(queued).toLowerCase()], esc) }] };
    }
    if (!last)
        return { ...base({}), head: 'Nothing shipping', tone: 'idle', state: 'Quiet', clock: '', title: 'The next release shows here', steps: ['line:In line', 'build:Build', 'tests:Tests', 'verify:Verify', 'restart:Restart', 'health:Health', 'live:Live'].map(x => todo(...x.split(':'))), trail: [] };
    return { ...base(last), head: landed ? `${who(last)} released` : 'Nothing shipping', sub: landed ? (last.commits ? `${last.commits} commits` : '') : 'Last release', tone: landed ? 'done' : 'idle', state: landed ? 'Live' : 'Quiet', clock: last.ms ? clock(last.ms) : '', steps: ran, trail: trail.length ? trail : [{ at: stamp(last.at), text: `went live · ${last.tickets?.length || 0} tickets` }] };
}
function doneSteps(h) {
    const p = h.phases || {}, t = ms => Number.isFinite(ms) ? clock(ms) : '', skipped = h.checks?.status === 'skipped', going = (h.steps || []).findLast(s => s.step === 'going live')?.ms;
    const row = (id, name, ms, extra = {}) => ({ ...todo(id, name), state: 'done', time: t(ms), ms: ms ?? null, ...extra });
    return [row('line', 'In line', h.startedAt && h.queuedAt ? h.startedAt - h.queuedAt : null, { say: 'Waited its turn.' }), row('build', 'Build', p.build), skipped && firstProof(h) ? firstStep(h) : skipped ? { ...todo('tests', 'Tests'), state: 'skip', time: 'Skipped', say: 'Skipped by your direct delivery setting.' } : row('tests', 'Tests', p.tests ?? (h.steps || []).find(s => s.step === 'tests')?.ms, { say: 'Passed.' }), row('verify', 'Verify', p.verify ?? (p.restart == null ? going : null)), row('restart', 'Restart', p.restart), row('health', 'Health', p.health), { ...row('live', 'Live', null), time: at(h.at), say: `Live at ${at(h.at)}.` }];
}
export const keyState = (d, opts) => { const m = liveModel(d, opts); return { tone: m.tone, words: `${m.steps.find(s => ['run', 'wait', 'slow', 'stall', 'back', 'hold'].includes(s.state))?.name || 'Release'} · ${m.state}` }; };
