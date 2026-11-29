// Independent cache policy inspired by PMJS; preserve scene ownership.
function (original) {
  var C = typeof ImageCache === 'function' && ImageCache;
  if (!C || typeof C.prototype._mustBeHeld !== 'function' ||
      typeof C.prototype._truncateCache !== 'function') return original;
  var d = Object.getOwnPropertyDescriptor(C, 'limit');
  if (!d || !d.configurable || !('value' in d) || !Number.isFinite(d.value)) return original;
  var cap = 4000000, ttl = 60000, requested = d.value, pending = false;
  Object.defineProperty(C, 'limit', {configurable:true, enumerable:d.enumerable,
    get:function(){return Math.min(cap, requested);},
    set:function(v){if(Number.isFinite(v) && v >= 0) requested=v;}});
  function trim(expire) {
    var cache = typeof ImageManager !== 'undefined' && ImageManager._imageCache;
    if (!cache || !cache._items || typeof cache._mustBeHeld !== 'function') return;
    var items=cache._items, now=Date.now(), list=[], budget=C.limit;
    Object.keys(items).forEach(function(key){
      var item=items[key];
      if(!item || !item.bitmap || typeof item.bitmap.isReady !== 'function') return;
      var size=(Number(item.bitmap.width)||0)*(Number(item.bitmap.height)||0);
      if(item.reservationId != null || !item.bitmap.isReady() || cache._mustBeHeld(item)) budget-=size;
      else list.push({key:key,item:item,size:size});
    });
    list.sort(function(a,b){return b.item.touch-a.item.touch;});
    list.forEach(function(e){
      if((expire && Number.isFinite(e.item.touch) && now-e.item.touch>ttl) ||
          e.size>Math.max(0,budget)) {
        if(items[e.key]===e.item) delete items[e.key];
      } else budget-=e.size;
    });
  }
  function schedule(){
    if(pending) return;
    pending=true;
    setTimeout(function(){pending=false;trim(false);},0);
  }
  setInterval(function(){trim(true);},5000);
  console.log('[A30 memory] ImageCache 4000000 pixels, TTL 60s');
  return function(key,bitmap){
    var result=original.apply(this,arguments);
    if(bitmap && typeof bitmap.addLoadListener==='function' &&
        typeof bitmap.isReady==='function' && !bitmap.isReady() &&
        !(typeof bitmap.isRequestOnly==='function' && bitmap.isRequestOnly()))
      bitmap.addLoadListener(schedule);
    schedule();
    return result;
  };
}
