const fs = require('fs'), vm = require('vm'), assert = require('assert');
const Practice = require('../app/static/practice.js');
const nodes = {};
function node(id) {
  if (!nodes[id]) {
    let html = '';
    nodes[id] = {value:'', textContent:'', hidden:false, disabled:false, dataset:{}, renders:0,
      classList:{toggle(){}}, setAttribute(){}, addEventListener(){}, scrollIntoView(){}, focus(){},
      get innerHTML(){return html}, set innerHTML(value){html=value; this.renders++}};
  }
  return nodes[id];
}
let resolveFetch;
const context = {Practice, document:{getElementById:node, querySelectorAll:()=>[], querySelector:()=>node('image')}, window:{}, console,
  fetch:(url)=>url.endsWith('/availability') ? Promise.resolve({ok:true,json:async()=>({available:false})}) : new Promise(resolve => {resolveFetch = resolve})};
vm.createContext(context);
vm.runInContext(fs.readFileSync('app/static/app.js','utf8').replace('\nstart();',''), context);
vm.runInContext(`items=[{id:101,term:'word',definition:'meaning',example:'example',level:'A2',kind:'word',topic:'it'}]; count='5';`,context);
(async () => {
  node('practiceMode').value = 'write'; vm.runInContext("nextSet('write')",context);
  node('answerInput').value = 'unfinished answer'; const renders = node('practiceBody').renders;
  const saving = node('practiceSave').onclick(); resolveFetch({ok:true}); await saving;
  assert.equal(node('practiceBody').renders,renders, 'saving must not redraw writing step');
  assert.equal(node('answerInput').value,'unfinished answer');
  vm.runInContext('practiceSession = null; lockPractice(false); render()',context); node('practiceMode').value = 'flash'; vm.runInContext("nextSet('flash')",context);
  node('studyBackFace').hidden = true; node('revealPractice').onclick(); const flashRenders = node('practiceBody').renders;
  const removing = node('practiceSave').onclick(); resolveFetch({ok:true}); await removing;
  assert.equal(node('practiceBody').renders,flashRenders, 'saving must not hide revealed flashcard');
  assert.equal(node('revealedPractice').hidden,false);
  const pending = node('practiceSave').onclick(); vm.runInContext('practiceSession = null; lockPractice(false); render()',context);
  resolveFetch({ok:true}); await pending;
  assert.equal(node('practiceArea').hidden,true);
  assert.equal(node('savedCount').textContent,1);
  node('practiceMode').value = 'write'; vm.runInContext("nextSet('write')",context);
  const failed = node('practiceSave').onclick(); vm.runInContext('practiceSession = null; lockPractice(false); render()',context);
  resolveFetch({ok:false}); await failed;
  assert.match(node('status').textContent, /Could not update/);
  assert.equal(node('practiceArea').hidden,true);
  console.log('Saving preserves writing and revealed answers; success and failure survive exit');
})().catch(error => { console.error(error); process.exitCode = 1; });
