/** PAP-2768: the M1B simulation is provided only by an external isolated
 * QA harness. This actual hosted route never runs a simulation, grants,
 * persists, or forwards a business command, even when review is enabled. */
export const dynamic="force-dynamic";
const deny=()=>new Response(null,{status:404,headers:{"cache-control":"private, no-store"}});
export function GET(){return deny();}
export function POST(){return deny();}
