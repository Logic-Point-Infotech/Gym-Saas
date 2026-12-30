// src/api/membershipApi.js
import client from './client';

export const getAvailableGyms = async ({ city = '', search = '' } = {}) => {
  const parts = [];
  if (city && city !== 'All') parts.push(`city=${encodeURIComponent(city)}`);
  if (search) parts.push(`search=${encodeURIComponent(search)}`);
  const qs = parts.length ? `?${parts.join('&')}` : '';
  const response = await client.get(`/memberships/gyms${qs}`);
  return response.data;
};

export const joinGymApi = async (gymId) => {
  const response = await client.post('/memberships/join-gym', { gym_id: gymId });
  return response.data;
};

export const getMembershipPlans = async (gymId) => {
  const qs = gymId ? `?gym_id=${encodeURIComponent(gymId)}` : '';
  const response = await client.get(`/memberships/plans${qs}`);
  return response.data;
};

export const getCurrentMembership = async () => {
  const response = await client.get('/memberships/current');
  return response.data;
};

export const selectMembershipApi = async (selectionData) => {
  const response = await client.post('/memberships/select', selectionData);
  return response.data;
};

export const createCashPaymentRequestApi = async (requestData) => {
  const response = await client.post('/memberships/cash-request', requestData);
  return response.data;
};

export const getPaymentStatusApi = async () => {
  const response = await client.get('/memberships/payment-status');
  return response.data;
};
