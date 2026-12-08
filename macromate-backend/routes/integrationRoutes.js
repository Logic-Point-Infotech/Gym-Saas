// macromate-backend/routes/integrationRoutes.js
const express = require('express');
const router = express.Router();
const {
  recruitMemberIntegration,
  disassociateMemberIntegration,
  getMemberProfileIntegration,
  getPendingPaymentRequestsIntegration,
  confirmCashPaymentIntegration,
  rejectCashPaymentIntegration
} = require('../controllers/integrationController');
const { registerGym } = require('../controllers/gymRegistrationController');
const { verifyIntegrationApiKey } = require('../middlewares/integrationAuthMiddleware');

// Server-to-Server Gym Registration Endpoint for GymNexus-AI Dashboard (Protected by X-Gym-Registration-Secret)
router.post('/gyms/register', registerGym);

// Server-to-Server Integration Routes matching shared-api.ts (Protected by X-Integration-API-Key)
router.post('/gym/recruit', verifyIntegrationApiKey, recruitMemberIntegration);
router.post('/gym/disassociate', verifyIntegrationApiKey, disassociateMemberIntegration);
router.get('/members/:memberId', verifyIntegrationApiKey, getMemberProfileIntegration);

// Server-to-Server Admin Dashboard Cash Payment Verification Endpoints (Protected by X-Integration-API-Key)
router.get('/payments/pending', verifyIntegrationApiKey, getPendingPaymentRequestsIntegration);
router.post('/payments/confirm', verifyIntegrationApiKey, confirmCashPaymentIntegration);
router.post('/payments/reject', verifyIntegrationApiKey, rejectCashPaymentIntegration);

module.exports = router;
