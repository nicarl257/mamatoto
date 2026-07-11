const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['nurse', 'doctor', 'admin', 'super_admin', 'patient'], default: 'nurse' },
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
