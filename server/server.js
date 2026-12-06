const http = require('http');
const app = require('./src/app');
const connectDB = require('./src/config/db');
const { initSocket } = require('./src/config/socket');
const logger = require('./src/utils/logger');
const taskNotificationService = require('./src/services/taskNotification.service');

const PORT = process.env.PORT || 3000;

// Connect to Database
connectDB();

// Create HTTP server
const server = http.createServer(app);

// Initialize Socket.io
initSocket(server);

const runDeadlineNotificationSweep = async () => {
  try {
    const notifications = await taskNotificationService.processDeadlineNotifications();
    taskNotificationService.emitNotifications(notifications);
  } catch (error) {
    logger.error('Failed to process task deadline notifications', { error });
  }
};

const deadlineSweepTimer = setInterval(runDeadlineNotificationSweep, 60 * 60 * 1000);
deadlineSweepTimer.unref();
setTimeout(runDeadlineNotificationSweep, 60 * 1000).unref();

server.listen(PORT, () => {
  logger.info(`Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
});
