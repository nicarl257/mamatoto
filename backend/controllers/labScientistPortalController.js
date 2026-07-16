const LabVisit = require('../models/LabVisit');
const { reassessMother } = require('../services/preeclampsia');

// GET /api/lab-scientist-portal/orders/pending
exports.getPendingOrders = async (req, res) => {
  try {
    const orders = await LabVisit.find({ status: 'ordered' })
      .populate('mother', 'name county subCounty')
      .populate('orderedBy', 'name specialty')
      .sort({ visitDate: -1 });
    res.json(orders);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// GET /api/lab-scientist-portal/orders/completed - recent history, for reference
exports.getCompletedOrders = async (req, res) => {
  try {
    const orders = await LabVisit.find({ status: 'completed' })
      .populate('mother', 'name county subCounty')
      .populate('orderedBy', 'name specialty')
      .sort({ updatedAt: -1 })
      .limit(50);
    res.json(orders);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// PUT /api/lab-scientist-portal/orders/:id - post results against a pending order
exports.fulfillOrder = async (req, res) => {
  try {
    const { tests, notes } = req.body;
    if (!Array.isArray(tests) || !tests.length) return res.status(400).json({ message: 'At least one test result is required' });
    if (!notes || !notes.trim()) return res.status(400).json({ message: 'A note is required' });

    const order = await LabVisit.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Lab order not found' });

    order.tests = tests;
    order.notes = notes.trim();
    order.status = 'completed';
    order.recordedByLabScientist = req.labScientist._id;
    await order.save();

    await reassessMother(order.mother, { io: req.app.get('io'), visitId: order.visit });
    res.json(order);
  } catch (err) { res.status(500).json({ message: err.message }); }
};
