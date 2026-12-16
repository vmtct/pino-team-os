/** PAP-2822: share the native Mission CRUD action mutex. */
export type MissionTagActionState=Readonly<{
 current:boolean; authorized:boolean; selectionMatches:boolean;
 modalOpen:boolean; archivePending:boolean; uncertain:boolean; reading:boolean;
 pending:boolean; writing:boolean; tagRecordId:string|null;
}>;
export function missionTagActionAllowed(s:MissionTagActionState,id:string,acquire=false):boolean{
 if(!id||!s.current||!s.authorized||!s.selectionMatches||s.modalOpen||s.archivePending||s.uncertain||s.reading)return false;
 if(!s.pending&&!s.writing&&s.tagRecordId===null)return true;
 return !acquire&&s.writing&&s.tagRecordId===id;
}
