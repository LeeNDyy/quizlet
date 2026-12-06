const fs = require('fs'), vm = require('vm'), assert = require('assert');
const Practice = require('../app/static/practice.js'), nodes = {};
function node(id) { return nodes[id] ||= {value:'',textContent:'',innerHTML:'',hidden:false,disabled:false,open:false,isConnected:true,dataset:{},listeners:{},classList:{toggle(){}},setAttribute(){},addEventListener(name,fn){this.listeners[name]=fn},showModal(){this.open=true},close(){this.open=false},focus(){this.focused=true}}; }
let available = true, source = 'bundled';
const context = {Practice, document:{getElementById:node,querySelectorAll:()=>[],querySelector:()=>node('image')}, window:{}, console, fetch:async()=>({ok:true,json:async()=>({available,source})})};
vm.createContext(context);
vm.runInContext(fs.readFileSync('app/static/app.js','utf8').replace('\nstart();',''),context);
vm.runInContext(`items=[{id:1,term:'curious',definition:'Wanting to learn',example:'An example',level:'A2',kind:'word',topic:'general'}]; count='5'; nextSet('flash');`,context);
(async () => {
  node('studyBackFace').hidden=true; node('revealPractice').onclick();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(node('studyZoom').hidden,false);
  const phase=vm.runInContext('practiceSession.phase',context), position=vm.runInContext('practiceSession.position',context);
  node('studyZoom').onclick();
  assert.equal(node('imageDialog').open,true); assert.equal(node('zoomImage').src,'/api/images/1');
  assert.equal(node('imageDescription').textContent,'Wanting to learn'); assert.equal(node('imageClose').focused,true);
  let prevented=false; node('imageDialog').listeners.cancel({preventDefault(){prevented=true}});
  assert.equal(prevented,true); assert.equal(node('imageDialog').open,false); assert.equal(node('studyZoom').focused,true);
  assert.equal(vm.runInContext('practiceSession.phase',context),phase); assert.equal(vm.runInContext('practiceSession.position',context),position);
  assert.equal(node('studyBackFace').hidden,false);
  available=false; node('revealPractice').onclick(); node('revealPractice').onclick();
  await new Promise(resolve=>setImmediate(resolve)); assert.equal(node('studyZoom').hidden,true);
  vm.runInContext('render()',context); await new Promise(resolve=>setImmediate(resolve)); assert.equal(node('previewZoom').hidden,true);
  available=true; source='commons'; vm.runInContext('render()',context); await new Promise(resolve=>setImmediate(resolve)); assert.equal(node('previewZoom').hidden,false); assert.equal(node('previewFind').hidden,false); assert.equal(node('previewFind').textContent,'Change image');
  source='upload'; vm.runInContext('render()',context); await new Promise(resolve=>setImmediate(resolve)); assert.equal(node('previewFind').hidden,true);
  node('previewZoom').onclick(); assert.equal(node('imageDialog').open,true); node('imageClose').onclick(); assert.equal(node('previewZoom').focused,true);
  console.log('Zoom, Escape, focus, no-image state and independent study flip passed');
})().catch(err=>{console.error(err);process.exitCode=1});
