const Whiteboard = require('../models/whiteboard.model');
const WhiteboardElement = require('../models/whiteboardElement.model');
const WhiteboardOperation = require('../models/whiteboardOperation.model');

class WhiteboardRepository {
  async findByGroupId(groupId) {
    return await Whiteboard.findOne({ groupId }).populate('createdBy', 'name');
  }

  async createForGroup(groupId, userId) {
    try {
      return await Whiteboard.findOneAndUpdate(
        { groupId },
        { $setOnInsert: { groupId, createdBy: userId } },
        {
          returnDocument: 'after',
          upsert: true,
          runValidators: true,
          setDefaultsOnInsert: true,
        }
      ).populate('createdBy', 'name');
    } catch (error) {
      if (error.code !== 11000) {
        throw error;
      }

      const existingBoard = await this.findByGroupId(groupId);
      if (existingBoard) {
        return existingBoard;
      }

      throw error;
    }
  }

  async updateTitle(groupId, title) {
    return await Whiteboard.findOneAndUpdate(
      { groupId },
      { $set: { title } },
      { returnDocument: 'after', runValidators: true }
    ).populate('createdBy', 'name');
  }

  async findElements(whiteboardId) {
    return await WhiteboardElement.find({ whiteboardId, isDeleted: false })
      .sort({ createdAt: 1, _id: 1 })
      .lean();
  }

  async findElement(whiteboardId, elementId) {
    return await WhiteboardElement.findOne({ whiteboardId, elementId }).lean();
  }

  async createElement(elementData) {
    return await WhiteboardElement.create(elementData);
  }

  async updateElement(whiteboardId, elementId, baseVersion, updates) {
    return await WhiteboardElement.findOneAndUpdate(
      { whiteboardId, elementId, version: baseVersion },
      { $set: updates, $inc: { version: 1 } },
      { returnDocument: 'after', runValidators: true }
    ).lean();
  }

  async incrementBoardVersion(whiteboardId) {
    return await Whiteboard.findByIdAndUpdate(
      whiteboardId,
      { $inc: { version: 1 } },
      { returnDocument: 'after' }
    ).lean();
  }

  async findOperation(whiteboardId, operationId) {
    return await WhiteboardOperation.findOne({ whiteboardId, operationId }).lean();
  }

  async createOperation(operationData) {
    return await WhiteboardOperation.create(operationData);
  }

  async updateOperation(whiteboardId, operationId, updates, condition = {}) {
    return await WhiteboardOperation.findOneAndUpdate(
      { whiteboardId, operationId, ...condition },
      { $set: updates },
      { returnDocument: 'after', runValidators: true }
    ).lean();
  }

  async findUserOperations(whiteboardId, userId, limit = 100) {
    return await WhiteboardOperation.find({ whiteboardId, userId })
      .sort({ boardVersion: -1 })
      .limit(limit)
      .lean();
  }
}

module.exports = new WhiteboardRepository();
