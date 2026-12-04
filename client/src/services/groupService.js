import axios from 'axios';

const API_URL = '/api/groups';

const createGroup = async (groupData) => {
  const response = await axios.post(API_URL, groupData);
  return response.data;
};

const getAllGroups = async () => {
  const response = await axios.get(API_URL);
  return response.data;
};

const getUserGroups = async () => {
  const response = await axios.get(`${API_URL}/my-groups`);
  return response.data;
};

const getGroupById = async (groupId) => {
  const response = await axios.get(`${API_URL}/${groupId}`);
  return response.data;
};

const requestToJoinGroup = async (groupId) => {
  const response = await axios.post(`${API_URL}/${groupId}/join-request`);
  return response.data;
};

const reviewJoinRequest = async ({ groupId, userId, status }) => {
  const response = await axios.post(`${API_URL}/${groupId}/join-requests/${userId}/${status}`);
  return response.data;
};

const approveJoinRequest = async (groupId, userId) =>
  reviewJoinRequest({ groupId, userId, status: 'approved' });

const rejectJoinRequest = async (groupId, userId) =>
  reviewJoinRequest({ groupId, userId, status: 'rejected' });

const acceptInvite = async (groupId) => {
  const response = await axios.post(`${API_URL}/${groupId}/accept-invite`);
  return response.data;
};

const declineInvite = async (groupId) => {
  const response = await axios.post(`${API_URL}/${groupId}/decline-invite`);
  return response.data;
};

const leaveGroup = async (groupId, options = {}) => {
  const response = await axios.post(`${API_URL}/${groupId}/leave`, options);
  return response.data;
};

const groupService = {
  createGroup,
  getAllGroups,
  getUserGroups,
  getGroupById,
  requestToJoinGroup,
  reviewJoinRequest,
  approveJoinRequest,
  rejectJoinRequest,
  acceptInvite,
  declineInvite,
  leaveGroup,
};

export default groupService;
