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

async function loadFromUrl(url) {
    const name = decodeURIComponent(url.split('/').pop());
    bus.emit('loading-start', name);
    try {
        const resp = await fetch(url);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const buffer = await resp.arrayBuffer();
        bus.emit('file-loaded', { buffer, name });
    } catch (err) {
        bus.emit('loading-error', err.message);
    }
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
