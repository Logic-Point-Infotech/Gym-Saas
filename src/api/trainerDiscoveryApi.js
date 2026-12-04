// src/api/trainerDiscoveryApi.js
import client from './client';

export const getTrainersApi = async (search = '', specialization = '') => {
  let url = '/trainers';
  const params = [];
  if (search) params.push(`search=${encodeURIComponent(search)}`);
  if (specialization) params.push(`specialization=${encodeURIComponent(specialization)}`);
  if (params.length > 0) url += `?${params.join('&')}`;

  const response = await client.get(url);
  return response.data;
};

export const getTrainerByIdApi = async (id) => {
  const response = await client.get(`/trainers/${id}`);
  return response.data;
};

export const requestTrainerAssignmentApi = async (trainerId) => {
  const response = await client.post(`/trainers/${trainerId}/request`);
  return response.data;
};
