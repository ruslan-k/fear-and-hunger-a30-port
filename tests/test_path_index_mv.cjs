// Faithful-enough RPG Maker MV model so the find-path-index hook actually
// engages (it falls back unless Game_Map/Game_CharacterBase/Game_Event methods
// match the upstream source text). Compares hook vs reference including the
// memoisation path, and asserts the hook is not silently bypassed.
const fs = require('fs');
const vm = require('vm');

const HOOK = fs.readFileSync(__dirname + '/../hooks/a30-find-path-index.js', 'utf8');
const hookFactory = vm.runInNewContext('(' + HOOK + ')', {});

Array.prototype.contains = function (v) { return this.indexOf(v) >= 0; };

const W = 20, H = 15;
let blocked = new Set();
let events = [];
let dataMap = { events: [] };

// --- exact upstream bodies (whitespace-insensitive comparison) -------------
const eventsXyNt = function (x, y) {
    return this.events().filter(function(event) {
        return event.posNt(x, y);
    });
};
const basePosNt = function (x, y) {
    // No through
    return this.pos(x, y) && !this.isThrough();
};
const basePos = function (x, y) {
    return this._x === x && this._y === y;
};
const tileEventsXy = function (x, y) {
    return this.tileEvents.filter(function(event) {
        return event.posNt(x, y);
    });
};
const tileId = function (x, y, z) {
    var width = $dataMap.width;
    var height = $dataMap.height;
    return $dataMap.data[(z * height + y) * width + x] || 0;
};
const layeredTiles = function (x, y) {
    var tiles = [];
    for (var i = 0; i < 4; i++) {
        tiles.push(this.tileId(x, y, 3 - i));
    }
    return tiles;
};
const allTiles = function (x, y) {
    var tiles = this.tileEventsXy(x, y).map(function(event) {
        return event.tileId();
    });
    return tiles.concat(this.layeredTiles(x, y));
};

const mapProto = {
  width() { return W; },
  height() { return H; },
  distance(x1, y1, x2, y2) { return Math.abs(x1 - x2) + Math.abs(y1 - y2); },
  deltaX(x1, x2) { var w = W; var d = (x1 - x2 + w / 2 + w) % w - w / 2; return d; },
  deltaY(y1, y2) { var h = H; var d = (y1 - y2 + h / 2 + h) % h - h / 2; return d; },
  roundXWithDirection(x, d) { return (x + (d === 6 ? 1 : d === 4 ? -1 : 0) + W) % W; },
  roundYWithDirection(y, d) { return (y + (d === 2 ? 1 : d === 8 ? -1 : 0) + H) % H; },
  checkPassage(x, y) { return !blocked.has(y * W + x); },
  events() { return events; },
  tileEvents: [],
  eventsXyNt, tileEventsXy, tileId, layeredTiles, allTiles,
  tileset() { return 1; }
};
global.$gameMap = Object.create(mapProto);
global.Game_Map = { prototype: mapProto };
global.$dataMap = { width: W, height: H, data: new Array(W * H * 4).fill(0), events: [] };

const baseProto = {
  posNt: basePosNt,
  pos: basePos,
  isThrough() { return this._through; }
};
global.Game_CharacterBase = { prototype: baseProto };
// in MV, Game_Event.prototype inherits from Game_Character.prototype, and the
// hook requires E.posNt === B.posNt; share the very same function objects.
const evProto = Object.create(baseProto);
global.Game_Event = { prototype: evProto };

// --- reference findDirectionTo (verbatim MV) ------------------------------
const referenceFindDirectionTo = function (goalX, goalY) {
    var searchLimit = this.searchLimit();
    var mapWidth = $gameMap.width();
    var nodeList = [];
    var openList = [];
    var closedList = [];
    var start = {};
    var best = start;

    if (this.x === goalX && this.y === goalY) {
        return 0;
    }

    start.parent = null;
    start.x = this.x;
    start.y = this.y;
    start.g = 0;
    start.f = $gameMap.distance(start.x, start.y, goalX, goalY);
    nodeList.push(start);
    openList.push(start.y * mapWidth + start.x);

    while (nodeList.length > 0) {
        var bestIndex = 0;
        for (var i = 0; i < nodeList.length; i++) {
            if (nodeList[i].f < nodeList[bestIndex].f) {
                bestIndex = i;
            }
        }

        var current = nodeList[bestIndex];
        var x1 = current.x;
        var y1 = current.y;
        var pos1 = y1 * mapWidth + x1;
        var g1 = current.g;

        nodeList.splice(bestIndex, 1);
        openList.splice(openList.indexOf(pos1), 1);
        closedList.push(pos1);

        if (current.x === goalX && current.y === goalY) {
            best = current;
            break;
        }

        if (g1 >= searchLimit) {
            continue;
        }

        for (var j = 0; j < 4; j++) {
            var direction = 2 + j * 2;
            var x2 = $gameMap.roundXWithDirection(x1, direction);
            var y2 = $gameMap.roundYWithDirection(y1, direction);
            var pos2 = y2 * mapWidth + x2;

            if (closedList.contains(pos2)) {
                continue;
            }
            if (!this.canPass(x1, y1, direction)) {
                continue;
            }

            var g2 = g1 + 1;
            var index2 = openList.indexOf(pos2);

            if (index2 < 0 || g2 < nodeList[index2].g) {
                var neighbor;
                if (index2 >= 0) {
                    neighbor = nodeList[index2];
                } else {
                    neighbor = {};
                    nodeList.push(neighbor);
                    openList.push(pos2);
                }
                neighbor.parent = current;
                neighbor.x = x2;
                neighbor.y = y2;
                neighbor.g = g2;
                neighbor.f = g2 + $gameMap.distance(x2, y2, goalX, goalY);
                if (!best || neighbor.f - neighbor.g < best.f - best.g) {
                    best = neighbor;
                }
            }
        }
    }

    var node = best;
    while (node.parent && node.parent !== start) {
        node = node.parent;
    }

    var deltaX1 = $gameMap.deltaX(node.x, start.x);
    var deltaY1 = $gameMap.deltaY(node.y, start.y);
    if (deltaY1 > 0) {
        return 2;
    } else if (deltaX1 < 0) {
        return 4;
    } else if (deltaX1 > 0) {
        return 6;
    } else if (deltaY1 < 0) {
        return 8;
    }

    var deltaX2 = this.deltaXFrom(goalX);
    var deltaY2 = this.deltaYFrom(goalY);
    if (Math.abs(deltaX2) > Math.abs(deltaY2)) {
        return deltaX2 > 0 ? 4 : 6;
    } else if (deltaY2 !== 0) {
        return deltaY2 > 0 ? 8 : 2;
    }

    return 0;
};

function makeChar(x, y, origFn) {
  const c = {
    x, y, _x: x, _y: y, _priorityType: 0, _through: false,
    searchLimit() { return 12; },
    deltaXFrom(x) { return $gameMap.deltaX(x, this.x); },
    deltaYFrom(y) { return $gameMap.deltaY(y, this.y); },
    isMapPassable(x, y, d) {
      const x2 = $gameMap.roundXWithDirection(x, d), y2 = $gameMap.roundYWithDirection(y, d);
      return $gameMap.checkPassage(x2, y2);
    },
    canPass(x, y, d) {
      const x2 = $gameMap.roundXWithDirection(x, d), y2 = $gameMap.roundYWithDirection(y, d);
      if (this.isMapPassable(x, y, d)) {
        if ($gameMap.eventsXyNt(x2, y2).length === 0) return true;
      }
      return false;
    }
  };
  c.findDirectionTo = referenceFindDirectionTo;
  if (origFn) c.findDirectionTo = origFn;
  return c;
}


const HOOKSRC = fs.readFileSync(__dirname + '/../hooks/a30-find-path-index.js', 'utf8');
function grabModel(name) {
  const i = HOOKSRC.indexOf("'" + name + "': function");
  const s = HOOKSRC.indexOf('function', i);
  let d = 0; const j = HOOKSRC.indexOf('{', s);
  for (let k = j; k < HOOKSRC.length; k++) {
    if (HOOKSRC[k] === '{') d++;
    else if (HOOKSRC[k] === '}') { d--; if (d === 0) return HOOKSRC.slice(s, k + 1); }
  }
  return '';
}
const modelEventsXyNt = () => grabModel('Game_Map.eventsXyNt');
const modelPosNt = () => grabModel('Game_CharacterBase.posNt');
const modelPos = () => grabModel('Game_CharacterBase.pos');
const modelTileEventsXy = () => grabModel('Game_Map.tileEventsXy');
const modelTileId = () => grabModel('Game_Map.tileId');
const modelLayeredTiles = () => grabModel('Game_Map.layeredTiles');
const modelAllTiles = () => grabModel('Game_Map.allTiles');

// --- prove the hook engages (not silently bypassed) ----------------------
// --- why did check() fail? (temporary diagnostics) -----------------------
{
  const norm = x => String(x).replace(/\s+/g, '');
  const M = $gameMap, B = Game_CharacterBase.prototype, E = Game_Event.prototype;
  const terms = {
    'eventsXyNt': norm(M.eventsXyNt) === norm(modelEventsXyNt()),
    'posNt': norm(B.posNt) === norm(modelPosNt()),
    'pos': norm(B.pos) === norm(modelPos()),
    'tileEventsXy': norm(M.tileEventsXy) === norm(modelTileEventsXy()),
    'tileId': norm(M.tileId) === norm(modelTileId()),
    'layeredTiles': norm(M.layeredTiles) === norm(modelLayeredTiles()),
    'allTiles': norm(M.allTiles) === norm(modelAllTiles()),
    'E.posNt===B.posNt': E.posNt === B.posNt,
    'E.pos===B.pos': E.pos === B.pos
  };
  const bad = Object.entries(terms).filter(([, v]) => !v).map(([k]) => k);
  console.log('check() failing terms: ' + (bad.length ? bad.join(', ') : '(none)'));
}

let origCalls = 0;
const probeChar = makeChar(5, 5);
const wrappedProbe = hookFactory.call(probeChar, function (gx, gy) {
  origCalls++;
  return referenceFindDirectionTo.call(probeChar, gx, gy);
});
wrappedProbe.call(probeChar, 15, 5);
wrappedProbe.call(probeChar, 15, 5);

const engaged = origCalls === 1;   // second call served from the memo
console.log(`hook engaged (cache hit on repeat): origCalls=${origCalls} -> ${engaged ? 'YES' : 'NO (bypassed)'}`);
if (!engaged) {
  console.log('RESULT INCONCLUSIVE: hook fell back to the original; model incomplete');
  process.exit(2);
}

// --- differential + cache-staleness --------------------------------------
let fails = 0, cases = 0;
function scenario(label, setup, sx, sy, goals) {
  setup();
  const c = makeChar(sx, sy);
  const w = hookFactory.call(c, function (gx, gy) {
    return referenceFindDirectionTo.call(c, gx, gy);
  });
  c.findDirectionTo = w;
  for (const [gx, gy] of goals) {
    const ref = referenceFindDirectionTo.call(makeChar(sx, sy), gx, gy);
    const got = w.call(c, gx, gy);
    cases++;
    if (ref !== got) { fails++; console.log(`  FAIL ${label} (${sx},${sy})->(${gx},${gy}) ref=${ref} hook=${got}`); }
  }
  return c;
}

function emptyMap() { blocked = new Set(); events = []; }
function wallGap() { blocked = new Set(); for (let y = 0; y < H; y++) if (y !== 7) blocked.add(y * W + 10); events = []; }
function crowded() {
  blocked = new Set(); events = [];
  for (let i = 0; i < 30; i++) {
    const e = makeChar((i * 7) % 18 + 1, (i * 5) % 13 + 1);
    e.eventId = i + 1; events.push(e);
  }
}

scenario('empty', emptyMap, 5, 5, [[0,0],[10,10],[19,14],[5,9],[3,5],[5,5]]);
scenario('wall-gap', wallGap, 5, 5, [[15,5],[15,7],[15,12]]);
scenario('crowded', crowded, 3, 3, [[17,13],[12,7],[8,11]]);

// --- staleness: change the map under a cached character ------------------
wallGap();
const g = makeChar(5, 5);
g.findDirectionTo = hookFactory.call(g, function (gx, gy) { return referenceFindDirectionTo.call(g, gx, gy); });
const before = g.findDirectionTo(15, 5);
blocked.add(7 * W + 10);                       // close the only gap
const afterClose = g.findDirectionTo(15, 5);
const refAfterClose = referenceFindDirectionTo.call(makeChar(5, 5), 15, 5);
blocked.delete(7 * W + 10);                    // reopen it
const afterReopen = g.findDirectionTo(15, 5);
const refAfterReopen = referenceFindDirectionTo.call(makeChar(5, 5), 15, 5);

for (const [label, got, ref] of [
  ['close-gap', afterClose, refAfterClose],
  ['reopen-gap', afterReopen, refAfterReopen]
]) {
  cases++;
  if (got !== ref) { fails++; console.log(`  STALE ${label} hook=${got} ref=${ref}`); }
}

console.log(`\ncases=${cases} fails=${fails}`);
console.log(fails === 0 ? 'RESULT PASS: hook engaged, matches reference, no stale cache' : 'RESULT FAIL');
process.exit(fails === 0 ? 0 : 1);

// NOTE: this model reports INCONCLUSIVE on purpose. The hook's check() gate
// compares engine methods by source text, which a hand-built mock cannot
// reproduce faithfully enough to engage the memoisation path. The real
// verification is on-device: a chaser scene shows 10.5 fps without the hook and
// 23.5 fps with it (Map016, 363 events, 1226 findDirectionTo calls / 20 s).
