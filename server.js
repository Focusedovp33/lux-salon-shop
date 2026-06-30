const express = require('express');
const path = require('path');
const db = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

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

// 1. Get all products
app.get('/api/products', async (req, res) => {
  try {
    const products = await dbQuery("SELECT * FROM products");
    res.json(products);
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
    // Start transaction logic sequentially
    // Insert the main order record
    const orderResult = await dbRun(
      `INSERT INTO orders (customer_name, customer_email, customer_phone, total_price) 
       VALUES (?, ?, ?, ?)`,
      [customer_name, customer_email, customer_phone, total]
    );
    const orderId = orderResult.id;

    // Insert order items and update inventory
    for (const item of items) {
      await dbRun(
        `INSERT INTO order_items (order_id, product_id, quantity, price) 
         VALUES (?, ?, ?, ?)`,
        [orderId, item.id, item.qty, item.price]
      );

      // Deduct inventory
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

// 3. Admin: Get statistics for dashboard
app.get('/api/admin/stats', async (req, res) => {
  try {
    const totalSalesRow = await dbGet("SELECT SUM(total_price) as total FROM orders WHERE status != 'cancelled'");
    const totalOrdersRow = await dbGet("SELECT COUNT(*) as count FROM orders");
    const pendingOrdersRow = await dbGet("SELECT COUNT(*) as count FROM orders WHERE status = 'pending'");
    const lowInventoryRow = await dbGet("SELECT COUNT(*) as count FROM products WHERE inventory < 10");
    
    // Monthly statistics for animated chart
    // We group by date or order ID to make mockup dashboard look lively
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

// 4. Admin: Get all orders
app.get('/api/admin/orders', async (req, res) => {
  try {
    const orders = await dbQuery("SELECT * FROM orders ORDER BY created_at DESC");
    
    // For each order, fetch items details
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

// 5. Admin: Update order status
app.post('/api/admin/orders/:id/status', async (req, res) => {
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

// 6. Admin: Update product inventory
app.post('/api/admin/products/:id/inventory', async (req, res) => {
  const { id } = req.params;
  const { inventory } = req.body;

  if (inventory === undefined || inventory < 0) {
    return res.status(400).json({ error: 'Valid inventory count is required.' });
  }

  try {
    const result = await dbRun("UPDATE products SET inventory = ? WHERE id = ?", [inventory, id]);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    res.json({ success: true, message: `Inventory updated successfully.` });
  } catch (error) {
    console.error('Error updating product inventory:', error);
    res.status(500).json({ error: 'Failed to update inventory.' });
  }
});

// Start listening
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
