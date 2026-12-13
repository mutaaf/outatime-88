// A title menu whose chunk failed to download (0349: GARAGE, SETTINGS, EVENTS, RANKS, RACER) says
// so on index.html's one-line note (#bootNote, the channel 0312 and 0325 use), and the next tap
// loads it again. menuNote() with no label takes a menu's note down once a load works.
export function menuNote(label) {
  const n = document.getElementById('bootNote');
  if (!n) return;
  if (label) {
    n.dataset.menu = 1;
    delete n.dataset.race; // the text is the menu's now
    n.firstElementChild.textContent = `${label} couldn’t load. Check your connection, then tap ${label} again.`;
    n.style.display = 'flex';
  } else if (n.dataset.menu) {
    n.style.display = 'none';
    delete n.dataset.menu;
  }
}
