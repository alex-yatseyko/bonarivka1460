const search = document.querySelector('.search');
const input = search.querySelector('input');
const count = search.querySelector('output');
const normalize = text => text.toLowerCase().normalize('NFD')
  .replace(/\p{M}/gu, '').replaceAll('ł', 'l').replace(/[’'ʼ]/g, '');
const cards = Array.from(document.querySelectorAll('.register article'),
  card => [card, normalize(card.textContent)]);
function filterPeople() {
  const words = normalize(input.value).trim().split(/\s+/);
  let matches = 0;
  for (const [card, text] of cards) {
    card.hidden = !words.every(word => text.includes(word));
    if (!card.hidden) matches++;
  }
  count.textContent = matches ? `Показано ${matches} із ${cards.length}` : 'Збігів немає';
}
search.hidden = false;
input.addEventListener('input', filterPeople);
filterPeople();

function showLinkedProfile() {
  const target = document.getElementById(location.hash.slice(1));
  if (!target?.matches('.register article')) return;
  if (target.hidden) {
    input.value = '';
    filterPeople();
  }
  target.scrollIntoView({block: 'nearest'});
}
window.addEventListener('hashchange', showLinkedProfile);
showLinkedProfile();
