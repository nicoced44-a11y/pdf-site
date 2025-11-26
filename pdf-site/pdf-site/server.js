const express = require('express');
const multer = require('multer');
const fs = require('fs-extra');
const pdfParse = require('pdf-parse');
const path = require('path');
const lunr = require('lunr');
const cors = require('cors');
const bodyParser = require('body-parser');

const UPLOAD_DIR = path.join(__dirname, 'uploads');
const INDEX_FILE = path.join(__dirname, 'index.json');
const CATS_FILE = path.join(__dirname, 'categories.json');
fs.ensureDirSync(UPLOAD_DIR);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname.replace(/\s+/g,'_'))
});
const upload = multer({ storage });

const app = express();
app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOAD_DIR));
app.use(bodyParser.json());

let docs = [];
if (fs.existsSync(INDEX_FILE)) docs = fs.readJsonSync(INDEX_FILE);
let categories = [];
if (fs.existsSync(CATS_FILE)) categories = fs.readJsonSync(CATS_FILE);

const CATEGORY_RULES = {
  medecine: "Médecine",
  sante: "Médecine",
  pharma: "Pharmacie",
  cyber: "Cybersécurité",
  cybers: "Cybersécurité",
  informatique: "Informatique",
  reseau: "Réseau",
  religion: "Religion",
  islam: "Religion",
  chimie: "Chimie",
  bio: "Biologie",
  histoire: "Histoire",
  marketing: "Marketing",
  finance: "Finance",
  droit: "Droit"
};

function detectCategory(fileName) {
  const lower = fileName.toLowerCase();
  for (const key in CATEGORY_RULES) {
    if (lower.includes(key)) return CATEGORY_RULES[key];
  }
  return "Autres";
}

function saveIndex() {
  fs.writeJsonSync(INDEX_FILE, docs, { spaces: 2 });
  fs.writeJsonSync(CATS_FILE, categories, { spaces: 2 });
}

function buildLunrIndex() {
  return lunr(function() {
    this.ref('id');
    this.field('text');
    this.field('title');
    docs.forEach(d => this.add(d));
  });
}

let lunrIndex = docs.length ? buildLunrIndex() : null;

app.post('/upload', upload.single('pdf'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ ok: false, error: 'No file' });
    const filePath = req.file.path;
    const dataBuffer = await fs.readFile(filePath);
    const data = await pdfParse(dataBuffer);
    const text = (data.text || '').replace(/\s+/g, ' ').trim();

    const category = detectCategory(req.file.originalname);

    const doc = {
      id: path.basename(filePath),
      path: '/uploads/' + path.basename(filePath),
      title: req.file.originalname,
      category,
      text,
      uploadedAt: new Date().toISOString()
    };

    docs.push(doc);
    if (!categories.includes(category)) categories.push(category);
    saveIndex();
    lunrIndex = buildLunrIndex();
    res.json({ ok: true, doc });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/docs', (req, res) => {
  res.json(docs.map(d => ({ id: d.id, title: d.title, path: d.path, category: d.category, uploadedAt: d.uploadedAt })));
});

app.get('/categories', (req, res) => {
  const cats = [...new Set(categories)];
  res.json(cats);
});

app.get('/category/:name', (req, res) => {
  const name = req.params.name;
  const filtered = docs.filter(d => d.category === name);
  res.json(filtered);
});

app.get('/search', (req, res) => {
  const q = req.query.q || '';
  if (!lunrIndex || !q) return res.json([]);
  const results = lunrIndex.search(q);
  const out = results.map(r => ({ score: r.score, doc: docs.find(d => d.id === r.ref) }));
  res.json(out);
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Serveur lancé sur http://localhost:${port}`));
