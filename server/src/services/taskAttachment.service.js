const crypto = require('node:crypto');
const mongoose = require('mongoose');
const taskService = require('./task.service');
const taskRepository = require('../repositories/task.repository');
const { detectImageType } = require('./whiteboardImage.service');

const maxAttachmentSize = 10 * 1024 * 1024;
const allowedTypes = new Set([
  'application/pdf',
  'image/gif',
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const fileExtensions = {
  'application/pdf': '.pdf',
  'image/gif': '.gif',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const getBucket = () => {
  if (!mongoose.connection.db) {
    throw new Error('Task attachment storage is not available before MongoDB connects');
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: 'taskAttachments',
  });
};

const detectContentType = (buffer) => {
  const imageType = detectImageType(buffer);
  if (imageType) return imageType;
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }
  return null;
};

const sanitizeName = (name, contentType) => {
  const basename = String(name || '')
    .split(/[\\/]/)
    .pop()
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 120);
  const safeName = basename || 'attachment';
  if (!contentType || !fileExtensions[contentType]) return safeName;
  const extension = fileExtensions[contentType];
  const baseName = safeName.replace(/\.[^.]*$/, '').slice(0, 120 - extension.length) || 'attachment';
  return `${baseName}${extension}`;
};

class TaskAttachmentService {
  async upload(taskId, userId, file) {
    const { task, access } = await taskService.getAuthorizedTaskContext(taskId, userId);
    if (!access.permissions.canUploadAttachment) {
      throw createError('You cannot upload attachments to this ticket', 403);
    }
    if ((task.attachments || []).length >= 20) {
      throw createError('Tickets can have up to 20 attachments', 409);
    }
    if (!file?.buffer?.length) throw createError('Choose a file to upload', 400);
    if (file.buffer.length > maxAttachmentSize) throw createError('Attachments must be 10 MB or smaller', 413);

    const contentType = detectContentType(file.buffer);
    if (!contentType || !allowedTypes.has(contentType) || file.mimetype !== contentType) {
      throw createError('Only valid PDF, PNG, JPEG, WebP, or GIF files are allowed', 400);
    }

    const name = sanitizeName(file.originalname, contentType);
    const bucket = getBucket();
    const uploadStream = bucket.openUploadStream(`task-${crypto.randomUUID()}`, {
      metadata: {
        taskId: String(task._id),
        boardId: String(task.boardId),
        groupId: String(task.groupId),
        uploadedBy: String(userId),
        contentType,
        name,
      },
    });
    const fileId = await new Promise((resolve, reject) => {
      uploadStream.once('error', reject);
      uploadStream.once('finish', () => resolve(uploadStream.id));
      uploadStream.end(file.buffer);
    });
    const attachment = {
      name,
      url: `/api/task-boards/tasks/${task._id}/attachments/${fileId}`,
      fileId: fileId.toString(),
      contentType,
      size: file.buffer.length,
      uploadedBy: userId,
      uploadedAt: new Date(),
    };

    let updatedTask;
    try {
      updatedTask = await taskRepository.addTaskAttachment(task.boardId, task._id, attachment);
      if (!updatedTask) throw createError('Ticket not found', 404);
    } catch (error) {
      try {
        await bucket.delete(fileId);
      } catch (cleanupError) {
        throw new AggregateError([error, cleanupError], 'Could not save or clean up the task attachment');
      }
      throw error;
    }

    await taskService.recordActivity(task, userId, 'attachment_added', [{
      field: 'attachment',
      fromValue: '',
      toValue: name,
    }]);
    return { attachment, task: updatedTask };
  }

  async remove(taskId, fileId, userId) {
    const { task, access } = await taskService.getAuthorizedTaskContext(taskId, userId);
    if (!access.permissions.canUploadAttachment && !access.permissions.canDeleteAnyTicket) {
      throw createError('You cannot remove ticket attachments', 403);
    }
    const attachment = task.attachments?.find((item) => item.fileId === fileId);
    if (!attachment) throw createError('Attachment not found', 404);
    const isUploader = String(attachment.uploadedBy) === String(userId);
    if (!isUploader && !access.permissions.canDeleteAnyTicket) {
      throw createError('Only the uploader or a ticket manager can remove this attachment', 403);
    }
    if (!mongoose.isObjectIdOrHexString(fileId)) throw createError('Attachment not found', 404);

    const updatedTask = await taskRepository.removeTaskAttachment(task.boardId, task._id, fileId);
    if (!updatedTask) throw createError('Attachment not found', 404);
    await getBucket().delete(new mongoose.Types.ObjectId(fileId));
    await taskService.recordActivity(task, userId, 'attachment_removed', [{
      field: 'attachment',
      fromValue: attachment.name,
      toValue: '',
    }]);
    return { attachment, task: updatedTask };
  }

  async openForTask(taskId, fileId, userId) {
    const { task } = await taskService.getAuthorizedTaskContext(taskId, userId);
    if (!mongoose.isObjectIdOrHexString(fileId)) throw createError('Attachment not found', 404);
    const attachment = task.attachments?.find((item) => item.fileId === fileId);
    if (!attachment) throw createError('Attachment not found', 404);

    const bucket = getBucket();
    const file = await bucket.find({
      _id: new mongoose.Types.ObjectId(fileId),
      'metadata.taskId': String(task._id),
      'metadata.groupId': String(task.groupId),
    }).next();
    if (!file || !allowedTypes.has(file.metadata?.contentType) ||
      file.metadata.contentType !== attachment.contentType) {
      throw createError('Attachment not found', 404);
    }
    return { file, stream: bucket.openDownloadStream(file._id) };
  }
}

module.exports = {
  maxAttachmentSize,
  allowedTypes,
  detectContentType,
  sanitizeName,
  service: new TaskAttachmentService(),
};
