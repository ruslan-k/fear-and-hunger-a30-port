(function () {
    var create = Graphics._createRenderer;
    var options = PIXI.settings.RENDER_OPTIONS;
    Graphics._createRenderer = function () {
        var hadResolution = Object.prototype.hasOwnProperty.call(options, 'resolution');
        var previous = options.resolution;
        // Set only the GameCanvas renderer's backing scale; keep MV's viewport and assets unchanged.
        options.resolution = 480 / 624;
        try {
            return create.apply(this, arguments);
        } finally {
            if (hadResolution) options.resolution = previous;
            else delete options.resolution;
        }
    };
})();
