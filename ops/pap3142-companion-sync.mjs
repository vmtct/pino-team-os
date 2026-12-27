// PAP-3142. Run in a verified Founder HO Staging page with a Pi3 library export.
// No login automation or credential transfer. Preview returns a single-use apply closure.
export async function previewCompanionLibrary(page, library) {
  const host="https://ho.staging.pinohouse.art";
  const api=async(operation,body)=>{
    if(new URL(page.url()).origin!==host)throw Error("Founder HO Staging page required");
    return page.evaluate(async ({host,operation,body})=>{
      if(location.origin!==host)throw Error("Wrong environment");
      const response=await fetch("/api/founder/pinoria/companions/v2/"+operation,{
        method:body?"POST":"GET",cache:"no-store",credentials:"same-origin",redirect:"error",
        ...(body?{headers:{"content-type":"application/json"},body:JSON.stringify(body)}:{})
      });
      if(!response.ok)throw Error("Companion "+operation+" HTTP "+response.status);
      const {data}=await response.json();
      if(!data)throw Error("Missing Companion response");
      return data;
    },{host,operation,body});
  };
  if(library?.schema!=="pinoria.companion.library.v1"||!Array.isArray(library.library)||
    !library.library.length||library.library.length>40||Object.keys(library).some(k=>!["schema","version","library"].includes(k)))
    throw Error("Select a Pi3 library export without private state");
  const source=structuredClone(library);
  const remote=await api("catalog");
  const current=new Map(remote.map(r=>[r.key,r]));
  const keys=source.library.map(f=>f.id.toLowerCase());
  if(new Set(keys).size!==keys.length||remote.length!==current.size)throw Error("Duplicate species");
  const expectedVersions=Object.fromEntries(keys.map(k=>[k,current.get(k)?.version??0]));
  const payload={...source,expectedVersions};
  const preview=await api("preview",payload);
  if(preview.review!==true||preview.rows.length!==keys.length||
    !preview.rows.every((r,i)=>r.key===keys[i]&&Number.isSafeInteger(r.nextVersion)))
    throw Error("Incomplete preview");
  const changes=preview.rows.filter(r=>r.action==="CREATE"||r.action==="UPDATE");
  const blocked=preview.rows.filter(r=>!["UNCHANGED","CREATE","UPDATE"].includes(r.action));
  let used=false;
  return {rows:structuredClone(preview.rows),remoteOnly:remote.filter(r=>!keys.includes(r.key)).map(r=>r.key),
    async apply(){
      if(used||blocked.length)throw Error("Review conflicts or refresh preview");
      used=true;
      if(!changes.length)return {changed:0};
      const receipt=await api("drafts",payload);
      if(receipt.review!==false||JSON.stringify(receipt.rows)!==JSON.stringify(preview.rows))
        throw Error("Receipt mismatch. Reconcile before retry");
      const saved=await api("catalog");
      const after=new Map(saved.map(r=>[r.key,r]));
      const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
      for(const [i,r] of preview.rows.entries()){
        const actual=after.get(r.key),family={...source.library[i]};
        delete family.active;
        if(actual?.status!=="DRAFT"||actual.version!==r.nextVersion||
           JSON.stringify(stable(actual.family))!==JSON.stringify(stable(family)))
          throw Error("Draft readback mismatch. Reconcile "+r.key);
      }
      return {changed:changes.length,rows:receipt.rows};
    }
  };
}
