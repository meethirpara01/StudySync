const asyncHandler = require('../utils/asyncHandler');
const whiteboardService = require('../services/whiteboard.service');
const { service: whiteboardImageService } = require('../services/whiteboardImage.service');
const { getIO } = require('../config/socket');

const createWhiteboard = asyncHandler(async (req, res) => {
  const whiteboard = await whiteboardService.getOrCreateForGroup(
    req.params.groupId,
    req.user._id
  );
  res.status(200).json(whiteboard);
});

const getWhiteboard = asyncHandler(async (req, res) => {
  const whiteboard = await whiteboardService.getForGroup(
    req.params.groupId,
    req.user._id
  );
  res.status(200).json(whiteboard);
});

const updateWhiteboard = asyncHandler(async (req, res) => {
  const whiteboard = await whiteboardService.updateTitle(
    req.params.groupId,
    req.user._id,
    req.body.title
  );
  getIO().to(`whiteboard_${req.params.groupId}`).emit('whiteboard:title', whiteboard);
  res.status(200).json(whiteboard);
});

const uploadWhiteboardImage = asyncHandler(async (req, res) => {
  const image = await whiteboardImageService.upload(
    req.params.groupId,
    req.user._id,
    req.file
  );
  res.status(201).json(image);
});

const getWhiteboardImage = asyncHandler(async (req, res, next) => {
  const { file, stream } = await whiteboardImageService.openForGroup(
    req.params.groupId,
    req.user._id,
    req.params.fileId
  );
  res.set({
    'Content-Type': file.metadata.contentType,
    'Content-Length': file.length,
    'Content-Disposition': 'inline',
    'Cache-Control': 'private, max-age=300',
    'X-Content-Type-Options': 'nosniff',
  });
  stream.on('error', (error) => {
    if (res.headersSent) {
      res.destroy(error);
      return;
    }
    next(error);
  });
  stream.pipe(res);
});

module.exports = {
  createWhiteboard,
  getWhiteboard,
  updateWhiteboard,
  uploadWhiteboardImage,
  getWhiteboardImage,
};
