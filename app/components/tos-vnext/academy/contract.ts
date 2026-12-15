/** PAP-2820: display and command contract; no scoring or qualification authority in the UI. */
export type ModuleCode="FND-01"|"FND-03"|"FND-04";
export type Lesson={
 id:string;title:string;body:string;takeaway:string;
 interaction:
 |{kind:"flashcard";front:string;back:string}
 |{kind:"scenario";prompt:string;options:readonly string[];correct:number;feedback:string}
 |{kind:"sequence";prompt:string;steps:readonly string[];order:readonly number[];feedback:string};
};
export type AcademyModule={code:ModuleCode;version:1;title:string;summary:string;minutes:number;lessons:readonly Lesson[];testMinutes:number;passingScore:number};
export type QuestionView={id:string;prompt:string;options:readonly {id:string;label:string}[]};
export type TestResult={score:number;correct:number;total:number;passed:boolean;elapsedSeconds:number;reviewTopics:readonly string[];timedOut:boolean};
export type AttemptView={id:string;startedAt:number;deadlineAt:number;status:"ACTIVE"|"SUBMITTED";questions:readonly QuestionView[];answers:Readonly<Record<string,string>>;result?:TestResult};
export type AcademySnapshot={completed:Readonly<Partial<Record<ModuleCode,readonly string[]>>>;attempts:Readonly<Partial<Record<ModuleCode,readonly AttemptView[]>>>};
export interface AcademyPort{
 read():Promise<AcademySnapshot>;
 completeLesson(code:ModuleCode,lessonId:string):Promise<AcademySnapshot>;
 startTest(code:ModuleCode):Promise<AcademySnapshot>;
 saveAnswer(code:ModuleCode,attemptId:string,questionId:string,optionId:string):Promise<AcademySnapshot>;
 submit(code:ModuleCode,attemptId:string):Promise<AcademySnapshot>;
}
