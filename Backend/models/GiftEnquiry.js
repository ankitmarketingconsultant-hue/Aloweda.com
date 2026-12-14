const mongoose = require('mongoose');

const giftEnquirySchema = new mongoose.Schema({
  // Sender
  senderName:      { type: String, required: true, trim: true },
  senderEmail:     { type: String, required: true, trim: true },
  senderPhone:     { type: String, required: true, trim: true },
  occasion:        { type: String, default: '' },

  // Recipient
  recipientName:   { type: String, required: true, trim: true },
  recipientPhone:  { type: String, default: '' },
  deliveryDate:    { type: String, default: '' },

  // Bundle
  bundleSize:      { type: String, required: true },

  // Products
  selectedProducts: [{
    id:    mongoose.Schema.Types.Mixed,
    name:  String,
    price: String,
    img:   String,
    qty:   Number,
  }],

  // Extra
  skinConcerns:    [String],
  message:         { type: String, default: '' },

  // Status
  status: {
    type: String,
    enum: ['New', 'In Progress', 'Completed', 'Cancelled'],
    default: 'New',
  },
  adminNote: { type: String, default: '' },
  // Payment
  paymentStatus: {
    type: String,
    enum: ['Pending', 'Paid', 'Failed'],
    default: 'Pending',
  },
  razorpayOrderId:   { type: String, default: '' },
  razorpayPaymentId: { type: String, default: '' },
  amountPaid:        { type: Number, default: 0 },
}, { timestamps: true });

module.exports = mongoose.model('GiftEnquiry', giftEnquirySchema);
