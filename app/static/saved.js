const $ = id => document.getElementById(id);
const LOUPE_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>';
let items = [], saved = new Set(), kind = 'all', generation = 0;
const pending = new Set();
let imageOpener = null;

function selected() { return items.filter(item => saved.has(item.id) && (kind === 'all' || item.kind === kind)); }
function element(tag, text, className) { const result = document.createElement(tag); if (text !== undefined) result.textContent = text; if (className) result.className = className; return result; }
function storageGet(key) { try { return sessionStorage.getItem(key); } catch (_) { return null; } }
function setCredit(target, info) {
  target.replaceChildren(); const credit = info?.attribution;
  if (!credit) { target.hidden = true; return; }
  try {
    const source = new URL(credit.source_url), license = new URL(credit.license_url);
    if (source.protocol !== 'https:' || source.hostname !== 'commons.wikimedia.org' || license.protocol !== 'https:' || license.hostname !== 'creativecommons.org') { target.hidden = true; return; }
    target.append(document.createTextNode(`${credit.title.replace(/^File:/, '')} — ${credit.credit || credit.author} · `));
    const sourceLink = element('a', 'Wikimedia Commons'); sourceLink.href = source.href; sourceLink.target = '_blank'; sourceLink.rel = 'noopener noreferrer';
    const licenseLink = element('a', credit.license); licenseLink.href = license.href; licenseLink.target = '_blank'; licenseLink.rel = 'noopener noreferrer';
    target.append(sourceLink, document.createTextNode(' · '), licenseLink, document.createTextNode(' · resized')); target.hidden = false;
  } catch (_) { target.hidden = true; }
}
function resetMagnifier() {
  const img = $('savedImageLarge');
  img.classList?.toggle('is-magnified', false);
  if (img.style) img.style.transformOrigin = '50% 50%';
}
function closeImage() { resetMagnifier(); if ($('savedImageDialog').open) $('savedImageDialog').close(); if (imageOpener?.isConnected) imageOpener.focus(); imageOpener = null; }
$('savedImageClose').onclick = closeImage;
$('savedImageDialog').addEventListener('cancel', event => { event.preventDefault(); closeImage(); });
$('savedImageDialog').addEventListener('click', event => { if (event.target === $('savedImageDialog')) closeImage(); });
$('savedImageLarge')?.addEventListener?.('click', event => {
  const img = $('savedImageLarge');
  if (typeof img.getBoundingClientRect === 'function' && img.style) {
    const rect = img.getBoundingClientRect();
    img.style.transformOrigin = `${((event.clientX - rect.left) / rect.width) * 100}% ${((event.clientY - rect.top) / rect.height) * 100}%`;
  }
  img.classList?.toggle('is-magnified');
});
$('savedImageLarge')?.addEventListener?.('mousemove', event => {
  const img = $('savedImageLarge');
  if (!img.classList?.contains?.('is-magnified') || typeof img.getBoundingClientRect !== 'function' || !img.style) return;
  const rect = img.getBoundingClientRect();
  img.style.transformOrigin = `${((event.clientX - rect.left) / rect.width) * 100}% ${((event.clientY - rect.top) / rect.height) * 100}%`;
});
function openImage(item, info, opener) {
  imageOpener = opener; resetMagnifier(); $('savedImageTitle').textContent = `Image for ${item.term}`; $('savedImageLarge').src = `/api/images/${item.id}`;
  $('savedImageLarge').alt = `Illustration for ${item.term}`; $('savedImageDefinition').textContent = item.definition; setCredit($('savedImageCredit'), info);
  $('savedImageDialog').showModal(); $('savedImageClose').focus();
}
function syncReview() { $('reviewSaved').disabled = pending.size > 0 || !selected().length; }
function draw() {
  generation++; const thisGeneration = generation, visible = selected(), grid = $('savedGrid'); grid.replaceChildren();
  $('savedCountLabel').textContent = `${visible.length} ${visible.length === 1 ? 'card' : 'cards'}`;
  $('savedEmpty').hidden = !!visible.length;
  if (!visible.length) {
    $('savedEmpty').textContent = saved.size ? 'No saved cards in this category. Choose another filter.' : 'You have no saved cards yet. Explore the collection and save words or phrases for later.';
  }
  document.querySelectorAll('#savedFilters button').forEach(button => { const active = button.dataset.kind === kind; button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active)); });
  syncReview(); const jobs = [];
  for (const item of visible) {
    const card = element('article', undefined, 'saved-card');
    const head = element('div', undefined, 'saved-card-head'); const badge = element('span', item.level, 'level-badge'); const category = element('span', item.kind === 'word' ? 'WORD' : 'PHRASE', 'saved-card-kind'); head.append(badge, category);
    const remove = element('button', '★ Saved', 'quiet-btn saved-remove is-saved'); remove.type = 'button'; remove.setAttribute('aria-label', `Remove ${item.term} from saved cards`); remove.disabled = pending.has(item.id);
    remove.onclick = async () => { if (pending.has(item.id)) return; const previousPosition = selected().findIndex(card => card.id === item.id); pending.add(item.id); remove.disabled = true; syncReview();
      try { const response = await fetch(`/api/saved/${item.id}`, {method:'DELETE'}); if (!response.ok) throw Error(); saved.delete(item.id); $('savedStatus').textContent = `Removed ${item.term} from saved cards.`; }
      catch (_) { $('savedStatus').textContent = 'Could not remove this card. Please try again.'; }
      finally { pending.delete(item.id); draw(); const controls = document.querySelectorAll('#savedGrid .saved-remove'); if (controls.length) controls[Math.min(previousPosition, controls.length - 1)].focus(); else $('savedEmpty').focus(); }
    };
    head.append(remove); const title = element('h2', item.term); const definition = element('p', item.definition, 'saved-definition'); const example = element('p', `“${item.example}”`, 'example');
    const art = element('div', undefined, 'saved-image'); const img = element('img'); img.alt = 'Loading image'; img.loading = 'lazy';
    const zoom = element('button', undefined, 'zoom-button'); zoom.type = 'button'; zoom.innerHTML = LOUPE_SVG; zoom.hidden = true; zoom.setAttribute('aria-label', `Enlarge image for ${item.term}`); zoom.title = 'Zoom image'; art.append(img, zoom);
    const credit = element('p', undefined, 'image-credit'); credit.hidden = true;
    const listen = element('button', '◖)) Listen', 'quiet-btn saved-listen'); listen.type = 'button'; listen.setAttribute('aria-label', `Hear pronunciation of ${item.term}`);
    listen.onclick = () => { if (!('speechSynthesis' in window)) { $('savedStatus').textContent = 'Speech is not available in this browser.'; return; } window.speechSynthesis.cancel(); const speech = new SpeechSynthesisUtterance(item.term); speech.lang = 'en-US'; window.speechSynthesis.speak(speech); };
    card.append(head, art, title, definition, example, credit, listen); grid.append(card);
    jobs.push(async () => { try {
      const response = await fetch(`/api/images/${item.id}/availability`, {cache:'no-store'}); if (!response.ok) throw Error(); const info = await response.json();
      if (thisGeneration !== generation || !card.isConnected) return;
      img.src = `/api/images/${item.id}`; img.alt = info.available ? `Illustration for ${item.term}` : 'No image available';
      if (info.available) {
        const open = event => { event?.stopPropagation?.(); openImage(item, info, zoom); };
        art.classList?.toggle('is-zoomable', true);
        img.onclick = open;
        zoom.hidden = false; zoom.onclick = open; setCredit(credit, info);
      }
    } catch (_) { if (thisGeneration === generation && card.isConnected) img.alt = 'Image unavailable'; } });
  }
  // Limit concurrent S3 metadata requests when many cards are saved.
  let next = 0; async function worker() { while (next < jobs.length && thisGeneration === generation) await jobs[next++](); }
  for (let i=0; i<Math.min(4, jobs.length); i++) worker();
}
$('savedFilters').addEventListener('click', event => { const button = event.target.closest('button'); if (!button) return; kind = button.dataset.kind; try { sessionStorage.setItem('afterword-saved-kind', kind); } catch (_) {} draw(); });
$('reviewSaved').onclick = () => {
  if (!selected().length || pending.size) return;
  try {
    sessionStorage.setItem('afterword-saved-kind', kind);
    sessionStorage.setItem('afterword-study', JSON.stringify({level:'all', type:kind, topic:'all', skill:'all', count:'all', review:true, mode:'flash'}));
    sessionStorage.setItem('afterword-return-saved', '1');
    window.location.assign('/study');
  } catch (_) { $('savedStatus').textContent = 'Browser session storage is required to start this review. Please enable it and try again.'; }
};
async function start() {
  try {
    const [itemResponse, savedResponse] = await Promise.all([fetch('/api/items'), fetch('/api/saved')]);
    if (!itemResponse.ok || !savedResponse.ok) throw Error(); items = await itemResponse.json(); saved = new Set((await savedResponse.json()).ids);
    const previous = storageGet('afterword-saved-kind'); if (['all','word','phrase'].includes(previous)) kind = previous;
    draw();
  } catch (_) { $('savedStatus').textContent = 'Could not load saved cards. Please check the local server and refresh.'; }
}
start();
