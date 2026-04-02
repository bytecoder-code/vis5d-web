// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Volume panel — controls for multi-variable volume rendering
// (multi-volume feature inspired by Vis5dPlus)

import { createSlider, createCheckbox } from './controls.js';
import { bus } from '../core/event-bus.js';
import { state } from '../core/state.js';

function debounce(fn, ms) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), ms);
    };
}

export function initVolumePanel(panelEl) {
    bus.on('dataset-ready', (dataset) => {
        panelEl.innerHTML = '';
        const h = dataset.header;

        // Initialize per-variable volume state
        state._volumes = new Map(); // varIdx -> { enabled, colormap, opacity, threshMin, threshMax }

        const title = document.createElement('h3');
        title.textContent = 'Volume';
        panelEl.appendChild(title);

        // Global controls
        const globalSection = document.createElement('div');
        globalSection.className = 'var-section';

        const { container: sliceRow } = createSlider(
            'Slices', 16, 256, 128, 1,
            (val) => {
                state._volumeSlices = Math.round(val);
                emitAllVolumes();
            },
        );
        state._volumeSlices = 128;

        globalSection.appendChild(sliceRow);
        panelEl.appendChild(globalSection);

        // Per-variable sections
        for (let i = 0; i < h.numVars; i++) {
            createVarVolumeSection(panelEl, h, i);
        }

        bus.on('timestep-changed', () => {
            for (const [varIdx, vs] of state._volumes) {
                if (vs.enabled) {
                    bus.emit('volume-update', {
                        action: 'add',
                        varIdx,
                        colormap: vs.colormap,
                    });
                }
            }
        });
    });
}

function createVarVolumeSection(panelEl, header, varIdx) {
    const vv = state.variables[varIdx];
    const range = vv ? vv.maxVal - vv.minVal : 1;
    const step = range / 200;

    const section = document.createElement('div');
    section.className = 'var-section';
    section.style.borderLeft = '3px solid rgba(255,255,255,0.2)';
    section.style.paddingLeft = '6px';
    section.style.marginTop = '6px';

    // Variable name label
    const varLabel = document.createElement('div');
    varLabel.style.fontWeight = 'bold';
    varLabel.style.fontSize = '11px';
    varLabel.style.marginBottom = '2px';
    varLabel.textContent = header.varNames[varIdx];
    section.appendChild(varLabel);

    const vs = {
        enabled: false,
        colormap: 'rainbow',
        opacity: 0.15,
        threshMin: vv ? vv.minVal + range * 0.2 : 0.2,
        threshMax: vv ? vv.maxVal : 1,
    };
    state._volumes.set(varIdx, vs);

    const debouncedUpdate = debounce(() => emitVolumeUpdate(varIdx), 100);

    // Enable toggle
    const { container: cbRow } = createCheckbox('On', false, (checked) => {
        vs.enabled = checked;
        if (checked) {
            emitVolumeUpdate(varIdx);
        } else {
            bus.emit('volume-update', { action: 'remove', varIdx });
        }
    });

    // Colormap selector
    const cmRow = document.createElement('div');
    cmRow.className = 'control-row';
    const cmLabel = document.createElement('label');
    cmLabel.textContent = 'Cmap';
    const cmSelect = document.createElement('select');
    cmSelect.className = 'slice-select';
    for (const name of ['rainbow', 'thermal', 'cool-warm', 'grayscale']) {
        const opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name;
        cmSelect.appendChild(opt);
    }
    cmSelect.addEventListener('change', () => {
        vs.colormap = cmSelect.value;
        debouncedUpdate();
    });
    cmRow.append(cmLabel, cmSelect);

    // Opacity
    const { container: opacityRow } = createSlider(
        'Opacity', 0, 1, 0.15, 0.01,
        (val) => { vs.opacity = val; debouncedUpdate(); },
    );

    // Threshold sliders
    const { container: threshMinRow } = createSlider(
        'Thresh Lo', vv ? vv.minVal : 0, vv ? vv.maxVal : 1,
        vs.threshMin, step,
        (val) => { vs.threshMin = val; debouncedUpdate(); },
    );

    const { container: threshMaxRow } = createSlider(
        'Thresh Hi', vv ? vv.minVal : 0, vv ? vv.maxVal : 1,
        vs.threshMax, step,
        (val) => { vs.threshMax = val; debouncedUpdate(); },
    );

    section.append(cbRow, cmRow, opacityRow, threshMinRow, threshMaxRow);
    panelEl.appendChild(section);
}

function emitVolumeUpdate(varIdx) {
    const vs = state._volumes.get(varIdx);
    if (!vs || !vs.enabled) return;
    bus.emit('volume-update', {
        action: 'add',
        varIdx,
        colormap: vs.colormap,
    });
}

function emitAllVolumes() {
    if (!state._volumes) return;
    for (const [varIdx, vs] of state._volumes) {
        if (vs.enabled) {
            bus.emit('volume-update', {
                action: 'add',
                varIdx,
                colormap: vs.colormap,
            });
        }
    }
}
