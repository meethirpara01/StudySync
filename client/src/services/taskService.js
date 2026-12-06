import axios from 'axios';

const API_URL = '/api/task-boards';

const getBoard = async (groupId, options = {}) => {
  const response = await axios.get(`${API_URL}/groups/${groupId}`, options);
  return response.data;
};

const updateBoardProfile = async (groupId, updates) => {
  const response = await axios.patch(`${API_URL}/groups/${groupId}`, updates);
  return response.data;
};

const updateWorkflowStatuses = async (groupId, workflowStatuses) => {
  const response = await axios.patch(`${API_URL}/groups/${groupId}/workflow`, {
    workflowStatuses,
  });
  return response.data;
};

const listTasks = async (groupId, options = {}) => {
  const { signal, ...params } = options;
  const response = await axios.get(`${API_URL}/groups/${groupId}/tasks`, {
    params,
    signal,
  });
  return response.data;
};

const getTaskReport = async (groupId, options = {}) => {
  const response = await axios.get(`${API_URL}/groups/${groupId}/reports`, options);
  return response.data;
};

const getBoardSettings = async (groupId) => {
  const response = await axios.get(`${API_URL}/groups/${groupId}/permissions`);
  return response.data;
};

const updateBoardSettings = async (groupId, settings) => {
  const response = await axios.patch(`${API_URL}/groups/${groupId}/permissions`, settings);
  return response.data;
};

const restoreDefaultBoardSettings = async (groupId) => {
  const response = await axios.post(`${API_URL}/groups/${groupId}/permissions/defaults`);
  return response.data;
};

const listNotifications = async (groupId, options = {}) => {
  const response = await axios.get(`${API_URL}/groups/${groupId}/notifications`, options);
  return response.data;
};

const markNotificationRead = async (groupId, notificationId) => {
  const response = await axios.patch(
    `${API_URL}/groups/${groupId}/notifications/${notificationId}/read`
  );
  return response.data;
};

const markAllNotificationsRead = async (groupId) => {
  const response = await axios.post(`${API_URL}/groups/${groupId}/notifications/read-all`);
  return response.data;
};

const listSprints = async (groupId, options = {}) => {
  const response = await axios.get(`${API_URL}/groups/${groupId}/sprints`, options);
  return response.data;
};

const createSprint = async (groupId, sprintData) => {
  const response = await axios.post(`${API_URL}/groups/${groupId}/sprints`, sprintData);
  return response.data;
};

const updateSprint = async (sprintId, updates) => {
  const response = await axios.patch(`${API_URL}/sprints/${sprintId}`, updates);
  return response.data;
};

const startSprint = async (sprintId) => {
  const response = await axios.post(`${API_URL}/sprints/${sprintId}/start`);
  return response.data;
};

const completeSprint = async (sprintId) => {
  const response = await axios.post(`${API_URL}/sprints/${sprintId}/complete`);
  return response.data;
};

const deleteSprint = async (sprintId) => {
  const response = await axios.delete(`${API_URL}/sprints/${sprintId}`);
  return response.data;
};

const createTask = async (groupId, taskData) => {
  const response = await axios.post(`${API_URL}/groups/${groupId}/tasks`, taskData);
  return response.data;
};

const bulkUpdateTasks = async (groupId, updates) => {
  const response = await axios.post(`${API_URL}/groups/${groupId}/tasks/bulk-update`, updates);
  return response.data;
};

const updateTask = async (taskId, updates) => {
  const response = await axios.patch(`${API_URL}/tasks/${taskId}`, updates);
  return response.data;
};

const moveTask = async (taskId, position) => {
  const response = await axios.patch(`${API_URL}/tasks/${taskId}/move`, position);
  return response.data;
};

const moveTaskToBacklog = async (taskId) => {
  const response = await axios.patch(`${API_URL}/tasks/${taskId}/backlog`);
  return response.data;
};

const deleteTask = async (taskId) => {
  const response = await axios.delete(`${API_URL}/tasks/${taskId}`);
  return response.data;
};

const uploadTaskAttachment = async (taskId, file) => {
  const formData = new FormData();
  formData.append('file', file);
  const response = await axios.post(`${API_URL}/tasks/${taskId}/attachments`, formData);
  return response.data;
};

const removeTaskAttachment = async (taskId, fileId) => {
  const response = await axios.delete(`${API_URL}/tasks/${taskId}/attachments/${fileId}`);
  return response.data;
};

const getTask = async (taskId, options = {}) => {
  const response = await axios.get(`${API_URL}/tasks/${taskId}`, options);
  return response.data;
};

const listComments = async (taskId, options = {}) => {
  const { signal, ...params } = options;
  const response = await axios.get(`${API_URL}/tasks/${taskId}/comments`, {
    params,
    signal,
  });
  return response.data;
};

const addComment = async (taskId, body, mentions = []) => {
  const response = await axios.post(`${API_URL}/tasks/${taskId}/comments`, { body, mentions });
  return response.data;
};

const updateComment = async (taskId, commentId, body, mentions = []) => {
  const response = await axios.patch(
    `${API_URL}/tasks/${taskId}/comments/${commentId}`,
    { body, mentions }
  );
  return response.data;
};

const deleteComment = async (taskId, commentId) => {
  const response = await axios.delete(`${API_URL}/tasks/${taskId}/comments/${commentId}`);
  return response.data;
};

const listActivity = async (taskId, options = {}) => {
  const { signal, ...params } = options;
  const response = await axios.get(`${API_URL}/tasks/${taskId}/activity`, {
    params,
    signal,
  });
  return response.data;
};

const taskService = {
  getBoard,
  updateBoardProfile,
  updateWorkflowStatuses,
  listTasks,
  getTaskReport,
  getBoardSettings,
  updateBoardSettings,
  restoreDefaultBoardSettings,
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  listSprints,
  createSprint,
  updateSprint,
  startSprint,
  completeSprint,
  deleteSprint,
  createTask,
  bulkUpdateTasks,
  updateTask,
  moveTask,
  moveTaskToBacklog,
  deleteTask,
  uploadTaskAttachment,
  removeTaskAttachment,
  getTask,
  listComments,
  addComment,
  updateComment,
  deleteComment,
  listActivity,
};

export default taskService;
