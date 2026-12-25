// src/api/authApi.js
import client from './client';

export const registerUser = async (userData) => {
  const isTrainer = userData?.role === 'trainer' || userData?.role === 'TRAINER';
  const endpoint = isTrainer ? '/auth/trainer/register' : '/auth/client/register';
  const response = await client.post(endpoint, userData);
  return response.data;
};

export const loginUser = async (member_id_or_email, password, portal_role) => {
  const isTrainer = portal_role === 'trainer' || portal_role === 'TRAINER';
  const endpoint = isTrainer ? '/auth/trainer/login' : '/auth/client/login';
  const response = await client.post(endpoint, {
    member_id: member_id_or_email,
    email: member_id_or_email,
    password,
  });
  return response.data;
};

export const getMe = async () => {
  const response = await client.get('/auth/me');
  return response.data;
};

export const forgotPasswordApi = async (email) => {
  const response = await client.post('/auth/forgot-password', { email });
  return response.data;
};

export const resetPasswordApi = async (email, token, new_password) => {
  const response = await client.post('/auth/reset-password', { email, token, new_password });
  return response.data;
};

export const changePasswordApi = async (current_password, new_password) => {
  const response = await client.post('/auth/change-password', { current_password, new_password });
  return response.data;
};

export const deleteAccountApi = async (password) => {
  const response = await client.post('/auth/account/delete', { password });
  return response.data;
};

export const verifyEmailApi = async (email, code) => {
  const response = await client.post('/auth/verify-email', { email, code });
  return response.data;
};

export const completeOnboardingApi = async (onboardingData) => {
  const response = await client.post('/auth/onboarding', onboardingData);
  return response.data;
};
