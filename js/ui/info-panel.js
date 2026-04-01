// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Info panel — displays dataset metadata

import { bus } from '../core/event-bus.js';

export function initInfoPanel(panelEl) {
    bus.on('dataset-ready', (dataset) => {
        const h = dataset.header;
        panelEl.innerHTML = `
            <h3>Dataset Info</h3>
            <div class="info-grid">
                <span>Grid:</span><span>${h.nr} x ${h.nc} x ${Math.max(...h.nl)}</span>
                <span>Variables:</span><span>${h.numVars}</span>
                <span>Timesteps:</span><span>${h.numTimes}</span>
                <span>Projection:</span><span>Type ${h.projection}</span>
                <span>Vertical:</span><span>Type ${h.verticalSystem}</span>
                <span>Compress:</span><span>${h.compressMode}-byte</span>
                <span>Version:</span><span>${h.fileVersion || 'N/A'}</span>
            </div>
        `;
    });
}
