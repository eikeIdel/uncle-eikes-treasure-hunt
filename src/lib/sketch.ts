// Skizzen-Filter als WebGL-Shader, übernommen aus der Demo (demo/skizzen-filter.html).
// Ink-Teil nach glfx.js (Evan Wallace, MIT-Lizenz), erweitert um Entsättigung,
// Glätten, Bleistift-Modus und Papier.

export type SketchSettings = {
  mode: "ink" | "pencil";
  desat: number; // 0..100
  ink: number; // 0..100
  width: number; // 1..4
  smooth: number; // 0..100
  bright: number; // -50..50
  contrast: number; // -50..50
  order: boolean; // erst entsättigen, dann Ink
  paper: 0 | 1 | 2 | 3; // weiß, Pergament, kariert, liniert
  grain: number; // 0..100
};

export const PRESETS: Record<string, { label: string; settings: SketchSettings }> = {
  tusche: {
    label: "Tusche",
    settings: { mode: "ink", desat: 100, ink: 60, width: 1.6, smooth: 45, bright: 30, contrast: 12, order: true, paper: 0, grain: 20 },
  },
  koloriert: {
    label: "Kolorierte Skizze",
    settings: { mode: "ink", desat: 70, ink: 55, width: 1.4, smooth: 35, bright: 22, contrast: 4, order: false, paper: 0, grain: 30 },
  },
  bleistift: {
    label: "Bleistift",
    settings: { mode: "pencil", desat: 100, ink: 40, width: 2.2, smooth: 0, bright: 0, contrast: 10, order: true, paper: 0, grain: 45 },
  },
  schatzkarte: {
    label: "Schatzkarte",
    settings: { mode: "ink", desat: 88, ink: 58, width: 1.8, smooth: 45, bright: 24, contrast: 8, order: true, paper: 1, grain: 55 },
  },
};

export const DEFAULT_SETTINGS: SketchSettings = PRESETS.koloriert.settings;

export function parseSettings(json: string | null | undefined): SketchSettings {
  try {
    return { ...DEFAULT_SETTINGS, ...(json ? JSON.parse(json) : {}) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

const VS = `
attribute vec2 p; varying vec2 uv;
void main(){ uv = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }`;

const FS = `
precision highp float;
varying vec2 uv;
uniform sampler2D img;
uniform vec2 texel;
uniform vec2 res;
uniform int mode;
uniform float sat;
uniform float ink;
uniform float width;
uniform float smoothAmt;
uniform float bright;
uniform float contrast;
uniform int desatFirst;
uniform int paper;
uniform float grain;
uniform int showOriginal;

float lum(vec3 c){ return dot(c, vec3(.299,.587,.114)); }
vec3 desat(vec3 c, float s){ return mix(vec3(lum(c)), c, s); }
vec3 src(vec2 t){
  vec3 c = texture2D(img, t).rgb;
  if (smoothAmt > 0.) {
    vec2 r = texel * (.5 + smoothAmt * 3.);
    vec3 b = c * 4.;
    b += (texture2D(img, t + vec2(r.x, 0.)).rgb + texture2D(img, t - vec2(r.x, 0.)).rgb
        + texture2D(img, t + vec2(0., r.y)).rgb + texture2D(img, t - vec2(0., r.y)).rgb) * 2.;
    b += texture2D(img, t + r).rgb + texture2D(img, t - r).rgb
        + texture2D(img, t + vec2(r.x, -r.y)).rgb + texture2D(img, t + vec2(-r.x, r.y)).rgb;
    c = b / 16.;
  }
  return desatFirst == 1 ? desat(c, sat) : c;
}
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}

void main(){
  vec3 orig = texture2D(img, uv).rgb;
  if (showOriginal == 1) { gl_FragColor = vec4(orig, 1.); return; }
  vec2 dx = vec2(texel.x * width, 0.), dy = vec2(0., texel.y * width);
  vec3 col;

  if (mode == 0) {
    vec3 base = src(uv);
    vec3 bigA = vec3(0.), smallA = vec3(0.); float bigT = 0., smallT = 0.;
    for (float x = -2.; x <= 2.; x += 1.) {
      for (float y = -2.; y <= 2.; y += 1.) {
        vec3 s = src(uv + dx*x + dy*y);
        bigA += s; bigT += 1.;
        if (abs(x) + abs(y) < 2.) { smallA += s; smallT += 1.; }
      }
    }
    vec3 edge = max(vec3(0.), bigA/bigT - smallA/smallT);
    float power = ink*ink*ink*ink*ink;
    col = base - dot(edge, edge) * power * 100000.;
    if (desatFirst == 0) col = desat(col, sat);
  } else {
    float g = lum(texture2D(img, uv).rgb);
    float b = 0., wt = 0.;
    for (float x = -3.; x <= 3.; x += 1.) {
      for (float y = -3.; y <= 3.; y += 1.) {
        float w = exp(-(x*x + y*y) / 8.);
        b += lum(texture2D(img, uv + dx*x*1.5 + dy*y*1.5).rgb) * w; wt += w;
      }
    }
    b /= wt;
    float d = clamp(g / max(b, .002), 0., 1.);
    d = pow(d, 1. + ink * 6.);
    vec3 tint = orig / max(lum(orig), .06);
    col = vec3(d) * mix(vec3(1.), clamp(tint, 0., 1.6), sat * .8);
  }

  col = (col - .5) * (1. + contrast * 1.6) + .5 + bright * .6;
  col = clamp(col, 0., 1.);

  vec2 px = uv * res;
  vec3 paperCol = vec3(1.);
  if (paper == 1) {
    paperCol = vec3(.96,.9,.76);
    float v = distance(uv, vec2(.5));
    paperCol *= 1. - smoothstep(.35, .8, v) * .28;
    paperCol *= .94 + .06 * vnoise(px / 60.);
  }
  float unit = max(res.x, res.y) / 40.;
  if (paper == 2) {
    vec2 g2 = abs(fract(px / unit) - .5);
    float line = 1. - smoothstep(0., 1.4 / unit, min(.5 - g2.x, .5 - g2.y));
    paperCol = mix(paperCol, vec3(.72,.82,.93), line * .9);
  }
  if (paper == 3) {
    float gy = abs(fract(px.y / (unit * 1.4)) - .5);
    float line = 1. - smoothstep(0., 1.4 / (unit*1.4), .5 - gy);
    paperCol = mix(paperCol, vec3(.72,.82,.93), line * .9);
    float margin = 1. - smoothstep(0., 1.5, abs(px.x - unit * 2.5));
    paperCol = mix(paperCol, vec3(.93,.62,.62), margin * .85);
  }
  col *= paperCol;
  float n = vnoise(px / 2.5) * .55 + vnoise(px / 9.) * .45;
  col *= 1. - grain * .22 * (n - .3);
  gl_FragColor = vec4(clamp(col, 0., 1.), 1.);
}`;

const UNIFORMS = [
  "img", "texel", "res", "mode", "sat", "ink", "width", "smoothAmt",
  "bright", "contrast", "desatFirst", "paper", "grain", "showOriginal",
] as const;

/** Maximale Kantenlänge des gefilterten Bildes. */
export const MAX_SIDE = 1400;

export class SketchRenderer {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext;
  private u: Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
  private tex: WebGLTexture;
  private w = 0;
  private h = 0;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl", { preserveDrawingBuffer: true, premultipliedAlpha: false });
    if (!gl) throw new Error("WebGL wird von diesem Browser nicht unterstützt.");
    this.canvas = canvas;
    this.gl = gl;
    const prog = gl.createProgram()!;
    gl.attachShader(prog, this.compile(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, this.compile(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "Shader-Fehler");
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = Object.fromEntries(UNIFORMS.map((n) => [n, gl.getUniformLocation(prog, n)])) as typeof this.u;
    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  private compile(type: number, src: string) {
    const gl = this.gl;
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "Shader-Fehler");
    return s;
  }

  /** Bild laden, dabei auf MAX_SIDE verkleinern. */
  setImage(source: CanvasImageSource & { width: number; height: number }) {
    const c = scaleToCanvas(source, MAX_SIDE);
    this.w = c.width;
    this.h = c.height;
    this.canvas.width = this.w;
    this.canvas.height = this.h;
    const gl = this.gl;
    gl.viewport(0, 0, this.w, this.h);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  }

  get hasImage() {
    return this.w > 0;
  }

  render(s: SketchSettings, showOriginal = false) {
    if (!this.w) return;
    const { gl, u } = this;
    gl.uniform1i(u.img, 0);
    gl.uniform2f(u.texel, 1 / this.w, 1 / this.h);
    gl.uniform2f(u.res, this.w, this.h);
    gl.uniform1i(u.mode, s.mode === "pencil" ? 1 : 0);
    gl.uniform1f(u.sat, 1 - s.desat / 100);
    gl.uniform1f(u.ink, s.ink / 100);
    gl.uniform1f(u.width, s.width);
    gl.uniform1f(u.smoothAmt, s.smooth / 100);
    gl.uniform1f(u.bright, s.bright / 100);
    gl.uniform1f(u.contrast, s.contrast / 100);
    gl.uniform1i(u.desatFirst, s.order ? 1 : 0);
    gl.uniform1i(u.paper, s.paper);
    gl.uniform1f(u.grain, s.grain / 100);
    gl.uniform1i(u.showOriginal, showOriginal ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** Gefiltertes Ergebnis als Bilddatei (rendert vorher frisch, ohne Original-Ansicht). */
  async toBlob(s: SketchSettings, type = "image/jpeg", quality = 0.88): Promise<Blob> {
    this.render(s, false);
    return canvasToBlob(this.canvas, type, quality);
  }
}

export function scaleToCanvas(source: CanvasImageSource & { width: number; height: number }, maxSide: number) {
  const k = Math.min(1, maxSide / Math.max(source.width, source.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(source.width * k));
  c.height = Math.max(1, Math.round(source.height * k));
  c.getContext("2d")!.drawImage(source, 0, 0, c.width, c.height);
  return c;
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = "image/jpeg", quality = 0.88): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Bild konnte nicht erzeugt werden."))), type, quality),
  );
}

/** Lädt eine Bilddatei; HEIC geht nur in Browsern, die es selbst dekodieren (Safari). */
export function loadImage(src: string | Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = typeof src === "string" ? src : URL.createObjectURL(src);
    const im = new Image();
    im.onload = () => {
      if (typeof src !== "string") URL.revokeObjectURL(url);
      resolve(im);
    };
    im.onerror = () => reject(new Error("Das Bild ließ sich nicht öffnen. HEIC-Fotos gehen nicht in jedem Browser – probier JPG."));
    im.src = url;
  });
}
