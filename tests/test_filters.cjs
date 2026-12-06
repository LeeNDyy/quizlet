const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
const elements = {};
function element(id) { return elements[id] ||= {textContent:'', innerHTML:'', hidden:false, disabled:false, dataset:{}, classList:{toggle(){}}, setAttribute(){}, addEventListener(){}}; }
const context = {document:{getElementById:element, querySelectorAll:()=>[], querySelector:()=>element('image')}, window:{}, console};
vm.createContext(context);
vm.runInContext(fs.readFileSync('app/static/app.js','utf8').replace(/start\(\);\s*$/, ''), context);
vm.runInContext(`items = [
  {id:1,term:'one',level:'A2',kind:'phrase',topic:'everyday'},
  {id:2,term:'two',level:'B1',kind:'word',topic:'it'},
  {id:3,term:'three',level:'A2',kind:'phrase',topic:'everyday'},
  {id:4,term:'four',level:'A2',kind:'phrase',topic:'everyday'},
  {id:5,term:'five',level:'A2',kind:'phrase',topic:'everyday'},
  {id:6,term:'six',level:'A2',kind:'phrase',topic:'everyday'},
  {id:7,term:'seven',level:'A2',kind:'phrase',topic:'everyday'}
]; topic='everyday'; level='A2'; count='5'; index=3;`, context);
assert.equal(vm.runInContext('matching().length', context), 6);
assert.equal(vm.runInContext('filtered().length', context), 5);
vm.runInContext('render()',context);
assert.equal(element('collectionCount').textContent, 'Showing 5 of 6 matching cards');
element('countFilter').onchange({target:{value:'all'}});
assert.equal(vm.runInContext('index', context), 0);
assert.equal(vm.runInContext('filtered().length', context), 6);
vm.runInContext('saved = new Set([1, 2]); setReview(true)', context);
assert.equal(vm.runInContext('filtered().length', context), 1);
element('topicFilter').onchange({target:{value:'ai'}});
assert.equal(vm.runInContext('filtered().length', context), 0);
assert.equal(element('empty').hidden, false);
console.log('Filter, limit, navigation reset and review checks passed');
