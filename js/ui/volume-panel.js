// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Volume panel — controls for volume rendering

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

        const title = document.createElement('h3');
        title.textContent = 'Volume';
        panelEl.appendChild(title);

        // Variable selector
        const varRow = document.createElement('div');
        varRow.className = 'control-row';
        const varLabel = document.createElement('label');
        varLabel.textContent = 'Var';
        const varSelect = document.createElement('select');
        varSelect.className = 'slice-select';
        for (let i = 0; i < h.numVars; i++) {
            const opt = document.createElement('option');
            opt.value = i;
            opt.textContent = h.varNames[i];
            varSelect.appendChild(opt);
        }
        varRow.append(varLabel, varSelect);
        panelEl.appendChild(varRow);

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
        cmRow.append(cmLabel, cmSelect);
        panelEl.appendChild(cmRow);

        // Enable toggle
        const section = document.createElement('div');
        section.className = 'var-section';

        const { container: cbRow } = createCheckbox('Enabled', false, (checked) => {
            state._volumeVisible = checked;
            emitUpdate();
        });
        state._volumeVisible = false;

        // Opacity (global multiplier)
        const debouncedUpdate = debounce(() => emitUpdate(), 100);

        const { container: opacityRow } = createSlider(
            'Opacity', 0, 1, 0.15, 0.01,
            (val) => { state._volumeOpacity = val; debouncedUpdate(); },
        );
        state._volumeOpacity = 0.15;

        // Transfer function: min/max threshold (values below min are transparent, above max are fully opaque)
        const v0 = state.variables[0];
        const range = v0 ? v0.maxVal - v0.minVal : 1;
        const step = range / 200;

        const { container: threshMinRow, input: threshMinInput } = createSlider(
            'Thresh Lo', v0 ? v0.minVal : 0, v0 ? v0.maxVal : 1,
            v0 ? v0.minVal + range * 0.2 : 0.2, step,
            (val) => { state._volumeThreshMin = val; debouncedUpdate(); },
        );
        state._volumeThreshMin = v0 ? v0.minVal + range * 0.2 : 0.2;

        const { container: threshMaxRow, input: threshMaxInput } = createSlider(
            'Thresh Hi', v0 ? v0.minVal : 0, v0 ? v0.maxVal : 1,
            v0 ? v0.maxVal : 1, step,
            (val) => { state._volumeThreshMax = val; debouncedUpdate(); },
        );
        state._volumeThreshMax = v0 ? v0.maxVal : 1;

        // Number of slices
        const { container: sliceRow } = createSlider(
            'Slices', 16, 256, 128, 1,
            (val) => { state._volumeSlices = Math.round(val); debouncedUpdate(); },
        );
        state._volumeSlices = 128;

        section.append(cbRow, opacityRow, threshMinRow, threshMaxRow, sliceRow);
        panelEl.appendChild(section);

        // Update threshold ranges when variable changes
        varSelect.addEventListener('change', () => {
            const vi = parseInt(varSelect.value);
            const vv = state.variables[vi];
            if (vv) {
                const r = vv.maxVal - vv.minVal;
                const s = r / 200;
                threshMinInput.min = vv.minVal;
                threshMinInput.max = vv.maxVal;
                threshMinInput.step = s;
                threshMinInput.value = vv.minVal + r * 0.2;
                state._volumeThreshMin = vv.minVal + r * 0.2;

                threshMaxInput.min = vv.minVal;
                threshMaxInput.max = vv.maxVal;
                threshMaxInput.step = s;
                threshMaxInput.value = vv.maxVal;
                state._volumeThreshMax = vv.maxVal;
            }
            emitUpdate();
        });

        cmSelect.addEventListener('change', emitUpdate);

        function emitUpdate() {
            bus.emit('volume-update', {
                varIdx: parseInt(varSelect.value),
                colormap: cmSelect.value,
            });
        }

        bus.on('timestep-changed', () => {
            if (state._volumeVisible) emitUpdate();
        });
    });
}
