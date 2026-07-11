const CommunityHealthWorker = require('../models/CommunityHealthWorker');

exports.getCHWs = async (req, res) => {
  try {
    const filter = {};
    if (req.query.subCounty) filter.subCounty = new RegExp(`^${req.query.subCounty}$`, 'i');
    if (req.query.county)    filter.county    = new RegExp(`^${req.query.county}$`, 'i');
    const chws = await CommunityHealthWorker.find(filter).sort('name');
    res.json(chws);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

exports.createCHW = async (req, res) => {
  try {
    const chw = await CommunityHealthWorker.create(req.body);
    res.status(201).json(chw);
  } catch (err) { res.status(400).json({ message: err.message }); }
};

exports.updateCHW = async (req, res) => {
  try {
    const chw = await CommunityHealthWorker.findById(req.params.id);
    if (!chw) return res.status(404).json({ message: 'Community health worker not found' });
    const allowed = ['name', 'nationalId', 'phone', 'county', 'subCounty'];
    const update = {};
    allowed.forEach((key) => { if (req.body[key] !== undefined) update[key] = req.body[key]; });
    chw.set(update);
    await chw.save();
    res.json(chw);
  } catch (err) { res.status(400).json({ message: err.message }); }
};

exports.deleteCHW = async (req, res) => {
  try {
    await CommunityHealthWorker.findByIdAndDelete(req.params.id);
    res.json({ message: 'CHW removed' });
  } catch (err) { res.status(500).json({ message: err.message }); }
};
