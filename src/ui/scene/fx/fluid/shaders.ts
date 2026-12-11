/**
 * GLSL (WebGL2 / ES 3.00) der Flüssigkeitssimulation nach „Stable Fluids“ (Jos Stam):
 * Advektion → Wirbelverstärkung → Divergenz → Druck (Jacobi) → Druckgradient abziehen.
 * Alle Shader zeichnen ein bildschirmfüllendes Dreieckspaar; vL/vR/vT/vB sind die Nachbartexel.
 */

export const VERTEX = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition;
uniform vec2 uTexel;
out vec2 vUv;
out vec2 vL;
out vec2 vR;
out vec2 vT;
out vec2 vB;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  vL = vUv - vec2(uTexel.x, 0.0);
  vR = vUv + vec2(uTexel.x, 0.0);
  vT = vUv + vec2(0.0, uTexel.y);
  vB = vUv - vec2(0.0, uTexel.y);
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv;
in vec2 vL;
in vec2 vR;
in vec2 vT;
in vec2 vB;
out vec4 outColor;
`;

/** Gaußförmiger Impuls; uStretch < 1 zieht ihn in die Höhe (Fontäne statt Kreis) */
export const SPLAT = `${HEAD}
uniform sampler2D uTarget;
uniform float uAspect;
uniform vec3 uValue;
uniform vec2 uPoint;
uniform float uRadius;
uniform float uStretch;
void main() {
  vec2 p = vUv - uPoint;
  p.x *= uAspect;
  p.y *= uStretch;
  vec3 splat = exp(-dot(p, p) / uRadius) * uValue;
  outColor = vec4(texture(uTarget, vUv).xyz + splat, 1.0);
}`;

/** Semi-lagrangesche Advektion: holt den Wert von dort, wo die Strömung herkommt */
export const ADVECT = `${HEAD}
uniform sampler2D uVelocity;
uniform sampler2D uSource;
uniform vec2 uVelocityTexel;
uniform float uDt;
uniform float uDissipation;
void main() {
  vec2 coord = vUv - uDt * texture(uVelocity, vUv).xy * uVelocityTexel;
  outColor = texture(uSource, coord) / (1.0 + uDissipation * uDt);
}`;

/** Auftrieb: Rauch steigt, je dichter desto stärker */
export const BUOYANCY = `${HEAD}
uniform sampler2D uVelocity;
uniform sampler2D uDye;
uniform float uDt;
uniform float uBuoyancy;
void main() {
  vec2 v = texture(uVelocity, vUv).xy;
  vec3 d = texture(uDye, vUv).rgb;
  v.y += uBuoyancy * min(1.5, max(d.r, max(d.g, d.b))) * uDt;
  outColor = vec4(v, 0.0, 1.0);
}`;

export const CURL = `${HEAD}
uniform sampler2D uVelocity;
void main() {
  float L = texture(uVelocity, vL).y;
  float R = texture(uVelocity, vR).y;
  float T = texture(uVelocity, vT).x;
  float B = texture(uVelocity, vB).x;
  outColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
}`;

/** Wirbelverstärkung (Vorticity Confinement): hält kleine Wirbel am Leben */
export const VORTICITY = `${HEAD}
uniform sampler2D uVelocity;
uniform sampler2D uCurl;
uniform float uCurlStrength;
uniform float uDt;
void main() {
  float L = texture(uCurl, vL).x;
  float R = texture(uCurl, vR).x;
  float T = texture(uCurl, vT).x;
  float B = texture(uCurl, vB).x;
  float C = texture(uCurl, vUv).x;
  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force /= length(force) + 0.0001;
  force *= uCurlStrength * C;
  force.y *= -1.0;
  vec2 v = texture(uVelocity, vUv).xy + force * uDt;
  outColor = vec4(clamp(v, -1000.0, 1000.0), 0.0, 1.0);
}`;

/** Divergenz; an den Seiten und unten prallt die Strömung ab, oben darf sie hinaus */
export const DIVERGENCE = `${HEAD}
uniform sampler2D uVelocity;
void main() {
  float L = texture(uVelocity, vL).x;
  float R = texture(uVelocity, vR).x;
  float T = texture(uVelocity, vT).y;
  float B = texture(uVelocity, vB).y;
  vec2 C = texture(uVelocity, vUv).xy;
  if (vL.x < 0.0) L = -C.x;
  if (vR.x > 1.0) R = -C.x;
  if (vB.y < 0.0) B = -C.y;
  outColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
}`;

/** Multipliziert eine Textur (Druck vom letzten Frame abschwächen statt löschen) */
export const SCALE = `${HEAD}
uniform sampler2D uTexture;
uniform float uValue;
void main() {
  outColor = uValue * texture(uTexture, vUv);
}`;

export const PRESSURE = `${HEAD}
uniform sampler2D uPressure;
uniform sampler2D uDivergence;
void main() {
  float L = texture(uPressure, vL).x;
  float R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x;
  float B = texture(uPressure, vB).x;
  float div = texture(uDivergence, vUv).x;
  outColor = vec4((L + R + B + T - div) * 0.25, 0.0, 0.0, 1.0);
}`;

export const GRADIENT_SUBTRACT = `${HEAD}
uniform sampler2D uPressure;
uniform sampler2D uVelocity;
void main() {
  float L = texture(uPressure, vL).x;
  float R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x;
  float B = texture(uPressure, vB).x;
  vec2 v = texture(uVelocity, vUv).xy - vec2(R - L, T - B);
  outColor = vec4(v, 0.0, 1.0);
}`;

/**
 * Anzeige: weiche Sättigung (1 − e^−x), damit viel Rauch leuchtet statt auszubrennen.
 * Ausgabe vormultipliziert; Deckkraft = hellster Kanal, damit der Hintergrund durchscheint.
 * Unten blendet der Rauch weich ein, damit er aus den Tasten zu steigen scheint.
 */
export const DISPLAY = `${HEAD}
uniform sampler2D uTexture;
uniform float uIntensity;
void main() {
  vec3 c = 1.0 - exp(-texture(uTexture, vUv).rgb * uIntensity);
  c *= smoothstep(0.0, 0.035, vUv.y);
  float a = max(c.r, max(c.g, c.b));
  outColor = vec4(c, a);
}`;
