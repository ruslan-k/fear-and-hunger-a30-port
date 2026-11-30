const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const options = {};
const PIXI = { settings: { RENDER_OPTIONS: options, RESOLUTION: 1 } };
const Graphics = {
  width: 816, height: 624,
  _createRenderer() {
    const resolution = options.resolution || PIXI.settings.RESOLUTION;
    return this._renderer = {
      screen: [this.width, this.height],
      buffer: [Math.floor(this.width * resolution), Math.floor(this.height * resolution)],
    };
  },
};
if (!process.argv.includes('--baseline')) {
  const src = fs.readFileSync(require.resolve('../mods/a30-render-480p/js/a30-render-480p.js'), 'utf8');
  vm.runInNewContext(src, { Graphics, PIXI });
}
assert.deepEqual(Graphics._createRenderer().buffer, [627, 480]);
assert.deepEqual(Graphics._renderer.screen, [816, 624]);
assert.equal(Object.hasOwn(options, 'resolution'), false);
console.log('PASS: smaller draw buffer, unchanged logical viewport and PIXI defaults');
