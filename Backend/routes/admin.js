const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const admin = require('../middleware/admin');
const Product = require('../models/Product');
const Order = require('../models/Order');
const User = require('../models/User');
const { generateInvoice } = require('../utils/invoiceGenerator');
const fs = require('fs');

// ============================================
// PUBLIC ENDPOINT - No Auth Required
// ============================================

// Get all products with stock status (public endpoint for website)
router.get('/products/public', async (req, res) => {
  try {
    const products = await Product.find({ isActive: true })
      .select('name category price mrp stock description ingredients howToUse shippingReturns images frontendId')
      .sort({ createdAt: -1 });
    
    res.json({
      success: true,
      products: products
    });
  } catch (error) {
    console.error('Error fetching public products:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to fetch products',
      error: error.message 
    });
  }
});

// ============================================
// PROTECTED ENDPOINTS - Auth + Admin Required
// ============================================

// Delete product
router.delete('/products/:id', auth, admin, async (req, res) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    res.json({ success: true, message: 'Product deleted successfully' });
  } catch (error) {
    console.error('Error deleting product:', error);
    res.status(500).json({ success: false, message: 'Failed to delete product' });
  }
});

// Create new product
router.post('/products', auth, admin, async (req, res) => {
  try {
    const { name, category, price, mrp, stock, description } = req.body;
    
    if (!name || !category || !price || !mrp || !stock || !description) {
      return res.status(400).json({
        success: false,
        message: 'All fields are required'
      });
    }

    const product = await Product.create({
      name,
      category,
      price: parseFloat(price),
      mrp: parseFloat(mrp),
      stock: parseInt(stock),
      description,
      isActive: true
    });

    res.status(201).json({
      success: true,
      message: 'Product created successfully',
      product
    });
  } catch (error) {
    console.error('Error creating product:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create product'
    });
  }
});

// Get all bundles/products for admin
router.get('/products', auth, admin, async (req, res) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 });
    res.json({
      success: true,
      products: products
    });
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to fetch products' 
    });
  }
});

// Update full product details (price, mrp, description, images)
router.put('/products/:id', auth, admin, async (req, res) => {
  try {
    const { price, mrp, stock, description, images, name, category, ingredients, howToUse, shippingReturns } = req.body;

    const updateFields = {};
    if (price !== undefined)           updateFields.price           = parseFloat(price);
    if (mrp !== undefined)             updateFields.mrp             = parseFloat(mrp);
    if (stock !== undefined)           updateFields.stock           = parseInt(stock);
    if (description !== undefined)     updateFields.description     = description;
    if (images !== undefined)          updateFields.images          = images;
    if (name !== undefined)            updateFields.name            = name;
    if (category !== undefined)        updateFields.category        = category;
    if (ingredients !== undefined)     updateFields.ingredients     = ingredients;
    if (howToUse !== undefined)        updateFields.howToUse        = howToUse;
    if (shippingReturns !== undefined) updateFields.shippingReturns = shippingReturns;
    if (req.body.frontendId !== undefined) updateFields.frontendId = req.body.frontendId !== null ? parseInt(req.body.frontendId) : null;

    if (Object.keys(updateFields).length === 0) {
      return res.status(400).json({ success: false, message: 'No fields to update' });
    }

    const product = await Product.findByIdAndUpdate(
      req.params.id,
      updateFields,
      { new: true, runValidators: true }
    );

    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    res.json({ success: true, message: 'Product updated successfully', product });
  } catch (error) {
    console.error('Error updating product:', error);
    res.status(500).json({ success: false, message: 'Failed to update product' });
  }
});

// Update product price
router.put('/products/:id/price', auth, admin, async (req, res) => {
  try {
    const { price } = req.body;
    
    if (!price || price < 0) {
      return res.status(400).json({
        success: false,
        message: 'Valid price is required'
      });
    }

    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { price },
      { new: true, runValidators: true }
    );

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    res.json({
      success: true,
      message: 'Price updated successfully',
      product: product
    });
  } catch (error) {
    console.error('Error updating price:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update price'
    });
  }
});

// Update product stock
router.put('/products/:id/stock', auth, admin, async (req, res) => {
  try {
    const { stock } = req.body;
    
    if (stock === undefined || stock < 0) {
      return res.status(400).json({
        success: false,
        message: 'Valid stock is required'
      });
    }

    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { stock },
      { new: true, runValidators: true }
    );

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    res.json({
      success: true,
      message: 'Stock updated successfully',
      product: product
    });
  } catch (error) {
    console.error('Error updating stock:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update stock'
    });
  }
});

// Download invoice PDF for an order
router.get('/orders/:id/invoice', auth, admin, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    // Generate fresh PDF
    const invoicePath = await generateInvoice(order);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Aloweda_Invoice_${order.orderId}.pdf"`);

    const stream = fs.createReadStream(invoicePath);
    stream.pipe(res);
    stream.on('end', () => {
      // Clean up temp file after sending
      try { fs.unlinkSync(invoicePath); } catch (_) {}
    });
  } catch (error) {
    console.error('Invoice generation error:', error);
    res.status(500).json({ success: false, message: 'Failed to generate invoice' });
  }
});

// Delete order
router.delete('/orders/:id', auth, admin, async (req, res) => {
  try {
    const order = await Order.findByIdAndDelete(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    res.json({ success: true, message: 'Order deleted successfully' });
  } catch (error) {
    console.error('Error deleting order:', error);
    res.status(500).json({ success: false, message: 'Failed to delete order' });
  }
});

// Get all orders for admin
router.get('/orders', auth, admin, async (req, res) => {
  try {
    const orders = await Order.find()
      .populate('userId', 'name email phone')
      .sort({ createdAt: -1 });
    
    res.json({
      success: true,
      orders
    });
  } catch (error) {
    console.error('Error fetching orders:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch orders'
    });
  }
});

// Update order status
router.put('/orders/:id/status', auth, admin, async (req, res) => {
  try {
    const { status } = req.body;

    // Map lowercase admin values → schema-validated Capitalized enum values
    const statusMap = {
      'pending':    'Pending',
      'confirmed':  'Confirmed',
      'processing': 'Processing',
      'shipped':    'Shipped',
      'in transit': 'In Transit',
      'delivered':  'Delivered',
      'cancelled':  'Cancelled',
      'refunded':   'Refunded',
      'replaced':   'Replaced',
    };

    const mappedStatus = statusMap[status?.toLowerCase()];
    if (!mappedStatus) {
      return res.status(400).json({ success: false, message: `Invalid status: ${status}` });
    }

    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    order.orderStatus = mappedStatus;
    order.updatedAt   = Date.now();

    // Auto-set timestamps
    if (mappedStatus === 'Shipped' && !order.trackingInfo?.shippedAt) {
      if (!order.trackingInfo) order.trackingInfo = {};
      order.trackingInfo.shippedAt = new Date();
      order.markModified('trackingInfo');
    }
    if (mappedStatus === 'Delivered' && !order.trackingInfo?.deliveredAt) {
      if (!order.trackingInfo) order.trackingInfo = {};
      order.trackingInfo.deliveredAt = new Date();
      order.markModified('trackingInfo');
    }

    await order.save();

    res.json({ success: true, message: 'Order status updated successfully', order });

  } catch (error) {
    console.error('Error updating order status:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update order status'
    });
  }
});

// Cancel order
router.put('/orders/:id/cancel', auth, admin, async (req, res) => {
  try {
    const { reason } = req.body;
    
    const order = await Order.findById(req.params.id);
    
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    if (order.orderStatus === 'Delivered') {
      return res.status(400).json({
        success: false,
        message: 'Cannot cancel delivered order'
      });
    }

    order.orderStatus = 'Cancelled';
    order.cancellationReason = reason || 'Cancelled by admin';
    order.cancelledAt = Date.now();
    await order.save();

    res.json({
      success: true,
      message: 'Order cancelled successfully',
      order
    });
  } catch (error) {
    console.error('Error cancelling order:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to cancel order'
    });
  }
});

// Refund order
router.put('/orders/:id/refund', auth, admin, async (req, res) => {
  try {
    const { reason, refundAmount } = req.body;
    
    const order = await Order.findById(req.params.id);
    
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    order.orderStatus = 'Refunded';
    order.refundReason = reason || 'Refunded by admin';
    order.refundAmount = refundAmount || order.pricing?.total || order.totalAmount;
    order.refundedAt = Date.now();
    await order.save();

    res.json({
      success: true,
      message: 'Order refunded successfully',
      order
    });
  } catch (error) {
    console.error('Error refunding order:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to refund order'
    });
  }
});

// Replace order
router.put('/orders/:id/replace', auth, admin, async (req, res) => {
  try {
    const { reason } = req.body;
    
    const order = await Order.findById(req.params.id);
    
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    order.orderStatus = 'Replaced';
    order.replacementReason = reason || 'Replaced by admin';
    order.replacedAt = Date.now();
    await order.save();

    res.json({
      success: true,
      message: 'Order replacement initiated successfully',
      order
    });
  } catch (error) {
    console.error('Error replacing order:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to replace order'
    });
  }
});

// Update tracking number for an order
router.put('/orders/:id/tracking', auth, admin, async (req, res) => {
  try {
    const { trackingNumber, courier } = req.body;

    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    // Store on trackingInfo subdocument (schema-validated field)
    if (!order.trackingInfo) order.trackingInfo = {};
    if (trackingNumber !== undefined) order.trackingInfo.trackingNumber = trackingNumber;
    if (courier !== undefined) order.trackingInfo.courier = courier;

    // Auto-advance status to shipped if still in early stage
    if (trackingNumber && (order.orderStatus === 'Pending' || order.orderStatus === 'Confirmed' || order.orderStatus === 'Processing')) {
      order.orderStatus = 'Shipped';
      order.trackingInfo.shippedAt = new Date();
    }

    order.markModified('trackingInfo');
    await order.save();

    res.json({
      success: true,
      message: 'Tracking info updated successfully',
      order
    });
  } catch (error) {
    console.error('Error updating tracking info:', error);
    res.status(500).json({ success: false, message: 'Failed to update tracking info' });
  }
});

// Get sales analytics
router.get('/analytics', auth, admin, async (req, res) => {
  try {
    const orders = await Order.find();
    
    // Total sales calculation
    const totalSales = orders.reduce((sum, order) => {
      if (order.orderStatus !== 'Cancelled' && order.orderStatus !== 'Refunded') {
        return sum + (order.pricing?.total || order.totalAmount || 0);
      }
      return sum;
    }, 0);

    // Orders by status
    const ordersByStatus = orders.reduce((acc, order) => {
      acc[order.status] = (acc[order.status] || 0) + 1;
      return acc;
    }, {});

    // Total orders
    const totalOrders = orders.length;
    const completedOrders = orders.filter(o => o.status === 'delivered').length;
    const pendingOrders = orders.filter(o => o.status === 'pending' || o.status === 'processing').length;
    const cancelledOrders = orders.filter(o => o.status === 'cancelled').length;

    // Product-wise sales
    const productSales = {};
    orders.forEach(order => {
      if (order.status !== 'cancelled' && order.status !== 'refunded') {
        order.items?.forEach(item => {
          const productName = item.name || 'Unknown';
          if (!productSales[productName]) {
            productSales[productName] = {
              quantity: 0,
              revenue: 0
            };
          }
          productSales[productName].quantity += item.quantity || 0;
          productSales[productName].revenue += (item.price || 0) * (item.quantity || 0);
        });
      }
    });

    res.json({
      success: true,
      analytics: {
        totalSales,
        totalOrders,
        completedOrders,
        pendingOrders,
        cancelledOrders,
        ordersByStatus,
        productSales
      }
    });
  } catch (error) {
    console.error('Error fetching analytics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch analytics'
    });
  }
});

// Get all users
router.get('/users', auth, admin, async (req, res) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    res.json({
      success: true,
      users
    });
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch users'
    });
  }
});

// Get comprehensive user analytics
router.get('/users/analytics', auth, admin, async (req, res) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    
    // Total users count
    const totalUsers = users.length;
    
    // Admin vs regular users
    const adminUsers = users.filter(u => u.role === 'admin').length;
    const regularUsers = users.filter(u => u.role === 'user').length;
    
    // Users who logged in today
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const usersToday = users.filter(u => {
      if (!u.lastLogin) return false;
      const lastLoginDate = new Date(u.lastLogin);
      return lastLoginDate >= today;
    }).length;
    
    // Users registered this week
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const usersThisWeek = users.filter(u => {
      const signupDate = new Date(u.signupDate || u.createdAt);
      return signupDate >= weekAgo;
    }).length;
    
    // Users registered this month
    const monthAgo = new Date();
    monthAgo.setDate(monthAgo.getDate() - 30);
    const usersThisMonth = users.filter(u => {
      const signupDate = new Date(u.signupDate || u.createdAt);
      return signupDate >= monthAgo;
    }).length;
    
    // Active users (logged in last 7 days)
    const activeUsers = users.filter(u => {
      if (!u.lastLogin) return false;
      const lastLogin = new Date(u.lastLogin);
      return lastLogin >= weekAgo;
    }).length;
    
    // Daily signup trend (last 30 days)
    const dailySignups = {};
    for (let i = 29; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateKey = date.toISOString().split('T')[0];
      dailySignups[dateKey] = 0;
    }
    
    users.forEach(user => {
      const signupDate = new Date(user.signupDate || user.createdAt);
      const dateKey = signupDate.toISOString().split('T')[0];
      if (dailySignups.hasOwnProperty(dateKey)) {
        dailySignups[dateKey]++;
      }
    });
    
    // Top active users by login count
    const topActiveUsers = users
      .filter(u => u.loginCount > 0)
      .sort((a, b) => (b.loginCount || 0) - (a.loginCount || 0))
      .slice(0, 10)
      .map(u => ({
        id: u._id,
        name: u.name,
        email: u.email,
        loginCount: u.loginCount || 0,
        lastLogin: u.lastLogin,
        signupDate: u.signupDate || u.createdAt
      }));
    
    // User list with activity details
    const userList = users.map(u => ({
      id: u._id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      role: u.role,
      signupDate: u.signupDate || u.createdAt,
      lastLogin: u.lastLogin,
      loginCount: u.loginCount || 0,
      loginHistory: u.loginHistory || [],
      recentLogins: (u.loginHistory || []).slice(-5).reverse(), // Last 5 logins
      // UTM / Traffic source
      signupSource: u.signupSource || 'Direct',
      utmSource:    u.utmSource   || '',
      utmMedium:    u.utmMedium   || '',
      utmCampaign:  u.utmCampaign || '',
      referrer:     u.referrer    || '',
      landingPage:  u.landingPage || '',
    }));
    
    res.json({
      success: true,
      analytics: {
        totalUsers,
        adminUsers,
        regularUsers,
        usersToday,
        usersThisWeek,
        usersThisMonth,
        activeUsers,
        dailySignups,
        topActiveUsers
      },
      users: userList
    });
  } catch (error) {
    console.error('Error fetching user analytics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch user analytics'
    });
  }
});

module.exports = router;
