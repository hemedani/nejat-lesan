const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),a=require('node:assert/strict');
const acorn=require('internal/deps/acorn/acorn/dist/acorn');
const root=process.argv[2], file=path.join(root,'Nejat_Freeway_Accident_Demo_V3(1).html');
const html=fs.readFileSync(file,'utf8');
const scripts=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)];
const script=scripts[1][1],offset=html.slice(0,scripts[1].index+scripts[1][0].indexOf(script)).split('\n').length-1;
const catalog=JSON.parse(scripts[0][1]),old=JSON.parse(fs.readFileSync(path.join(root,'Extracted_UI_Reference.json')));
const model=JSON.parse(fs.readFileSync(path.join(root,'Data_Model.json')));
const branches=[], functions=[], events=[];
const ast=acorn.parse(script,{ecmaVersion:'latest',locations:true});
const short=n=>n?script.slice(n.start,n.end).replace(/\s+/g,' ').slice(0,320):'';
const cite=n=>[n.loc.start.line+offset,n.loc.end.line+offset];
function walk(node,name='boot'){
 if(node.type==='FunctionDeclaration')name=node.id.name;
 if(node.type==='VariableDeclarator'&&['ArrowFunctionExpression','FunctionExpression'].includes(node.init?.type))name=node.id.name;
 if(node.type==='Property'&&['ArrowFunctionExpression','FunctionExpression'].includes(node.value?.type))name=node.key.name??node.key.value??name;
 if(['FunctionDeclaration','ArrowFunctionExpression','FunctionExpression'].includes(node.type))functions.push({context:name,lines:cite(node)});
 let info;
 if(node.type==='IfStatement'||node.type==='ConditionalExpression')info={expression:short(node.test),on_true:short(node.consequent),on_false:short(node.alternate)||'fallthrough'};
 if(node.type==='LogicalExpression')info={expression:short(node.left),operator:node.operator,right_operand:short(node.right)};
 if(node.type==='SwitchCase')info={expression:short(node.test)||'default',body:node.consequent.map(short).join(' ').slice(0,320)};
 if(node.type==='CatchClause')info={expression:'exception',body:short(node.body)};
 if(info)branches.push({id:'SRC-'+String(branches.length+1).padStart(4,'0'),context:name,kind:node.type,lines:cite(node),...info});
 if(node.type==='CallExpression'&&node.callee.property?.name==='addEventListener')events.push({context:name,lines:cite(node),target:short(node.callee.object),event:short(node.arguments[0])});
 for(const value of Object.values(node)){
   if(Array.isArray(value))for(const item of value)if(item?.type)walk(item,name);
   if(value?.type)walk(value,name);
 }
}
walk(ast);
const dummy={addEventListener(){}};
const sandbox={crypto:require('node:crypto').webcrypto,window:dummy,document:{...dummy,getElementById:id=>id==='equipment-catalog'?{textContent:scripts[0][1]}:dummy}};
const extracted=JSON.parse(vm.runInNewContext(script.slice(0,script.indexOf('  const prior = resumeId();'))+`
return JSON.stringify({OPTIONS,PLATE_LAYOUTS,STEP_INFO,REPORT_TITLE,DOC_TYPES,MEDIA_TYPES,actions:Object.keys(actions),icons:Object.keys(ICONS),SETTINGS});
})();`,sandbox));
const pairs=[
 ['OPTIONS',extracted.OPTIONS,old.options],['PLATE_LAYOUTS',extracted.PLATE_LAYOUTS,model.plate_layouts],['STEP_INFO',extracted.STEP_INFO,old.steps],
 ['REPORT_TITLE',extracted.REPORT_TITLE,old.report_titles],['DOC_TYPES',extracted.DOC_TYPES,old.document_types],['MEDIA_TYPES',extracted.MEDIA_TYPES,old.media_types],
 ['actions',extracted.actions,old.actions],['icons',extracted.icons,old.icons],['SETTINGS',extracted.SETTINGS,model.settings],
 ['Equipment_Catalog.json',catalog,JSON.parse(fs.readFileSync(path.join(root,'Equipment_Catalog.json')))],
 ['Reference_Styles.css',html.match(/<style\b[^>]*>([\s\S]*?)<\/style>/)[1],fs.readFileSync(path.join(root,'evidence/Reference_Styles.css'),'utf8')]
];
const comparisons=pairs.map(([name,actual,doc])=>{
 try{a.deepStrictEqual(actual,doc);return {name,match:true};}catch{return {name,match:false};}
});
console.log(JSON.stringify({parser:'Acorn (Node bundled)',branches,functions,events,comparisons},null,2));
