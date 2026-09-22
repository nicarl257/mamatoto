const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['nurse', 'doctor', 'admin', 'super_admin', 'patient'], default: 'nurse' },
  nationalId: { type: String },
  phoneNumber: { type: String },
  // Self-signed-up nurses start pending until an admin/super_admin approves
  // them (see nurseController). Accounts created any other way default to
  // approved so this never blocks existing users or non-self-signup roles.
  approvalStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'approved' },
  // Who approved/rejected this account and when - set alongside
  // approvalStatus by staffApprovalController, mirroring StaffRequest's own
  // reviewedBy/reviewedAt so every self-signup decision is traceable the
  // same way regardless of role.
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewedAt: { type: Date },
  // Defaults true because every EXISTING path that creates a User already
  // sets a real password the person chose. The one exception is a self-signed-up
  // nurse (authController.register): the field is only collected once an
  // admin/super_admin has approved them, so that record is created with a
  // random unusable placeholder here and this flipped to false, until
  // PUT /api/auth/password sets a real one and flips it back. Nurses can
  // already sign in via the HW tab (ID + phone) before that - it never
  // checks this account's password at all - so nothing is blocked waiting
  // on it, it's just how the frontend knows whether to prompt for one.
  hasPassword: { type: Boolean, default: true },
  facility: {
    name:   { type: String, default: 'Kapsabet Referral Hospital' },
    county: { type: String, default: 'Nandi' },
    level:  { type: Number, enum: [3, 4, 5, 6], default: 5 },
  },
}, { timestamps: true });

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
