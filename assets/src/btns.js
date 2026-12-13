document.querySelectorAll('button, a.btn').forEach(el => {
  el.addEventListener('pointerdown', () => {
    el.classList.remove('anim');
    void el.offsetWidth;
    el.classList.add('anim');
  });
  el.addEventListener('animationend', () => el.classList.remove('anim'));
});