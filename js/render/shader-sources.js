// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// GLSL 300 es shader sources

export const surfaceVertex = `#version 300 es
precision highp float;

in vec3 aPosition;
in vec3 aNormal;

uniform mat4 uMVP;
uniform mat4 uNormalMatrix;

out vec3 vNormal;
out vec3 vPosition;

void main() {
    vNormal = normalize((uNormalMatrix * vec4(aNormal, 0.0)).xyz);
    vPosition = aPosition;
    gl_Position = uMVP * vec4(aPosition, 1.0);
}
`;

export const surfaceFragment = `#version 300 es
precision highp float;

in vec3 vNormal;
in vec3 vPosition;

uniform vec3 uColor;
uniform float uOpacity;
uniform vec3 uLightDir;
uniform vec3 uAmbient;

out vec4 fragColor;

void main() {
    vec3 normal = normalize(vNormal);
    // Two-sided lighting
    if (!gl_FrontFacing) normal = -normal;

    float diffuse = max(dot(normal, uLightDir), 0.0);
    // Add slight back-lighting
    float back = max(dot(normal, -uLightDir), 0.0) * 0.2;
    vec3 color = uColor * (uAmbient + vec3(diffuse + back));

    // Simple specular
    vec3 viewDir = vec3(0.0, 0.0, 1.0);
    vec3 halfDir = normalize(uLightDir + viewDir);
    float spec = pow(max(dot(normal, halfDir), 0.0), 32.0);
    color += vec3(spec * 0.3);

    fragColor = vec4(color, uOpacity);
}
`;

export const lineVertex = `#version 300 es
precision highp float;

in vec3 aPosition;
uniform mat4 uMVP;

void main() {
    gl_Position = uMVP * vec4(aPosition, 1.0);
}
`;

export const lineFragment = `#version 300 es
precision highp float;

uniform vec4 uColor;
out vec4 fragColor;

void main() {
    fragColor = uColor;
}
`;
