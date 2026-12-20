const FILES = new Set(('app api router live ui motion stable-html chat chat-memory jane-app jane-app-stream jane-app-controls jane-app-images jane-stream jane-turn jane-cards jane-actions jane-activity jane-report jane-resources jane-plane-models jane-room-lock jane-unleashed jane-scene-panel jane-scene-editor jane-memory-owner jane-held-view jane-picture-settings jane-picture-preferences jane-picture-edits jane-picture-policy jane-privacy-controls jane-composer-hold jane-call-ui jane-call-session jane-call-capture jane-call-pcm jane-call-pcm-worklet jane-dictation jane-voice-playback jane-thinking-settings jane-tuning-settings jane-local-mode jane-commands jane-sounds jane-event-intents jane-pc-intents jane-changes-intents jane-watches jane-client-faults jane-fault-data').split(' ').map(n => n + '.js'));
const PARTS = new Set(('jane chat ask next classic activity library settings speech notifications pictures models context conversations turns control redo queue saved memories facts actions cancel events resources model-state model-choice generation tools estimate batches image images jobs room state lock challenge verify touch scene scenes history watches places weather search location audio calls skills thinking tuning scorecard brief notices kept feedback preferences versions').split(' '));
const KINDS = new Set(['error', 'rejection', 'module', 'api', 'timeout']);
const MESSAGES = new Set(['Script error', 'TypeError: cannot read property of null or undefined', 'TypeError: value is not a function', 'ReferenceError: identifier is not defined', 'ReferenceError: access before initialization', 'SyntaxError: identifier already declared', 'SyntaxError: unexpected input', 'RangeError: call stack exceeded', 'Module import failed', 'Network request failed', 'ResizeObserver loop']);
const pathOf = value => { try {
    return new URL(typeof value === 'string' ? value.slice(0, 2048) : '', 'http://local.invalid').pathname;
}
catch {
    return '';
} };
export const janePage = value => /^\/(?:jane|chat)(?:\/|$)/.test(pathOf(value));
export function faultPath(value, api = false) {
    const p = pathOf(value);
    if (api ? !p.startsWith('/api/jane/') : !janePage(p))
        return null;
    return p.split('/').slice(0, 12).map((part, i) => i === 0 ? '' : api && i === 1 ? 'api' : PARTS.has(part) ? part : ':id').join('/');
}
export function faultFile(value) {
    const p = pathOf(value), name = p.split('/').pop();
    return FILES.has(name) ? '/static/' + name : null;
}
export function faultMessage(value, kind = 'error') {
    if (kind === 'module')
        return 'Module import failed';
    if (kind === 'api')
        return 'Jane API server error';
    if (kind === 'timeout')
        return 'Jane API timeout';
    const text = typeof value === 'string' ? value.slice(0, 1024) : '';
    if (MESSAGES.has(text))
        return text;
    if (/^Script error\.?$/.test(text))
        return 'Script error';
    if (/Cannot read (?:properties|property) of (?:null|undefined)/.test(text))
        return 'TypeError: cannot read property of null or undefined';
    if (/is not a function/.test(text))
        return 'TypeError: value is not a function';
    if (/is not defined/.test(text))
        return 'ReferenceError: identifier is not defined';
    if (/before initialization/.test(text))
        return 'ReferenceError: access before initialization';
    if (/has already been declared/.test(text))
        return 'SyntaxError: identifier already declared';
    if (/Unexpected (?:token|identifier|end)|JSON\.parse/.test(text))
        return 'SyntaxError: unexpected input';
    if (/Maximum call stack size exceeded|too much recursion/.test(text))
        return 'RangeError: call stack exceeded';
    if (/Failed to fetch dynamically imported module|Importing a module script failed|Failed to load module script/.test(text))
        return 'Module import failed';
    if (/^(?:TypeError: )?(?:Failed to fetch|Load failed|NetworkError when attempting to fetch resource\.)$/.test(text))
        return 'Network request failed';
    if (/^ResizeObserver loop/.test(text))
        return 'ResizeObserver loop';
    const type = /^(TypeError|ReferenceError|SyntaxError|RangeError|URIError|EvalError|Error)(?::|$)/.exec(text)?.[1] || 'Error';
    return type + ': details redacted';
}
const number = (n, max) => Number.isInteger(n) && n >= 0 && n <= max ? n : null;
export function cleanFault(input, { room = false, now = Date.now() } = {}) {
    if (room || input?.room === true)
        return { at: new Date(now).toISOString(), room: true };
    const kind = KINDS.has(input?.kind) ? input.kind : 'error';
    const version = typeof input?.version === 'string' && /^(?:h1-)?[a-f0-9]{12,64}(?:-[a-f0-9-]{8,80})?$/.test(input.version) ? input.version : null;
    return { at: new Date(now).toISOString(), room: false, kind, route: faultPath(input?.route), version,
        viewport: { width: number(input?.viewport?.width, 16384), height: number(input?.viewport?.height, 16384) },
        device: ['phone', 'tablet', 'desktop'].includes(input?.device) ? input.device : 'unknown',
        message: faultMessage(input?.message, kind), file: faultFile(input?.file), line: number(input?.line, 1000000),
        apiPath: faultPath(input?.apiPath, true), status: Number.isInteger(input?.status) && input.status >= 500 && input.status <= 599 ? input.status : null };
}
