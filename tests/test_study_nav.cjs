const fs = require('fs'), vm = require('vm'), assert = require('assert');
const Practice = require('../app/static/practice.js'), nodes = {};
function node(id) { return nodes[id] ||= {value:'',textContent:'',innerHTML:'',hidden:false,disabled:false,open:false,dataset:{},listeners:{},classList:{toggle(){}},setAttribute(){},addEventListener(name,fn){this.listeners[name]=fn},showModal(){this.open=true},close(){this.open=false},focus(){this.focused=true}}; }
let storage = '', destination = '';
const context = {Practice, document:{getElementById:node,querySelectorAll:()=>[],querySelector:()=>node('image')}, window:{location:{pathname:'/setup',assign(url){destination=url}},history:{replaceState(a,b,url){destination=url}},sessionStorage:{setItem(key,value){storage=value},getItem(){return storage}}}, console};
vm.createContext(context);
vm.runInContext(fs.readFileSync('app/static/app.js','utf8').replace('\nstart();',''),context);
vm.runInContext("level='B2';type='phrase';topic='ai';count='5';review=true;items=[{id:1,term:'test',definition:'meaning',example:'example',level:'B2',kind:'phrase',topic:'ai'}];saved=new Set([1])",context);
node('practiceMode').value = 'write'; node('startPractice').onclick();
assert.equal(node('studyDialog').open,true); assert.equal(node('answerInput').focused,true); assert.equal(destination,'');
assert.deepEqual(JSON.parse(storage),{level:'B2',type:'phrase',topic:'ai',skill:'all',count:'5',review:true,mode:'write'});
let prevented=false; node('studyDialog').listeners.cancel({preventDefault(){prevented=true}});
assert.equal(prevented,true); assert.equal(node('studyDialog').open,false); assert.equal(node('startPractice').focused,true);
assert.equal(vm.runInContext('level',context),'B2'); assert.equal(vm.runInContext('review',context),true);
vm.runInContext("level='all';type='all';topic='all';count='10';review=false;restoreStudyContext()",context);
assert.equal(vm.runInContext('level',context),'B2'); assert.equal(node('topicFilter').value,'ai'); assert.equal(node('practiceMode').value,'write');
context.window.location.pathname='/study'; node('startPractice').onclick(); assert.equal(node('studyDialog').open,true);
node('exitPractice').onclick(); assert.equal(destination,'/setup'); assert.equal(node('studyDialog').open,false);
console.log('Modal open, Escape, focus restoration, direct entry and preserved setup passed');
