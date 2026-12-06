const fs = require('fs'), vm = require('vm'), assert = require('assert');
const Practice = require('../app/static/practice.js');
const nodes = {};
function node(id) { return nodes[id] ||= {value:'', textContent:'', innerHTML:'', hidden:false, disabled:false, dataset:{}, classList:{toggle(){}}, setAttribute(){}, addEventListener(){}, scrollIntoView(){}, focus(){this.focused=true}}; }
const context = {Practice, document:{getElementById:node, querySelectorAll:()=>[], querySelector:()=>node('image')}, window:{}, console};
vm.createContext(context);
vm.runInContext(fs.readFileSync('app/static/app.js','utf8').replace('\nstart();',''), context);
vm.runInContext(`items = Array.from({length:5}, (_,i)=>({id:i+100,term:'word '+i,definition:'definition '+i,example:'example',level:'A2',kind:'word',topic:'it'})); count='5';`,context);
node('practiceMode').value = 'flash'; vm.runInContext("nextSet('flash')",context);
assert.match(node('practiceBody').innerHTML, /id="flashAnnouncement"[^>]*aria-live="polite"/);
assert.match(node('practiceBody').innerHTML, /id="practiceSpeak"/);
node('practiceSpeak').onclick(); assert.match(node('practiceStatus').textContent,/not available/);
for (let i=0;i<5;i++) { node('studyBackFace').hidden=true; node('revealPractice').onclick(); assert.equal(node('studyFront').hidden,true); assert.equal(node('revealedPractice').hidden,false); assert.match(node('flashAnnouncement').textContent,/definition.*Example:/); if (i===0) { node('revealPractice').onclick(); assert.equal(node('studyFront').hidden,false); assert.equal(node('revealedPractice').hidden,true); assert.equal(node('flashAnnouncement').textContent,''); node('revealPractice').onclick(); } node(i===0?'selfWrong':'selfCorrect').onclick(); }
assert.match(node('practiceBody').innerHTML,/4 correct · 1 incorrect/);
node('writeSet').onclick();
assert.match(node('practiceBody').innerHTML,/WRITE YOUR ANSWER/);
for (let i=0;i<5;i++) { node('answerInput').value = i === 4 ? vm.runInContext('Practice.exercise(practiceSession.card).answer',context) : 'wrong'; node('answerForm').onsubmit({preventDefault(){}}); assert.match(node('practiceBody').innerHTML,/id="feedbackTitle" tabindex="-1" aria-describedby="feedbackDetails"/); assert.match(node('practiceBody').innerHTML,/Expected:/); assert.equal(node('feedbackTitle').focused,true); node('advancePractice').onclick(); }
assert.match(node('practiceBody').innerHTML,/1 correct · 4 incorrect/);
node('nextSet').onclick();
assert.match(vm.runInContext('practiceInfo',context),/Collection exhausted/);
vm.runInContext('practiceSession = null; lockPractice(false); render()',context); assert.equal(node('practiceArea').hidden,true);
console.log('Practice UI completion, mistakes, writing follow-up and next cycle passed');
