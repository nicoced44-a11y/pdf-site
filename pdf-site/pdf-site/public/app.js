const uploadForm = document.getElementById('uploadForm');
const qInput = document.getElementById('q');
const searchBtn = document.getElementById('searchBtn');
const resultsEl = document.getElementById('results');
const viewer = document.getElementById('viewer');
const catList = document.getElementById('catList');

uploadForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target.pdf.files[0];
  const fd = new FormData();
  fd.append('pdf', f);
  const res = await fetch('/upload', { method: 'POST', body: fd });
  const j = await res.json();
  if (j.ok) {
    alert('PDF uploadé et indexé: ' + j.doc.title);
    loadCategories();
  } else {
    alert('Erreur: ' + (j.error || 'unknown'));
  }
});

searchBtn.addEventListener('click', async () => {
  const q = qInput.value.trim();
  if (!q) return;
  const res = await fetch('/search?q=' + encodeURIComponent(q));
  const hits = await res.json();
  resultsEl.innerHTML = '';
  if (!hits.length) { resultsEl.innerHTML = '<li>Aucun résultat</li>'; return; }
  hits.forEach(h => {
    const li = document.createElement('li');
    li.innerHTML = `<b>${h.doc.title}</b> — ${h.doc.category} — score:${h.score.toFixed(2)}<br>
      <button data-path="${h.doc.path}" class="readBtn">Lire</button>
      <a href="${h.doc.path}" download>Télécharger</a>`;
    li.querySelector('.readBtn').addEventListener('click', (ev) => {
      openPdf(h.doc.path);
    });
    resultsEl.appendChild(li);
  });
});

async function loadCategories(){
  const res = await fetch('/categories');
  const cats = await res.json();
  catList.innerHTML = '';
  cats.forEach(c => {
    const li = document.createElement('li');
    li.innerHTML = `<a href="#" data-cat="${c}">${c}</a>`;
    li.querySelector('a').addEventListener('click', (ev) => {
      ev.preventDefault();
      loadCategory(c);
    });
    catList.appendChild(li);
  });
}

async function loadCategory(cat) {
  const res = await fetch('/category/' + encodeURIComponent(cat));
  const docs = await res.json();
  resultsEl.innerHTML = `<h4>${cat}</h4>`;
  if (!docs.length) resultsEl.innerHTML += '<div>Aucun document</div>';
  docs.forEach(d => {
    const li = document.createElement('li');
    li.innerHTML = `
      <b>${d.title}</b><br>
      <button onclick="openPdf('${d.path}')">Lire</button>
      <a href="${d.path}" download>Télécharger</a>
    `;
    resultsEl.appendChild(li);
  });
}

// PDF.js: ouvrir et afficher toutes les pages (simple)
async function openPdf(url) {
  viewer.innerHTML = '';
  try {
    const loadingTask = pdfjsLib.getDocument(url);
    const pdf = await loadingTask.promise;
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: 1.25 });
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      canvas.height = viewport.height;
      canvas.width = viewport.width;
      viewer.appendChild(canvas);
      await page.render({ canvasContext: ctx, viewport }).promise;
    }
  } catch (err) {
    console.error(err);
    viewer.innerHTML = '<div>Impossible d\'ouvrir le PDF.</div>';
  }
}

window.addEventListener('load', () => {
  loadCategories();
});
