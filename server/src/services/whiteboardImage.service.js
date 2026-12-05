const crypto = require('node:crypto');
const path = require('node:path');
const mongoose = require('mongoose');
const whiteboardService = require('./whiteboard.service');

const maxImageSize = 5 * 1024 * 1024;
const allowedImageTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const detectImageType = (buffer) => {
  if (buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return 'image/png';
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (buffer.length >= 6 &&
    ['GIF87a', 'GIF89a'].includes(buffer.subarray(0, 6).toString('ascii'))) {
    return 'image/gif';
  }
  if (buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp';
  }
  return null;
};

const getBucket = () => {
  if (!mongoose.connection.db) {
    throw new Error('Image storage is not available before MongoDB connects');
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: 'whiteboardImages',
  });
};

class WhiteboardImageService {
  async upload(groupId, userId, file) {
    await whiteboardService.authorizeGroup(groupId, userId);

    if (!file?.buffer || file.buffer.length === 0) {
      throw createError('Choose an image to upload', 400);
    }
    if (file.buffer.length > maxImageSize) {
      throw createError('Images must be 5 MB or smaller', 413);
    }

    const detectedType = detectImageType(file.buffer);
    if (!detectedType || !allowedImageTypes.has(detectedType) || file.mimetype !== detectedType) {
      throw createError('Only valid PNG, JPEG, WebP, or GIF images are allowed', 400);
    }

    const whiteboard = await whiteboardService.getOrCreateForGroup(groupId, userId);
    const bucket = getBucket();
    const originalName = path.basename(file.originalname || 'image')
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .slice(0, 120);
    const uploadStream = bucket.openUploadStream(`whiteboard-${crypto.randomUUID()}`, {
      metadata: {
        groupId: String(groupId),
        whiteboardId: String(whiteboard._id),
        uploadedBy: String(userId),
        contentType: detectedType,
        originalName,
      },
    });

    const fileId = await new Promise((resolve, reject) => {
      uploadStream.once('error', reject);
      uploadStream.once('finish', () => resolve(uploadStream.id));
      uploadStream.end(file.buffer);
    });

    return {
      fileId: fileId.toString(),
      src: `/api/whiteboards/${groupId}/images/${fileId}`,
      contentType: detectedType,
      originalName,
    };
  }

  async openForGroup(groupId, userId, fileId) {
    await whiteboardService.authorizeGroup(groupId, userId);
    if (!mongoose.isObjectIdOrHexString(fileId)) {
      throw createError('Whiteboard image not found', 404);
    }

    const bucket = getBucket();
    const file = await bucket.find({
      _id: new mongoose.Types.ObjectId(fileId),
      'metadata.groupId': String(groupId),
    }).next();

    if (!file || !allowedImageTypes.has(file.metadata?.contentType)) {
      throw createError('Whiteboard image not found', 404);
    }

    return { file, stream: bucket.openDownloadStream(file._id) };
  }
}

module.exports = {
  maxImageSize,
  allowedImageTypes,
  detectImageType,
  service: new WhiteboardImageService(),
};
