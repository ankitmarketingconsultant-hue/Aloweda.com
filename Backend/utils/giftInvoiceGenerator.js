const PDFDocument = require('pdfkit');
const fs          = require('fs');
const path        = require('path');
const os          = require('os');

// ── Constants ─────────────────────────────────────────────────────────────
const BULK_DISCOUNT_RATE  = 0.40;   // 40% off MRP before GST
const MIN_ORDER_FOR_DISCOUNT = 10000; // minimum MRP to qualify for bulk discount
const GST_RATE            = 0.18;
const CGST_RATE           = 0.09;
const SGST_RATE           = 0.09;

// Parse price string like "Rs. 599.00" → 599
function parsePriceStr(str) {
  if (!str && str !== 0) return 0;
  // If already a number, return directly
  if (typeof str === 'number') return str;
  // Handle "Rs. 1,299.00", "₹1299", "1299.00" etc.
  // Remove currency symbols, spaces, commas — keep digits and last dot only
  const cleaned = String(str).replace(/[^0-9.]/g, '');
  // Handle multiple dots — keep only last one as decimal
  const parts = cleaned.split('.');
  if (parts.length > 2) {
    return parseFloat(parts.slice(0, -1).join('') + '.' + parts[parts.length - 1]) || 0;
  }
  return parseFloat(cleaned) || 0;
}

// ── Gift Invoice Generator ─────────────────────────────────────────────────
class GiftInvoiceGenerator {
  constructor(enquiry) {
    this.enquiry = enquiry;
    this.doc = new PDFDocument({ size: 'A4', margin: 40, compress: true });
    this.W   = 515;
    this.L   = 40;
    this.R   = 555;
  }

  async generate(outputPath) {
    const stream = fs.createWriteStream(outputPath);
    this.doc.pipe(stream);
    this._build();
    this.doc.end();
    return new Promise((res, rej) => {
      stream.on('finish', () => res(outputPath));
      stream.on('error', rej);
    });
  }

  // ── Helpers ──────────────────────────────────────────────────────────────
  _divider() {
    this.doc.moveTo(this.L, this.doc.y).lineTo(this.R, this.doc.y).strokeColor('#ccc').stroke();
    this.doc.moveDown(0.6);
  }

  _computeTotals() {
    const items = this.enquiry.selectedProducts || [];

    // Step 1: Sum all MRP prices
    let mrpTotal = 0;
    items.forEach(item => {
      mrpTotal += parsePriceStr(item.price) * (item.qty || 1);
    });

    const discountApplies = mrpTotal >= MIN_ORDER_FOR_DISCOUNT;

    // Per-item calculations for the table
    const lines = items.map(item => {
      const qty     = item.qty || 1;
      const mrpUnit = parsePriceStr(item.price);
      const mrpLine = mrpUnit * qty;

      // Step 1: mrpLine ÷ 1.18 = base (ex-GST)
      const baseExGst = parseFloat((mrpLine / 1.18).toFixed(2));

      // Step 2: apply 40% discount on base (if qualified)
      const discountedBase = discountApplies
        ? parseFloat((baseExGst * 0.60).toFixed(2))
        : baseExGst;
      const discAmt = parseFloat((baseExGst - discountedBase).toFixed(2));

      // Step 3: add 18% GST back
      const cgst      = parseFloat((discountedBase * CGST_RATE).toFixed(2));
      const sgst      = parseFloat((discountedBase * SGST_RATE).toFixed(2));
      const lineTotal = parseFloat((discountedBase + cgst + sgst).toFixed(2));

      return { ...item, qty, mrpUnit, mrpLine, baseExGst, discAmt, discountedBase, cgst, sgst, lineTotal };
    });

    // Totals
    const totalMRP          = mrpTotal;
    const totalBaseExGst    = parseFloat(lines.reduce((s, l) => s + l.baseExGst, 0).toFixed(2));
    const totalDiscountedBase = parseFloat(lines.reduce((s, l) => s + l.discountedBase, 0).toFixed(2));
    const totalDiscountAmt  = parseFloat((totalBaseExGst - totalDiscountedBase).toFixed(2));
    const totalCGST         = parseFloat((totalDiscountedBase * CGST_RATE).toFixed(2));
    const totalSGST         = parseFloat((totalDiscountedBase * SGST_RATE).toFixed(2));
    const totalGST          = parseFloat((totalCGST + totalSGST).toFixed(2));
    const grandTotal        = parseFloat((totalDiscountedBase + totalGST).toFixed(2));

    return { lines, totalMRP, totalBaseExGst, totalDiscountAmt, totalDiscountedBase, totalCGST, totalSGST, totalGST, grandTotal, discountApplies };
  }

  // ── Build ─────────────────────────────────────────────────────────────────
  _build() {
    this._header();
    this._divider();
    this._itemsTable();
    this._paymentDetails();
    this._billingDetails();
    this._footer();
  }

  // ── Header ────────────────────────────────────────────────────────────────
  _header() {
    const e       = this.enquiry;
    const dateStr = new Date(e.createdAt || Date.now())
      .toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: '2-digit' });
    const invoiceNo = `GIFT-${String(e._id).slice(-8).toUpperCase()}`;
    const startY = 40;

    // Right: date + invoice number
    this.doc.fontSize(9).font('Helvetica').fillColor('#000')
      .text(dateStr,          this.L, startY,      { align: 'right', width: this.W })
      .text(`Invoice: ${invoiceNo}`, this.L, startY + 14, { align: 'right', width: this.W });

    // Left: company name
    this.doc.fontSize(24).font('Helvetica-Bold').fillColor('#000')
      .text('Aloweda', this.L, startY);

    this.doc.fontSize(9).font('Helvetica').fillColor('#000')
      .text('A 107 Oman Topaz Agara, Sarjapur Road', this.L, startY + 30)
      .text('Bengaluru KA 560102',                   this.L, startY + 42)
      .text('India',                                  this.L, startY + 54)
      .text('GSTIN: 29AASCA9455G1ZZ',                this.L, startY + 66);

    // Bill To
    this.doc.fontSize(9).font('Helvetica').fillColor('#000')
      .text(`Bill To: ${e.senderName}`,    this.L, startY + 30, { align: 'right', width: this.W })
      .text(e.senderEmail || '',            this.L, startY + 42, { align: 'right', width: this.W })
      .text(e.senderPhone || '',            this.L, startY + 54, { align: 'right', width: this.W });

    // Gift badge
    this.doc.fontSize(10).font('Helvetica-Bold').fillColor('#1f4d3d')
      .text('🎁 GIFT / BULK ORDER INVOICE', this.L, startY + 78, { align: 'center', width: this.W });
    this.doc.fontSize(8).font('Helvetica').fillColor('#6b7280')
      .text(`Minimum ₹10,000 order: 40% Bulk Discount + 18% GST`, this.L, startY + 92, { align: 'center', width: this.W });

    this.doc.y = startY + 110;
  }

  // ── Items table ───────────────────────────────────────────────────────────
  _itemsTable() {
    const { lines } = this._computeTotals();

    const colQty     = this.L;
    const colItem    = this.L + 40;
    const colMRP     = this.R - 260;
    const colDisc    = this.R - 185;
    const colTaxable = this.R - 110;
    const colGST     = this.R - 55;

    this.doc.fontSize(13).font('Helvetica-Bold').fillColor('#000')
      .text('Item Details', this.L, this.doc.y);
    this.doc.moveDown(0.4);

    // Header row
    const hY = this.doc.y;
    this.doc.rect(this.L, hY, this.W, 18).fillColor('#f0f0f0').fill();
    this.doc.fontSize(7).font('Helvetica-Bold').fillColor('#000')
      .text('Qty',       colQty,     hY + 4)
      .text('Item',      colItem,    hY + 4)
      .text('MRP',       colMRP,     hY + 4)
      .text('40% Off',   colDisc,    hY + 4)
      .text('Base',      colTaxable, hY + 4)
      .text('GST 18%',   colGST,     hY + 4);
    this.doc.rect(this.L, hY, this.W, 18).strokeColor('#bbb').stroke();

    let y = hY + 18;

    if (lines.length === 0) {
      this.doc.rect(this.L, y, this.W, 24).strokeColor('#bbb').stroke();
      this.doc.fontSize(8).font('Helvetica').fillColor('#999')
        .text('No products specified — custom bundle', this.L + 4, y + 7);
      y += 24;
    } else {
      lines.forEach(item => {
        const rowH = 50;
        this.doc.rect(this.L, y, this.W, rowH).strokeColor('#bbb').stroke();
        this.doc.fontSize(7).font('Helvetica').fillColor('#000')
          .text(`${item.qty}×`,                        colQty,     y + 6)
          .text(item.name || '',                        colItem,    y + 6, { width: colMRP - colItem - 6, lineGap: 2 })
          .text(`Rs. ${item.mrpLine.toFixed(2)}`,       colMRP,     y + 6)
          .text(`- Rs. ${item.discAmt.toFixed(2)}`,     colDisc,    y + 6)
          .text(`Rs. ${item.discountedBase.toFixed(2)}`,colTaxable, y + 6)
          .text(`CGST: ${item.cgst.toFixed(2)}`,        colGST,     y + 6)
          .text(`SGST: ${item.sgst.toFixed(2)}`,        colGST,     y + 17);
        y += rowH;
      });
    }

    this.doc.y = y + 10;
    this.doc.moveDown(0.5);
  }

  // ── Payment summary ───────────────────────────────────────────────────────
  _paymentDetails() {
    const { totalMRP, totalBaseExGst, totalDiscountAmt, totalDiscountedBase, totalCGST, totalSGST, totalGST, grandTotal, discountApplies } = this._computeTotals();

    this.doc.fontSize(13).font('Helvetica-Bold').fillColor('#000')
      .text('Payment Details', this.L, this.doc.y);
    this.doc.moveDown(0.4);

    const rows = discountApplies ? [
      { label: 'Step 1 — Total MRP (GST-inclusive):',      value: `Rs. ${totalMRP.toFixed(2)}`,             bold: false },
      { label: 'Step 1 — Base (MRP ÷ 1.18, ex-GST):',     value: `Rs. ${totalBaseExGst.toFixed(2)}`,       bold: false },
      { label: 'Step 2 — 40% Bulk Discount on Base:',      value: `- Rs. ${totalDiscountAmt.toFixed(2)}`,   bold: false },
      { label: 'Step 2 — Discounted Base:',                value: `Rs. ${totalDiscountedBase.toFixed(2)}`,  bold: false },
      { label: 'Step 3 — CGST (9%):',                      value: `Rs. ${totalCGST.toFixed(2)}`,            bold: false },
      { label: 'Step 3 — SGST (9%):',                      value: `Rs. ${totalSGST.toFixed(2)}`,            bold: false },
      { label: 'Step 3 — Total GST (18%):',                value: `Rs. ${totalGST.toFixed(2)}`,             bold: false },
      { label: 'Grand Total (Discounted Base + GST):',      value: `Rs. ${grandTotal.toFixed(2)}`,           bold: true  },
    ] : [
      { label: 'Total MRP (GST-inclusive):',               value: `Rs. ${totalMRP.toFixed(2)}`,             bold: false },
      { label: 'Base (MRP ÷ 1.18, ex-GST):',              value: `Rs. ${totalBaseExGst.toFixed(2)}`,       bold: false },
      { label: 'Bulk Discount: NOT APPLIED',               value: 'Min. ₹10,000 MRP not reached',           bold: false, red: true },
      { label: 'CGST (9%):',                               value: `Rs. ${totalCGST.toFixed(2)}`,            bold: false },
      { label: 'SGST (9%):',                               value: `Rs. ${totalSGST.toFixed(2)}`,            bold: false },
      { label: 'Total GST (18%):',                         value: `Rs. ${totalGST.toFixed(2)}`,             bold: false },
      { label: 'Grand Total (Base + GST):',                value: `Rs. ${grandTotal.toFixed(2)}`,           bold: true  },
    ];

    let y = this.doc.y;
    rows.forEach(row => {
      this.doc.rect(this.L, y, this.W, 18).strokeColor('#bbb').stroke();
      if (row.bold) this.doc.rect(this.L, y, this.W, 18).fillColor('#f0fdf4').fill().rect(this.L, y, this.W, 18).strokeColor('#bbb').stroke();
      if (row.red)  this.doc.rect(this.L, y, this.W, 18).fillColor('#fef2f2').fill().rect(this.L, y, this.W, 18).strokeColor('#bbb').stroke();
      this.doc.fontSize(8).font(row.bold ? 'Helvetica-Bold' : 'Helvetica').fillColor(row.red ? '#dc2626' : '#000')
        .text(row.label, this.L + 4, y + 4)
        .text(row.value, this.R - 100, y + 4, { align: 'right', width: 96 });
      y += 18;
    });

    this.doc.y = y + 12;
    this.doc.moveDown(0.5);
  }

  // ── Billing / Gift details ────────────────────────────────────────────────
  _billingDetails() {
    const e = this.enquiry;
    this.doc.fontSize(13).font('Helvetica-Bold').fillColor('#000')
      .text('Gift Details', this.L, this.doc.y);
    this.doc.moveDown(0.4);

    const lines = [
      `From: ${e.senderName} (${e.senderPhone || ''})`,
      `To:   ${e.recipientName}${e.recipientPhone ? ' (' + e.recipientPhone + ')' : ''}`,
      e.occasion ? `Occasion: ${e.occasion}` : null,
      e.deliveryDate ? `Requested Delivery: ${e.deliveryDate}` : null,
      e.bundleSize ? `Bundle: ${e.bundleSize}` : null,
      e.message ? `Message: "${e.message}"` : null,
    ].filter(Boolean);

    const boxH = lines.length * 15 + 16;
    const boxY = this.doc.y;
    this.doc.rect(this.L, boxY, this.W, boxH).strokeColor('#bbb').stroke();

    let ty = boxY + 8;
    lines.forEach((line, i) => {
      this.doc.fontSize(8).font(i < 2 ? 'Helvetica-Bold' : 'Helvetica').fillColor('#000')
        .text(line, this.L + 10, ty);
      ty += 15;
    });

    this.doc.y = boxY + boxH + 14;
  }

  // ── Footer ────────────────────────────────────────────────────────────────
  _footer() {
    this.doc.moveDown(0.5);
    this.doc.fontSize(8).font('Helvetica').fillColor('#555')
      .text('For queries: marketing@aloweda.com', this.L, this.doc.y);
    this.doc.moveDown(0.8);
    this.doc.fontSize(7).fillColor('#aaa')
      .text('This is a computer-generated invoice and does not require a signature.',
        { align: 'center' });
  }
}

// ── Public API ────────────────────────────────────────────────────────────
exports.generateGiftInvoice = async (enquiry, outputDir) => {
  const dir = outputDir || path.join(os.tmpdir(), 'aloweda-invoices');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const filename   = `gift_invoice_${String(enquiry._id).slice(-8)}.pdf`;
  const outputPath = path.join(dir, filename);

  const gen = new GiftInvoiceGenerator(enquiry);
  await gen.generate(outputPath);
  return outputPath;
};
