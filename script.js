
// 追加：wabt のモジュール読込
import initWabt from "https://esm.sh/wabt@1.0.36";
const wabt = await initWabt();

const logEl = document.getElementById('log');
const log = (...xs) => { console.log(...xs); logEl.textContent += xs.join(' ') + '\n'; };
const clearLog = () => { logEl.textContent = ""; };

const imports = { env: { print: (x) => log(x >>> 0) } };

// 既存：.wasm をそのまま実行する関数（残してもOK）
async function runWasmFromFile(file) {
    const buf = await file.arrayBuffer();
    clearLog();
    const { instance } = await WebAssembly.instantiate(buf, imports);
    instance.exports.main?.();
}

// 新規：.wat をコンパイルして実行
async function runWatFromFile(file) {
    // text() が一番簡単（エンコーディングは基本 UTF-8 を想定）
    const watText = await file.text();

    // 1) パース
    const mod = wabt.parseWat(file.name || "inline.wat", watText);

    // 2) バイナリ化
    const { buffer, log: wabtLog } = mod.toBinary({
        log: true,
        write_debug_names: true,
    });
    if (wabtLog) console.info("[wabt]", wabtLog);

    // 3) instantiate & 実行
    clearLog();
    try {
        const { instance } = await WebAssembly.instantiate(buffer, imports);
        instance.exports.main?.();
    } finally {
        mod.destroy(); // 後始末
    }
}

// 拡張：拡張子を見て .wat は runWatFromFile、.wasm は runWasmFromFile
async function runFromFileSmart(file) {
    const name = (file.name || "").toLowerCase();
    const isWat = name.endsWith(".wat") || name.endsWith(".wast") ||
          file.type === "text/plain";
    if (isWat) return runWatFromFile(file);
    return runWasmFromFile(file);
}


// ファイルボタン
document.getElementById('load-file').addEventListener('click', () => {
    const file = document.getElementById('file').files?.[0];
    if (!file) return log('ファイルを選択してください');
    runFromFileSmart(file).catch(err => log('Error:', err?.message || err));
});

// （任意）ドロップ対応
const drop = document.getElementById('drop');
['dragenter','dragover'].forEach(ev =>
    drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('dragover'); })
);
['dragleave','drop'].forEach(ev =>
    drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('dragover'); })
);
drop.addEventListener('drop', e => {
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    runFromFileSmart(file).catch(err => log('Error:', err?.message || err));
});

// （任意）クエリで ?wat= or ?wasm= をサポート
const params = new URLSearchParams(location.search);
const watUrl  = params.get('wat');
const wasmUrl = params.get('wasm');
if (watUrl) {
    (async () => {
        const res = await fetch(watUrl);
        const text = await res.text();
        const mod = wabt.parseWat(watUrl, text);
        const { buffer } = mod.toBinary({ write_debug_names: true });
        clearLog();
        const { instance } = await WebAssembly.instantiate(buffer, imports);
        instance.exports.main?.();
        mod.destroy();
    })().catch(err => log('Error:', err?.message || err));
} else if (wasmUrl) {
    (async () => {
        const res = await fetch(wasmUrl);
        const buf = await res.arrayBuffer();
        clearLog();
        const { instance } = await WebAssembly.instantiate(buf, imports);
        instance.exports.main?.();
    })().catch(err => log('Error:', err?.message || err));
}
