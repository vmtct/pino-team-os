/** PAP-2439: reorder the current assigned IDs, never add/drop an item. */
export function reorderChecklistItems(ids:readonly string[],sourceId:string,targetId:string):readonly string[]{
 const from=ids.indexOf(sourceId),to=ids.indexOf(targetId);
 if(from<0||to<0||from===to||new Set(ids).size!==ids.length)return ids;
 const next=[...ids];
 next.splice(from,1);
 next.splice(to,0,sourceId);
 return next;
}
