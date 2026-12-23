// Offline only. Run with Node, Playwright and Chrome. Never opens an existing profile.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright');
const digest = b => createHash('sha256').update(b).digest('hex');
const json = f => JSON.parse(fs.readFileSync(f, 'utf8'));
async function bake([file, catalog, media, dest]) {
  const doc = json(file), snapshots = json(catalog);
  assert.equal(doc.schemaVersion, 2);
  assert.equal(doc.environment, 'staging');
  const layers = doc.items.filter(row => row.previewMask);
  assert(layers.length && new Set(layers.map(x=>x.key)).size === layers.length);
  for (const row of layers) {
    const {id,key,slot,previewMask:m,assetSha256,baseRevision} = row;
    const ref = snapshots.find(r => r.id === id);
    assert(/^[a-z0-9-]+$/.test(key) && ref?.key === key && slot === 'HEADWEAR' && ref.slot === slot);
    assert.equal(ref.revision, baseRevision, key + ': snapshot revision');
    assert.equal(m.defaultSide,'front');
    assert.equal(m.space,'asset-normalized');
    assert.equal(m.widthUnit,'asset-width');
    assert(m.strokes.length > 0);
    for (const s of m.strokes) {
      assert(['front','back'].includes(s.side) && Number.isFinite(s.width) && s.width>0);
      assert(s.points.length && s.points.every(p => p.length===2 && p.every(Number.isFinite)));
    }
    const input=fs.readFileSync(path.join(media,key+'.png'));
    assert.equal(digest(input),assetSha256,key+': source drift');
    row.png=input.toString('base64');
  }
  fs.mkdirSync(dest);
  const browser=await chromium.launch({channel:'chrome'});
  try {
    const page=await browser.newPage({offline:true});
    const manifest=[];
    for(const row of layers) {
      const {key,id,assetSha256,baseRevision,previewMask,positionX,positionY,scale,rotationDegrees}=row;
      const result=await page.evaluate(async ({png,previewMask})=>{
        const img=new Image();img.src='data:image/png;base64,'+png;await img.decode();
        const w=img.naturalWidth,h=img.naturalHeight;
        function canvas(){const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d',{willReadFrequently:true})}
        const rear=canvas(),front=canvas();
        for(const s of previewMask.strokes){
          rear.globalCompositeOperation=s.side==='back'?'source-over':'destination-out';
          rear.lineWidth=s.width*w;rear.lineCap=rear.lineJoin='round';rear.beginPath();
          const [x,y]=s.points[0];rear.moveTo(x*w,y*h);rear.lineTo(x*w+.01,y*h);
          for(const [u,v] of s.points)rear.lineTo(u*w,v*h);
          rear.stroke();
        }
        front.drawImage(img,0,0);
        const original=front.getImageData(0,0,w,h).data;
        front.globalCompositeOperation='destination-out';front.drawImage(rear.canvas,0,0);
        rear.globalCompositeOperation='source-in';rear.drawImage(img,0,0);
        const a=front.getImageData(0,0,w,h).data,b=rear.getImageData(0,0,w,h).data;
        let frontPixels=0,backPixels=0,error=0;
        for(let j=3;j<a.length;j+=4){
          if(a[j])frontPixels++;if(b[j])backPixels++;
          error=Math.max(error,Math.abs(a[j]+b[j]-original[j]));
        }
        const encode=c=>c.canvas.toDataURL('image/png').split(',')[1];
        return {w,h,frontPixels,backPixels,error,front:encode(front),back:encode(rear)};
      },row);
      const {w,h,frontPixels,backPixels,error}=result;
      assert(error<=1 && frontPixels>0 && backPixels>0, key+': invalid split '+JSON.stringify({error,frontPixels,backPixels}));
      const entry={id,key,assetSha256,baseRevision,positionX,positionY,scale,rotationDegrees,w,h};
      for(const side of ['front','back']){
        const bytes=Buffer.from(result[side],'base64'),name=key+'.'+side+'.png';
        assert(bytes.length<=10485760);
        fs.writeFileSync(path.join(dest,name),bytes,{flag:'wx'});
        entry[side]={name,sha256:digest(bytes),byteSize:bytes.length,mimeType:'image/png'};
      }
      manifest.push(entry);
      console.log(key,w,h,previewMask.strokes.length,frontPixels,backPixels,error);
    }
    fs.writeFileSync(path.join(dest,'manifest.json'), JSON.stringify({input:digest(fs.readFileSync(file)),items:manifest},null,2));
  } finally {await browser.close()}
}
bake(process.argv.slice(2)).catch(e=>{console.error(e);process.exitCode=1});
