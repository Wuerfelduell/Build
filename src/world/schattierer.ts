// Two small shaders for the world, both on the art-pixel grid (one step per pixel of the drawings, ordered dither
// between steps) so fog and light look drawn, not airbrushed:
//   "nebel"       the fog blanket: its density map plus drifting noise, in a few flat tones
//   "lichtstufen" the light map: smooth lights cut into steps
// Without WebGL nothing is registered and the plain blanket and light map are shown as they are.
import Phaser from "phaser";

const BAYER = `
float bayer2(vec2 a){ a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
float bayer(vec2 a){ return bayer2(.5 * a) * .25 + bayer2(a); }
`;

const NEBEL = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMainSampler;
uniform sampler2D uRausch;
uniform float uZeit;
uniform float uDunst;
uniform vec2 uFeld;
uniform vec3 uHell;
uniform vec3 uTief;
varying vec2 outTexCoord;
varying vec4 outTint;
${BAYER}
void main() {
  vec2 p = floor(outTexCoord * uFeld);
  float d = texture2D(uMainSampler, (p + .5) / uFeld).a;
  if (d + uDunst < .01) { gl_FragColor = vec4(0.); return; }
  float a = texture2D(uRausch, fract(p / vec2(210., 130.) + vec2(uZeit * .0035, uZeit * .0008))).r;
  float b = texture2D(uRausch, fract(p / vec2(96., 58.) + vec2(uZeit * -.006, uZeit * .002) + a * .12)).r;
  float n = a * .6 + b * .4;
  float v = d + (n - .5) * 1.25 * smoothstep(0., .3, d) * (1.04 - d) * 1.35;
  v = max(v, uDunst * smoothstep(.46, .8, n));
  float t = .5 + (bayer(p) - .47) * .55; // narrow dither: flat banks with frayed edges
  float q = clamp(floor(v * 7. + t) / 7., 0., 1.);
  float h = clamp(floor((n * 1.5 - .3) * 4. + t) / 4., 0., 1.);
  gl_FragColor = vec4(mix(uTief, uHell, h) * q, q) * outTint.a;
}`;

const LICHT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMainSampler;
uniform vec2 uFeld;
uniform vec2 uVersatz;
uniform float uStufen;
uniform vec3 uGrund;
varying vec2 outTexCoord;
${BAYER}
void main() {
  vec3 c = texture2D(uMainSampler, outTexCoord).rgb;
  if (uStufen > 0.) {
    vec2 p = floor(vec2(outTexCoord.x, 1. - outTexCoord.y) * uFeld) + uVersatz;
    // Only what the lights add is cut into steps; the plain colour of the hour stays even
    vec3 z = max(c - uGrund, 0.);
    float m = max(z.r, max(z.g, z.b));
    float s = floor(m * uStufen + .5 + (bayer(p) - .47) * .7) / uStufen;
    c = uGrund + z * (s / max(m, .001));
    // Where lights pile up they level off instead of burning white walls and snow out (.5 = as drawn, 1. = twice as bright)
    float h = max(c.r, max(c.g, c.b));
    if (h > .5) c *= (.5 + .2 * (1. - exp((.5 - h) / .2))) / h;
  }
  gl_FragColor = vec4(c, 1.);
}`;

const farbe = (n: number): [number, number, number] => [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];

export class NebelPipeline extends Phaser.Renderer.WebGL.Pipelines.SinglePipeline {
  zeit = 0;
  dunst = 0;
  feld: [number, number] = [1, 1];
  hell = 0xb4c4bb;
  tief = 0x71857d;
  constructor(game: Phaser.Game) { super({ game, name: "nebel", fragShader: NEBEL }); }
  override onBind() {
    this.set1f("uZeit", this.zeit).set1f("uDunst", this.dunst).set2f("uFeld", ...this.feld).set3f("uHell", ...farbe(this.hell)).set3f("uTief", ...farbe(this.tief)).set1i("uRausch", 1);
    const r = this.game.textures.get("nebelrauschen").source[0]?.glTexture;
    if (r) this.bindTexture(r, 1);
  }
}

export class LichtPipeline extends Phaser.Renderer.WebGL.Pipelines.SinglePipeline {
  feld: [number, number] = [1, 1];
  versatz: [number, number] = [0, 0];
  stufen = 0;
  grund = 0x808080;
  constructor(game: Phaser.Game) { super({ game, name: "lichtstufen", fragShader: LICHT }); }
  override onBind() { this.set2f("uFeld", ...this.feld).set2f("uVersatz", ...this.versatz).set1f("uStufen", this.stufen).set3f("uGrund", ...farbe(this.grund)); }
}

export type Schattierer = { nebel: NebelPipeline; licht: LichtPipeline; mal2: number; plus: number };
let fertig: { game: Phaser.Game; s: Schattierer } | null = null;

/** Registers both shaders and the blend mode "times two" (0.5 leaves a pixel as it is, more brightens it). */
export function schattierer(scene: Phaser.Scene): Schattierer | null {
  const r = scene.renderer;
  if (!(r instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return null;
  if (fertig?.game === scene.game) return fertig.s;
  const nebel = new NebelPipeline(scene.game), licht = new LichtPipeline(scene.game);
  r.pipelines.add("nebel", nebel);
  r.pipelines.add("lichtstufen", licht);
  const mal2 = r.addBlendMode([r.gl.DST_COLOR, r.gl.SRC_COLOR], r.gl.FUNC_ADD);
  // Phaser's own ADD also scales what is already there, so of two overlapping lights the later one cut a dark square
  const plus = r.addBlendMode([r.gl.ONE, r.gl.ONE], r.gl.FUNC_ADD);
  fertig = { game: scene.game, s: { nebel, licht, mal2, plus } };
  return fertig.s;
}
