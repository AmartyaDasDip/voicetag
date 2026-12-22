// contents list and chapter numbers, made from the headings (h1 = chapter, h2 = section; both need an id)
document.addEventListener('DOMContentLoaded', () => {
  let n = 0;
  const nav = document.querySelector('nav.toc ol.top'); if (!nav) return;
  let cur = null;
  document.querySelectorAll('main h1[id], main h2[id]').forEach(h => {
    const li = document.createElement('li'), a = document.createElement('a');
    a.href = '#' + h.id;
    const c = h.cloneNode(true); c.querySelectorAll('.new').forEach(x => x.remove()); const txt = c.textContent.replace(/\s+/g, ' ').trim();
    if (h.tagName === 'H1') {
      n++; h.insertAdjacentHTML('afterbegin', `<span class="n">${n}</span>`);
      a.innerHTML = `<span class="t"><span class="n">${n}</span>${txt}</span><span class="d"></span><span class="pg"></span>`;
      li.appendChild(a); cur = document.createElement('ol'); li.appendChild(cur); nav.appendChild(li);
    } else if (cur && !h.classList.contains('notoc')) {
      a.innerHTML = `<span class="t">${txt}</span><span class="d"></span><span class="pg"></span>`;
      li.appendChild(a); cur.appendChild(li);
    }
  });
});
