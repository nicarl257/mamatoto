// GET /api/radiologist-auth/me
exports.getMe = async (req, res) => {
  res.json(req.radiologist);
};
