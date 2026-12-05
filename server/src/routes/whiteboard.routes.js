const express = require('express');
const multer = require('multer');
const router = express.Router();
const {
  createWhiteboard,
  getWhiteboard,
  updateWhiteboard,
  uploadWhiteboardImage,
  getWhiteboardImage,
} = require('../controllers/whiteboard.controller');
const { protect } = require('../middlewares/auth.middleware');
const asyncHandler = require('../utils/asyncHandler');
const whiteboardService = require('../services/whiteboard.service');
const { allowedImageTypes, maxImageSize } = require('../services/whiteboardImage.service');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxImageSize, files: 1 },
  fileFilter: (req, file, callback) => {
    if (!allowedImageTypes.has(file.mimetype)) {
      callback(new Error('Only PNG, JPEG, WebP, or GIF images are allowed'));
      return;
    }
    callback(null, true);
  },
});

const authorizeGroupMember = asyncHandler(async (req, res, next) => {
  await whiteboardService.authorizeGroup(req.params.groupId, req.user._id);
  next();
});

const parseImageUpload = (req, res, next) => {
  upload.single('image')(req, res, (error) => {
    if (!error) {
      next();
      return;
    }
    const statusCode = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    res.status(statusCode).json({ success: false, message: error.message });
  });
};

router.post('/:groupId/images', protect, authorizeGroupMember, parseImageUpload, uploadWhiteboardImage);
router.get('/:groupId/images/:fileId', protect, getWhiteboardImage);

router.route('/:groupId')
  .get(protect, getWhiteboard)
  .post(protect, createWhiteboard)
  .patch(protect, updateWhiteboard);

module.exports = router;
