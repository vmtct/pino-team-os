/**
 * PAP-928: harden NEW BO Level-1 entry admission.
 * No generated route may hide or indirectly import an alternate JSX renderer.
 * This supplements PAP-926's frozen route/nav/registry baseline checks.
 */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const CANONICAL = "@/app/bo/architecture/BoModuleFactory";
const STAGING_GATEWAY = "@/app/bo/architecture/BoWorkforceRoute";
const APPROVED_GATEWAY = new Set(["workforce-term-weeks","workforce-shift-plans","workforce-availability","workforce-assignments","payroll-periods"]);
const SUFFIXES = [".tsx",".ts",".jsx",".js",".mjs",".cjs","/index.tsx","/index.ts","/index.js"];
const parse = (name,text)=>ts.createSourceFile(name,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
function visit(node,fn){fn(node);ts.forEachChild(node,n=>visit(n,fn));}
function namedImports(node){
  const bindings=node.importClause?.namedBindings;
  return bindings&&ts.isNamedImports(bindings)?bindings.elements.map(x=>x.name.text):[];
}
function resolve(root,from,spec){
  if(!spec.startsWith("./")&&!spec.startsWith("../")&&!spec.startsWith("@/"))return null;
  const base=spec.startsWith("@/")?path.join(root,spec.slice(2)):path.resolve(path.dirname(path.join(root,from)),spec);
  const rel=path.relative(root,base);
  if(rel.startsWith("..")||path.isAbsolute(rel))throw new Error("Import escapes repository: "+spec);
  for(const suffix of SUFFIXES){
    const abs=base+suffix;
    if(fs.existsSync(abs)&&fs.statSync(abs).isFile())return path.relative(root,abs).replaceAll(path.sep,"/");
  }
  throw new Error("Unresolved local import "+spec+" from "+from);
}
function checkedImportGraph(root,start,issues){
  const visited=new Set();
  function walk(file,depth){
    if(visited.has(file))return;
    if(depth>50||visited.size>120){issues.push(start+": adapter import graph is beyond verification bounds");return;}
    visited.add(file);
    if(file==="app/bo/architecture/BoModuleFactory.tsx")return;
    const sf=parse(file,fs.readFileSync(path.join(root,file),"utf8"));
    const deps=[];
    visit(sf,node=>{
      if(ts.isImportDeclaration(node)){
        const spec=ts.isStringLiteral(node.moduleSpecifier)?node.moduleSpecifier.text:null;
        if(!spec){issues.push(file+": import specifier must be static");return;}
        if(spec===CANONICAL)return; // type-only generated adapter dependency
        if(spec.startsWith("./")||spec.startsWith("../")||spec.startsWith("@/"))deps.push(spec);
      }
      if(ts.isJsxElement(node)||ts.isJsxSelfClosingElement(node)||ts.isJsxFragment(node))
        issues.push(file+": transitive custom JSX renderer is forbidden in a BO Level-1 adapter");
      if(ts.isCallExpression(node) &&
          (node.expression.kind===ts.SyntaxKind.ImportKeyword ||
            ts.isIdentifier(node.expression)&&node.expression.text==="require" ||
            ts.isPropertyAccessExpression(node.expression)&&["createElement","jsx","jsxs"].includes(node.expression.name.text)))
        issues.push(file+": dynamic imports/element construction cannot bypass canonical factory");
    });
    for(const spec of deps){
      try {const p=resolve(root,file,spec);if(p)walk(p,depth+1);}
      catch(err){issues.push(file+": "+String(err instanceof Error?err.message:err));}
    }
  }
  walk(start,0);
}
/** PAP-1970 / PAP-1985 / PAP-1063: ONLY the existing period page may
 * mount the admitted native renderer conditional on the authenticated
 * Staging context. The complete AST-printed entry must match exactly.
 * Production fallback and the entire remaining adapter guard stay intact. */
const periodEntryFile="app/bo/payroll-periods/page.tsx";
const periodEntryTemplate=`
"use client";
import {BoWorkforceRoute} from "@/app/bo/architecture/BoWorkforceRoute";
import {useBoStagingUser} from "@/app/bo/components/registration/BoRuntimeBoundary";
import BoNativePayrollPeriods from "./BoNativePayrollPeriods";
import {moduleAdapter} from "./adapter";
export default function PayrollPeriodCanonicalPage(){
 const stagingUser=useBoStagingUser();
 return stagingUser ? <BoNativePayrollPeriods/> : <BoWorkforceRoute moduleKey="payroll-periods" adapter={moduleAdapter}/>;
}`;
/** PAP-2706 Phase R: exact authenticated read-only Production branch.
 * The PAP-1970 Staging entry and legacy fallback remain independently exact.
 * Server admission and context are part of the same closed entry contract. */
const periodPhaseREntryTemplate=`
"use client";
import {BoWorkforceRoute} from "@/app/bo/architecture/BoWorkforceRoute";
import {useBoStagingUser} from "@/app/bo/components/registration/BoRuntimeBoundary";
import {useM11PayrollPhaseR} from "./PayrollPiiReviewContext";
import BoNativePayrollPeriods from "./BoNativePayrollPeriods";
import {moduleAdapter} from "./adapter";
export default function PayrollPeriodCanonicalPage(){
 const stagingUser=useBoStagingUser(),phaseR=useM11PayrollPhaseR();
 if(phaseR&&!stagingUser)return <BoNativePayrollPeriods readOnly/>;
 return stagingUser ? <BoNativePayrollPeriods/> : <BoWorkforceRoute moduleKey="payroll-periods" adapter={moduleAdapter}/>;
}`;
const periodPhaseRLayoutTemplate=`
import {headers} from "next/headers";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {forbidden} from "next/navigation";
import {authorizeBoShell,type BoShellGateEnv} from "@/lib/bo-shell-gate";
import {boSkeletonEnabled} from "@/lib/bo-skeleton";
import {PAYROLL_PII_STAGE_HOST} from "@/lib/payroll-pii-stage-route";
import {PayrollPiiStagingEntry} from "./PayrollPiiStagingEntry";
import {M11PayrollPhaseRProvider} from "./PayrollPiiReviewContext";
import {m11BoNativeBeEnabled,type BoM11NativeEnv} from "@/lib/bo-m11-native-be";
import {M11_BO_ROUTE_HEADER,M11_BO_CENTER_HEADER} from "@/lib/team-m11-shell-admission";
import {authorizeM11BoOperations} from "@/lib/bo-m11-workforce-auth";
import type {ReactNode} from "react";
export default async function PayrollPeriodLayout({children}:{children:ReactNode}){
 const incoming=await headers(),host=incoming.get("host");
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoShellGateEnv&BoM11NativeEnv&{PAP2487_PAYROLL_PII_M1_FIXTURE?:string}};
 if(m11BoNativeBeEnabled(env,host??"")){
  const scope=incoming.get(M11_BO_CENTER_HEADER);
  if(incoming.get(M11_BO_ROUTE_HEADER)!=="/bo/payroll-periods"||scope===null)forbidden();
  try{await authorizeM11BoOperations(new Headers(incoming),env,"/bo/payroll-periods",scope==="none"?null:scope);}catch{forbidden();}
  return <M11PayrollPhaseRProvider>{children}</M11PayrollPhaseRProvider>;
 }
 if(env.APP_ENV!=="staging"||host!==PAYROLL_PII_STAGE_HOST||env.PAP2487_PAYROLL_PII_M1_FIXTURE!=="1")return children;
 if(!boSkeletonEnabled(env,host))forbidden();
 const actor=await authorizeBoShell(new Headers(incoming),env);
 if(!actor.entitled||!actor.permissionKeys.includes("team.bo.access"))forbidden();
 return <PayrollPiiStagingEntry actorId={actor.userId}>{children}</PayrollPiiStagingEntry>;
}`;
const periodPhaseRContextTemplate=`
"use client";
import {createContext,useContext,type ReactNode} from "react";
import type {PayrollPiiReviewPort} from "@/lib/payroll-pii-m1-fixture";
const M11PayrollPhaseRContext=createContext(false);
export const useM11PayrollPhaseR=()=>useContext(M11PayrollPhaseRContext);
export function M11PayrollPhaseRProvider({children}:{children:ReactNode}){return <M11PayrollPhaseRContext.Provider value={true}>{children}</M11PayrollPhaseRContext.Provider>;}
const PayrollPiiReviewContext=createContext<PayrollPiiReviewPort|undefined>(undefined);
export const usePayrollPiiReview=()=>useContext(PayrollPiiReviewContext);
export function PayrollPiiReviewProvider({port,children}:{port:PayrollPiiReviewPort;children:ReactNode}){
 return <PayrollPiiReviewContext.Provider value={port}>{children}</PayrollPiiReviewContext.Provider>;
}`;
const periodPrinter=ts.createPrinter({removeComments:true,newLine:ts.NewLineKind.LineFeed});
const exactPeriodFile=(file,source,template)=>periodPrinter.printFile(parse(file,source))===periodPrinter.printFile(parse(file,template));
export function mountsExactNamedComponent(file,source,moduleName,component){
  const tree=parse(file,source);
  const imported=tree.statements.some(stmt=>ts.isImportDeclaration(stmt)&&
    ts.isStringLiteral(stmt.moduleSpecifier)&&stmt.moduleSpecifier.text===moduleName&&
    !stmt.importClause?.isTypeOnly&&stmt.importClause?.namedBindings&&
    ts.isNamedImports(stmt.importClause.namedBindings)&&
    stmt.importClause.namedBindings.elements.some(el=>!el.isTypeOnly&&el.name.text===component&&
      (!el.propertyName||el.propertyName.text===component)));
  let mounted=false;
  visit(tree,node=>{if((ts.isJsxSelfClosingElement(node)||ts.isJsxOpeningElement(node))&&
    ts.isIdentifier(node.tagName)&&node.tagName.text===component)mounted=true;});
  return imported&&mounted;
}
export function mountsPayrollNativeTable(root,viewPath,view,component,importPath){
  if(!mountsExactNamedComponent(viewPath,view,importPath,component))return false;
  const wrapperPath="app/bo/payroll-periods/PayrollNativeTable.tsx";
  if(!fs.existsSync(path.join(root,wrapperPath)))return false;
  const wrapper=fs.readFileSync(path.join(root,wrapperPath),"utf8");
  const tree=parse(wrapperPath,wrapper);
  const definition=tree.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text===component&&
    node.modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword));
  if(!definition?.body)return false;
  let mounted=false;
  visit(definition.body,node=>{if((ts.isJsxSelfClosingElement(node)||ts.isJsxOpeningElement(node))&&
    ts.isIdentifier(node.tagName)&&node.tagName.text==="BoDataTable")mounted=true;});
  return mounted&&mountsExactNamedComponent(wrapperPath,wrapper,"@/app/bo/components/registration/BoDataTable","BoDataTable")
    &&!/BoModuleFactory|BoWorkforceRoute|defineTddModule/.test(wrapper);
}
function auditNativePeriodEntry(root,file,sf,issues){
  const phaseR=periodPrinter.printFile(sf)===periodPrinter.printFile(parse(file,periodPhaseREntryTemplate));
  if(!phaseR&&periodPrinter.printFile(sf)!==periodPrinter.printFile(parse(file,periodEntryTemplate))){
    issues.push(file+": PAP-1970 invalid exact native Staging / unchanged legacy fallback entry");
    return;
  }
  const viewPath="app/bo/payroll-periods/BoNativePayrollPeriods.tsx";
  try {
    if(phaseR){
      for(const [p,template] of [["app/bo/payroll-periods/layout.tsx",periodPhaseRLayoutTemplate],["app/bo/payroll-periods/PayrollPiiReviewContext.tsx",periodPhaseRContextTemplate]]){
        if(!exactPeriodFile(p,fs.readFileSync(path.join(root,p),"utf8"),template)){
          issues.push(file+": PAP-2706 invalid exact Phase R server admission/context");return;
        }
      }
    }
    const view=fs.readFileSync(path.join(root,viewPath),"utf8");
    if(!view.includes(phaseR?"export default function BoNativePayrollPeriods({readOnly=false}:{readOnly?:boolean}={})":"export default function BoNativePayrollPeriods()")||
      !view.includes("useBoCenterSelection()")||!mountsPayrollNativeTable(root,viewPath,view,"PayrollNativeTable","./PayrollNativeTable")||
      !view.includes("BoFullDetail")||!view.includes("PeriodProperties")||
      /BoModuleFactory|BoWorkforceRoute|defineTddModule/.test(view))
      issues.push(file+": PAP-1970 native period Center/TDD contract incomplete");
    const adapterPath=resolve(root,file,"./adapter");
    if(adapterPath)checkedImportGraph(root,adapterPath,issues);
  }catch(err){issues.push(file+": "+String(err instanceof Error?err.message:err));}
}

export function auditCanonicalBoRoute(root,file,expectedKey,issues){
  const sf=parse(file,fs.readFileSync(path.join(root,file),"utf8"));
  if(file===periodEntryFile&&expectedKey==="payroll-periods"&&
    sf.statements.some(stmt=>ts.isImportDeclaration(stmt)&&ts.isStringLiteral(stmt.moduleSpecifier)&&
      (stmt.moduleSpecifier.text==="./BoNativePayrollPeriods"||
       stmt.moduleSpecifier.text==="@/app/bo/components/registration/BoRuntimeBoundary"))){
    auditNativePeriodEntry(root,file,sf,issues);
    return;
  }
  let factory=false,stagingGateway=false,adapter=false;
  for(const stmt of sf.statements){
    if(!ts.isImportDeclaration(stmt))continue;
    const spec=ts.isStringLiteral(stmt.moduleSpecifier)?stmt.moduleSpecifier.text:"";
    const named=namedImports(stmt);
    if(spec===CANONICAL&&named.length===1&&named[0]==="BoModuleFactory")factory=true;
    else if(spec===STAGING_GATEWAY&&APPROVED_GATEWAY.has(expectedKey)&&named.length===1&&named[0]==="BoWorkforceRoute")stagingGateway=true;
    else if(spec==="./adapter"&&named.length===1&&named[0]==="moduleAdapter")adapter=true;
    else issues.push(file+": Only canonical BoModuleFactory, approved staging gateway + local moduleAdapter imports are allowed");
  }
  const defaultFunctions=sf.statements.filter(node=>ts.isFunctionDeclaration(node)&&
    node.modifiers?.some(mod=>mod.kind===ts.SyntaxKind.DefaultKeyword)&&
    node.modifiers.some(mod=>mod.kind===ts.SyntaxKind.ExportKeyword));
  const fn=defaultFunctions.length===1?defaultFunctions[0]:null;
  const only=fn?.body?.statements;
  const ret=only?.length===1&&ts.isReturnStatement(only[0])?only[0]:null;
  const jsx=ret?.expression;
  let shape=false;
  if(jsx&&ts.isJsxSelfClosingElement(jsx)&&((jsx.tagName.getText(sf)==="BoModuleFactory" && factory) || (jsx.tagName.getText(sf)==="BoWorkforceRoute" && stagingGateway))){
    const attrs=new Map();
    for(const attr of jsx.attributes.properties){
      if(!ts.isJsxAttribute(attr))continue;
      attrs.set(attr.name.text,attr.initializer);
    }
    const m=attrs.get("moduleKey"),a=attrs.get("adapter");
    shape=attrs.size===2&&m&&ts.isStringLiteral(m)&&m.text===expectedKey&&
      a&&ts.isJsxExpression(a)&&a.expression&&ts.isIdentifier(a.expression)&&
      a.expression.text==="moduleAdapter";
  }
  if(!((factory&&!stagingGateway)||(stagingGateway&&!factory))||!adapter||!shape)
    issues.push(file+": NEW BO route must return the single canonical <BoModuleFactory /> entry; no wrappers, dead decoys or alternate render functions");
  let rendered=0;
  visit(sf,node=>{
    if(ts.isJsxElement(node)||ts.isJsxSelfClosingElement(node)||ts.isJsxFragment(node))rendered++;
    if(ts.isCallExpression(node)&&
        (node.expression.kind===ts.SyntaxKind.ImportKeyword||
          ts.isIdentifier(node.expression)&&node.expression.text==="require"))
      issues.push(file+": dynamic import/require is not a canonical BO entry");
  });
  if(rendered!==1)issues.push(file+": hidden extra JSX or bespoke renderer is forbidden at BO Level-1");
  if(adapter){
    try {
      const resolved=resolve(root,file,"./adapter");
      if(resolved)checkedImportGraph(root,resolved,issues);
    } catch(err) {
      issues.push(file+": "+String(err instanceof Error?err.message:err));
    }
  }
}
