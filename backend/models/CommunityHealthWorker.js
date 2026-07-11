const mongoose = require('mongoose');

const chwSchema = new mongoose.Schema({
  name:       { type: String, required: true },
  nationalId: { type: String },
  phone:      { type: String, required: true },
  subCounty:  { type: String, required: true },
  county:     { type: String },
}, { timestamps: true });

module.exports = mongoose.model('CommunityHealthWorker', chwSchema);
