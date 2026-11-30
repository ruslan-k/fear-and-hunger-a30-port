// Pass the original game's www/ directory; the game files are not bundled here.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = process.argv[2];
const tilesets = JSON.parse(fs.readFileSync(path.join(root, 'data/Tilesets.json'), 'utf8')).filter(Boolean);
const sizes = [];
function stub() {}
function Shader() { this.uniforms = {}; }
Shader.prototype.bind = stub;
function Sprite() { this.position = {}; }
const PIXI = {
    CanvasRenderer: {registerPlugin() {}}, WebGLRenderer: {registerPlugin() {}},
    ObjectRenderer: function (renderer) { this.renderer = renderer; },
    Container: stub, Graphics: stub, Shader, Sprite,
    SCALE_MODES: {LINEAR: 0}, WRAP_MODES: {CLAMP: 0},
    glCore: {GLBuffer: {createIndexBuffer() { return {}; }}},
    RenderTexture: {create(width, height) { sizes.push(width * height * 4); return {baseTexture: {_glTextures: {1: {gl}}}}; }},
};
let writes = [];
const gl = {texSubImage2D(...args) { writes.push(args); }, pixelStorei() {}};
const context = vm.createContext({PIXI, document: {createElement() { return {}; }}});
vm.runInContext(fs.readFileSync(path.join(root, 'js/libs/pixi-tilemap.js'), 'utf8'), context);
const TileRenderer = PIXI.tilemap.TileRenderer;
if (!process.argv.includes('--baseline')) vm.runInContext(fs.readFileSync(path.join(__dirname, '../mods/a30-tile-atlases/js/a30-tile-atlases.js'), 'utf8'), context);
const renderer = {gl, CONTEXT_UID: 1, textureManager: {updateTexture() {}}, bindTexture(texture, slot) { assert.ok(texture); return slot; }};
const tile = new TileRenderer(renderer);
tile.onContextChange();
assert.equal(sizes.reduce((a, b) => a + b, 0), 48 * 1024 * 1024);
assert.equal(tile.rectShader.maxTextures, 3);
assert.equal(tile.squareShader.maxTextures, 3);
for (const {tilesetNames} of tilesets) {
    const textures = tilesetNames.map(source => ({valid: true, baseTexture: {source}}));
    writes = [];
    tile.bindTextures(renderer, tile.rectShader, textures);
    assert.deepEqual(writes.map(args => args.at(-1)), tilesetNames);
    assert.equal(tile.rectShader.uniforms.uSamplers.length, 3);
}
console.log(`PASS: actual tilemap code, all ${tilesets.length} tilesets (including slot 9), 3 atlases / 48 MiB`);
