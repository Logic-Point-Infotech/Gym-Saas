// src/api/membershipApi.js
import client from './client';

export const getMembershipPlans = async () => {
  const response = await client.get('/memberships/plans');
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
