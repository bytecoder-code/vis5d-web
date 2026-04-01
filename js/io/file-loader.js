// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// File loader — handles file input and drag-drop, emits ArrayBuffer

import { bus } from '../core/event-bus.js';

export function initFileLoader(dropTarget, fileInput) {
    fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) loadFile(file);
    });

    dropTarget.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropTarget.classList.add('drag-over');
    });

    dropTarget.addEventListener('dragleave', () => {
        dropTarget.classList.remove('drag-over');
    });

    dropTarget.addEventListener('drop', (e) => {
        e.preventDefault();
        dropTarget.classList.remove('drag-over');
        const file = e.dataTransfer.files[0];
        if (file) loadFile(file);
    });

    // Check for ?file=URL parameter and load from remote
    const params = new URLSearchParams(window.location.search);
    const fileUrl = params.get('file');
    if (fileUrl) {
        loadFromUrl(fileUrl);
    }

    // Listen for postMessage from parent shell
    window.addEventListener('message', (e) => {
        if (e.data && e.data.type === 'load-file' && e.data.url) {
            loadFromUrl(e.data.url);
        }
    });
}

function extractFileName(url) {
    try {
        const parsed = new URL(url);
        // If this is a proxy URL, extract the real filename from the url= param
        const proxied = parsed.searchParams.get('url');
        if (proxied) {
            return decodeURIComponent(proxied.split('/').pop().split('?')[0]);
        }
    } catch {}
    return decodeURIComponent(url.split('/').pop().split('?')[0]);
}

async function loadFromUrl(url) {
    const name = extractFileName(url);
    bus.emit('loading-start', name);
    showLoadingOverlay(name);
    try {
        const resp = await fetch(url);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const contentLength = parseInt(resp.headers.get('Content-Length'), 10);
        if (contentLength && resp.body) {
            const buffer = await readWithProgress(resp.body, contentLength, name);
            hideLoadingOverlay();
            bus.emit('file-loaded', { buffer, name });
        } else {
            updateLoadingProgress(-1, 0, name);
            const buffer = await resp.arrayBuffer();
            hideLoadingOverlay();
            bus.emit('file-loaded', { buffer, name });
        }
    } catch (err) {
        hideLoadingOverlay();
        bus.emit('loading-error', err.message);
    }
}

async function readWithProgress(body, total, name) {
    const reader = body.getReader();
    const chunks = [];
    let received = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.length;
        updateLoadingProgress(received, total, name);
    }
    const buffer = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
        buffer.set(chunk, offset);
        offset += chunk.length;
    }
    return buffer.buffer;
}

function formatBytes(bytes) {
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function showLoadingOverlay(name) {
    const el = document.getElementById('loading-overlay');
    if (!el) return;
    el.classList.remove('hidden');
    document.getElementById('loading-title').textContent = `Loading ${name}`;
    const bar = document.getElementById('loading-bar');
    bar.style.width = '0%';
    bar.classList.add('indeterminate');
    document.getElementById('loading-detail').textContent = 'Connecting...';
}

function updateLoadingProgress(received, total, name) {
    const bar = document.getElementById('loading-bar');
    const detail = document.getElementById('loading-detail');
    if (!bar) return;
    if (received < 0) {
        bar.classList.add('indeterminate');
        detail.textContent = 'Downloading...';
    } else {
        bar.classList.remove('indeterminate');
        const pct = Math.min(100, (received / total) * 100);
        bar.style.width = pct.toFixed(1) + '%';
        detail.textContent = `${formatBytes(received)} / ${formatBytes(total)} (${pct.toFixed(0)}%)`;
    }
}

function hideLoadingOverlay() {
    const el = document.getElementById('loading-overlay');
    if (el) el.classList.add('hidden');
}

async function loadFile(file) {
    bus.emit('loading-start', file.name);
    try {
        const buffer = await file.arrayBuffer();
        bus.emit('file-loaded', { buffer, name: file.name });
    } catch (err) {
        bus.emit('loading-error', err.message);
    }
}
