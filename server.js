const express = require('express');
const path = require('path');
const fs = require('fs');
const db = require('./database');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Configure Multer Storage for local uploads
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
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB file size limit for videos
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

// Upload a file locally (image or video)
app.post('/api/admin/upload', checkAuth, upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded.' });
  }
  const relativePath = `/uploads/${req.file.filename}`;
  res.json({ success: true, url: relativePath });
});

// --- E-COMMERCE PRODUCTS APIs ---

// 1. Get all products
app.get('/api/products', async (req, res) => {
  try {
    const products = await dbQuery("SELECT * FROM products");
    const formatted = products.map(p => ({
      ...p,
      price: parseFloat(p.price)
    }));
    res.json(formatted);
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

// 2. Checkout order
app.post('/api/checkout', async (req, res) => {
  const { customer_name, customer_email, customer_phone, items, total } = req.body;

  if (!customer_name || !customer_email || !items || items.length === 0) {
    return res.status(400).json({ error: 'Name, email, and products are required.' });
  }

  try {
    const orderResult = await dbRun(
      `INSERT INTO orders (customer_name, customer_email, customer_phone, total_price) 
       VALUES (?, ?, ?, ?)`,
      [customer_name, customer_email, customer_phone, total]
    );
    const orderId = orderResult.id;

    for (const item of items) {
      await dbRun(
        `INSERT INTO order_items (order_id, product_id, quantity, price) 
         VALUES (?, ?, ?, ?)`,
        [orderId, item.id, item.qty, item.price]
      );

      await dbRun(
        `UPDATE products SET inventory = MAX(0, inventory - ?) WHERE id = ?`,
        [item.qty, item.id]
      );
    }

    res.status(201).json({ success: true, orderId });
  } catch (error) {
    console.error('Checkout error:', error);
    res.status(500).json({ error: 'Checkout process failed.' });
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

// --- ADMIN / OPERATIONS OPERATIONS ---

// 7. Admin: Get statistics for dashboard
app.get('/api/admin/stats', async (req, res) => {
  try {
    const totalSalesRow = await dbGet("SELECT SUM(total_price) as total FROM orders WHERE status != 'cancelled'");
    const totalOrdersRow = await dbGet("SELECT COUNT(*) as count FROM orders");
    const pendingOrdersRow = await dbGet("SELECT COUNT(*) as count FROM orders WHERE status = 'pending'");
    const lowInventoryRow = await dbGet("SELECT COUNT(*) as count FROM products WHERE inventory < 10");
    
    const ordersHistory = await dbQuery(`
      SELECT date(created_at) as order_date, SUM(total_price) as daily_sales, COUNT(*) as order_count 
      FROM orders 
      WHERE status != 'cancelled'
      GROUP BY order_date
      ORDER BY order_date DESC
      LIMIT 10
    `);

    res.json({
      totalSales: totalSalesRow.total || 0,
      totalOrders: totalOrdersRow.count || 0,
      pendingOrders: pendingOrdersRow.count || 0,
      lowStockProducts: lowInventoryRow.count || 0,
      history: ordersHistory.reverse()
    });
  } catch (error) {
    console.error('Error fetching admin stats:', error);
    res.status(500).json({ error: 'Failed to retrieve analytics.' });
  }
});

// 8. Admin: Get all orders
app.get('/api/admin/orders', async (req, res) => {
  try {
    const orders = await dbQuery("SELECT * FROM orders ORDER BY created_at DESC");
    
    for (let order of orders) {
      order.items = await dbQuery(`
        SELECT oi.*, p.name as product_name 
        FROM order_items oi
        JOIN products p ON oi.product_id = p.id
        WHERE oi.order_id = ?
      `, [order.id]);
    }
    
    res.json(orders);
  } catch (error) {
    console.error('Error fetching orders:', error);
    res.status(500).json({ error: 'Failed to retrieve orders.' });
  }
});

// 9. Admin: Update order status
app.post('/api/admin/orders/:id/status', checkAuth, async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  if (!['pending', 'completed', 'shipped', 'cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status value.' });
  }

  try {
    const result = await dbRun("UPDATE orders SET status = ? WHERE id = ?", [status, id]);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    res.json({ success: true, message: `Order status updated to ${status}.` });
  } catch (error) {
    console.error('Error updating order status:', error);
    res.status(500).json({ error: 'Failed to update order.' });
  }
});

// 10. Admin: Update product details & inventory
app.post('/api/admin/products/:id/update', checkAuth, async (req, res) => {
  const { id } = req.params;
  const { name, tagline, description, price, image, secondary_image, category, inventory, featured } = req.body;

  if (!name || price === undefined || inventory === undefined) {
    return res.status(400).json({ error: 'Name, price, and inventory are required.' });
  }

  try {
    const result = await dbRun(
      `UPDATE products 
       SET name = ?, tagline = ?, description = ?, price = ?, image = ?, secondary_image = ?, category = ?, inventory = ?, featured = ? 
       WHERE id = ?`,
      [name, tagline, description, price, image, secondary_image, category, inventory, featured || 0, id]
    );

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    res.json({ success: true, message: 'Product updated successfully.' });
  } catch (error) {
    console.error('Error updating product details:', error);
    res.status(500).json({ error: 'Failed to update product.' });
  }
});

// Legacy backward-compatible inventory route
app.post('/api/admin/products/:id/inventory', checkAuth, async (req, res) => {
  const { id } = req.params;
  const { inventory } = req.body;
  try {
    await dbRun("UPDATE products SET inventory = ? WHERE id = ?", [inventory, id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
