const text = w => `<i class="k-skel-t" style="--w:${w}"></i>`;
const pick = (label, w) => `<li><span class="k-ledger-label">${label}</span><span class="k-skel-card cc-skel-select" style="--w:${w}"></span></li>`;
const head = name => `<div class="k-group-head"><span class="k-eyebrow">${name}</span></div>`;
export const modelsIntro = 'Role defaults apply to new work. A colleague’s choice starts on their next turn.';
const memoryProvider = (name, model) => `<section class="k-group cc-memory">${head(name)}<div class="cc-compaction-form"><div class="cc-compaction-fields"><ul class="k-ledger">
  ${model ? pick('Model', '8em') : ''}<li class="k-ledger-range"><span class="k-ledger-label">Summarize after</span><span class="k-num">${text('5em')}</span><span class="cc-range-loading"><i class="k-skel-pill" style="--w:100%"></i></span></li></ul>
  ${model ? '' : '<p class="k-group-foot">Applies to all Claude chats</p>'}<div class="k-fold"><span class="cc-fold-loading">Exact value, limits and timing</span></div></div></div>
  ${model ? '' : '<div class="cc-employees-loading"><span class="cc-fold-loading">Reading who uses this setting…</span></div>'}</section>`;
export function settingsLoading(room) {
    const models = room === 'models';
    return `<div data-settings-loading data-loading role="status" aria-label="Reading ${models ? 'model choices' : 'memory settings'}"><div aria-hidden="true">
    ${models ? `<section class="k-group">${head('Next work')}<div class="cc-model-form"><ul class="k-ledger">${pick('Apply to', '6em')}${pick('Provider', '7.5em')}${pick('Model', '9em')}${pick('Effort', '6em')}</ul><p class="k-group-foot">${modelsIntro}</p></div><div class="k-actions"><button type="button" class="k-btn ghost" disabled tabindex="-1">Read latest saved choices</button></div></section><div class="k-fold"><span class="cc-fold-loading">Favorite models</span></div>`
        : `<div>${memoryProvider('Claude', false)}${memoryProvider('ChatGPT', true)}</div><div class="k-actions"><button type="button" class="k-btn ghost" disabled tabindex="-1">Read latest saved values</button></div>`}
    </div></div>`;
}
