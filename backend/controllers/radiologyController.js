const RadiologyOrder = require('../models/RadiologyOrder');

// GET /api/radiology - all scan requests/reports, for the Radiology tab
exports.getAllRadiologyOrders = async (req, res) => {
  try {
    const orders = await RadiologyOrder.find({})
      .populate('mother', 'name county subCounty')
      .populate('orderedBy', 'name specialty')
      .populate('reportedBy', 'name qualification')
      .sort({ requestDate: -1 })
      .limit(500);
    res.json(orders);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// GET /api/radiology/:motherId
exports.getRadiologyOrdersForMother = async (req, res) => {
  try {
    const orders = await RadiologyOrder.find({ mother: req.params.motherId })
      .populate('reportedBy', 'name qualification')
      .sort({ requestDate: -1 });
    res.json(orders);
  } catch (err) { res.status(500).json({ message: err.message }); }
};
