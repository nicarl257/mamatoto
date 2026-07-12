// GET /api/clinician-auth/me
exports.getMe = async (req, res) => {
  res.json(req.clinician);
};
