// GET /api/lab-scientist-auth/me
exports.getMe = async (req, res) => {
  res.json(req.labScientist);
};
