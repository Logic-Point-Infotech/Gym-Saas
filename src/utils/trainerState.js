// src/utils/trainerState.js
// Central Trainer Recruitment-State Determination Utility

export const TRAINER_STATES = {
  NEVER_RECRUITED: 'never_recruited',
  FORMER_TRAINER: 'former_trainer',
  ACTIVE_TRAINER: 'active_trainer',
  PENDING_RECRUITMENT: 'pending_recruitment',
};

/**
 * Derives the exact trainer recruitment state based on authenticated user and historical gym records.
 * @param {Object} user - User object from AuthContext / session
 * @param {Object} history - Trainer history object from /api/trainer/history/:id
 * @returns {string} TRAINER_STATES
 */
export const getTrainerStatus = (user, history) => {
  const isGymAssociated = !!user?.gym_id;

  if (isGymAssociated) {
    return TRAINER_STATES.ACTIVE_TRAINER;
  }

  const hasPastGyms = Array.isArray(history?.gym_history) && history.gym_history.length > 0;
  const hasPastAllocations = Array.isArray(history?.past_allocations) && history.past_allocations.length > 0;

  if (hasPastGyms || hasPastAllocations) {
    return TRAINER_STATES.FORMER_TRAINER;
  }

  return TRAINER_STATES.NEVER_RECRUITED;
};
