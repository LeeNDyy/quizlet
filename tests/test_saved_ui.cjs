const fs=require('fs'), vm=require('vm'), assert=require('assert');
const nodes={}, storage={}, requests=[];
function makeNode(){return {textContent:'',innerHTML:'',hidden:false,disabled:false,isConnected:true,dataset:{},children:[],listeners:{},classList:{toggle(){}},setAttribute(){},addEventListener(n,fn){this.listeners[n]=fn},replaceChildren(){this.children=[]},append(...x){this.children.push(...x)},focus(){},showModal(){this.open=true},close(){this.open=false}}}
function node(id){return nodes[id] ||= makeNode()}
const buttons=['all','word','phrase'].map(kind=>{const b=makeNode();b.dataset.kind=kind;return b});
let destination='';
const context={URL,console,sessionStorage:{getItem:k=>storage[k]||null,setItem:(k,v)=>{storage[k]=v}},window:{location:{assign(url){destination=url}}},document:{getElementById:node,querySelectorAll:selector=>selector==='#savedFilters button'?buttons:[],createElement:()=>makeNode(),createTextNode:text=>({textContent:text})},fetch:(url,opts)=>{if(url.endsWith('/availability'))return Promise.resolve({ok:true,json:async()=>({available:false})});return new Promise(resolve=>requests.push({url,opts,resolve}))}};
vm.createContext(context);vm.runInContext(fs.readFileSync('app/static/saved.js','utf8').replace('\nstart();',''),context);
vm.runInContext("items=[{id:1,term:'word',level:'A2',kind:'word',definition:'d',example:'e'},{id:2,term:'phrase',level:'B1',kind:'phrase',definition:'d',example:'e'}];saved=new Set([1,2]);draw()",context);
assert.equal(node('savedCountLabel').textContent,'2 cards');
node('savedFilters').listeners.click({target:{closest:()=>buttons[1]}});
assert.equal(node('savedCountLabel').textContent,'1 card');node('reviewSaved').onclick();
assert.equal(destination,'/study');assert.deepEqual(JSON.parse(storage['afterword-study']),{level:'all',type:'word',topic:'all',skill:'all',count:'all',review:true,mode:'flash'});assert.equal(storage['afterword-return-saved'],'1');
(async()=>{const remove=node('savedGrid').children[0].children[0].children[2];const wait=remove.onclick();assert.equal(node('reviewSaved').disabled,true);requests[0].resolve({ok:true});await wait;assert.deepEqual(Array.from(vm.runInContext('saved',context)),[2]);assert.match(node('savedEmpty').textContent,/category/);node('savedFilters').listeners.click({target:{closest:()=>buttons[0]}});assert.equal(node('savedCountLabel').textContent,'1 card');vm.runInContext('saved.clear();draw()',context);assert.match(node('savedEmpty').textContent,/no saved cards yet/i);console.log('Saved filtering, isolated removal, empty states and review context passed')})().catch(err=>{console.error(err);process.exitCode=1});
