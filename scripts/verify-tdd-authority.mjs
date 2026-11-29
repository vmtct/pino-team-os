/** PAP-1071 / PAP-1532: existing Engine G0/G1 + DS ownership; new FE is not admission-gated. */
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import ts from 'typescript';
import postcss from 'postcss';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BASELINE = '9b23fd417f0251bce0245882b5152b2cf2ca0920';
export const MANIFEST = 'config/tdd-admission.json';
const surfaceFile = /^app\/(bo|ho)\//;
const routeFile = /^app\/(bo|ho)\/(?:.*\/)?page\.(?:tsx?|jsx?)$/;
const sourceFile = /\.(?:tsx?|jsx?|css)$/;
const canonical = /^(?:app\/components\/(?:workspace-renderer|workspace-adapters)\/|lib\/workspace-schema\/)/;
// Founder-approved shared DS/TDD source extensions, each with owning Jira.
 // PAP-1105 Freeze, PAP-1471 Detail label resize, PAP-1474 Table geometry parity.
 // All still require host scoping, deterministic CSS builders and the G0/G1 fences.
const sharedExtensions = new Set([
  'app/components/workspace-renderer/tdd-freeze.css',
  'app/components/workspace-renderer/tdd-detail-layout.css',
  'app/components/workspace-renderer/tdd-table-geometry.css'
]);
const shellClass = /(?:^|\s)(?:detail-(?:cover|hero|nav|body|page|tabs)|drawer-(?:footer|header|body|overlay)|v24-prop-grid|table-wrap|data-table)(?:\s|$)/;
const read = (root, file) => fs.readFileSync(path.join(root, file), 'utf8');
const git = (root, args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio:['ignore','pipe','pipe'] }).trim();
const list = (root, dir) => fs.existsSync(path.join(root, dir)) ? fs.readdirSync(path.join(root, dir), {withFileTypes:true}).flatMap(e => e.isDirectory() ? list(root, dir+'/'+e.name) : [dir+'/'+e.name]) : [];
export const routes = root => ['app/bo','app/ho'].flatMap(d=>list(root,d)).filter(f=>routeFile.test(f)).sort();
const parse = (file, source) => ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
function localFile(root, from, spec) {
  const stem = spec.startsWith('@/') ? spec.slice(2) : spec.startsWith('.') ? path.posix.normalize(path.posix.join(path.posix.dirname(from),spec)) : null;
  if (!stem || stem.startsWith('../')) return null;
  return [stem, ...['.ts','.tsx','.js','.jsx','/index.ts','/index.tsx'].map(e=>stem+e)].find(f=>sourceFile.test(f)&&fs.existsSync(path.join(root,f))) ?? null;
}
/** Follow local imports/re-exports, require and literal import(); reject opaque loaders in gated code. */
export function graph(root, entry) {
  const files = new Set();
  function visit(file) {
    if(files.has(file)) return; files.add(file);
    if(file.endsWith('.css')) return;
    const ast = parse(file,read(root,file));
    function walk(n) {
      let spec;
      if ((ts.isImportDeclaration(n)||ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) spec=n.moduleSpecifier.text;
      if(ts.isCallExpression(n) && (n.expression.kind===ts.SyntaxKind.ImportKeyword || n.expression.getText(ast)==='require') && ts.isStringLiteral(n.arguments[0])) spec=n.arguments[0].text;
      if(spec) { const f=localFile(root,file,spec); if(f) visit(f); }
      ts.forEachChild(n,walk);
    } walk(ast);
  } visit(entry); return [...files].sort();
}
/** Direct imported files are the module's immediate external contract, not a transitive
 * tree through shared hosts. A shared host can already import grandfathered BO V25. */
export function directLocalImports(root, file) {
  if(!fs.existsSync(path.join(root,file))) return [];
  const ast=parse(file,read(root,file)), dependencies=new Set();
  function walk(n) {
    let spec;
    if((ts.isImportDeclaration(n)||ts.isExportDeclaration(n))&&n.moduleSpecifier&&ts.isStringLiteral(n.moduleSpecifier)) spec=n.moduleSpecifier.text;
    if(ts.isCallExpression(n)&&(n.expression.kind===ts.SyntaxKind.ImportKeyword||n.expression.getText(ast)==='require')&&ts.isStringLiteral(n.arguments[0])) spec=n.arguments[0].text;
    if(spec){const target=localFile(root,file,spec);if(target)dependencies.add(target);}
    ts.forEachChild(n,walk);
  }
  walk(ast);
  return [...dependencies];
}

function moduleViolations(file, source, businessStyles=[]) {
  const errors=[]; const ast=parse(file,source);
  // PAP-1500: only statically-imported, owner-fenced CSS Module layout tokens.
  const boundStyles=new Map();
  for(const st of ast.statements) if(ts.isImportDeclaration(st)&&st.importClause?.name&&ts.isStringLiteral(st.moduleSpecifier)){
    const spec=st.moduleSpecifier.text;
    const target=spec.startsWith('@/')?spec.slice(2):spec.startsWith('.')?path.posix.normalize(path.posix.join(path.posix.dirname(file),spec)):null;
    const declared=businessStyles.find(b=>b.consumer===file&&b.file===target);
    if(declared) boundStyles.set(st.importClause.name.text,new Set(declared.classes));
  }
  const add=(rule,node)=>errors.push({rule,syntax:node.getText(ast)});
  function walk(n) {
    if(ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)) {
      const tag=n.tagName.getText(ast);
      if(['table','dialog'].includes(tag)) add('module-owned '+tag+' shell',n);
      for(const p of n.attributes.properties) {
        if(ts.isJsxSpreadAttribute(p)) add('opaque JSX spread (use typed shared component props)',p);
        if(!ts.isJsxAttribute(p)) continue;
        const name=p.name.getText(ast);
        if(name==='style') add('module-owned inline CSS',p);
        if(name==='dangerouslySetInnerHTML') add('opaque HTML shell',p);
        if(name==='className') {
          let v=p.initializer;
          if(v&&ts.isJsxExpression(v)) v=v.expression;
          const literal=v&&(ts.isStringLiteral(v)||ts.isNoSubstitutionTemplateLiteral(v));
          const declared=v&&ts.isPropertyAccessExpression(v)&&ts.isIdentifier(v.expression)&&boundStyles.get(v.expression.text)?.has(v.name.text);
          if(!literal&&!declared) add('opaque className',p);
          else if(literal&&shellClass.test(v.text)) add('reserved shell class',p);
        }
        if(name==='role' && p.initializer && ts.isStringLiteral(p.initializer) && ['dialog','tablist','tabpanel','grid'].includes(p.initializer.text)) add('module-owned shell role',p);
      }
    }
    if(ts.isCallExpression(n)) {
      const name=n.expression.getText(ast);
      if(/(?:createElement|\.innerHTML|insertAdjacentHTML)$/.test(name)) add('opaque programmatic shell',n);
      if((n.expression.kind===ts.SyntaxKind.ImportKeyword||name==='require') && (!n.arguments[0]||!ts.isStringLiteral(n.arguments[0]))) add('opaque import',n);
    }
    if(ts.isBinaryExpression(n)&&/\.(?:innerHTML|outerHTML)$/.test(n.left.getText(ast))) add('opaque HTML assignment',n);
    ts.forEachChild(n,walk);
  } walk(ast); return errors;
}
export function inspectModuleSource(file, source, businessStyles=[]) {
  return [...new Set(moduleViolations(file,source,businessStyles).map(item=>file+': '+item.rule))];
}
/** PAP-1228: owner-bound external hosts may retain only unchanged opaque JSX.
 * Compare exact AST syntax and multiplicity to the immutable PR-base source.
 * All shell/HTML/CSS violations remain fully checked, even if present before. */
export function inspectModuleDelta(file, before, after, businessStyles=[]) {
  if(typeof before!=='string') return inspectModuleSource(file,after,businessStyles);
  const inherited=new Set(['opaque JSX spread (use typed shared component props)','opaque className']);
  const fingerprint=item=>JSON.stringify([item.rule,item.syntax]);
  const remaining=new Map();
  for(const item of moduleViolations(file,before)) if(inherited.has(item.rule)) {
    const key=fingerprint(item);remaining.set(key,(remaining.get(key)??0)+1);
  }
  const errors=[];
  for(const item of moduleViolations(file,after,businessStyles)) {
    const key=fingerprint(item),count=remaining.get(key)??0;
    if(inherited.has(item.rule)&&count>0) remaining.set(key,count-1);
    else errors.push(file+': '+item.rule);
  }
  return [...new Set(errors)];
}
export function inspectForeignCss(file,before,after) {
  const collect=css=>{const rules=[];postcss.parse(css).walkRules(r=>rules.push(r.toString()));return new Set(rules);};
  const old=collect(before),errors=[];
  postcss.parse(after).walkRules(r=>{if(!old.has(r.toString()) && /(?:detail-(?:hero|cover|body|nav)|drawer-(?:footer|header|body|overlay)|data-bo-ui-authority|data-surface[=\s\"']+ho)/.test(r.selector)) errors.push(file+': shell CSS outside surface authority');});
  return errors;
}
export function inspectCss(file, css, surface) {
  const errors=[];
  try { postcss.parse(css).walkRules(rule=>{
    if(rule.parent?.type==='atrule' && /keyframes$/.test(rule.parent.name)) return;
    for(const s of rule.selectors) {
      // Accept the exact host-anchored forms emitted by the canonical HO compiler.
      // Each selector must begin at the HO host, never at an unrelated ancestor.
      const boScope=/^(?::root:where\(\[data-bo-ui-authority=["']v25["']\]\)|html:where\(\[data-bo-ui-authority=["']v25["']\]\)|\*?:where\(html\[data-bo-ui-authority=["']v25["']\]\)|html\[data-bo-ui-authority=["']v25["']\])(?=$|[\s:.#>+~\[])/;
      const hoScope=/^(?::root:where\(\[data-surface=["']ho["']\]\)|html:where\(\[data-surface=["']ho["']\]\)|\*?:where\(html\[data-surface=["']ho["']\]\)|\[data-surface=["']ho["']\])(?=$|[\s:.#>+~\[])/;
      const scoped=surface==='BO' ? boScope.test(s) : hoScope.test(s);
      if(!scoped|| (surface==='BO' ? /data-surface=["']ho/.test(s) : /data-bo-ui-authority/.test(s))) errors.push(file+': cross-surface or unscoped CSS');
    }
  }); } catch {errors.push(file+': invalid CSS');}
  return [...new Set(errors)];
}
/** PAP-1500: owner-declared layout-only CSS Modules may style business tabs,
 * never shared TDD shell, globals, arbitrary selectors or executable CSS. */
export function inspectBusinessCss(file,css,classes=[]) {
  const errors=[];
  const approved=new Set(classes);
  const layoutOnly=new Set(['display','grid-template-columns','gap','max-width','width','height','aspect-ratio','min-width']);
  try {
    const root=postcss.parse(css);
    root.walkAtRules(a=>{
      if(a.name!=='media'||!/^\(max-width:\s*\d+px\)$/.test(a.params)) errors.push(file+': forbidden business CSS at-rule');
    });
    root.walkRules(r=>{
      for(const sel of r.selectors){
        const match=/^\.([A-Za-z][A-Za-z0-9_-]*)$/.exec(sel);
        if(!match||!approved.has(match[1])||shellClass.test(match[1])) errors.push(file+': unapproved business CSS selector');
      }
      r.walkDecls(d=>{
        if(!layoutOnly.has(d.prop)||d.important||/(?:url\s*\(|expression\s*\(|data:|@import)/i.test(d.value)) errors.push(file+': forbidden business CSS declaration');
      });
    });
  } catch {errors.push(file+': invalid business CSS');}
  return [...new Set(errors)];
}
function exactFile(f) { return typeof f==='string' && /^[A-Za-z0-9_./-]+$/.test(f) && !f.startsWith('/') && !f.split('/').some(s=>s==='..'||s==='.') && !f.includes('//'); }
function exactRoute(r,surface) {return ['BO','HO'].includes(surface) && typeof r==='string' && r.startsWith('/'+surface.toLowerCase()+'/') && /^\/[a-z0-9/-]+$/.test(r) && !r.includes('//') && !r.endsWith('/');}
export function validateSpecial(entry, approvals, changed, now) {
  if(approvals.filter(a=>a.id===entry.approval).length!==1) return ['missing/ambiguous Founder approval'];
  const a=approvals.find(a=>a.id===entry.approval);
  const errors=[];
  if(!a||a.status!=='approved'||a.approvedBy!=='Founder'||!/^https:\/\/vmtct97\.atlassian\.net\/browse\/PAP-\d+\?focusedCommentId=\d+$/.test(a?.reference??'')) return ['unverified Founder approval'];
  if(!exactRoute(a.route,a.surface)||a.route!==entry.route||a.surface!==entry.surface||a.key!==entry.key) errors.push('approval route/surface/key mismatch');
  if(![a.owner,a.justification,a.designAuthority,a.fallback].every(v=>typeof v==='string'&&v.trim())||!Array.isArray(a.permissions)||!a.permissions.length||!a.permissions.every(v=>typeof v==='string'&&v.trim())) errors.push('incomplete special profile');
  const from=Date.parse(a.approvedAt), to=Date.parse(a.expiresAt);
  if(typeof a.approvedAt!=='string'||!Number.isFinite(from)||from>now) errors.push('expired/future approval');
  // PAP-1085 explicitly permits permanent Founder decisions, never inferred
  // from a missing expiry. Revocation, exact scope and base authority still apply.
  if(a.permanent!==undefined&&typeof a.permanent!=='boolean') errors.push('invalid permanence declaration');
  if(a.permanent===true) {
    if(a.expiresAt!==null||typeof a.reviewTrigger!=='string'||!a.reviewTrigger.trim()) errors.push('permanent approval requires null expiry and review trigger');
  } else if(typeof a.expiresAt!=='string'||!Number.isFinite(to)||to<=now||to<=from) errors.push('expired/future approval');
  if(!Array.isArray(a.files)||!a.files.length||!a.files.every(exactFile)||new Set(a.files).size!==a.files.length||JSON.stringify([...a.files].sort())!==JSON.stringify([...entry.files].sort())) errors.push('approval file fence mismatch');
  if(changed.some(f=>entry.files.includes(f)&&!a.files.includes(f))) errors.push('out-of-scope exception');
  for(const key of ['security','authorization','accessibility','responsive']) if(!Array.isArray(a.tests?.[key])||!a.tests[key].length||!a.tests[key].every(exactFile)) errors.push('missing '+key+' tests');
  return errors;
}
/**
 * PAP-1134: prove the adapter-backed HO journey that actually renders the shared
 * TddRenderer through SurfaceWorkspace, without inserting a fake direct JSX call.
 * This binding is explicit per route, never a generic G0 bypass.
 */
export function bindsSurfaceWorkspace(root, entry) {
  if(!['BO','HO'].includes(entry.surface)||entry.binding?.kind!=='SURFACE_WORKSPACE_ADAPTER') return false;
  const file=entry.binding?.file;
  if(!file||!entry.files.includes(file)||!fs.existsSync(path.join(root,file))) return false;
  const ast=parse(file,read(root,file)), imported=new Map();
  for(const statement of ast.statements) if(ts.isImportDeclaration(statement)&&ts.isStringLiteral(statement.moduleSpecifier)) {
    const target=localFile(root,file,statement.moduleSpecifier.text);
    for(const item of statement.importClause?.namedBindings?.elements??[]) imported.set(item.name.text,{target,original:item.propertyName?.text??item.name.text});
  }
  const workspaceNames=[...imported].filter(([,v])=>v.original==='SurfaceWorkspace'&&v.target==='app/components/workspace-adapters/SurfaceWorkspace.tsx').map(([k])=>k);
  const adapterNames=[...imported].filter(([,v])=>v.original===(entry.surface==='BO'?'createBoTddAdapter':'createHoTddAdapter')&&v.target==='lib/workspace-adapters/index.ts').map(([k])=>k);
  const registryNames=[...imported].filter(([,v])=>v.original==='TddRegistry'&&v.target==='lib/workspace-schema/index.ts').map(([k])=>k);
  if(!workspaceNames.length||!adapterNames.length||!registryNames.length) return false;
  let rendered=false,adapted=false,registeredDefinition=false;
  const schemaAst=parse(entry.schema.file,read(root,entry.schema.file));
  const registeredNames=[];
  function scanSchema(n){
    if(ts.isVariableDeclaration(n)&&ts.isIdentifier(n.name)&&n.name.text===entry.schema.export&&n.initializer&&ts.isCallExpression(n.initializer)&&ts.isPropertyAccessExpression(n.initializer.expression)&&n.initializer.expression.name.text==='register') {
      const arg=n.initializer.arguments[0];
      if(arg&&ts.isObjectLiteralExpression(arg)) for(const prop of arg.properties) if(ts.isSpreadAssignment(prop)&&ts.isIdentifier(prop.expression)) registeredNames.push(prop.expression.text);
    }
    ts.forEachChild(n,scanSchema);
  } scanSchema(schemaAst);
  if(!registeredNames.length) return false;
  function scan(n){
    if(ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)) {
      if(workspaceNames.includes(n.tagName.getText(ast))) {
        const adapter=[...n.attributes.properties].find(a=>ts.isJsxAttribute(a)&&a.name.getText(ast)==='adapter');
        if(adapter?.initializer&&ts.isJsxExpression(adapter.initializer)&&adapter.initializer.expression&&ts.isPropertyAccessExpression(adapter.initializer.expression)&&adapter.initializer.expression.name.text==='adapter') rendered=true;
      }
    }
    if(ts.isCallExpression(n)&&ts.isIdentifier(n.expression)&&adapterNames.includes(n.expression.text)&&n.arguments.length===2&&ts.isObjectLiteralExpression(n.arguments[0])) {
      const options=n.arguments[0];
      const named=key=>options.properties.find(p=>ts.isPropertyAssignment(p)&&p.name?.getText(ast)===key);
      const definition=named('definition'),provider=named('provider'),registry=named('registry');
      const directProvider=provider&&ts.isIdentifier(provider.initializer)&&imported.get(provider.initializer.text)?.target===entry.schema.file;
      // PAP-1255: HO can bind a provider factory to the explicit selected Center.
      // Only same-schema imported factory(centerId) is admitted; BO keeps its existing Center gate.
      const hoCenterFactory=entry.surface==='HO'&&provider&&ts.isCallExpression(provider.initializer)&&
        ts.isIdentifier(provider.initializer.expression)&&
        imported.get(provider.initializer.expression.text)?.target===entry.schema.file&&
        provider.initializer.arguments.length===1&&ts.isIdentifier(provider.initializer.arguments[0])&&
        provider.initializer.arguments[0].text==='centerId';
      if(definition&&ts.isIdentifier(definition.initializer)&&imported.get(definition.initializer.text)?.target===entry.schema.file&&registeredNames.includes(imported.get(definition.initializer.text)?.original)&&(directProvider||hoCenterFactory)&&registry&&ts.isNewExpression(registry.initializer)&&ts.isIdentifier(registry.initializer.expression)&&registryNames.includes(registry.initializer.expression.text)&&(entry.surface==='HO'||Boolean(named('centerId')))) adapted=true;
    }
    ts.forEachChild(n,scan);
  } scan(ast);
  return rendered&&adapted;
}

export async function verify(root=ROOT,{changed=[],baseline,manifest,now=Date.now(),loadSchema,approvals=[],readBaseSource=()=>null}={}) {
  baseline??=JSON.parse(read(root,'config/tdd-inventory.json'));
  manifest??=JSON.parse(read(root,MANIFEST));
  const errors=[],reports=[],tests=new Set();
  const entries=manifest.modules??[], known=new Map(baseline.routes.map(e=>[e.file,e]));
  const seen=new Set();
  for(const e of entries) {
    if(!['BO','HO'].includes(e.surface)||!exactRoute(e.route,e.surface)||!routeFile.test(e.file)||('/'+e.file.slice(4).replace(/\/page\.(?:tsx?|jsx?)$/,''))!==e.route||seen.has(e.file)) {errors.push('invalid/duplicate admission route');continue;} seen.add(e.file);
    if(!['TDD_DEFAULT','FOUNDER_APPROVED_SPECIAL','EXISTING_GRANDFATHERED'].includes(e.profile)) {errors.push(e.file+': invalid profile');continue;}
    if(!Array.isArray(e.files)||!e.files.includes(e.file)||!e.files.every(exactFile)) {errors.push(e.file+': invalid file fence');continue;}
    if(e.profile==='EXISTING_GRANDFATHERED') {
      if(!known.has(e.file)) errors.push(e.file+': new route cannot self-grandfather');
      reports.push(e.file+': inventory only; baseline auth/security CI retained'); continue;
    }
    const dependencies=graph(root,e.file);
    if(e.profile==='TDD_DEFAULT' && e.files.some(f=>canonical.test(f))) errors.push(e.file+': module cannot claim shared authority files');
    const impacted=changed.includes(MANIFEST)||changed.some(f=>e.files.includes(f)||dependencies.includes(f)||canonical.test(f)||/^(?:public\/(?:bo|ho)-authority-source\/|scripts\/build-(?:bo|ho)-authority|app\/ho\/ho-theme\.css|app\/globals\.css)/.test(f));
    if(!impacted) continue;
    for(const f of e.files) if(!fs.existsSync(path.join(root,f))) errors.push(e.file+': missing owned file '+f);
    for(const f of e.files.filter(f=>sourceFile.test(f) && fs.existsSync(path.join(root,f)))) if(/TODO_TDD_/.test(read(root,f))) errors.push(e.file+': incomplete deny-first TDD scaffold '+f);
    // Fence all locally-owned code. Pre-existing external graph dependencies belong to
    // their own BO/HO owners, not to a route's 100+ transitive source-file fence.
    // When those external files change with admission, require an exact owner reference,
    // inspect for shell violations and reject missing/unowned imports. Never wildcard.
    const ownerRoot=e.file.slice(0,e.file.lastIndexOf('/')+1);
    // Revalidate direct module external imports and sensitive authorization transport on
    // relevant changes. Do NOT make an unrelated changed legacy BO dependency of a
    // transitive HO host retroactively subject to HO Staff shell ownership.
    const directExternals=new Set(e.files.flatMap(f=>directLocalImports(root,f)).filter(f=>!e.files.includes(f)&&!canonical.test(f)));
    const securityBoundary=/^lib\/(?:ho-auth|team-auth|founder-core|ho-staff-rate-facade|ho-access-guard|ho-routes|ho-system|host-boundary|bo-shell-gate|workspace-adapters\/session)\.(?:ts|tsx)$/;
    const externalRefs=e.externalReferences??[];
    // PAP-1500: explicit owner/consumer/class contract, never an implicit CSS escape hatch.
    const businessStyles=e.businessStyles??[];
    if(!Array.isArray(businessStyles)) errors.push(e.file+': invalid business CSS declaration');
    const declaredStyles=Array.isArray(businessStyles)?businessStyles:[];
    if(new Set(declaredStyles.map(b=>b?.file)).size!==declaredStyles.length) errors.push(e.file+': duplicate business CSS ownership');
    for(const b of declaredStyles){
      if(!b||!exactFile(b.file)||!b.file.endsWith('.module.css')||!exactFile(b.consumer)||!/^PAP-\d+$/.test(b.owner??'')||!Array.isArray(b.classes)||!b.classes.length||new Set(b.classes).size!==b.classes.length||!b.classes.every(c=>/^[A-Za-z][A-Za-z0-9_-]*$/.test(c)&&!shellClass.test(c))||!dependencies.includes(b.file)||!dependencies.includes(b.consumer)||!directLocalImports(root,b.consumer).includes(b.file)||!(e.files.includes(b.file)||externalRefs.some(r=>r.file===b.file&&r.owner===b.owner))||!(e.files.includes(b.consumer)||externalRefs.some(r=>r.file===b.consumer))) errors.push(e.file+': invalid business CSS owner fence');
      else errors.push(...inspectBusinessCss(b.file,read(root,b.file),b.classes));
    }
    for(const reference of externalRefs) if(!reference||!exactFile(reference.file)||!/^PAP-\d+$/.test(reference.owner??'')||reference.file.startsWith(ownerRoot)||canonical.test(reference.file)||e.files.includes(reference.file)||!dependencies.includes(reference.file)||(reference.file.endsWith('.css')&&!declaredStyles.some(b=>b.file===reference.file&&b.owner===reference.owner))) errors.push(e.file+': invalid external owner reference');
    for(const f of dependencies.filter(f=>!canonical.test(f))) {
      const external=!(f===e.file||f.startsWith(ownerRoot));
      if(!external&&!e.files.includes(f)) errors.push(e.file+': dependency outside admission fence '+f);
      if(external&&changed.includes(f)&&!(baseline.sourceFiles??[]).includes(f)&&(directExternals.has(f)||securityBoundary.test(f))) {
        if(!externalRefs.some(r=>r.file===f)) errors.push(e.file+': dependency outside admission fence '+f);
        else if(sourceFile.test(f)) errors.push(...(securityBoundary.test(f) ? inspectModuleSource(f,read(root,f),declaredStyles) : inspectModuleDelta(f,await readBaseSource(f),read(root,f),declaredStyles)));
      }
    }
    if(e.profile==='FOUNDER_APPROVED_SPECIAL') {
      errors.push(...validateSpecial(e,approvals,changed,now).map(s=>e.file+': '+s));
      const a=approvals.find(a=>a.id===e.approval);
      for(const f of Object.values(a?.tests??{}).flat()) tests.add(f);
      for(const f of e.files.filter(f=>f.endsWith('.css'))) errors.push(...inspectCss(f,read(root,f),e.surface));
      continue;
    }
    if(!e.schema||!exactFile(e.schema.file)||!e.files.includes(e.schema.file)||!dependencies.includes(e.schema.file)||!e.schema.export) errors.push(e.file+': connected typed schema registration required');
    else {
      const src=parse(e.schema.file,read(root,e.schema.file)); let registered=false;
      const constructors=new Set(),registries=new Set();
      for(const st of src.statements) if(ts.isImportDeclaration(st)&&ts.isStringLiteral(st.moduleSpecifier)&&['lib/workspace-schema/index.ts','lib/workspace-schema/registry.ts'].includes(localFile(root,e.schema.file,st.moduleSpecifier.text))) {
        for(const n of st.importClause?.namedBindings?.elements??[]) if((n.propertyName?.text??n.name.text)==='TddRegistry') constructors.add(n.name.text);
      }
      function instances(n) {if(ts.isVariableDeclaration(n)&&ts.isIdentifier(n.name)&&n.initializer&&ts.isNewExpression(n.initializer)&&constructors.has(n.initializer.expression.getText(src))) registries.add(n.name.text);ts.forEachChild(n,instances);} instances(src);
      function scan(n) { if(ts.isCallExpression(n)&&ts.isPropertyAccessExpression(n.expression)&&n.expression.name.text==='register'&&registries.has(n.expression.expression.getText(src))) registered=true; ts.forEachChild(n,scan); } scan(src);
      if(!registered) errors.push(e.file+': TddRegistry.register required');
      const bindingFile=e.binding?.file;
      let connected=false;
      if(bindingFile && e.files.includes(bindingFile) && dependencies.includes(bindingFile)) {
        const bindingAst=parse(bindingFile,read(root,bindingFile));
        const imports=new Map();
        for(const st of bindingAst.statements) if(ts.isImportDeclaration(st)&&ts.isStringLiteral(st.moduleSpecifier)) {
          const target=localFile(root,bindingFile,st.moduleSpecifier.text);
          for(const n of st.importClause?.namedBindings?.elements??[]) imports.set(n.name.text,{target,original:n.propertyName?.text??n.name.text});
        }
        function bind(n) {
          if(ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)) {
            const imp=imports.get(n.tagName.getText(bindingAst));
            if(imp?.original==='TddRenderer' && imp.target==='app/components/workspace-renderer/Renderer.tsx') {
              const identifiers=[]; function ids(x) {if(ts.isIdentifier(x)) identifiers.push(x.text);ts.forEachChild(x,ids);} for(const attr of n.attributes.properties) if(ts.isJsxAttribute(attr)&&attr.name.getText(bindingAst)==='view') ids(attr);
              connected=identifiers.some(id=>imports.get(id)?.target===e.schema.file && imports.get(id)?.original===e.schema.export);
            }
          } ts.forEachChild(n,bind);
        } bind(bindingAst);
      }
      if(!connected && e.binding?.kind==='SURFACE_WORKSPACE_ADAPTER') connected=bindsSurfaceWorkspace(root,e);
      if(!connected) errors.push(e.file+': explicit connected schema at canonical renderer/SurfaceWorkspace binding required');
      try {
        const schema=loadSchema ? await loadSchema(e) : (await import(pathToFileURL(path.join(root,e.schema.file)).href))[e.schema.export];
        const {validateModule}=await import(pathToFileURL(path.join(ROOT,'lib/workspace-schema/validate.ts')).href);
        validateModule(schema);
        if(schema.surface!==e.surface||schema.key!==e.key) errors.push(e.file+': schema identity mismatch');
      } catch(error) {errors.push(e.file+': '+error.message);}
    }
    if(!dependencies.includes('app/components/workspace-renderer/Renderer.tsx')&&!dependencies.includes('app/components/workspace-adapters/SurfaceWorkspace.tsx')) errors.push(e.file+': shared renderer required');
    for(const f of e.files.filter(f=>sourceFile.test(f)&&!canonical.test(f)&&!f.includes('.test.'))) {
      if(f.endsWith('.css')) {if(!declaredStyles.some(b=>b.file===f)) errors.push(f+': module CSS is not DS authority');}
      else errors.push(...inspectModuleSource(f,read(root,f),declaredStyles));
    }
    for(const f of e.tests??[]) tests.add(f);
    if(!e.tests?.length) errors.push(e.file+': regression test required');
    reports.push(e.file+': TDD_DEFAULT G0/G1');
  }
  // PAP-1532: new non-Engine FE need no TDD admission or exception.
  // Preserve a source-only inventory trace, not a route admission check.
  for(const f of routes(root)) if(!known.has(f)&&!seen.has(f)) reports.push(f+': NON_ENGINE_ROUTE; admission optional');
  for(const f of changed) {
    if(surfaceFile.test(f)&&f.endsWith('.css')&&!(baseline.sourceFiles??[]).includes(f)&&!['app/ho/ho-theme.css'].includes(f)&&!entries.some(e=>(e.files.includes(f)&&e.profile==='FOUNDER_APPROVED_SPECIAL')||(e.profile==='TDD_DEFAULT'&&e.businessStyles?.some(b=>b.file===f)))) {
      if(f.endsWith('.module.css') && fs.existsSync(path.join(root,f))){
        // Non-Engine layout-only CSS Module: no TDD owner manifest required.
        // The DS/shell selectors and cross-surface restrictions still apply.
        const css=read(root,f);
        const classes=[...new Set([...css.matchAll(/\.([A-Za-z][A-Za-z0-9_-]*)/g)].map(m=>m[1]))];
        errors.push(...inspectBusinessCss(f,css,classes));
      } else errors.push(f+': unauthorized surface stylesheet');
    }
    if(/^public\/(bo|ho)-authority-source\/(bo|ho)-scoped\.css$/.test(f)&&fs.existsSync(path.join(root,f))) errors.push(...inspectCss(f,read(root,f),f.includes('/bo-')?'BO':'HO'));
  }
  for(const f of changed.filter(f=>canonical.test(f))) {
    if(!(baseline.sourceFiles??[]).includes(f)&&!sharedExtensions.has(f)) errors.push(f+': new shared authority file requires separate owner reconciliation');
  }
  for(const f of tests) if(!exactFile(f)||! /\.test\.(?:tsx?|mjs)$/.test(f)||!fs.existsSync(path.join(root,f))) errors.push('missing/invalid profile test '+f);
  return {errors:[...new Set(errors)],reports,tests:[...tests].sort(),inventoryPending:baseline.routes.length};
}
/** PAP-1460 / PNR-TV — a truly RETIRED route cannot be an active TDD
 * admission, yet its immutable grandfather inventory remains intact.
 * This is an exact Founder-approved /bo/tvs retirement contract. It does
 * not permit any other TDD_DEFAULT module to silently lose admission.
 * Any broken 404/nav/source fence fails closed on the next PR CI.
 */
export function isFounderRetiredBoTvRoute(root, entry) {
  if (entry.file !== "app/bo/tvs/page.tsx" || entry.route !== "/bo/tvs" ||
      entry.key !== "tvs" || entry.surface !== "BO" || entry.profile !== "TDD_DEFAULT") return false;
  const required = [
    "app/bo/tvs/page.tsx", "app/bo/tvs/TvsTdd.tsx", "app/bo/tvs/schema.ts",
    "middleware.ts", "lib/host-boundary.ts", "app/bo/navigation.ts",
    "app/bo/pinoria-tv-operator/page.tsx", "lib/bo-url-contract.ts",
    "app/bo/architecture/bo-staging-route-policy.ts",
  ];
  if (required.some(file => !fs.existsSync(path.join(root,file)))) return false;
  const source = file => read(root,file);
  const page = source("app/bo/tvs/page.tsx");
  const middleware = source("middleware.ts");
  const boundary = source("lib/host-boundary.ts");
  return /PAP-1460/.test(page) &&
    /\bnotFound\s*\(\s*\)/.test(page) && !/TvsTdd/.test(page.replace(/\/\*[\s\S]*?\*\//g,"")) &&
    /if\s*\(\/\^\\\/bo\\\/tvs\(\?:\\\/\|\$\)\/i\.test\(request\.nextUrl\.pathname\)\)/.test(middleware) &&
    /if\s*\(\/\^\\\/bo\\\/tvs\(\?:\\\/\|\$\)\/i\.test\(pathname\)\)\s*return\s*\{\s*action:\s*"not_found"\s*\}/.test(boundary) &&
    !/["']\/bo\/tvs["']/.test(source("app/bo/architecture/bo-staging-route-policy.ts")) &&
    !/href:\s*["']\/bo\/tvs["']/.test(source("app/bo/navigation.ts")) &&
    !/href=["']\/bo\/tvs["']/.test(source("app/bo/pinoria-tv-operator/page.tsx")) &&
    !/\bpath:\s*["']\/bo\/tvs["']/.test(source("lib/bo-url-contract.ts")) &&
    /\bSurfaceWorkspace\b/.test(source("app/bo/tvs/TvsTdd.tsx"));
}

/** PAP-1542 / PAP-220: exact Founder-authorized HO Staff Link retirement.
 * The Center Detail keeps typed TDD + Core ACL; only the second editable route retires.
 * Never permit an unrelated admitted route to drop its owner contract.
 */
export function isFounderRetiredHoStaffLinksRoute(root, entry) {
  if (entry.file !== "app/ho/workforce/staff-links/page.tsx" ||
      entry.route !== "/ho/workforce/staff-links" || entry.key !== "staffLinks" ||
      entry.surface !== "HO" || entry.profile !== "TDD_DEFAULT") return false;
  const required = [
    "app/ho/workforce/staff-links/page.tsx",
    "app/ho/centers/HoCenters.tsx",
    "app/ho/centers/CenterStaffRegistrationSection.tsx",
    "lib/ho-system.ts",
    "lib/host-boundary.ts",
  ];
  if (required.some(file => !fs.existsSync(path.join(root, file)))) return false;
  const page = read(root, required[0]);
  const centers = read(root, required[1]);
  const detail = read(root, required[2]);
  const system = read(root, required[3]);
  const boundary = read(root, required[4]);
  return /PAP-1542/.test(page) &&
    /redirect\(\s*["']\/ho\/centers/.test(page) &&
    !/HoStaffLinksTdd|SurfaceWorkspace/.test(page) &&
    /detailOverview=/.test(centers) &&
    /CenterStaffRegistrationSection/.test(centers) &&
    /PAP-1542/.test(detail) &&
    /readFounderStaffLink/.test(detail) &&
    system.includes("export const hoModules") &&
    !/\bstaffLinks\s*:/.test(system.slice(system.indexOf("export const hoModules"))) &&
    /staffLinksBase/.test(boundary);
}

/** PAP-1810 / Epic PAP-1705 PNR-AVATAR-CRUD: exact Founder-directed migration.
 * Admission is retired for this single BO route ONLY when the actual serving
 * page binds native BO DSA + authenticated Core Center read. Existing TDD
 * admissions cannot silently downgrade via this exception.
 */
export function isFounderMigratedBoAvatarNativeDsaRoute(root, entry) {
  if (entry.file !== "app/bo/pinoria-avatars/page.tsx" ||
      entry.route !== "/bo/pinoria-avatars" || entry.key !== "pinoria-avatars" ||
      entry.surface !== "BO" || entry.profile !== "TDD_DEFAULT") return false;
  const paths = [
    "app/bo/pinoria-avatars/page.tsx",
    "app/bo/pinoria-avatars/AvatarDirectoryDsa.tsx",
    "app/bo/pinoria-avatars/avatar-dsa-data.ts",
    "app/bo/pinoria-avatars/avatar-dsa-model.ts",
    "app/bo/pinoria-avatars/CreateSelfDrawer.tsx",
    "app/bo/pinoria-avatars/SelfWardrobeDetail.tsx",
    "app/bo/pinoria-avatars/SelfLoadoutDetail.tsx",
    "lib/pap1810-avatar-native-dsa.test.ts",
  ];
  if (paths.some(f => !fs.existsSync(path.join(root, f)))) return false;
  const [page, client, data, model, create] = paths.map(f => read(root, f));
  const actual = graph(root, paths[0]);
  return /PAP-1810/.test(page) &&
    /import\s*\{\s*AvatarDirectoryDsa\s*\}\s*from\s*["']\.\/AvatarDirectoryDsa["']/.test(page) &&
    /<AvatarDirectoryDsa\s*\/>/.test(page) &&
    /\bBoDataTable\b/.test(client) &&
    /\bDrawerFrame\b/.test(client) &&
    /\bDetailFrame\b/.test(client) &&
    /\bPropertySections\b/.test(client) &&
    /\bloadAvatarAuthority\b/.test(client) &&
    /\bloadAvatarPage\b/.test(client) &&
    /\bCreateSelfDrawer\b/.test(client) &&
    /\bSelfWardrobeDetail\b/.test(client) &&
    /\bSelfLoadoutDetail\b/.test(client) &&
    /\/api\/bo\/context\?/.test(data) &&
    /\/api\/bo\/pinoria\/avatars\?/.test(data) &&
    /credentials:\s*"same-origin"/.test(data) &&
    /centerId/.test(data) &&
    /pinoria\.avatar\.directory\.view/.test(data) &&
    /export const avatarFields/.test(model) &&
    /"createdAt"/.test(model) && /"createdBy"/.test(model) &&
    /"updatedAt"/.test(model) && /"updatedBy"/.test(model) &&
    /pinoria\.self\.create/.test(client) &&
    /method:\s*"POST"/.test(create) &&
    !actual.some(f => f === "app/bo/pinoria-avatars/SelfDirectoryTdd.tsx") &&
    !/(?:TddRegistry|createBoTddAdapter|SurfaceWorkspace|browserTddNavigation|TddRenderer)/.test(page + client);
}


/** PAP-2202 S0 approved #44656: exact Guest route rename, not removal of TDD authority.
 * All normal verify() checks still apply to the new manifest entry. */
export function isFounderMigratedGuestRoute(root,entry){
 if(entry.file!=="app/bo/mytime-guests/page.tsx"||entry.route!=="/bo/mytime-guests"||entry.key!=="mytime-guests"||entry.surface!=="BO"||entry.profile!=="TDD_DEFAULT")return false;
 try{
  const old=entry.file,next="app/bo/guests/page.tsx",alias="app/bo/mytime-guests/route.ts";
  if(fs.existsSync(path.join(root,old)))return false;
  const modules=JSON.parse(read(root,MANIFEST)).modules;
  if(modules.some(m=>m.file===old||m.route===entry.route||m.key===entry.key))return false;
  const target=modules.filter(m=>m.file===next&&m.route==="/bo/guests"&&m.key==="guests"&&m.surface==="BO"&&m.profile==="TDD_DEFAULT");
  if(target.length!==1)return false;
  const n=target[0];
  if(JSON.stringify(n.schema)!==JSON.stringify(entry.schema)||JSON.stringify(n.binding)!==JSON.stringify(entry.binding)||!n.files.includes(next)||!entry.files.filter(f=>f!==old).every(f=>n.files.includes(f))||!entry.tests.every(f=>n.tests.includes(f)))return false;
  const digest=f=>createHash("sha256").update(read(root,f).replace(/\r\n/g,"\n")).digest("hex");
  if(digest(alias)!=="bb3d2e86ace63484c9ad7eb464546732d3a50f8978a87a26e1e616d55f3fc5fe"||digest(next)!=="c4afb11d5b44d1c27969c19a98a6a0fb67e1d6ac6d3724ac5616498879019f85")return false;
  const nav=read(root,"app/bo/navigation.ts"),url=read(root,"lib/bo-url-contract.ts"),policy=read(root,"app/bo/architecture/bo-staging-route-policy.ts"),host=read(root,"lib/bo-mytime-guest-host-contract.ts");
  return /href:\s*"\/bo\/guests",\s*label:\s*"Khách"/.test(nav)&&!/href:\s*"\/bo\/mytime-guests"/.test(nav)&&
   /key:\s*"guests",\s*path:\s*"\/bo\/guests"/.test(url)&&!/path:\s*"\/bo\/mytime-guests"/.test(url)&&
   policy.includes('"/bo/guests"')&&!policy.includes('"/bo/mytime-guests"')&&
   host.includes('const PAGE="/bo/guests",LEGACY="/bo/mytime-guests"')&&host.includes('if(host!=="bo.staging.pinohouse.art")return "not_found";');
 }catch{return false;}
}

export async function main() {
  const baseIndex=process.argv.indexOf('--base');
  const base=baseIndex<0?(process.env.TDD_BASE||'origin/main'):process.argv[baseIndex+1];
  const changed=git(ROOT,['diff','--name-only',base,'HEAD']).split(/\r?\n/).filter(Boolean);
  const baseline=JSON.parse(read(ROOT,'config/tdd-inventory.json'));
  const original=git(ROOT,['ls-tree','-r','--name-only',BASELINE]).split(/\r?\n/);
  const originalRoutes=original.filter(f=>routeFile.test(f)).sort();
  if(baseline.sourceSha!==BASELINE || JSON.stringify(baseline.routes.map(r=>r.file).sort())!==JSON.stringify(originalRoutes) || baseline.sourceFiles.some(f=>!original.includes(f))) throw Error('grandfather inventory must match immutable source baseline');
  // Only already-merged approval records may authorize a special route. Candidate declarations are requests.
  let approvals=[];
  if(git(ROOT,['ls-tree','--name-only',base,'config/tdd-approved-special.json'])) approvals=JSON.parse(git(ROOT,['show',base+':config/tdd-approved-special.json'])).approvals;
  let previous=[];
  if(git(ROOT,['ls-tree','--name-only',base,MANIFEST])) previous=JSON.parse(git(ROOT,['show',base+':'+MANIFEST])).modules;
  const current=JSON.parse(read(ROOT,MANIFEST));
  for(const e of previous.filter(e=>e.profile!=='EXISTING_GRANDFATHERED')) if(!current.modules.some(n=>n.file===e.file&&n.profile===e.profile) && !isFounderRetiredBoTvRoute(ROOT,e) && !isFounderRetiredHoStaffLinksRoute(ROOT,e) && !isFounderMigratedBoAvatarNativeDsaRoute(ROOT,e) && !isFounderMigratedGuestRoute(ROOT,e)) throw Error('admitted route cannot return to grandfathered inventory: '+e.file);
  const readBaseSource=file=>{try{return git(ROOT,['show',base+':'+file]);}catch{return null;}};
  const result=await verify(ROOT,{changed,baseline,approvals,readBaseSource});
  for(const f of changed.filter(f=>f.endsWith('.css')&&!/^(?:public\/(?:bo|ho)-authority-source\/|app\/ho\/ho-theme\.css)/.test(f))) {
    if(!fs.existsSync(path.join(ROOT,f))) continue;
    let before=''; try {before=git(ROOT,['show',base+':'+f]);} catch {}
    result.errors.push(...inspectForeignCss(f,before,read(ROOT,f)));
  }
  console.log(JSON.stringify(result,null,2));
  if(result.errors.length) return 1;
  if(result.tests.length) execFileSync(process.execPath,['--import','tsx','--test',...result.tests],{cwd:ROOT,stdio:'inherit'});
  return 0;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) process.exitCode=await main();
