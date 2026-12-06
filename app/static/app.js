const $ = id => document.getElementById(id);
let items = [], saved = new Set(), level = 'all', type = 'all', review = false, topic = 'all', skill = 'all', count = '10', index = 0, flipped = false;
const status = $('status');
function matching() { return items.filter(i => (level === 'all' || i.level === level) && (type === 'all' || i.kind === type) && (topic === 'all' || i.topic === topic) && (topic !== 'ielts' || skill === 'all' || i.skills?.includes(skill)) && (!review || saved.has(i.id))); }
function filtered() { const list = matching(); return count === 'all' ? list : list.slice(0, Number(count)); }
function render() {
  const list = filtered();
  index = Math.min(index, Math.max(0, list.length - 1));
  $('savedCount').textContent = saved.size;
  $('sectionTitle').innerHTML = review ? 'Your saved words <span>↗</span>' : 'Explore the collection <span>↗</span>';
  $('collectionCount').textContent = `Showing ${list.length} of ${matching().length} matching cards`;
  $('cardArea').hidden = !list.length; $('empty').hidden = !!list.length;
  if (!list.length) { $('empty').textContent = review ? 'No saved cards in this view yet. Explore the collection and save a word for later.' : 'No cards match these filters. Try another level, type, or topic.'; return; }
  const item = list[index];
  $('cardLevel').textContent = item.level; $('cardKind').textContent = item.kind.toUpperCase();
  $('term').textContent = item.term; $('backTerm').textContent = item.term;
  $('definition').textContent = item.definition; $('example').textContent = `“${item.example}”`;
  $('front').hidden = flipped; $('back').hidden = !flipped;
  $('cardPrompt').textContent = flipped ? 'A CLOSER LOOK' : 'THE WORD IS';
  $('flipBtn').textContent = flipped ? '↻  Back to word' : '↻  Flip card';
  const isSaved = saved.has(item.id);
  $('saveBtn').innerHTML = isSaved ? '★ <span>Saved</span>' : '☆ <span>Save word</span>';
  $('saveBtn').setAttribute('aria-pressed', isSaved); $('saveBtn').setAttribute('aria-label', isSaved ? 'Remove from saved cards' : 'Save card');
  $('progress').innerHTML = `<strong>${String(index + 1).padStart(2, '0')}</strong> <span>/</span> ${String(list.length).padStart(2, '0')}`;
  $('prevBtn').disabled = index === 0; $('nextBtn').disabled = index === list.length - 1;
  const img = document.querySelector('.card-art img');
  img.hidden = false; img.src = `/api/images/${item.id}`;
  const zoom = $('previewZoom'); updateZoomAvailability(item, zoom, () => filtered()[index]?.id === item.id, $('previewFind'), $('previewCredit'));
}
function changeFilter(container, key, value) { document.querySelectorAll(`#${container} button`).forEach(b => { const active = b.dataset[key] === value; b.classList.toggle('active', active); b.setAttribute('aria-pressed', active); }); index = 0; flipped = false; render(); }
$('levelFilters').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; level = b.dataset.level; changeFilter('levelFilters', 'level', level); });
$('typeFilters').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; type = b.dataset.type; changeFilter('typeFilters', 'type', type); });
function updateIeltsControls() {
  const isIelts = topic === 'ielts'; $('ieltsSkillGroup').hidden = !isIelts; $('ieltsNote').hidden = !isIelts;
  if (isIelts && ['A2','B1'].includes(level)) level = 'all';
  document.querySelectorAll('#levelFilters button').forEach(button => { button.disabled = isIelts && ['A2','B1'].includes(button.dataset.level); const active = button.dataset.level === level; button.classList.toggle('active', active); button.setAttribute('aria-pressed', active); });
}
$('topicFilter').onchange = e => { topic = e.target.value; index = 0; flipped = false; updateIeltsControls(); render(); };
$('ieltsSkill').onchange = e => { skill = e.target.value; index = 0; flipped = false; render(); };
$('countFilter').onchange = e => { count = e.target.value; index = 0; flipped = false; render(); };
function setReview(value) { review = value; index = 0; flipped = false; for (const [id, active] of [['browseTab', !value], ['reviewTab', value]]) { $(id).classList.toggle('nav-active', active); $(id).setAttribute('aria-pressed', active); } status.textContent = ''; render(); }
$('browseTab').onclick = () => setReview(false); $('reviewTab').onclick = () => setReview(true);
$('flipBtn').onclick = () => { flipped = !flipped; render(); };
$('prevBtn').onclick = () => { index--; flipped = false; render(); }; $('nextBtn').onclick = () => { index++; flipped = false; render(); };
$('speakBtn').onclick = () => { if (!('speechSynthesis' in window)) { status.textContent = 'Speech is not available in this browser.'; return; } window.speechSynthesis.cancel(); const speech = new SpeechSynthesisUtterance(filtered()[index].term); speech.lang = 'en-US'; window.speechSynthesis.speak(speech); };
$('saveBtn').onclick = async () => { const item = filtered()[index]; if (!item) return; const wasSaved = saved.has(item.id); $('saveBtn').disabled = true; try { const response = await fetch(`/api/saved/${item.id}`, {method: wasSaved ? 'DELETE' : 'PUT'}); if (!response.ok) throw Error(); if (wasSaved) saved.delete(item.id); else saved.add(item.id); status.textContent = wasSaved ? 'Removed from your saved cards.' : 'Saved for later review.'; render(); } catch { status.textContent = 'Could not update saved cards. Please try again.'; } finally { $('saveBtn').disabled = false; } };
$('imageUpload').onchange = async e => { const file = e.target.files[0], item = filtered()[index]; if (!file || !item) return; status.textContent = 'Uploading image…'; try { const response = await fetch(`/api/images/${item.id}`, {method: 'PUT', headers: {'Content-Type': 'image/jpeg'}, body: file}); if (!response.ok) { const data = await response.json(); throw Error(data.detail || 'Upload failed'); } status.textContent = 'Image added to this card.'; render(); } catch (error) { status.textContent = error.message || 'Could not upload image.'; } finally { e.target.value = ''; } };
async function start() { try { const [itemsResponse, savedResponse] = await Promise.all([fetch('/api/items'), fetch('/api/saved')]); if (!itemsResponse.ok || !savedResponse.ok) throw Error(); items = await itemsResponse.json(); saved = new Set((await savedResponse.json()).ids); restoreStudyContext(); render(); if (onStudyPage()) openStudy(); } catch { $('cardArea').hidden = true; status.textContent = 'Could not load the collection. Check that the local server is running and refresh.'; } }
start();

// A queue survives repeated sets within a filter selection, but resets if the pool changes.
let practiceQueue = null, queueKey = '', practiceSession = null, practiceMode = 'flash', practiceInfo = '';
const escapeHtml = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
function lockPractice(locked) { $('practiceArea').hidden = !locked; }
function beginSet(cards, mode, message) {
  practiceMode = mode; practiceInfo = message; practiceSession = Practice.createSession(cards, mode);
  lockPractice(true); $('studyDialog').scrollTop = 0; drawPractice();
}
function nextSet(mode) {
  const pool = matching(), key = pool.map(i => i.id).join(',');
  if (!pool.length) { ($('studyDialog').open ? $('practiceStatus') : status).textContent = 'No cards match these filters. Close practice to change filters or save cards.'; return; }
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
  try { window.sessionStorage.setItem('afterword-study', JSON.stringify({level, type, topic, skill, count, review, mode: $('practiceMode').value})); } catch (_) { /* Continue with defaults if storage is unavailable. */ }
}
function restoreStudyContext() {
  let context;
  try { context = JSON.parse(window.sessionStorage?.getItem('afterword-study') || 'null'); } catch (_) { return; }
  if (!context) return;
  if (['all','A2','B1','B2','C1'].includes(context.level)) level = context.level;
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
  if (!matching().length) { status.textContent = 'No cards match these filters. Change a filter or save cards first.'; return; }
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
  $('practiceProgress').textContent = done ? 'SESSION COMPLETE' : `${practiceMode === 'flash' ? 'FLASHCARDS' : 'WRITING'} · ${session.position + 1} / ${total}`;
  if (done) {
    const records = session.records, correct = records.filter(r => r.correct).length, errors = records.filter(r => !r.correct);
    body.innerHTML = `<p class="eyebrow">NICE WORK</p><h3>Session complete.</h3><p>${correct} correct · ${errors.length} incorrect</p><p class="practice-note">${practiceMode === 'flash' ? 'Results are based on your own assessment.' : 'Results are checked against the expected spelling or form.'} Results are kept only in this tab.</p><h4>Review mistakes</h4>${errors.length ? `<ul class="mistake-list">${errors.map(r => `<li><strong>${escapeHtml(r.card.term)}</strong> — ${escapeHtml(r.card.definition)}${r.type === 'writing' ? `<br>Your answer: ${escapeHtml(r.input)}<br>Expected: ${escapeHtml(r.expected)}` : '<br>Marked for review by you.'}</li>`).join('')}</ul>` : '<p>No mistakes recorded in this set.</p>'}<div class="practice-actions"><button id="repeatSet" class="flip-btn">Repeat this set</button><button id="nextSet" class="secondary-btn">Next selection →</button><button id="writeSet" class="secondary-btn">Practise writing these</button></div><p class="practice-note">${escapeHtml(practiceInfo)}</p>`;
    $('repeatSet').focus();
    $('repeatSet').onclick = () => beginSet(session.cards, practiceMode, 'Repeating the same cards.');
    $('nextSet').onclick = () => nextSet(practiceMode);
    $('writeSet').onclick = () => beginSet(session.cards, 'write', 'Writing practice with the same cards.');
    return;
  }
  const card = session.card, task = Practice.exercise(card), isSaved = saved.has(card.id);
  const saveButton = `<button id="practiceSave" class="quiet-btn" aria-pressed="${isSaved}">${isSaved ? '★ Saved' : '☆ Save for review'}</button>`;
  if (session.phase === 'flash') {
    body.innerHTML = `<div class="practice-row"><span class="level-badge">${escapeHtml(card.level)}</span><div class="practice-tools"><button id="practiceSpeak" class="quiet-btn" aria-label="Hear pronunciation of ${escapeHtml(card.term)}">◖)) Listen</button>${saveButton}</div></div><button id="revealPractice" class="study-card" aria-label="Reveal meaning of ${escapeHtml(card.term)}" aria-pressed="false"><span id="studyFront" class="study-card-front">${escapeHtml(card.term)}</span><span id="studyBackFace" class="study-card-back" hidden><span class="study-definition">${escapeHtml(card.definition)}</span><span class="study-example">“${escapeHtml(card.example)}”</span><img src="/api/images/${card.id}" alt="Card illustration or notice that no image is available" onerror="this.hidden=true"></span></button><span id="flashAnnouncement" class="visually-hidden" role="status" aria-live="polite"></span><div class="zoom-row"><button id="studyZoom" class="secondary-btn" type="button" hidden>⤢ Enlarge image</button><button id="studyFind" class="secondary-btn" type="button" hidden>Find image on Commons</button></div><p id="studyCredit" class="image-credit" hidden></p><p class="practice-note flip-hint">Click the card or press Enter or Space to flip.</p><div id="revealedPractice" hidden><p class="practice-note">Did you know it? This is your own assessment.</p><div class="practice-actions"><button id="selfCorrect" class="flip-btn">I knew it</button><button id="selfWrong" class="secondary-btn">Still learning</button></div></div>`;
    $('revealPractice').onclick = () => { const showingBack = $('studyBackFace').hidden; $('studyBackFace').hidden = !showingBack; $('studyFront').hidden = showingBack; $('revealedPractice').hidden = !showingBack; $('revealPractice').setAttribute('aria-pressed', String(showingBack)); $('revealPractice').setAttribute('aria-label', showingBack ? 'Show word' : `Reveal meaning of ${card.term}`); $('flashAnnouncement').textContent = showingBack ? `${card.definition} Example: ${card.example}` : ''; if (showingBack) updateZoomAvailability(card, $('studyZoom'), () => practiceSession?.card?.id === card.id && !$('studyBackFace').hidden, $('studyFind'), $('studyCredit')); else { $('studyZoom').hidden = true; $('studyFind').hidden = true; $('studyCredit').hidden = true; } };
    $('selfCorrect').onclick = () => { session.assess(true); session.advance(); drawPractice(); };
    $('selfWrong').onclick = () => { session.assess(false); session.advance(); drawPractice(); };
    $('practiceSpeak').onclick = () => { if (!('speechSynthesis' in window)) { $('practiceStatus').textContent = 'Speech is not available in this browser.'; return; } window.speechSynthesis.cancel(); const speech = new SpeechSynthesisUtterance(card.term); speech.lang = 'en-US'; window.speechSynthesis.speak(speech); };
    $('revealPractice').focus();
  } else if (session.phase === 'write') {
    body.innerHTML = `<div class="practice-row"><span class="level-badge">${escapeHtml(card.level)}</span>${saveButton}</div><p class="eyebrow">WRITE YOUR ANSWER</p><h3 class="writing-prompt">${escapeHtml(task.prompt)}</h3><p class="practice-note">We check the expected spelling or form; this is not a full grammar check.</p><form id="answerForm"><label for="answerInput">Your answer</label><div class="answer-row"><input id="answerInput" autocomplete="off" required><button class="flip-btn" type="submit">Check answer</button></div></form><p id="answerError" role="status"></p>`;
    $('answerForm').onsubmit = event => { event.preventDefault(); const result = session.answer($('answerInput').value); if (!result) { $('answerError').textContent = 'Enter an answer first.'; return; } drawPractice(); };
    $('answerInput').focus();
  } else {
    const result = session.records[session.records.length - 1];
    body.innerHTML = `<p class="eyebrow">${result.correct ? 'CORRECT' : 'KEEP PRACTISING'}</p><h3 id="feedbackTitle" tabindex="-1" aria-describedby="feedbackDetails">${result.correct ? 'Correct.' : 'Incorrect.'}</h3><div id="feedbackDetails"><p>Your answer: ${escapeHtml(result.input)}</p><p>Expected: <strong>${escapeHtml(result.expected)}</strong></p></div><p class="example">“${escapeHtml(card.example)}”</p><button id="advancePractice" class="flip-btn">Continue →</button>`;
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
      practiceSave.textContent = wasSaved ? '☆ Save for review' : '★ Saved';
      practiceSave.setAttribute('aria-pressed', String(!wasSaved));
      if (!practiceSession) render();
    } catch { (practiceSession ? $('practiceStatus') : status).textContent = 'Could not update saved cards. Please try again.'; }
    finally { practiceSave.disabled = false; }
  };
}

// Image availability is checked independently of flipping; placeholders are never enlarged.
let imageZoomOpener = null;
function showCredit(target, info) {
  const attr = info?.attribution;
  target.hidden = !attr;
  if (!attr) { target.textContent = ''; return; }
  const source = new URL(attr.source_url), license = new URL(attr.license_url);
  if (source.protocol !== 'https:' || source.hostname !== 'commons.wikimedia.org' || license.protocol !== 'https:' || license.hostname !== 'creativecommons.org') { target.hidden = true; return; }
  target.innerHTML = `${escapeHtml(attr.title.replace(/^File:/, ''))} — ${escapeHtml(attr.credit || attr.author)} · <a href="${escapeHtml(source.href)}" target="_blank" rel="noopener noreferrer">Wikimedia Commons</a> · <a href="${escapeHtml(license.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(attr.license)}</a> · resized`;
}
async function updateZoomAvailability(card, button, stillCurrent, findButton, credit) {
  button.hidden = true; findButton.hidden = true; credit.hidden = true; button.dataset.itemId = String(card.id);
  if (typeof fetch !== 'function') return;
  try {
    const response = await fetch(`/api/images/${card.id}/availability`, {cache:'no-store'});
    if (!response.ok) return;
    const info = await response.json();
    if (button.dataset.itemId !== String(card.id) || button.isConnected === false || !stillCurrent()) return;
    if (info.available) { button.hidden = false; button.onclick = () => openImageZoom(card, button, info); showCredit(credit, info); }
    if (!info.available || info.source === 'commons') {
      findButton.hidden = false; findButton.textContent = info.available ? 'Change image' : 'Find image';
      findButton.onclick = () => openCommons(card, findButton);
    }
  } catch (_) { /* Missing or unavailable images do not expose a zoom control. */ }
}
function openImageZoom(card, opener, info) {
  imageZoomOpener = opener;
  $('zoomImage').src = `/api/images/${card.id}`;
  $('zoomImage').alt = `Illustration for ${card.term}`;
  $('imageDialogTitle').textContent = `Image for ${card.term}`;
  $('imageDescription').textContent = card.definition; showCredit($('imageCredit'), info);
  $('imageDialog').showModal(); $('imageClose').focus();
}
function closeImageZoom() {
  if ($('imageDialog').open) $('imageDialog').close();
  if (imageZoomOpener && imageZoomOpener.isConnected !== false) imageZoomOpener.focus();
  imageZoomOpener = null;
}
$('imageClose').onclick = closeImageZoom;
$('imageDialog').addEventListener('cancel', event => { event.preventDefault(); closeImageZoom(); });

let commonsOpener = null, commonsRequestId = 0;
const commonsPending = new Set();
async function openCommons(card, opener) {
  const requestId = ++commonsRequestId;
  const active = () => commonsRequestId === requestId && $('commonsDialog').open;
  let saving = false; const choiceButtons = [];
  commonsOpener = opener; $('commonsTitle').textContent = `Find an image for “${card.term}”`;
  $('commonsResults').replaceChildren(); $('commonsStatus').textContent = 'Searching Wikimedia Commons…';
  $('commonsDialog').showModal(); $('commonsClose').focus();
  try {
    const response = await fetch(`/api/commons/search/${card.id}`);
    if (!active()) return;
    if (!response.ok) throw Error('Search unavailable. Check your internet connection and try again.');
    const data = await response.json();
    if (!active()) return;
    if (!data.results.length) { $('commonsStatus').textContent = 'No results with complete supported license details. Try another card or upload an image.'; return; }
    $('commonsStatus').textContent = 'Select an image that matches the meaning.';
    for (const candidate of data.results) {
      const container = document.createElement('article'); container.className = 'commons-result';
      const photo = document.createElement('img'); photo.src = candidate.thumbnail; photo.alt = ''; photo.loading = 'lazy';
      const title = document.createElement('p'); title.textContent = candidate.title.replace(/^File:/, '');
      const credit = document.createElement('p'); credit.className = 'image-credit'; showCredit(credit, {attribution:candidate});
      const choose = document.createElement('button'); choose.className = 'secondary-btn'; choose.type = 'button'; choose.textContent = 'Use this image';
      choiceButtons.push(choose);
      choose.onclick = async () => {
        if (!active() || saving) return;
        if (commonsPending.has(card.id)) { $('commonsStatus').textContent = 'An image is still being saved for this card. Please wait.'; return; }
        commonsPending.add(card.id); saving = true; choiceButtons.forEach(button => { button.disabled = true; }); $('commonsStatus').textContent = 'Saving the selected image…';
        try {
          const result = await fetch(`/api/commons/select/${card.id}`, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({title:candidate.title})});
          if (!active()) return;
          if (!result.ok) throw Error('Could not save this image. Please try another.');
          closeCommons();
          if (practiceSession?.card?.id === card.id && $('studyBackFace') && !$('studyBackFace').hidden) {
            $('studyBackFace').querySelector('img').src = `/api/images/${card.id}`;
            updateZoomAvailability(card, $('studyZoom'), () => practiceSession?.card?.id === card.id && !$('studyBackFace').hidden, $('studyFind'), $('studyCredit'));
          } else if (!practiceSession && filtered()[index]?.id === card.id) render();
        } catch (error) { if (active()) { $('commonsStatus').textContent = error.message || 'Could not save this image.'; saving = false; choiceButtons.forEach(button => { button.disabled = false; }); } }
        finally { commonsPending.delete(card.id); }
      };
      container.append(photo, title, credit, choose); $('commonsResults').append(container);
    }
  } catch (error) { if (active()) $('commonsStatus').textContent = error.message || 'Search unavailable. Please try again.'; }
}
function closeCommons() {
  commonsRequestId++;
  if ($('commonsDialog').open) $('commonsDialog').close();
  if (commonsOpener && commonsOpener.isConnected !== false) commonsOpener.focus();
  commonsOpener = null;
}
$('commonsClose').onclick = closeCommons;
$('commonsDialog').addEventListener('cancel', event => { event.preventDefault(); closeCommons(); });
