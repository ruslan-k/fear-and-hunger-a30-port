const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const dir=path.join(__dirname,'../hooks');
for(const f of fs.readdirSync(dir).filter(f=>f.endsWith('.js'))) assert.equal(typeof vm.runInNewContext('('+fs.readFileSync(path.join(dir,f),'utf8')+')'),'function',f);
let jobs=[],ticks=[],now=100000;
function Cache(){this._items={};}
Cache.limit=10000000;
Cache.prototype._mustBeHeld=function(i){return !!i.reservationId||!i.bitmap.isReady();};
Cache.prototype._truncateCache=function(){};
Cache.prototype.add=function(key,bitmap){this._items[key]={key,bitmap,touch:now};};
const cache=new Cache();
const wrap=vm.runInNewContext('('+fs.readFileSync(path.join(dir,'a30-image-cache.js'),'utf8')+')',{ImageCache:Cache,ImageManager:{_imageCache:cache},setTimeout:f=>jobs.push(f),setInterval:f=>ticks.push(f),Date:{now:()=>now},console});
Cache.prototype.add=wrap(Cache.prototype.add);
function bitmap(w,h,ready=true){return {width:w,height:h,isReady:()=>ready,isRequestOnly:()=>false,addLoadListener(f){this.listener=f;},finish(){ready=true;this.listener?.();}};}
function flush(){while(jobs.length)jobs.shift()();}
assert.equal(Cache.limit,4000000);Cache.limit=8000000;assert.equal(Cache.limit,4000000);Cache.limit=3000000;assert.equal(Cache.limit,3000000);Cache.limit=10000000;
cache.add('old',bitmap(1600,1600));now++;cache.add('new',bitmap(1600,1600));flush();assert.ok(!cache._items.old&&cache._items.new);
cache.add('reserved',bitmap(1000,1000));cache._items.reserved.reservationId=0;
cache.add('pending',bitmap(1000,1000,false));flush();now+=61000;ticks[0]();assert.ok(cache._items.reserved&&cache._items.pending);assert.ok(!cache._items.new);
cache._items.pending.bitmap.finish();flush();assert.ok(cache._items.pending);
console.log('asset hooks syntax and cache ownership tests passed');
