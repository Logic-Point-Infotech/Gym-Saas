// src/utils/membershipState.js
// Central Membership-State Determination Utility

export const MEMBERSHIP_STATES = {
  NEW_MEMBER: 'new_member',
  FORMER_MEMBER: 'former_member',
  ACTIVE_MEMBER: 'active_member',
  PENDING_REGISTRATION: 'pending_registration',
};

export const CLIENT_ACCOUNT_STATES = {
  MEMBERSHIP_INACTIVE: 'membership_inactive',
  ACTIVE_WITH_TRAINER_UNASSIGNED: 'active_with_trainer_unassigned',
  ACTIVE_WITH_TRAINER_ASSIGNED: 'active_with_trainer_assigned',
  ACTIVE_WITHOUT_TRAINER: 'active_without_trainer',
};

/**
 * Derives the exact client membership state based on user, live membership, and history data.
 * @param {Object} user - User object from AuthContext/getProfile
 * @param {Object} membership - Live membership object from getCurrentMembership
 * @param {Object} history - Member history object from getMemberHistory
 * @returns {string} MEMBERSHIP_STATES
 */
export const getMembershipStatus = (user, membership, history) => {
  const isGymLinked = !!(user?.gym_id || membership?.gym_id);
  const isActiveMembership = membership && String(membership.status).toLowerCase() === 'active';

  if (isGymLinked && isActiveMembership) {
    return MEMBERSHIP_STATES.ACTIVE_MEMBER;
  }

  // Check if historical records exist (former member vs new member)
  const hasPastMemberships = Array.isArray(history?.memberships) && history.memberships.length > 0;
  const hasPastTrainers = Array.isArray(history?.trainer_history) && history.trainer_history.length > 0;
  const hasPastWorkouts = Array.isArray(history?.workout_history) && history.workout_history.length > 0;

  if (hasPastMemberships || hasPastTrainers || hasPastWorkouts) {
    return MEMBERSHIP_STATES.FORMER_MEMBER;
  }

  return MEMBERSHIP_STATES.NEW_MEMBER;
};

/**
 * Derives the exact client account state across the 4 required business situations:
 * 1. Membership inactive.
 * 2. Membership active, selected membership with trainer, but trainer not assigned yet.
 * 3. Membership active, selected membership with trainer, and trainer assigned.
 * 4. Membership active, selected membership without trainer.
 *
 * @param {Object} user - User object from AuthContext/getProfile
 * @param {Object} membership - Live membership object from getCurrentMembership
 * @param {Object} profile - User profile object from getProfile
 * @returns {string} CLIENT_ACCOUNT_STATES
 */
export const getClientAccountState = (user, membership, profile) => {
  const isActiveMembership = membership && String(membership.status).toLowerCase() === 'active';

  // Determine whether a trainer is actually assigned to this client
  const hasAssignedTrainer = !!(
    profile?.trainer_name ||
    profile?.trainerName ||
    membership?.trainer_name ||
    membership?.trainerName ||
    user?.trainer_name
  );

  // Unlock trainer connection for no-gym clients recruited directly by a trainer via unique ID
  const hasNoGym = !(profile?.gym_id || user?.gym_id || membership?.gym_id);
  if (!isActiveMembership) {
    if (hasNoGym && hasAssignedTrainer) {
      return CLIENT_ACCOUNT_STATES.ACTIVE_WITH_TRAINER_ASSIGNED;
    }
    return CLIENT_ACCOUNT_STATES.MEMBERSHIP_INACTIVE;
  }

  // Determine whether the selected membership option includes personal trainer
  const includesTrainer = membership.includes_trainer === true ||
                          membership.includesTrainer === true ||
                          membership.includes_trainer === 1 ||
                          membership.includes_trainer === 'true';

  if (includesTrainer) {
    if (hasAssignedTrainer) {
      return CLIENT_ACCOUNT_STATES.ACTIVE_WITH_TRAINER_ASSIGNED;
    }
    return CLIENT_ACCOUNT_STATES.ACTIVE_WITH_TRAINER_UNASSIGNED;
  }

  // Also show assigned outside trainer on a no-trainer membership if recruited by ID
  if (hasAssignedTrainer) {
    return CLIENT_ACCOUNT_STATES.ACTIVE_WITH_TRAINER_ASSIGNED;
  }

  return CLIENT_ACCOUNT_STATES.ACTIVE_WITHOUT_TRAINER;
};
