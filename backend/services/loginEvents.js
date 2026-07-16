const LoginEvent = require('../models/LoginEvent');

// Records a staff/nurse login and notifies any connected super_admin via
// the 'login_event' room broadcast (see server.js's join_super_admin_room).
// Swallows its own errors so a logging hiccup never breaks an actual login.
async function recordLogin(user, method, io) {
  try {
    const event = await LoginEvent.create({ user: user._id, method });
    if (io) {
      io.to('super_admins').emit('login_event', {
        _id: event._id,
        user: { _id: user._id, name: user.name, role: user.role },
        method,
        createdAt: event.createdAt,
      });
    }
  } catch (err) {
    console.error('recordLogin failed:', err.message);
  }
}

module.exports = { recordLogin };
