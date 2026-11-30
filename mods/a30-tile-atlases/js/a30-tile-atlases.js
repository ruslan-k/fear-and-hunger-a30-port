(function () {
    var proto = PIXI.tilemap.TileRenderer.prototype;
    var onContextChange = proto.onContextChange;
    proto.onContextChange = function () {
        // shortcut: stock F&H 1.4.1 uses nine sheets; revert for packs with more than twelve.
        if (this.maxTextures === 4) this.maxTextures = 3;
        return onContextChange.apply(this, arguments);
    };
})();
