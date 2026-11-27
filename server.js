const express = require('express');
const path = require('path');
const fs = require('fs');
const db = require('./database');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 3000;

// Ensure uploads directory exists on startup
const UPLOAD_DIR = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  console.log('Created uploads directory.');
}

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
    // Uploaded media: allow caching but always revalidate
    if (filePath.includes('/uploads/')) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
  }
}));

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    // Always recreate uploads dir in case it was deleted
    if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    cb(null, UPLOAD_DIR);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

// 100MB upload limit — large enough for any photo or short video
const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /\.(jpg|jpeg|png|gif|webp|avif|bmp|tiff|svg|mp4|webm|ogg|mov|avi|mkv)$/i;
    if (allowed.test(path.extname(file.originalname))) cb(null, true);
    else cb(new Error('Unsupported file type'));
  }
});

const checkAuth = (req, res, next) => {
  if (req.headers['x-access-key'] === 'gaby123') next();
  else res.status(401).json({ error: 'Unauthorized' });
};

const dbQuery = (q, p = []) => new Promise((res, rej) => db.all(q, p, (e, r) => e ? rej(e) : res(r)));
const dbRun = (q, p = []) => new Promise((res, rej) => db.run(q, p, function(e) { e ? rej(e) : res({ id: this.lastID, changes: this.changes }); }));
const dbGet = (q, p = []) => new Promise((res, rej) => db.get(q, p, (e, r) => e ? rej(e) : res(r)));

const sharp = require('sharp');

// File upload — images auto-processed for maximum sharpness & quality
app.post('/api/admin/upload', checkAuth, (req, res) => {
  upload.single('file')(req, res, async (uploadErr) => {
    if (uploadErr) {
      console.error('Multer upload error:', uploadErr.message);
      return res.status(400).json({ error: uploadErr.message || 'Upload failed.' });
    }
    if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });

    const isVideo = /\.(mp4|webm|ogg|mov|avi|mkv)$/i.test(req.file.originalname);

    if (isVideo) {
      // Videos: pass through unchanged
      return res.json({ success: true, url: `/uploads/${req.file.filename}` });
    }

    // Images: auto-process with Sharp for maximum quality
    const inputPath = req.file.path;
    const baseName = path.basename(req.file.filename, path.extname(req.file.filename));
    const outputFilename = `${baseName}.jpg`;
    const outputPath = path.join(UPLOAD_DIR, outputFilename);

    try {
      const metadata = await sharp(inputPath).metadata();
      const width = metadata.width || 1920;

      await sharp(inputPath)
        .rotate() // auto-orient from EXIF
        .resize({
          width: Math.min(Math.max(width, 1000), 1920),
          withoutEnlargement: false,
          fit: 'inside',
          kernel: sharp.kernel.lanczos3
        })
        .sharpen({ sigma: 0.8, m1: 1.0, m2: 2.0 })
        .jpeg({ quality: 92, chromaSubsampling: '4:4:4', mozjpeg: true })
        .toFile(outputPath);

      // Remove the original unprocessed file (best-effort)
      fs.unlink(inputPath, () => {});

      console.log(`Uploaded & processed: /uploads/${outputFilename}`);
      res.json({ success: true, url: `/uploads/${outputFilename}` });
    } catch (err) {
      console.error('Sharp processing error:', err.message);
      // Fall back to original file if Sharp fails — still a valid upload
      res.json({ success: true, url: `/uploads/${req.file.filename}` });
    }
  });
});


// Services
app.get('/api/services', async (req, res) => {
  try { res.json(await dbQuery('SELECT * FROM services ORDER BY order_index ASC')); }
  catch (e) { res.status(500).json({ error: 'Failed to fetch services.' }); }
});

app.post('/api/admin/services/add', checkAuth, async (req, res) => {
  const { name, description, media_path, media_type } = req.body;
  if (!name || !description) return res.status(400).json({ error: 'Name and description required.' });
  try {
    const maxRow = await dbGet('SELECT MAX(order_index) as max FROM services');
    const nextOrder = (maxRow?.max || 0) + 1;
    const result = await dbRun('INSERT INTO services (name, description, media_path, media_type, order_index) VALUES (?, ?, ?, ?, ?)',
      [name, description, media_path || '', media_type || 'image', nextOrder]);
    res.json({ success: true, id: result.id });
  } catch (e) { res.status(500).json({ error: 'Failed to add service.' }); }
});

app.post('/api/admin/services/:id/update', checkAuth, async (req, res) => {
  const { name, description, media_path, media_type } = req.body;
  if (!name || !description) return res.status(400).json({ error: 'Name and description required.' });
  try {
    const r = await dbRun('UPDATE services SET name = ?, description = ?, media_path = ?, media_type = ? WHERE id = ?',
      [name, description, media_path || '', media_type || 'image', req.params.id]);
    if (r.changes === 0) return res.status(404).json({ error: 'Service not found.' });
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: 'Failed to update service.' }); }
});

app.delete('/api/admin/services/:id', checkAuth, async (req, res) => {
  try {
    await dbRun('DELETE FROM services WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: 'Failed to delete service.' }); }
});

// Site Content
app.get('/api/content', async (req, res) => {
  try {
    const rows = await dbQuery('SELECT * FROM site_content');
    const content = {};
    rows.forEach(r => { content[r.content_key] = r.content_value; });
    res.json(content);
  } catch (e) { res.status(500).json({ error: 'Failed to fetch content.' }); }
});

app.post('/api/content', checkAuth, async (req, res) => {
  try {
    for (const key of Object.keys(req.body)) {
      await dbRun('REPLACE INTO site_content (content_key, content_value) VALUES (?, ?)', [key, req.body[key]]);
    }
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: 'Failed to update content.' }); }
});

// Gallery
app.get('/api/gallery', async (req, res) => {
  try { res.json(await dbQuery('SELECT * FROM gallery_media ORDER BY id ASC')); }
  catch (e) { res.status(500).json({ error: 'Failed to fetch gallery.' }); }
});

app.post('/api/admin/gallery/add', checkAuth, async (req, res) => {
  const { type, title, tag, url, thumb } = req.body;
  if (!type || !title || !url) return res.status(400).json({ error: 'Type, title, and url required.' });
  try {
    const result = await dbRun('INSERT INTO gallery_media (type, title, tag, url, thumb) VALUES (?, ?, ?, ?, ?)',
      [type, title, tag || '', url, thumb || url]);
    res.json({ success: true, id: result.id });
  } catch (e) { res.status(500).json({ error: 'Failed to add gallery item.' }); }
});

app.post('/api/admin/gallery/:id/update', checkAuth, async (req, res) => {
  const { type, title, tag, url, thumb } = req.body;
  if (!type || !title || !url) return res.status(400).json({ error: 'Type, title, and url required.' });
  try {
    const r = await dbRun('UPDATE gallery_media SET type = ?, title = ?, tag = ?, url = ?, thumb = ? WHERE id = ?',
      [type, title, tag || '', url, thumb || url, req.params.id]);
    if (r.changes === 0) return res.status(404).json({ error: 'Gallery item not found.' });
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: 'Failed to update gallery item.' }); }
});

app.delete('/api/admin/gallery/:id', checkAuth, async (req, res) => {
  try {
    await dbRun('DELETE FROM gallery_media WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: 'Failed to delete gallery item.' }); }
});

app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));
