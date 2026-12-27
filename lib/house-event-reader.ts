// One stream per mounted viewer. A full reconnect still starts at the
// canonical snapshot. The cursor is advanced only by the existing parser.
export async function consumeHousePages(response: Response, onPage:(page:Response)=>Promise<boolean>, heartbeat:()=>void) {
  if (!response.body || !response.headers.get("content-type")?.startsWith("text/event-stream")) return false;
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let pending = "", accepted = false;
  try {
    while (true) {
      const {done,value} = await reader.read();
      if (done) return accepted && !pending;
      pending += decoder.decode(value,{stream:true});
      let end;
      while ((end=pending.indexOf("\n\n"))>=0) {
        const entry=pending.slice(0,end);
        pending=pending.slice(end+2);
        const status=/^event: status\ndata: ([45]\d\d)$/.exec(entry);
        if (!status && !entry.startsWith("data: ")) return false;
        heartbeat();
        const page = status ? new Response(null,{status:Number(status[1])}) : new Response(entry.slice(6));
        if (!await onPage(page) || status) return false;
        accepted=true;
      }
      if (pending.length>4*1024*1024) return false;
    }
  } finally {await reader.cancel().catch(()=>{});reader.releaseLock()}
}
