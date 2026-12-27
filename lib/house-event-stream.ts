// Stream only already-authorized House event pages. Every sample goes through
// the same credential, ACL and projection reader as a standalone GET.
const maxPages = 12;
export async function houseStream(request: Request, read: (request: Request) => Promise<Response>, interval = 750) {
  const url = new URL(request.url);
  if (url.hostname !== "tos.staging.pinohouse.art" || request.headers.get("x-pinoria-house-stream") !== "1") return read(request);
  const headers = new Headers(request.headers);
  headers.delete("x-pinoria-house-stream");
  const first = await read(new Request(url, {headers,signal:request.signal}));
  if (!first.ok) return first;
  let stopped = false, count = 0;
  let wake: (() => void) | undefined;
  function stop() {
    stopped = true;
    wake?.();
    request.signal.removeEventListener("abort", stop);
  }
  request.signal.addEventListener("abort", stop, {once:true});
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async pull(out) {
      try {
        if (count && !stopped) await new Promise<void>(resolve => {
          const id = setTimeout(resolve, interval);
          wake = () => {clearTimeout(id);resolve()};
        });
        if (stopped || request.signal.aborted) {stop();out.close();return}
        const response = count ? await read(new Request(url,{headers,signal:request.signal})) : first;
        if (stopped) return;
        if (!response.ok) {
          out.enqueue(encoder.encode("event: status\ndata: "+response.status+"\n\n"));
          stop();out.close();return;
        }
        const page = await response.json() as {data?:{cursor?:number}};
        const cursor = page?.data?.cursor;
        if (typeof cursor !== "number" || !Number.isSafeInteger(cursor) || cursor < Number(url.searchParams.get("after")??0)) throw Error("House cursor");
        if (stopped) return;
        url.searchParams.set("after",String(cursor));
        url.searchParams.set("t",String(Date.now()));
        out.enqueue(encoder.encode("data: "+JSON.stringify(page)+"\n\n"));
        if (++count >= maxPages) {stop();out.close()}
      } catch (error) {stop();out.error(error)}
    },
    cancel: stop,
  },{highWaterMark:0});
  return new Response(body,{headers:{"content-type":"text/event-stream; charset=utf-8","cache-control":"private, no-store, no-transform","x-content-type-options":"nosniff"}});
}
