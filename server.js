const express = require('express');
const path = require('path');
const fs = require('fs');
const db = require('./database');
const multer = require('multer');
const sharp = require('sharp');

const app = express();
const PORT = process.env.PORT || 3000;

// Ensure uploads directory exists on startup (local disk cache)
const UPLOAD_DIR = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

app.use(express.json({ limit: '10mb' }));

// Ensure DB schema is ready before handling API / DB-backed upload routes
const ensureDbReady = async (req, res, next) => {
  try {
    await db.ready;
    next();
  } catch (err) {
    console.error('DB not ready:', err.message);
    res.status(503).json({ error: 'Database initializing, please retry.' });
  }
};

// Prevent caching on all API JSON responses so CMS edits reflect immediately
app.use('/api', (req, res, next) => {
  if (!req.path.startsWith('/media/')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
  next();
});

// Serve /uploads/:filename from DB (persistent across Render restarts) with local disk cache & HTTP Range support
const MIME_BY_EXT = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'video/ogg',
  '.mov': 'video/quicktime',
  '.avi': 'video/x-msvideo',
  '.mkv': 'video/x-matroska'
};

async function serveMediaFromDbOrDisk(filename, req, res) {
  // Sanitize filename to prevent path traversal
  const safeName = path.basename(filename);
  if (!safeName || safeName !== filename) {
    return res.status(400).send('Invalid filename');
  }

  const diskPath = path.join(UPLOAD_DIR, safeName);
  if (fs.existsSync(diskPath)) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return res.sendFile(diskPath);
  }

  // Fallback to persistent database storage (essential on Render / ephemeral filesystems)
  try {
    await db.ready;
    const meta = await db.qGet('SELECT filename, mime_type, size_bytes, total_chunks FROM media_files WHERE filename = ?', [safeName]);
    if (!meta) {
      return res.status(404).send('Media not found');
    }

    const chunks = await db.qAll(
      'SELECT chunk_index, data FROM media_chunks WHERE filename = ? ORDER BY chunk_index ASC',
      [safeName]
    );
    if (!chunks || chunks.length === 0) {
      return res.status(404).send('Media data missing');
    }

    const buffers = chunks.map(c => Buffer.isBuffer(c.data) ? c.data : Buffer.from(c.data));
    const fullBuffer = Buffer.concat(buffers);

    // Warm local disk cache asynchronously for faster subsequent requests
    try {
      if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      fs.writeFile(diskPath, fullBuffer, () => {});
    } catch (e) { /* ignore cache write failure */ }

    const mime = meta.mime_type || MIME_BY_EXT[path.extname(safeName).toLowerCase()] || 'application/octet-stream';
    const total = fullBuffer.length;
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

    const range = req.headers.range;
    if (range) {
      const match = /bytes=(\d+)-(\d*)/.exec(range);
      if (match) {
        const start = parseInt(match[1], 10);
        const end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
        if (start >= total || start > end) {
          res.status(416).setHeader('Content-Range', `bytes */${total}`);
          return res.end();
        }
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', end - start + 1);
        res.setHeader('Content-Type', mime);
        return res.end(fullBuffer.subarray(start, end + 1));
      }
    }

    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Length', total);
    return res.end(fullBuffer);
  } catch (err) {
    console.error('Error serving media from DB:', err.message);
    return res.status(500).send('Failed to load media');
  }
}

app.get('/uploads/:filename', (req, res) => serveMediaFromDbOrDisk(req.params.filename, req, res));
app.get('/api/media/:filename', (req, res) => serveMediaFromDbOrDisk(req.params.filename, req, res));

app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html') || filePath.endsWith('.js') || filePath.endsWith('.css')) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
  }
}));

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    cb(null, UPLOAD_DIR);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = (path.extname(file.originalname) || '.bin').toLowerCase();
    cb(null, file.fieldname + '-' + uniqueSuffix + ext);
  }
});

// 100MB upload limit — large enough for any photo or short video
const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedExt = /\.(jpg|jpeg|jfif|png|gif|webp|avif|bmp|tiff|tif|svg|heic|heif|mp4|m4v|webm|ogg|mov|avi|mkv)$/i;
    const allowedMime = /^(image|video)\//i;
    if (allowedExt.test(path.extname(file.originalname)) || allowedMime.test(file.mimetype || '')) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Please upload an image or video.'));
    }
  }
});

const checkAuth = (req, res, next) => {
  if (req.headers['x-access-key'] === 'gaby123') next();
  else res.status(401).json({ error: 'Unauthorized' });
};

// Persist buffer into media_files + media_chunks (768KB chunks so TiDB/MySQL never rejects large files)
const CHUNK_SIZE = 768 * 1024;

async function saveMediaToDatabase(filename, mimeType, buffer) {
  const totalChunks = Math.max(1, Math.ceil(buffer.length / CHUNK_SIZE));
  const now = Date.now();

  // Clean any old rows with same filename (unlikely due to unique suffix)
  await db.qRun('DELETE FROM media_chunks WHERE filename = ?', [filename]);
  await db.qRun('DELETE FROM media_files WHERE filename = ?', [filename]);

  await db.qRun(
    'INSERT INTO media_files (filename, mime_type, size_bytes, total_chunks, created_at) VALUES (?, ?, ?, ?, ?)',
    [filename, mimeType, buffer.length, totalChunks, now]
  );

  for (let i = 0; i < totalChunks; i++) {
    const start = i * CHUNK_SIZE;
    const end = Math.min(start + CHUNK_SIZE, buffer.length);
    const chunkBuf = buffer.subarray(start, end);
    await db.qRun(
      'INSERT INTO media_chunks (filename, chunk_index, data) VALUES (?, ?, ?)',
      [filename, i, chunkBuf]
    );
  }
}

// File upload — images auto-processed for maximum sharpness & quality, and ALWAYS saved to DB
app.post('/api/admin/upload', checkAuth, ensureDbReady, (req, res) => {
  upload.single('file')(req, res, async (uploadErr) => {
    if (uploadErr) {
      console.error('Multer upload error:', uploadErr.message);
      return res.status(400).json({ error: uploadErr.message || 'Upload failed.' });
    }
    if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });

    const ext = path.extname(req.file.originalname).toLowerCase();
    const isVideo = /\.(mp4|m4v|webm|ogg|mov|avi|mkv)$/i.test(ext) || /^video\//i.test(req.file.mimetype || '');
    const isAnimatedOrVector = /\.(gif|svg)$/i.test(ext);

    let finalFilename = req.file.filename;
    let finalPath = req.file.path;
    let finalMime = req.file.mimetype || MIME_BY_EXT[ext] || 'application/octet-stream';

    try {
      if (!isVideo && !isAnimatedOrVector) {
        const baseName = path.basename(req.file.filename, path.extname(req.file.filename));
        const outputFilename = `${baseName}.jpg`;
        const outputPath = path.join(UPLOAD_DIR, outputFilename);

        try {
          const metadata = await sharp(req.file.path).metadata();
          const width = metadata.width || 1920;

          await sharp(req.file.path)
            .rotate()
            .resize({
              width: Math.min(Math.max(width, 1000), 1920),
              withoutEnlargement: false,
              fit: 'inside',
              kernel: sharp.kernel.lanczos3
            })
            .sharpen({ sigma: 0.8, m1: 1.0, m2: 2.0 })
            .jpeg({ quality: 92, chromaSubsampling: '4:4:4', mozjpeg: true })
            .toFile(outputPath);

          if (outputPath !== req.file.path) {
            fs.unlink(req.file.path, () => {});
          }
          finalFilename = outputFilename;
          finalPath = outputPath;
          finalMime = 'image/jpeg';
        } catch (sharpErr) {
          console.error('Sharp processing fallback (keeping original):', sharpErr.message);
        }
      }

      const fileBuffer = await fs.promises.readFile(finalPath);
      await saveMediaToDatabase(finalFilename, finalMime, fileBuffer);

      console.log(`Uploaded & persisted in DB: /uploads/${finalFilename} (${fileBuffer.length} bytes, ${isVideo ? 'video' : 'image'})`);
      return res.json({
        success: true,
        url: `/uploads/${finalFilename}`,
        filename: finalFilename,
        mediaType: isVideo ? 'video' : 'image',
        size: fileBuffer.length
      });
    } catch (err) {
      console.error('Upload DB persistence error:', err.message);
      return res.status(500).json({ error: 'Failed to save uploaded media to database: ' + err.message });
    }
  });
});

// List uploaded media stored in DB (for Media Library picker in dashboard)
app.get('/api/admin/media', checkAuth, ensureDbReady, async (req, res) => {
  try {
    const rows = await db.qAll('SELECT filename, mime_type, size_bytes, created_at FROM media_files ORDER BY created_at DESC LIMIT 100');
    const items = (rows || []).map(r => ({
      filename: r.filename,
      url: `/uploads/${r.filename}`,
      mimeType: r.mime_type,
      mediaType: (r.mime_type || '').startsWith('video/') ? 'video' : 'image',
      sizeBytes: r.size_bytes,
      createdAt: r.created_at
    }));
    res.json(items);
  } catch (e) {
    console.error('Media list error:', e.message);
    res.status(500).json({ error: 'Failed to list media.' });
  }
});

// Wipe all existing images & videos across site_content, services, gallery_media, and media storage
app.post('/api/admin/wipe-media', checkAuth, ensureDbReady, async (req, res) => {
  try {
    const mediaKeys = [
      'hero_image_url', 'hero_feature_url',
      'intro_bridal_photo', 'intro_bridal_click_media',
      'intro_certificates_photo', 'intro_certificates_click_media'
    ];
    for (const key of mediaKeys) {
      await db.qRun('UPDATE site_content SET content_value = ? WHERE content_key = ?', ['', key]);
    }
    await db.qRun('UPDATE services SET media_path = ?, hover_media_path = ?, showcase_media_path = ?', ['', '', '']);
    await db.qRun('DELETE FROM gallery_media');
    await db.qRun('DELETE FROM media_chunks');
    await db.qRun('DELETE FROM media_files');

    // Also clear local disk uploads cache
    try {
      if (fs.existsSync(UPLOAD_DIR)) {
        for (const f of fs.readdirSync(UPLOAD_DIR)) {
          fs.unlinkSync(path.join(UPLOAD_DIR, f));
        }
      }
    } catch (e) { /* ignore */ }

    res.json({ success: true });
  } catch (e) {
    console.error('Wipe media error:', e.message);
    res.status(500).json({ error: 'Failed to wipe media.' });
  }
});

// Services
app.get('/api/services', ensureDbReady, async (req, res) => {
  try {
    res.json(await db.qAll('SELECT * FROM services ORDER BY order_index ASC, id ASC'));
  } catch (e) {
    res.status(500).json({ error: 'Failed to fetch services.' });
  }
});

app.post('/api/admin/services/add', checkAuth, ensureDbReady, async (req, res) => {
  const {
    name,
    description,
    media_path,
    media_type,
    hover_media_path,
    showcase_media_path,
    showcase_media_type,
    click_action,
    custom_link,
    button_text,
    badge_text,
    show_play_badge,
    is_visible
  } = req.body;
  if (!name || !description) return res.status(400).json({ error: 'Name and description required.' });
  try {
    const maxRow = await db.qGet('SELECT MAX(order_index) as max FROM services');
    const nextOrder = (maxRow?.max || 0) + 1;
    const result = await db.qRun(
      `INSERT INTO services (
        name, description, media_path, media_type, order_index,
        hover_media_path, showcase_media_path, showcase_media_type,
        click_action, custom_link, button_text, badge_text, show_play_badge, is_visible
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        description,
        media_path || '',
        media_type || 'image',
        nextOrder,
        hover_media_path || '',
        showcase_media_path || '',
        showcase_media_type || 'image',
        click_action || 'same',
        custom_link || '',
        button_text !== undefined && button_text !== '' ? button_text : 'View Showcase',
        badge_text || '',
        show_play_badge !== undefined ? (show_play_badge ? 1 : 0) : 1,
        is_visible !== undefined ? (is_visible ? 1 : 0) : 1
      ]
    );
    res.json({ success: true, id: result.id });
  } catch (e) {
    console.error('Add service error:', e.message);
    res.status(500).json({ error: 'Failed to add service.' });
  }
});

app.post('/api/admin/services/:id/update', checkAuth, ensureDbReady, async (req, res) => {
  const {
    name,
    description,
    media_path,
    media_type,
    hover_media_path,
    showcase_media_path,
    showcase_media_type,
    click_action,
    custom_link,
    button_text,
    badge_text,
    show_play_badge,
    is_visible
  } = req.body;
  if (!name || !description) return res.status(400).json({ error: 'Name and description required.' });
  try {
    const r = await db.qRun(
      `UPDATE services SET
        name = ?, description = ?, media_path = ?, media_type = ?,
        hover_media_path = ?, showcase_media_path = ?, showcase_media_type = ?,
        click_action = ?, custom_link = ?, button_text = ?, badge_text = ?,
        show_play_badge = ?, is_visible = ?
       WHERE id = ?`,
      [
        name,
        description,
        media_path || '',
        media_type || 'image',
        hover_media_path || '',
        showcase_media_path || '',
        showcase_media_type || 'image',
        click_action || 'same',
        custom_link || '',
        button_text !== undefined && button_text !== '' ? button_text : 'View Showcase',
        badge_text || '',
        show_play_badge !== undefined ? (show_play_badge ? 1 : 0) : 1,
        is_visible !== undefined ? (is_visible ? 1 : 0) : 1,
        req.params.id
      ]
    );
    if (r.changes === 0) return res.status(404).json({ error: 'Service not found.' });
    res.json({ success: true });
  } catch (e) {
    console.error('Update service error:', e.message);
    res.status(500).json({ error: 'Failed to update service.' });
  }
});

app.post('/api/admin/services/reorder', checkAuth, ensureDbReady, async (req, res) => {
  const { orderedIds } = req.body;
  if (!Array.isArray(orderedIds)) return res.status(400).json({ error: 'orderedIds array required.' });
  try {
    for (let i = 0; i < orderedIds.length; i++) {
      await db.qRun('UPDATE services SET order_index = ? WHERE id = ?', [i + 1, orderedIds[i]]);
    }
    res.json({ success: true });
  } catch (e) {
    console.error('Reorder services error:', e.message);
    res.status(500).json({ error: 'Failed to reorder services.' });
  }
});

app.delete('/api/admin/services/:id', checkAuth, ensureDbReady, async (req, res) => {
  try {
    await db.qRun('DELETE FROM services WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: 'Failed to delete service.' });
  }
});

// Site Content
app.get('/api/content', ensureDbReady, async (req, res) => {
  try {
    const rows = await db.qAll('SELECT * FROM site_content');
    const content = {};
    (rows || []).forEach(r => { content[r.content_key] = r.content_value; });
    res.json(content);
  } catch (e) {
    res.status(500).json({ error: 'Failed to fetch content.' });
  }
});

app.post('/api/content', checkAuth, ensureDbReady, async (req, res) => {
  try {
    const keys = Object.keys(req.body || {});
    if (keys.length === 0) return res.json({ success: true });

    if (db.isTiDB) {
      // Single batched upsert for fast, atomic TiDB writes
      const placeholders = keys.map(() => '(?, ?)').join(', ');
      const params = [];
      for (const key of keys) {
        params.push(String(key), req.body[key] === undefined || req.body[key] === null ? '' : String(req.body[key]));
      }
      await db.qRun(
        `INSERT INTO site_content (content_key, content_value) VALUES ${placeholders} ON DUPLICATE KEY UPDATE content_value = VALUES(content_value)`,
        params
      );
    } else {
      for (const key of keys) {
        const val = req.body[key] === undefined || req.body[key] === null ? '' : String(req.body[key]);
        await db.qRun('INSERT OR REPLACE INTO site_content (content_key, content_value) VALUES (?, ?)', [key, val]);
      }
    }
    res.json({ success: true });
  } catch (e) {
    console.error('Update site_content error:', e.message);
    res.status(500).json({ error: 'Failed to update content.' });
  }
});

// Gallery
app.get('/api/gallery', ensureDbReady, async (req, res) => {
  try {
    res.json(await db.qAll('SELECT * FROM gallery_media ORDER BY order_index ASC, id ASC'));
  } catch (e) {
    res.status(500).json({ error: 'Failed to fetch gallery.' });
  }
});

app.post('/api/admin/gallery/add', checkAuth, ensureDbReady, async (req, res) => {
  const { type, title, tag, url, thumb, is_visible } = req.body;
  if (!type || !title || !url) return res.status(400).json({ error: 'Type, title, and url required.' });
  try {
    const maxRow = await db.qGet('SELECT MAX(order_index) as max FROM gallery_media');
    const nextOrder = (maxRow?.max || 0) + 1;
    const result = await db.qRun(
      'INSERT INTO gallery_media (type, title, tag, url, thumb, order_index, is_visible) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [type, title, tag || '', url, thumb || url, nextOrder, is_visible !== undefined ? (is_visible ? 1 : 0) : 1]
    );
    res.json({ success: true, id: result.id });
  } catch (e) {
    res.status(500).json({ error: 'Failed to add gallery item.' });
  }
});

app.post('/api/admin/gallery/:id/update', checkAuth, ensureDbReady, async (req, res) => {
  const { type, title, tag, url, thumb, is_visible } = req.body;
  if (!type || !title || !url) return res.status(400).json({ error: 'Type, title, and url required.' });
  try {
    const r = await db.qRun(
      'UPDATE gallery_media SET type = ?, title = ?, tag = ?, url = ?, thumb = ?, is_visible = ? WHERE id = ?',
      [type, title, tag || '', url, thumb || url, is_visible !== undefined ? (is_visible ? 1 : 0) : 1, req.params.id]
    );
    if (r.changes === 0) return res.status(404).json({ error: 'Gallery item not found.' });
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: 'Failed to update gallery item.' });
  }
});

app.delete('/api/admin/gallery/:id', checkAuth, ensureDbReady, async (req, res) => {
  try {
    await db.qRun('DELETE FROM gallery_media WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: 'Failed to delete gallery item.' });
  }
});

app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));
