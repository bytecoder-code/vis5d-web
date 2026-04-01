// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Time panel — timestep slider and animation controls

import { createSlider, createButton } from './controls.js';
import { bus } from '../core/event-bus.js';
import { state, setTimestep } from '../core/state.js';

export function initTimePanel(panelEl) {
    let animTimer = null;

    bus.on('dataset-ready', (dataset) => {
        if (animTimer) {
            clearInterval(animTimer);
            animTimer = null;
        }
        panelEl.innerHTML = '';
        const h = dataset.header;
        if (h.numTimes <= 1) return; // No time controls needed for single timestep

        const title = document.createElement('h3');
        title.textContent = 'Time';
        panelEl.appendChild(title);

        const { container: sliderRow, input: slider, valSpan } = createSlider(
            'Step',
            0, h.numTimes - 1, 0, 1,
            (val) => {
                const t = Math.round(val);
                setTimestep(t);
                valSpan.textContent = `${t}/${h.numTimes - 1}`;
            },
        );
        valSpan.textContent = `0/${h.numTimes - 1}`;
        panelEl.appendChild(sliderRow);

        const btnRow = document.createElement('div');
        btnRow.className = 'control-row';
        btnRow.style.justifyContent = 'center';
        btnRow.style.gap = '8px';

        const playBtn = createButton('Play', () => {
            if (animTimer) {
                clearInterval(animTimer);
                animTimer = null;
                playBtn.textContent = 'Play';
            } else {
                playBtn.textContent = 'Pause';
                animTimer = setInterval(() => {
                    let next = state.currentTime + 1;
                    if (next >= h.numTimes) next = 0;
                    slider.value = next;
                    valSpan.textContent = `${next}/${h.numTimes - 1}`;
                    setTimestep(next);
                }, state.animSpeed);
            }
        });

        btnRow.append(playBtn);
        panelEl.appendChild(btnRow);

        // Recompute isosurfaces when timestep changes
        bus.on('timestep-changed', () => {
            for (let i = 0; i < state.variables.length; i++) {
                if (state.variables[i].isoVisible) {
                    bus.emit('compute-requested', i);
                }
            }
        });
    });
}
