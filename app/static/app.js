const $ = id => document.getElementById(id);
const LOUPE_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>';
let items = [], saved = new Set(), level = 'all', type = 'all', review = false, topic = 'all', skill = 'all', count = '10', index = 0, flipped = false;
const status = $('status');
function matching() { return items.filter(i => (level === 'all' || i.level === level) && (type === 'all' || i.kind === type) && (topic === 'all' || i.topic === topic) && (topic !== 'ielts' || skill === 'all' || i.skills?.includes(skill)) && (!review || saved.has(i.id))); }
function filtered() { const list = matching(); return count === 'all' ? list : list.slice(0, Number(count)); }
function render() {
  const list = filtered();
  index = Math.min(index, Math.max(0, list.length - 1));
  $('savedCount').textContent = saved.size;
  $('sectionTitle').textContent = review ? 'Saved cards' : 'All cards';
  $('collectionCount').textContent = `Showing ${list.length} of ${matching().length} matching cards`;
  $('cardArea').hidden = !list.length; $('empty').hidden = !!list.length;
  if (!list.length) { $('empty').textContent = review ? 'No saved cards here yet.' : 'No cards match these filters.'; return; }
  const item = list[index];
  $('cardLevel').textContent = item.level; $('cardKind').textContent = item.kind;
  $('term').textContent = item.term; $('backTerm').textContent = item.term;
  $('definition').textContent = item.definition; $('example').textContent = `“${item.example}”`;
  $('front').hidden = flipped; $('back').hidden = !flipped;
  $('previewCardLayout')?.classList?.toggle('is-flipped', flipped);
  $('cardPrompt').textContent = flipped ? 'Definition' : 'Term';
  $('flipBtn').textContent = flipped ? 'Show term' : 'Flip';
  const isSaved = saved.has(item.id);
  $('saveBtn').textContent = isSaved ? '★' : '☆';
  $('saveBtn').classList?.toggle('is-saved', isSaved);
  $('saveBtn').setAttribute('aria-pressed', isSaved); $('saveBtn').setAttribute('aria-label', isSaved ? 'Remove from saved cards' : 'Save card');
  $('progress').textContent = `${index + 1} / ${list.length}`;
  $('prevBtn').disabled = index === 0; $('nextBtn').disabled = index === list.length - 1;
  const img = document.querySelector('.card-art img');
  img.hidden = false; img.src = `/api/images/${item.id}`;
  const zoom = $('previewZoom');
  updateZoomAvailability(item, zoom, () => filtered()[index]?.id === item.id, $('previewFind'), $('previewCredit'), $('previewArt'));
}
function changeFilter(container, key, value) { document.querySelectorAll(`#${container} button`).forEach(b => { const active = b.dataset[key] === value; b.classList.toggle('active', active); b.setAttribute('aria-pressed', active); }); index = 0; flipped = false; render(); }
$('levelFilters').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; level = b.dataset.level; changeFilter('levelFilters', 'level', level); });
$('typeFilters').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; type = b.dataset.type; changeFilter('typeFilters', 'type', type); });
function updateIeltsControls() {
  const isIelts = topic === 'ielts'; $('ieltsSkillGroup').hidden = !isIelts; $('ieltsNote').hidden = !isIelts;
  if (isIelts && level === 'B1') level = 'all';
  document.querySelectorAll('#levelFilters button').forEach(button => { button.disabled = isIelts && button.dataset.level === 'B1'; const active = button.dataset.level === level; button.classList.toggle('active', active); button.setAttribute('aria-pressed', active); });
}
$('topicFilter').onchange = e => { topic = e.target.value; index = 0; flipped = false; updateIeltsControls(); render(); };
$('ieltsSkill').onchange = e => { skill = e.target.value; index = 0; flipped = false; render(); };
$('countFilter').onchange = e => { count = e.target.value; index = 0; flipped = false; render(); };
function setReview(value) { review = value; index = 0; flipped = false; for (const [id, active] of [['browseTab', !value], ['reviewTab', value]]) { $(id).classList.toggle('nav-active', active); $(id).setAttribute('aria-pressed', active); } status.textContent = ''; render(); }
$('browseTab').onclick = () => setReview(false); $('reviewTab').onclick = () => setReview(true);
$('flipBtn').onclick = () => { flipped = !flipped; render(); };
$('previewCardContent')?.addEventListener?.('click', e => { if (e.target.closest?.('button, a, label, input')) return; flipped = !flipped; render(); });
$('prevBtn').onclick = () => { if (index > 0) { index--; flipped = false; render(); } };
$('nextBtn').onclick = () => { if (index < filtered().length - 1) { index++; flipped = false; render(); } };
$('speakBtn').onclick = () => { if (!('speechSynthesis' in window)) { status.textContent = 'Speech is not available in this browser.'; return; } window.speechSynthesis.cancel(); const speech = new SpeechSynthesisUtterance(filtered()[index].term); speech.lang = 'en-US'; window.speechSynthesis.speak(speech); };
$('saveBtn').onclick = async () => { const item = filtered()[index]; if (!item) return; const wasSaved = saved.has(item.id); $('saveBtn').disabled = true; try { const response = await fetch(`/api/saved/${item.id}`, {method: wasSaved ? 'DELETE' : 'PUT'}); if (!response.ok) throw Error(); if (wasSaved) saved.delete(item.id); else saved.add(item.id); status.textContent = wasSaved ? 'Removed from saved.' : 'Saved.'; render(); } catch { status.textContent = 'Could not update saved cards. Please try again.'; } finally { $('saveBtn').disabled = false; } };
$('imageUpload').onchange = async e => { const file = e.target.files[0], item = filtered()[index]; if (!file || !item) return; status.textContent = 'Uploading image…'; try { const response = await fetch(`/api/images/${item.id}`, {method: 'PUT', headers: {'Content-Type': 'image/jpeg'}, body: file}); if (!response.ok) { const data = await response.json(); throw Error(data.detail || 'Upload failed'); } status.textContent = 'Image updated.'; render(); } catch (error) { status.textContent = error.message || 'Could not upload image.'; } finally { e.target.value = ''; } };
async function start() { try { const [itemsResponse, savedResponse] = await Promise.all([fetch('/api/items'), fetch('/api/saved')]); if (!itemsResponse.ok || !savedResponse.ok) throw Error(); items = await itemsResponse.json(); saved = new Set((await savedResponse.json()).ids); restoreStudyContext(); render(); if (onStudyPage()) openStudy(); } catch { $('cardArea').hidden = true; status.textContent = 'Could not load cards. Check that the server is running.'; } }
start();

let practiceQueue = null, queueKey = '', practiceSession = null, practiceMode = 'flash', practiceInfo = '';
const escapeHtml = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
function lockPractice(locked) { $('practiceArea').hidden = !locked; }
function beginSet(cards, mode, message) {
  practiceMode = mode; practiceInfo = message; practiceSession = Practice.createSession(cards, mode);
  lockPractice(true); $('studyDialog').scrollTop = 0; drawPractice();
}
function nextSet(mode) {
  const pool = matching(), key = pool.map(i => i.id).join(',');
  if (!pool.length) { ($('studyDialog').open ? $('practiceStatus') : status).textContent = 'No cards match these filters.'; return; }
  $('practiceStatus').textContent = '';
  if (!practiceQueue || key !== queueKey) { practiceQueue = Practice.makeQueue(pool); queueKey = key; }
  const size = count === 'all' ? pool.length : Number(count);
  const next = practiceQueue.next(size);
  const message = (next.restarted ? `Collection exhausted; starting cycle ${next.cycle}. ` : '') +
    (next.cards.length < size ? `This set has ${next.cards.length} remaining ${next.cards.length === 1 ? 'card' : 'cards'}. ` : '') +
    `${next.remaining} ${next.remaining === 1 ? 'card remains' : 'cards remain'} before the next cycle.`;
  beginSet(next.cards, mode, message);
}
function onStudyPage() { return window.location?.pathname === '/study'; }
function saveStudyContext() {
  try { window.sessionStorage.setItem('afterword-study', JSON.stringify({level, type, topic, skill, count, review, mode: $('practiceMode').value})); } catch (_) {}
}
function restoreStudyContext() {
  let context;
  try { context = JSON.parse(window.sessionStorage?.getItem('afterword-study') || 'null'); } catch (_) { return; }
  if (!context) return;
  if (['all','B1','B2','C1','C2'].includes(context.level)) level = context.level;
  if (['all','word','phrase'].includes(context.type)) type = context.type;
  if (['all','it','ai','everyday','ielts'].includes(context.topic)) topic = context.topic;
  if (['all','speaking','reading','writing'].includes(context.skill)) skill = context.skill;
  if (['all','5','10','20'].includes(context.count)) count = context.count;
  review = context.review === true;
  $('topicFilter').value = topic; $('ieltsSkill').value = skill; $('countFilter').value = count; updateIeltsControls();
  $('practiceMode').value = ['flash','write'].includes(context.mode) ? context.mode : 'flash';
  for (const [container, key, value] of [['levelFilters','level',level], ['typeFilters','type',type]]) {
    document.querySelectorAll(`#${container} button`).forEach(button => { const active = button.dataset[key] === value; button.classList.toggle('active', active); button.setAttribute('aria-pressed', active); });
  }
  for (const [id, active] of [['browseTab', !review], ['reviewTab', review]]) { $(id).classList.toggle('nav-active', active); $(id).setAttribute('aria-pressed', active); }
}
function openStudy() {
  status.textContent = ''; $('practiceStatus').textContent = '';
  if (!matching().length) { status.textContent = 'No cards match these filters.'; return; }
  saveStudyContext();
  if (!$('studyDialog').open) $('studyDialog').showModal();
  nextSet($('practiceMode').value);
}
function exitStudy() {
  saveStudyContext(); practiceSession = null; lockPractice(false);
  if ($('studyDialog').open) $('studyDialog').close();
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  if (onStudyPage()) {
    let returnSaved = false;
    try { returnSaved = window.sessionStorage.getItem('afterword-return-saved') === '1'; window.sessionStorage.removeItem('afterword-return-saved'); } catch (_) {}
    if (returnSaved) { window.location.assign('/saved'); return; }
    window.history.replaceState(null, '', '/setup');
  }
  render(); $('startPractice').focus();
}
$('startPractice').onclick = openStudy;
$('exitPractice').onclick = exitStudy;
$('studyDialog').addEventListener('cancel', event => { event.preventDefault(); exitStudy(); });

function drawPractice() {
  const session = practiceSession, body = $('practiceBody');
  const total = session.cards.length, done = session.phase === 'complete';
  const records = session.records, knownCount = records.filter(r => r.correct).length, learningCount = records.length - knownCount;
  $('practiceProgress').textContent = done ? 'Done' : `${session.position + 1} / ${total}`;
  const progressBar = $('studyProgressBar');
  if (progressBar?.style) progressBar.style.width = `${Math.round(((done ? total : session.position) / Math.max(1, total)) * 100)}%`;
  const counters = $('studyCounters');
  if (counters) counters.innerHTML = `<span class="counter-learning">${learningCount} learning</span><span class="counter-known">${knownCount} known</span>`;
  if (done) {
    const errors = records.filter(r => !r.correct);
    body.innerHTML = `<h3>Done</h3><p class="results-summary">${knownCount} correct · ${errors.length} incorrect</p>${errors.length ? `<h4>Review mistakes</h4><ul class="mistake-list">${errors.map(r => `<li><strong>${escapeHtml(r.card.term)}</strong> — ${escapeHtml(r.card.definition)}${r.type === 'writing' ? `<br>Your answer: ${escapeHtml(r.input)}<br>Expected: ${escapeHtml(r.expected)}` : ''}</li>`).join('')}</ul>` : '<p class="subtle-note">No mistakes in this set.</p>'}<div class="practice-actions"><button id="repeatSet" class="primary-btn">Repeat set</button><button id="nextSet" class="secondary-btn">Next set →</button><button id="writeSet" class="secondary-btn">Write these</button></div><p class="subtle-note">${escapeHtml(practiceInfo)}</p>`;
    $('repeatSet').focus();
    $('repeatSet').onclick = () => beginSet(session.cards, practiceMode, 'Repeating the same cards.');
    $('nextSet').onclick = () => nextSet(practiceMode);
    $('writeSet').onclick = () => beginSet(session.cards, 'write', 'Writing practice with the same cards.');
    return;
  }
  const card = session.card, task = Practice.exercise(card), isSaved = saved.has(card.id);
  const saveButton = `<button id="practiceSave" class="quiet-btn${isSaved ? ' is-saved' : ''}" aria-pressed="${isSaved}">${isSaved ? '★ Saved' : '☆ Save'}</button>`;
  if (session.phase === 'flash') {
    body.innerHTML = `<div class="practice-row"><span class="level-badge">${escapeHtml(card.level)}</span><div class="practice-tools"><button id="practiceSpeak" class="quiet-btn" aria-label="Hear pronunciation of ${escapeHtml(card.term)}">Listen</button>${saveButton}</div></div><button id="revealPractice" class="study-card" aria-label="Reveal meaning of ${escapeHtml(card.term)}" aria-pressed="false"><span id="studyFront" class="study-card-front">${escapeHtml(card.term)}</span><span id="studyBackFace" class="study-card-back" hidden><span class="study-definition">${escapeHtml(card.definition)}</span><span class="study-example">“${escapeHtml(card.example)}”</span><span id="studyArt" class="study-art"><img src="/api/images/${card.id}" alt="Card illustration" onerror="this.hidden=true"><span class="loupe-pill" aria-hidden="true">${LOUPE_SVG}</span></span></span></button><span id="flashAnnouncement" class="visually-hidden" role="status" aria-live="polite"></span><div class="zoom-row"><button id="studyZoom" class="quiet-btn zoom-inline-btn" type="button" hidden>${LOUPE_SVG} Zoom</button><button id="studyFind" class="quiet-btn" type="button" hidden>Change image</button></div><p id="studyCredit" class="image-credit" hidden></p><div id="revealedPractice" hidden><div class="practice-actions"><button id="selfWrong" class="assess-btn assess-learning">Still learning</button><button id="selfCorrect" class="assess-btn assess-known">Know</button></div></div>`;
    $('revealPractice').onclick = event => {
      if (event?.target?.closest?.('.study-art') && !$('studyZoom').hidden) {
        event.stopPropagation?.();
        $('studyZoom').onclick?.();
        return;
      }
      const showingBack = $('studyBackFace').hidden;
      $('studyBackFace').hidden = !showingBack;
      $('studyFront').hidden = showingBack;
      $('revealedPractice').hidden = !showingBack;
      $('revealPractice').classList?.toggle('is-flipped', showingBack);
      $('revealPractice').setAttribute('aria-pressed', String(showingBack));
      $('revealPractice').setAttribute('aria-label', showingBack ? 'Show word' : `Reveal meaning of ${card.term}`);
      $('flashAnnouncement').textContent = showingBack ? `${card.definition} Example: ${card.example}` : '';
      if (showingBack) updateZoomAvailability(card, $('studyZoom'), () => practiceSession?.card?.id === card.id && !$('studyBackFace').hidden, $('studyFind'), $('studyCredit'), $('studyArt'));
      else { $('studyZoom').hidden = true; $('studyFind').hidden = true; $('studyCredit').hidden = true; $('studyArt')?.classList?.toggle('is-zoomable', false); }
    };
    $('selfCorrect').onclick = () => { session.assess(true); session.advance(); drawPractice(); };
    $('selfWrong').onclick = () => { session.assess(false); session.advance(); drawPractice(); };
    $('practiceSpeak').onclick = () => { if (!('speechSynthesis' in window)) { $('practiceStatus').textContent = 'Speech is not available in this browser.'; return; } window.speechSynthesis.cancel(); const speech = new SpeechSynthesisUtterance(card.term); speech.lang = 'en-US'; window.speechSynthesis.speak(speech); };
    $('revealPractice').focus();
  } else if (session.phase === 'write') {
    body.innerHTML = `<div class="practice-row"><span class="level-badge">${escapeHtml(card.level)}</span>${saveButton}</div><p class="subtle-label">WRITE YOUR ANSWER</p><h3 class="writing-prompt">${escapeHtml(task.prompt)}</h3><form id="answerForm"><label for="answerInput" class="visually-hidden">Your answer</label><div class="answer-row"><input id="answerInput" placeholder="Type your answer…" autocomplete="off" required><button class="primary-btn" type="submit">Check</button></div></form><p id="answerError" role="status"></p>`;
    $('answerForm').onsubmit = event => { event.preventDefault(); const result = session.answer($('answerInput').value); if (!result) { $('answerError').textContent = 'Enter an answer first.'; return; } drawPractice(); };
    $('answerInput').focus();
  } else {
    const result = session.records[session.records.length - 1];
    body.innerHTML = `<h3 id="feedbackTitle" tabindex="-1" aria-describedby="feedbackDetails" class="${result.correct ? 'feedback-ok' : 'feedback-bad'}">${result.correct ? 'Correct' : 'Incorrect'}</h3><div id="feedbackDetails"><p>Your answer: ${escapeHtml(result.input)}</p><p>Expected: <strong>${escapeHtml(result.expected)}</strong></p></div><p class="example">“${escapeHtml(card.example)}”</p><button id="advancePractice" class="primary-btn">Continue</button>`;
    $('feedbackTitle').focus();
    $('advancePractice').onclick = () => { session.advance(); drawPractice(); };
  }
  const practiceSave = $('practiceSave');
  if (practiceSave) practiceSave.onclick = async () => {
    const wasSaved = saved.has(card.id); practiceSave.disabled = true;
    try {
      const response = await fetch(`/api/saved/${card.id}`, {method: wasSaved ? 'DELETE' : 'PUT'}); if (!response.ok) throw Error();
      if (wasSaved) saved.delete(card.id); else saved.add(card.id);
      $('savedCount').textContent = saved.size; $('practiceStatus').textContent = '';
      practiceSave.textContent = wasSaved ? '☆ Save' : '★ Saved';
      practiceSave.classList?.toggle('is-saved', !wasSaved);
      practiceSave.setAttribute('aria-pressed', String(!wasSaved));
      if (!practiceSession) render();
    } catch { (practiceSession ? $('practiceStatus') : status).textContent = 'Could not update saved cards. Please try again.'; }
    finally { practiceSave.disabled = false; }
  };
}

let imageZoomOpener = null;
function showCredit(target, info) {
  const attr = info?.attribution;
  target.hidden = !attr;
  if (!attr) { target.textContent = ''; return; }
  const source = new URL(attr.source_url), license = new URL(attr.license_url);
  if (source.protocol !== 'https:' || source.hostname !== 'commons.wikimedia.org' || license.protocol !== 'https:' || license.hostname !== 'creativecommons.org') { target.hidden = true; return; }
  target.innerHTML = `${escapeHtml(attr.title.replace(/^File:/, ''))} — ${escapeHtml(attr.credit || attr.author)} · <a href="${escapeHtml(source.href)}" target="_blank" rel="noopener noreferrer">Wikimedia Commons</a> · <a href="${escapeHtml(license.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(attr.license)}</a>`;
}
async function updateZoomAvailability(card, button, stillCurrent, findButton, credit, artBox) {
  button.hidden = true; findButton.hidden = true; credit.hidden = true; button.dataset.itemId = String(card.id);
  if (artBox) { artBox.classList?.toggle('is-zoomable', false); if (artBox.id === 'previewArt') artBox.onclick = null; }
  if (typeof fetch !== 'function') return;
  try {
    const response = await fetch(`/api/images/${card.id}/availability`, {cache:'no-store'});
    if (!response.ok) return;
    const info = await response.json();
    if (button.dataset.itemId !== String(card.id) || button.isConnected === false || !stillCurrent()) return;
    if (info.available) {
      const open = event => { event?.stopPropagation?.(); openImageZoom(card, button, info); };
      button.hidden = false; button.onclick = open; showCredit(credit, info);
      if (artBox) {
        artBox.classList?.toggle('is-zoomable', true);
        if (artBox.id === 'previewArt') artBox.onclick = open;
      }
    }
    if (!info.available || info.source === 'commons') {
      findButton.hidden = false; findButton.textContent = info.available ? 'Change image' : 'Find image';
      findButton.onclick = () => openCommons(card, findButton);
    }
  } catch (_) {}
}
function resetMagnifier() {
  const img = $('zoomImage');
  img.classList?.toggle('is-magnified', false);
  if (img.style) img.style.transformOrigin = '50% 50%';
}
function openImageZoom(card, opener, info) {
  imageZoomOpener = opener;
  resetMagnifier();
  $('zoomImage').src = `/api/images/${card.id}`;
  $('zoomImage').alt = `Illustration for ${card.term}`;
  $('imageDialogTitle').textContent = card.term;
  $('imageDescription').textContent = card.definition; showCredit($('imageCredit'), info);
  $('imageDialog').showModal(); $('imageClose').focus();
}
function closeImageZoom() {
  resetMagnifier();
  if ($('imageDialog').open) $('imageDialog').close();
  if (imageZoomOpener && imageZoomOpener.isConnected !== false) imageZoomOpener.focus();
  imageZoomOpener = null;
}
$('imageClose').onclick = closeImageZoom;
$('imageDialog').addEventListener('cancel', event => { event.preventDefault(); closeImageZoom(); });
$('imageDialog').addEventListener('click', event => { if (event.target === $('imageDialog')) closeImageZoom(); });
$('zoomImage')?.addEventListener?.('click', event => {
  const img = $('zoomImage');
  if (typeof img.getBoundingClientRect === 'function' && img.style) {
    const rect = img.getBoundingClientRect();
    img.style.transformOrigin = `${((event.clientX - rect.left) / rect.width) * 100}% ${((event.clientY - rect.top) / rect.height) * 100}%`;
  }
  img.classList?.toggle('is-magnified');
});
$('zoomImage')?.addEventListener?.('mousemove', event => {
  const img = $('zoomImage');
  if (!img.classList?.contains?.('is-magnified') || typeof img.getBoundingClientRect !== 'function' || !img.style) return;
  const rect = img.getBoundingClientRect();
  img.style.transformOrigin = `${((event.clientX - rect.left) / rect.width) * 100}% ${((event.clientY - rect.top) / rect.height) * 100}%`;
});

let commonsOpener = null, commonsRequestId = 0;
const commonsPending = new Set();
async function openCommons(card, opener) {
  const requestId = ++commonsRequestId;
  const active = () => commonsRequestId === requestId && $('commonsDialog').open;
  let saving = false; const choiceButtons = [];
  commonsOpener = opener; $('commonsTitle').textContent = `Image for “${card.term}”`;
  $('commonsResults').replaceChildren(); $('commonsStatus').textContent = 'Searching Wikimedia Commons…';
  $('commonsDialog').showModal(); $('commonsClose').focus();
  try {
    const response = await fetch(`/api/commons/search/${card.id}`);
    if (!active()) return;
    if (!response.ok) throw Error('Search unavailable.');
    const data = await response.json();
    if (!active()) return;
    if (!data.results.length) { $('commonsStatus').textContent = 'No results found.'; return; }
    $('commonsStatus').textContent = '';
    for (const candidate of data.results) {
      const container = document.createElement('article'); container.className = 'commons-result';
      const photo = document.createElement('img'); photo.src = candidate.thumbnail; photo.alt = ''; photo.loading = 'lazy';
      const title = document.createElement('p'); title.textContent = candidate.title.replace(/^File:/, '');
      const credit = document.createElement('p'); credit.className = 'image-credit'; showCredit(credit, {attribution:candidate});
      const choose = document.createElement('button'); choose.className = 'secondary-btn'; choose.type = 'button'; choose.textContent = 'Use image';
      choiceButtons.push(choose);
      choose.onclick = async () => {
        if (!active() || saving) return;
        if (commonsPending.has(card.id)) { $('commonsStatus').textContent = 'Saving…'; return; }
        commonsPending.add(card.id); saving = true; choiceButtons.forEach(button => { button.disabled = true; }); $('commonsStatus').textContent = 'Saving…';
        try {
          const result = await fetch(`/api/commons/select/${card.id}`, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({title:candidate.title})});
          if (!active()) return;
          if (!result.ok) throw Error('Could not save this image.');
          closeCommons();
          if (practiceSession?.card?.id === card.id && $('studyBackFace') && !$('studyBackFace').hidden) {
            $('studyBackFace').querySelector('img').src = `/api/images/${card.id}`;
            updateZoomAvailability(card, $('studyZoom'), () => practiceSession?.card?.id === card.id && !$('studyBackFace').hidden, $('studyFind'), $('studyCredit'), $('studyArt'));
          } else if (!practiceSession && filtered()[index]?.id === card.id) render();
        } catch (error) { if (active()) { $('commonsStatus').textContent = error.message || 'Could not save this image.'; saving = false; choiceButtons.forEach(button => { button.disabled = false; }); } }
        finally { commonsPending.delete(card.id); }
      };
      container.append(photo, title, credit, choose); $('commonsResults').append(container);
    }
  } catch (error) { if (active()) $('commonsStatus').textContent = error.message || 'Search unavailable.'; }
}
function closeCommons() {
  commonsRequestId++;
  if ($('commonsDialog').open) $('commonsDialog').close();
  if (commonsOpener && commonsOpener.isConnected !== false) commonsOpener.focus();
  commonsOpener = null;
}
$('commonsClose').onclick = closeCommons;
$('commonsDialog').addEventListener('cancel', event => { event.preventDefault(); closeCommons(); });
$('commonsDialog').addEventListener('click', event => { if (event.target === $('commonsDialog')) closeCommons(); });

document.addEventListener?.('keydown', event => {
  const tag = event.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if ($('imageDialog')?.open || $('commonsDialog')?.open) return;
  if ($('studyDialog')?.open && practiceSession) {
    if (practiceSession.phase === 'flash') {
      const revealed = $('studyBackFace') && !$('studyBackFace').hidden;
      if (event.key === '1' || (event.key === 'ArrowLeft' && revealed)) { event.preventDefault(); $('selfWrong')?.click?.(); }
      else if (event.key === '2' || (event.key === 'ArrowRight' && revealed)) { event.preventDefault(); $('selfCorrect')?.click?.(); }
      else if (event.key === 'a' || event.key === 'A') { event.preventDefault(); $('practiceSpeak')?.click?.(); }
      else if (event.key === 's' || event.key === 'S') { event.preventDefault(); $('practiceSave')?.click?.(); }
      else if ((event.key === 'z' || event.key === 'Z') && revealed && !$('studyZoom')?.hidden) { event.preventDefault(); $('studyZoom')?.click?.(); }
    } else if (practiceSession.phase === 'feedback' && event.key === 'Enter') {
      event.preventDefault(); $('advancePractice')?.click?.();
    }
    return;
  }
  if (!filtered().length) return;
  if (event.key === 'ArrowLeft' && index > 0) { event.preventDefault(); index--; flipped = false; render(); }
  else if (event.key === 'ArrowRight' && index < filtered().length - 1) { event.preventDefault(); index++; flipped = false; render(); }
});
