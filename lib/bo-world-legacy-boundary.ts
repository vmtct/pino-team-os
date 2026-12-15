/** PAP-2838: retired GLOBAL BO WorldInstance namespace. Keep World definition/catalog routes separate. */
export function isRetiredBoWorldInstancePath(path:string):boolean {
 return /^pinoria\/worlds\/(?:instances|learners|students)(?:\/|$)/.test(path);
}
