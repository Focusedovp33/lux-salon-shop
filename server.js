const express = require('express');
const path = require('path');
const fs = require('fs');
const db = require('./database');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Configure Multer Storage for local uploads (supports pictures, videos, files of any size)
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadPath = path.join(__dirname, 'public', 'uploads');
    // Ensure upload directory exists
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, file.fieldname + '-' + uniqueSuffix + ext);
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 500 * 1024 * 1024 } // 500MB generous limit for large videos and files
});

// Simple Auth Middleware
const checkAuth = (req, res, next) => {
  const key = req.headers['x-access-key'];
  if (key === 'gaby123') {
    next();
  } else {
    res.status(401).json({ error: 'Unauthorized: Invalid access key.' });
  }
};

// Helper to run DB queries as promises
const dbQuery = (query, params = []) => {
  return new Promise((resolve, reject) => {
    db.all(query, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
};

const dbRun = (query, params = []) => {
  return new Promise((resolve, reject) => {
    db.run(query, params, function (err) {
      if (err) reject(err);
      else resolve({ id: this.lastID, changes: this.changes });
    });
  });
};

const dbGet = (query, params = []) => {
  return new Promise((resolve, reject) => {
    db.get(query, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
};

// --- FILE UPLOADS API ---

// Upload a file locally (image, video, or anything)
app.post('/api/admin/upload', checkAuth, upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded.' });
  }
  const relativePath = `/uploads/${req.file.filename}`;
  res.json({ success: true, url: relativePath });
});

// --- SERVICES APIs ---

// 1. Get all services
app.get('/api/services', async (req, res) => {
  try {
    const services = await dbQuery("SELECT * FROM services ORDER BY order_index ASC");
    res.json(services);
  } catch (error) {
    console.error('Error fetching services:', error);
    res.status(500).json({ error: 'Failed to fetch services.' });
  }
});

// 2. Update service details & media insert (Admin only)
app.post('/api/admin/services/:id/update', checkAuth, async (req, res) => {
  const { id } = req.params;
  const { name, description, media_path, media_type } = req.body;

  if (!name || !description || !media_path) {
    return res.status(400).json({ error: 'Name, description, and media path are required.' });
  }

  try {
    const result = await dbRun(
      `UPDATE services 
       SET name = ?, description = ?, media_path = ?, media_type = ? 
       WHERE id = ?`,
      [name, description, media_path, media_type || 'image', id]
    );

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Service not found.' });
    }
    res.json({ success: true, message: 'Service updated successfully.' });
  } catch (error) {
    console.error('Error updating service details:', error);
    res.status(500).json({ error: 'Failed to update service.' });
  }
});

// --- SITE CONTENT (CMS) APIs ---

// 3. Get all site copy configurations
app.get('/api/content', async (req, res) => {
  try {
    const rows = await dbQuery("SELECT * FROM site_content");
    const content = {};
    rows.forEach(row => {
      content[row.content_key] = row.content_value;
    });
    res.json(content);
  } catch (error) {
    console.error('Error fetching site content:', error);
    res.status(500).json({ error: 'Failed to fetch site content.' });
  }
});

// 4. Update site copy configurations (Admin only)
app.post('/api/content', checkAuth, async (req, res) => {
  const updates = req.body; 
  
  try {
    for (const key of Object.keys(updates)) {
      await dbRun(
        `REPLACE INTO site_content (content_key, content_value) VALUES (?, ?)`,
        [key, updates[key]]
      );
    }
    res.json({ success: true, message: 'Storefront copy updated successfully.' });
  } catch (error) {
    console.error('Error updating site content:', error);
    res.status(500).json({ error: 'Failed to update site content.' });
  }
});

// --- DYNAMIC GALLERY MEDIA APIs ---

// 5. Get all gallery items
app.get('/api/gallery', async (req, res) => {
  try {
    const gallery = await dbQuery("SELECT * FROM gallery_media ORDER BY id ASC");
    res.json(gallery);
  } catch (error) {
    console.error('Error fetching gallery:', error);
    res.status(500).json({ error: 'Failed to fetch gallery items.' });
  }
});

// 6. Update gallery item details (Admin only)
app.post('/api/admin/gallery/:id/update', checkAuth, async (req, res) => {
  const { id } = req.params;
  const { type, title, tag, url, thumb } = req.body;

  if (!type || !title || !url || !thumb) {
    return res.status(400).json({ error: 'Type, Title, URL, and Thumbnail are required.' });
  }

  try {
    const result = await dbRun(
      `UPDATE gallery_media 
       SET type = ?, title = ?, tag = ?, url = ?, thumb = ? 
       WHERE id = ?`,
      [type, title, tag, url, thumb, id]
    );

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Gallery item not found.' });
    }
    res.json({ success: true, message: 'Gallery item updated successfully.' });
  } catch (error) {
    console.error('Error updating gallery details:', error);
    res.status(500).json({ error: 'Failed to update gallery item.' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
