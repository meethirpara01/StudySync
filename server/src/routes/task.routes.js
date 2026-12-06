const express = require('express');
const multer = require('multer');
const {
  getTaskBoard,
  updateBoardProfile,
  updateWorkflowStatuses,
  listTasks,
  bulkUpdateTasks,
  getTaskReport,
  getBoardSettings,
  updateBoardSettings,
  restoreDefaultBoardSettings,
  listTaskNotifications,
  markTaskNotificationRead,
  markAllTaskNotificationsRead,
  listSprints,
  createSprint,
  updateSprint,
  startSprint,
  completeSprint,
  deleteSprint,
  createTask,
  getTask,
  updateTask,
  moveTask,
  moveTaskToBacklog,
  deleteTask,
  uploadTaskAttachment,
  removeTaskAttachment,
  getTaskAttachment,
  listTaskComments,
  createTaskComment,
  updateTaskComment,
  deleteTaskComment,
  listTaskActivity,
} = require('../controllers/task.controller');
const { protect } = require('../middlewares/auth.middleware');
const { allowedTypes, maxAttachmentSize } = require('../services/taskAttachment.service');

const router = express.Router();
const attachmentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxAttachmentSize, files: 1 },
  fileFilter: (req, file, callback) => {
    if (!allowedTypes.has(file.mimetype)) {
      callback(new Error('Only PDF, PNG, JPEG, WebP, or GIF files are allowed'));
      return;
    }
    callback(null, true);
  },
});

const parseAttachmentUpload = (req, res, next) => {
  attachmentUpload.single('file')(req, res, (error) => {
    if (!error) {
      next();
      return;
    }
    const statusCode = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    res.status(statusCode).json({ success: false, message: error.message });
  });
};

router.get('/groups/:groupId', protect, getTaskBoard);
router.patch('/groups/:groupId', protect, updateBoardProfile);
router.patch('/groups/:groupId/workflow', protect, updateWorkflowStatuses);
router.route('/groups/:groupId/permissions')
  .get(protect, getBoardSettings)
  .patch(protect, updateBoardSettings);
router.post('/groups/:groupId/permissions/defaults', protect, restoreDefaultBoardSettings);
router.get('/groups/:groupId/notifications', protect, listTaskNotifications);
router.post('/groups/:groupId/notifications/read-all', protect, markAllTaskNotificationsRead);
router.patch('/groups/:groupId/notifications/:notificationId/read', protect, markTaskNotificationRead);
router.get('/groups/:groupId/reports', protect, getTaskReport);
router.route('/groups/:groupId/sprints')
  .get(protect, listSprints)
  .post(protect, createSprint);
router.route('/sprints/:sprintId')
  .patch(protect, updateSprint)
  .delete(protect, deleteSprint);
router.post('/sprints/:sprintId/start', protect, startSprint);
router.post('/sprints/:sprintId/complete', protect, completeSprint);
router.route('/groups/:groupId/tasks')
  .get(protect, listTasks)
  .post(protect, createTask);
router.post('/groups/:groupId/tasks/bulk-update', protect, bulkUpdateTasks);
router.route('/tasks/:taskId')
  .get(protect, getTask)
  .patch(protect, updateTask)
  .delete(protect, deleteTask);
router.patch('/tasks/:taskId/move', protect, moveTask);
router.patch('/tasks/:taskId/backlog', protect, moveTaskToBacklog);
router.post('/tasks/:taskId/attachments', protect, parseAttachmentUpload, uploadTaskAttachment);
router.delete('/tasks/:taskId/attachments/:fileId', protect, removeTaskAttachment);
router.get('/tasks/:taskId/attachments/:fileId', protect, getTaskAttachment);
router.route('/tasks/:taskId/comments')
  .get(protect, listTaskComments)
  .post(protect, createTaskComment);
router.patch('/tasks/:taskId/comments/:commentId', protect, updateTaskComment);
router.delete('/tasks/:taskId/comments/:commentId', protect, deleteTaskComment);
router.get('/tasks/:taskId/activity', protect, listTaskActivity);

module.exports = router;
