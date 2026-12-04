// src/api/authApi.js
import client from './client';

export const registerUser = async (userData) => {
  const response = await client.post('/auth/register', userData);
  return response.data;
};

export const loginUser = async (member_id_or_email, password, portal_role) => {
  const response = await client.post('/auth/login', {
    member_id: member_id_or_email,
    email: member_id_or_email,
    password,
    portal_role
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

export const verifyEmailApi = async (email, code) => {
  const response = await client.post('/auth/verify-email', { email, code });
  return response.data;
};

export const completeOnboardingApi = async (onboardingData) => {
  const response = await client.post('/auth/onboarding', onboardingData);
  return response.data;
};
