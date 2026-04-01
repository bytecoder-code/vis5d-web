// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Dataset panel — manages multiple loaded datasets

import { createButton, createCheckbox } from './controls.js';
import { bus } from '../core/event-bus.js';
import { state } from '../core/state.js';

export function initDatasetPanel(panelEl) {
    // Initialize multi-dataset state
    if (!state.datasets) {
        state.datasets = []; // { name, dataset, visible }
        state.activeDatasetIdx = 0;
    }

    bus.on('dataset-added', () => {
        rebuildPanel();
    });

    bus.on('dataset-ready', () => {
        rebuildPanel();
    });

    function rebuildPanel() {
        panelEl.innerHTML = '';
        if (state.datasets.length <= 1) return;

        const title = document.createElement('h3');
        title.textContent = 'Datasets';
        panelEl.appendChild(title);

        const section = document.createElement('div');
        section.className = 'var-section';

        for (let i = 0; i < state.datasets.length; i++) {
            const ds = state.datasets[i];
            const row = document.createElement('div');
            row.className = 'control-row';
            row.style.justifyContent = 'space-between';

            const { container: cbRow, input } = createCheckbox(
                ds.name,
                ds.visible,
                (checked) => {
                    ds.visible = checked;
                    bus.emit('multi-dataset-changed');
                },
            );

            const activeBtn = createButton(
                i === state.activeDatasetIdx ? 'Active' : 'Select',
                () => {
                    state.activeDatasetIdx = i;
                    state.dataset = ds.dataset;
                    bus.emit('active-dataset-changed', ds.dataset);
                    rebuildPanel();
                },
            );
            if (i === state.activeDatasetIdx) {
                activeBtn.style.background = '#1a5276';
                activeBtn.style.fontWeight = 'bold';
            }
            activeBtn.style.fontSize = '10px';
            activeBtn.style.padding = '2px 6px';

            row.append(cbRow, activeBtn);
            section.appendChild(row);
        }

        panelEl.appendChild(section);
    }
}
