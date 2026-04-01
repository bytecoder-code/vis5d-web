// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// DOM control factory — creates UI elements without any framework

export function createSlider(label, min, max, value, step, onChange) {
    const container = document.createElement('div');
    container.className = 'control-row';

    const lbl = document.createElement('label');
    lbl.textContent = label;

    const valSpan = document.createElement('span');
    valSpan.className = 'slider-value';
    valSpan.textContent = value.toFixed(2);

    const input = document.createElement('input');
    input.type = 'range';
    input.min = min;
    input.max = max;
    input.value = value;
    input.step = step;
    input.addEventListener('input', () => {
        valSpan.textContent = parseFloat(input.value).toFixed(2);
        onChange(parseFloat(input.value));
    });

    container.append(lbl, input, valSpan);
    return { container, input, valSpan };
}

export function createCheckbox(label, checked, onChange) {
    const container = document.createElement('div');
    container.className = 'control-row';

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    input.addEventListener('change', () => onChange(input.checked));

    const lbl = document.createElement('label');
    lbl.append(input, ' ' + label);

    container.append(lbl);
    return { container, input };
}

export function createButton(label, onClick) {
    const btn = document.createElement('button');
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    return btn;
}

export function createColorPicker(label, rgb, onChange) {
    const container = document.createElement('div');
    container.className = 'control-row';

    const lbl = document.createElement('label');
    lbl.textContent = label;

    const input = document.createElement('input');
    input.type = 'color';
    input.value = rgbToHex(rgb);
    input.addEventListener('input', () => {
        onChange(hexToRgb(input.value));
    });

    container.append(lbl, input);
    return { container, input };
}

function rgbToHex([r, g, b]) {
    const toHex = v => Math.round(v * 255).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToRgb(hex) {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    return [r, g, b];
}
