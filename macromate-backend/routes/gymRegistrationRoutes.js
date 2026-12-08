// macromate-backend/routes/gymRegistrationRoutes.js
const express = require('express');
const router = express.Router();
const { registerGym } = require('../controllers/gymRegistrationController');

// Server-to-Server Gym Registration Route for GymNexus-AI Owner Dashboard
router.post('/register', registerGym);

module.exports = router;
