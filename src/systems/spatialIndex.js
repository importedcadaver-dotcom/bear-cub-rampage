/** Uniform grid for static-world render and proximity queries. */
export function createSpatialIndex(items,cellSize=512,radiusOf=()=>0){
  if(!Number.isFinite(cellSize)||cellSize<=0)throw new RangeError('cellSize must be a positive finite number.');
  const cells=new Map(),source=Array.isArray(items)?items:[],radius=item=>Math.max(0,Number(radiusOf(item))||0);
  for(const item of source){
    if(!item||!Number.isFinite(item.x)||!Number.isFinite(item.y))continue;
    const r=radius(item),left=Math.floor((item.x-r)/cellSize),right=Math.floor((item.x+r)/cellSize),top=Math.floor((item.y-r)/cellSize),bottom=Math.floor((item.y+r)/cellSize);
    for(let x=left;x<=right;x++)for(let y=top;y<=bottom;y++){const key=x+','+y;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(item)}
  }
  function query(minX,minY,maxX,maxY){
    if(![minX,minY,maxX,maxY].every(Number.isFinite))return [];
    const l=Math.min(minX,maxX),r=Math.max(minX,maxX),t=Math.min(minY,maxY),b=Math.max(minY,maxY);
    const found=new Set();
    for(let x=Math.floor(l/cellSize);x<=Math.floor(r/cellSize);x++)for(let y=Math.floor(t/cellSize);y<=Math.floor(b/cellSize);y++){
      const cell=cells.get(x+','+y);if(!cell)continue;
      for(const item of cell){if(found.has(item))continue;const radiusValue=radius(item);
        if(item.x+radiusValue>=l&&item.x-radiusValue<=r&&item.y+radiusValue>=t&&item.y-radiusValue<=b)found.add(item)}
    }
    return [...found];
  }
  return Object.freeze({query,size:source.length,cellCount:cells.size,cellSize});
}
