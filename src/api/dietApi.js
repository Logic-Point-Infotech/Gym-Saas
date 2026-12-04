// src/api/dietApi.js
import client from './client';

export const getDietPlanApi = async () => {
  const response = await client.get('/diet/plan');
  return response.data;
};

export const publishDietPlanApi = async (planData) => {
  const response = await client.post('/diet/plan', planData);
  return response.data;
};
