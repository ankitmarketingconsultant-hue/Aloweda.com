const express = require('express');
const router  = express.Router();
const auth    = require('../middleware/auth');
const admin   = require('../middleware/admin');
const GiftEnquiry = require('../models/GiftEnquiry');
const nodemailer  = require('nodemailer');
const fs          = require('fs');
const crypto      = require('crypto');
const Razorpay    = require('razorpay');
const { generateGiftInvoice } = require('../utils/giftInvoiceGenerator');

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
});

const razorpay = process.env.RAZORPAY_KEY_ID ? new Razorpay({
  key_id:     process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
}) : null;

// POST /api/gifting/create-payment — create Razorpay order for bulk purchase
router.post('/create-payment', async (req, res) => {
  try {
    const { enquiryId, amount } = req.body;
    if (!enquiryId || !amount) {
      return res.status(400).json({ success: false, message: 'enquiryId and amount required' });
    }
    if (!razorpay) {
      return res.status(500).json({ success: false, message: 'Payment gateway not configured' });
    }
    const order = await razorpay.orders.create({
      amount:   Math.round(parseFloat(amount) * 100), // paise
      currency: 'INR',
      receipt:  `bulk_${enquiryId.slice(-8)}_${Date.now()}`,
    });

    // Save razorpayOrderId to enquiry
    await GiftEnquiry.findByIdAndUpdate(enquiryId, { razorpayOrderId: order.id });

    res.json({ success: true, orderId: order.id, amount: order.amount, currency: order.currency });
  } catch (err) {
    console.error('Bulk payment create error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/gifting/verify-payment — verify Razorpay payment
router.post('/verify-payment', async (req, res) => {
  try {
    const { enquiryId, razorpay_order_id, razorpay_payment_id, razorpay_signature, amount } = req.body;

    // Verify signature
    const body = razorpay_order_id + '|' + razorpay_payment_id;
    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(body)
      .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({ success: false, message: 'Payment verification failed' });
    }

    // Update enquiry payment status
    const enquiry = await GiftEnquiry.findByIdAndUpdate(
      enquiryId,
      {
        paymentStatus:    'Paid',
        razorpayPaymentId: razorpay_payment_id,
        amountPaid:       parseFloat(amount) || 0,
        status:           'In Progress',
      },
      { new: true }
    );

    if (!enquiry) return res.status(404).json({ success: false, message: 'Enquiry not found' });

    // Notify admin of payment
    try {
      await transporter.sendMail({
        from: `"Aloweda Bulk Purchase" <${process.env.EMAIL_USER}>`,
        to:   process.env.EMAIL_USER,
        subject: `✅ Bulk Purchase Payment Received — ₹${amount} from ${enquiry.senderName}`,
        text:
          `PAYMENT RECEIVED\n\n` +
          `From: ${enquiry.senderName} | ${enquiry.senderEmail} | ${enquiry.senderPhone}\n` +
          `Amount Paid: ₹${amount}\n` +
          `Razorpay Payment ID: ${razorpay_payment_id}\n\n` +
          `View in admin: https://aloweda.com/admin/gifting`,
      });
    } catch (mailErr) {
      console.warn('Payment notification email failed:', mailErr.message);
    }

    res.json({ success: true, enquiry });
  } catch (err) {
    console.error('Bulk payment verify error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/gifting  — public, save enquiry + notify admin
router.post('/', async (req, res) => {
  try {
    const {
      senderName, senderEmail, senderPhone, occasion,
      recipientName, recipientPhone, deliveryDate,
      bundleSize, selectedProducts, skinConcerns, message,
    } = req.body;

    if (!senderName || !senderEmail || !senderPhone || !recipientName || !bundleSize) {
      return res.status(400).json({ success: false, message: 'Required fields missing' });
    }

    const enquiry = await GiftEnquiry.create({
      senderName, senderEmail, senderPhone, occasion: occasion || '',
      recipientName, recipientPhone: recipientPhone || '',
      deliveryDate: deliveryDate || '',
      bundleSize, selectedProducts: selectedProducts || [],
      skinConcerns: skinConcerns || [], message: message || '',
    });

    // Email to admin via nodemailer
    const productsText = (selectedProducts || []).length > 0
      ? selectedProducts.map(p => `• ${p.name} ×${p.qty} @ ${p.price}`).join('\n')
      : 'No specific products selected';

    try {
      await transporter.sendMail({
        from: `"Aloweda Gifting" <${process.env.EMAIL_USER}>`,
        to: process.env.EMAIL_USER,
        subject: `🎁 New Gift Enquiry from ${senderName} — ${bundleSize}`,
        text:
          `GIFT ENQUIRY\n\n` +
          `SENDER: ${senderName} | ${senderEmail} | ${senderPhone}\n` +
          `Occasion: ${occasion || 'Not specified'}\n\n` +
          `RECIPIENT: ${recipientName} | ${recipientPhone || 'N/A'}\n` +
          `Delivery Date: ${deliveryDate || 'Not specified'}\n\n` +
          `BUNDLE SIZE: ${bundleSize}\n` +
          `SKIN CONCERNS: ${(skinConcerns || []).join(', ') || 'None'}\n\n` +
          `SELECTED PRODUCTS:\n${productsText}\n\n` +
          `MESSAGE: ${message || 'None'}\n\n` +
          `View in admin: https://aloweda.com/admin/gifting`,
      });
    } catch (mailErr) {
      console.warn('Gift enquiry nodemailer failed (non-critical):', mailErr.message);
    }

    // Also notify via W3Forms (aloweda1@gmail.com)
    try {
      const { default: fetch } = await import('node-fetch').catch(() => ({ default: global.fetch }));
      const w3 = new URLSearchParams();
      w3.append('access_key', 'w3f_71a559958310c0c54c6e8de352afd5730a9ba12899d75839');
      w3.append('subject', `🎁 New Gift Enquiry from ${senderName} — ${bundleSize}`);
      w3.append('name', senderName);
      w3.append('email', senderEmail);
      w3.append('message',
        `GIFT ENQUIRY\n\n` +
        `SENDER: ${senderName} | ${senderEmail} | ${senderPhone}\n` +
        `Occasion: ${occasion || 'Not specified'}\n\n` +
        `RECIPIENT: ${recipientName} | ${recipientPhone || 'N/A'}\n` +
        `Delivery Date: ${deliveryDate || 'Not specified'}\n\n` +
        `BUNDLE SIZE: ${bundleSize}\n` +
        `SKIN CONCERNS: ${(skinConcerns || []).join(', ') || 'None'}\n\n` +
        `SELECTED PRODUCTS:\n${productsText}\n\n` +
        `MESSAGE: ${message || 'None'}\n\n` +
        `View in admin: https://aloweda.com/admin/gifting`
      );
      await (fetch || global.fetch)('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: w3.toString(),
      });
    } catch (w3Err) {
      console.warn('W3Forms notify failed (non-critical):', w3Err.message);
    }

    res.status(201).json({ success: true, message: 'Bulk purchase enquiry submitted successfully', id: enquiry._id, enquiryId: enquiry._id });
  } catch (err) {
    console.error('Gift enquiry error:', err);
    res.status(500).json({ success: false, message: 'Failed to submit enquiry' });
  }
});

// GET /api/gifting — admin only, list all enquiries
router.get('/', auth, admin, async (req, res) => {
  try {
    const enquiries = await GiftEnquiry.find().sort({ createdAt: -1 });
    res.json({ success: true, enquiries });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/gifting/:id/status — admin update status/note
router.put('/:id/status', auth, admin, async (req, res) => {
  try {
    const { status, adminNote } = req.body;
    const update = {};
    if (status)    update.status    = status;
    if (adminNote !== undefined) update.adminNote = adminNote;
    const enquiry = await GiftEnquiry.findByIdAndUpdate(req.params.id, update, { new: true });
    if (!enquiry) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, enquiry });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/gifting/:id — admin delete
router.delete('/:id', auth, admin, async (req, res) => {
  try {
    await GiftEnquiry.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Enquiry deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/gifting/:id/invoice — download gift invoice PDF
router.get('/:id/invoice', auth, admin, async (req, res) => {
  try {
    const enquiry = await GiftEnquiry.findById(req.params.id);
    if (!enquiry) return res.status(404).json({ success: false, message: 'Enquiry not found' });

    const invoicePath = await generateGiftInvoice(enquiry);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Aloweda_Bulk_Invoice_${String(enquiry._id).slice(-8)}.pdf"`);

    const stream = fs.createReadStream(invoicePath);
    stream.pipe(res);
    stream.on('end', () => {
      try { fs.unlinkSync(invoicePath); } catch (_) {}
    });
  } catch (err) {
    console.error('Gift invoice error:', err);
    res.status(500).json({ success: false, message: 'Failed to generate invoice' });
  }
});

module.exports = router;
