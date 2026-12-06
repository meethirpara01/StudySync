const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const dotenv = require('dotenv');
const path = require('path');
const corsOptions = require('./config/cors');
const { errorHandler, notFound } = require('./middlewares/error.middleware');

dotenv.config();

const app = express();

app.use(cors(corsOptions));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Serve static files from public folder
app.use(express.static(path.join(__dirname, '../public')));

// Routes
const authRoutes = require('./routes/auth.routes');
const studyGroupRoutes = require('./routes/studyGroup.routes');
const messageRoutes = require('./routes/message.routes');
const aiRoutes = require('./routes/ai.routes');
const whiteboardRoutes = require('./routes/whiteboard.routes');
const taskRoutes = require('./routes/task.routes');

app.get('/', (req, res) => {
  res.send('StudySync API is running...');
});

app.use('/api/auth', authRoutes);
app.use('/api/groups', studyGroupRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/whiteboards', whiteboardRoutes);
app.use('/api/task-boards', taskRoutes);

// Error Middleware (for API routes)
app.use(notFound);

// Serve React app for all non-API routes (fallback for client-side routing)
app.use((req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Error Handler
app.use(errorHandler);

module.exports = app;
