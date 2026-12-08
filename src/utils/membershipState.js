// src/utils/membershipState.js
// Central Membership-State Determination Utility

export const MEMBERSHIP_STATES = {
  NEW_MEMBER: 'new_member',
  FORMER_MEMBER: 'former_member',
  ACTIVE_MEMBER: 'active_member',
  PENDING_REGISTRATION: 'pending_registration',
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
  const isActiveMembership = membership && membership.status === 'active';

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
