// macromate-backend/middlewares/authMiddleware.js
const jwt = require('jsonwebtoken');

const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const secret = process.env.JWT_SECRET;
      if (!secret) {
        console.error('Fatal Auth Error: JWT_SECRET environment variable is missing.');
        return res.status(500).json({ message: 'Server configuration error' });
      }
      const decoded = jwt.verify(token, secret);
      req.user = {
        id: decoded.id,
        role: decoded.role,
        member_id: decoded.member_id,
        gym_id: decoded.gym_id || null,
      };
      return next();
    } catch (error) {
      console.error('JWT error:', error.message);
      return res.status(401).json({ message: 'Not authorized, token failed' });
    }
  }

  if (!token) {
    return res.status(401).json({ message: 'Not authorized, no token' });
  }
};

module.exports = { protect };
