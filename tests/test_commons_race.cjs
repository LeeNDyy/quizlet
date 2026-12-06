const fs=require('fs'),vm=require('vm'),assert=require('assert');
const Practice=require('../app/static/practice.js'),nodes={},requests=[];
function makeNode(){return {value:'',textContent:'',innerHTML:'',hidden:false,disabled:false,open:false,isConnected:true,dataset:{},children:[],listeners:{},classList:{toggle(){}},setAttribute(){},addEventListener(n,f){this.listeners[n]=f},showModal(){this.open=true},close(){this.open=false},focus(){},replaceChildren(){this.children=[]},append(...x){this.children.push(...x)}}}
function node(id){return nodes[id] ||= makeNode()}
const context={Practice,URL,console,window:{},document:{getElementById:node,querySelectorAll:()=>[],querySelector:()=>node('image'),createElement:()=>makeNode()},fetch:(url,options)=>new Promise(resolve=>requests.push({url,options,resolve}))};
vm.createContext(context);vm.runInContext(fs.readFileSync('app/static/app.js','utf8').replace('\nstart();',''),context);
const candidate=name=>({title:'File:'+name+'.jpg',author:'Author',license:'CC BY 4.0',source_url:'https://commons.wikimedia.org/wiki/File:'+name+'.jpg',license_url:'https://creativecommons.org/licenses/by/4.0',thumbnail:'https://upload.wikimedia.org/test.jpg'});
(async()=>{
 const opener=makeNode(),a={id:1,term:'A',definition:'first'},b={id:2,term:'B',definition:'second'};
 const first=context.openCommons(a,opener); context.closeCommons(); const second=context.openCommons(b,opener);
 requests[0].resolve({ok:true,json:async()=>({results:[candidate('A')]})}); await first;
 assert.equal(node('commonsResults').children.length,0); assert.match(node('commonsStatus').textContent,/Searching/);
 requests[1].resolve({ok:true,json:async()=>({results:[candidate('B'),candidate('C')]})}); await second;
 assert.equal(node('commonsResults').children.length,2);
 const choose=node('commonsResults').children[0].children[3]; const other=node('commonsResults').children[1].children[3]; const saving=choose.onclick();
 assert.equal(choose.disabled,true); assert.equal(other.disabled,true); await other.onclick(); assert.equal(requests.length,3);
 assert.equal(requests[2].url,'/api/commons/select/2'); context.closeCommons();
 requests[2].resolve({ok:true}); await saving; assert.equal(node('commonsDialog').open,false);
 console.log('Stale Commons search and save responses cannot update the next dialog');
})().catch(err=>{console.error(err);process.exitCode=1});
