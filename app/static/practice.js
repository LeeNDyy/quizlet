/* Session selection and scoring are independent of the interface. */
(function (root) {
  function normalize(value) {
    return value.normalize('NFKC').toLowerCase().replace(/[‘’]/g, "'").trim().replace(/\s+/g, ' ').replace(/[.!?]+$/, '').trim();
  }
  function shuffled(items, random = Math.random) {
    const result = items.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
  function makeQueue(pool, random = Math.random) {
    let pending = shuffled(pool, random), cycle = 1;
    return {next(size) {
      let restarted = false;
      if (!pending.length && pool.length) { pending = shuffled(pool, random); cycle++; restarted = true; }
      const cards = pending.splice(0, Math.min(size, pending.length));
      return {cards, cycle, restarted, remaining: pending.length};
    }};
  }
  // These are explicit exercises, not a general grammar engine.
  const forms = {
    4: {prompt: 'Write the past form of “figure out”.', answer: 'figured out'},
    7: {prompt: 'Write the past form of “hesitate”.', answer: 'hesitated'},
    15: {prompt: 'Write the past form of “debug”.', answer: 'debugged'},
    16: {prompt: 'Write the past form of “deploy”.', answer: 'deployed'},
    21: {prompt: 'Write the plural of “model”.', answer: 'models'}
  };
  function exercise(card) {
    return forms[card.id] || {prompt: `Write the word or phrase: ${card.definition}`, answer: card.term};
  }
  function check(input, expected) { return !!normalize(input) && normalize(input) === normalize(expected); }
  function createSession(cards, mode = 'flash') {
    if (!['flash', 'write'].includes(mode) || !cards.length) throw Error('Invalid session');
    let position = 0, phase = mode, records = [];
    return {
      get card() { return cards[position]; }, get position() { return position; }, get phase() { return phase; },
      get records() { return records.slice(); }, get cards() { return cards.slice(); },
      assess(correct) {
        if (phase !== 'flash') throw Error('Flashcard already assessed');
        records.push({card: cards[position], type:'self', correct:!!correct}); phase = 'feedback';
      },
      answer(value) {
        if (phase !== 'write') throw Error('Written answer is not expected');
        if (!normalize(value)) return null;
        const task = exercise(cards[position]);
        const result = {card:cards[position], type:'writing', correct:check(value, task.answer), input:value.trim(), expected:task.answer};
        records.push(result); phase = 'feedback'; return result;
      },
      advance() {
        if (phase !== 'feedback') throw Error('Answer required');
        position++; phase = position === cards.length ? 'complete' : mode;
      }
    };
  }
  const api = {normalize, shuffled, makeQueue, exercise, check, createSession};
  if (typeof module !== 'undefined') module.exports = api;
  else root.Practice = api;
})(typeof window !== 'undefined' ? window : globalThis);
