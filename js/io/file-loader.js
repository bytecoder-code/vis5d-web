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
