const StudyGroup = require('../models/studyGroup.model');

class StudyGroupRepository {
  async create(groupData) {
    return await StudyGroup.create(groupData);
  }

  async findById(id) {
    return await StudyGroup.findById(id)
      .select('+declinedInvites')
      .populate('createdBy', 'name email')
      .populate('members', 'name email')
      .populate('joinRequests.user', 'name email')
      .populate('noteHistory.updatedBy', 'name');
  }

  async findAll() {
    return await StudyGroup.find()
      .select('+declinedInvites')
      .populate('createdBy', 'name email')
      .populate('members', 'name email')
      .populate('joinRequests.user', 'name email');
  }

  async findByMember(userId) {
    return await StudyGroup.find({ members: userId })
      .populate('createdBy', 'name email')
      .populate('members', 'name email')
      .populate('joinRequests.user', 'name email');
  }

  async addJoinRequest(groupId, userId) {
    return await this.upsertJoinRequest(groupId, userId);
  }

  async approveJoinRequest(groupId, userId) {
    const group = await this.updateJoinRequest(groupId, userId, 'approved');
    if (!group) {
      return null;
    }
    return await this.addMember(groupId, userId);
  }

  async rejectJoinRequest(groupId, userId) {
    return await this.updateJoinRequest(groupId, userId, 'rejected');
  }

  async addMember(groupId, userId) {
    return await StudyGroup.findByIdAndUpdate(
      groupId,
      {
        $addToSet: { members: userId },
        $pull: {
          declinedInvites: userId,
          joinRequests: { user: userId, status: 'pending' },
        },
      },
      { new: true }
    ).populate('createdBy members joinRequests.user', 'name email');
  }

  async declineInvite(groupId, userId) {
    return await StudyGroup.findByIdAndUpdate(
      groupId,
      {
        $addToSet: { declinedInvites: userId },
        $pull: { joinRequests: { user: userId } },
      },
      { new: true }
    ).populate('createdBy members joinRequests.user', 'name email');
  }

  async upsertJoinRequest(groupId, userId) {
    const existingRequest = await StudyGroup.findOneAndUpdate(
      { _id: groupId, 'joinRequests.user': userId },
      {
        $set: {
          'joinRequests.$.status': 'pending',
          'joinRequests.$.requestedAt': new Date(),
          'joinRequests.$.reviewedAt': null,
        },
      },
      { new: true }
    );

    if (existingRequest) {
      return await existingRequest.populate('createdBy members joinRequests.user', 'name email');
    }

    return await StudyGroup.findByIdAndUpdate(
      groupId,
      { $push: { joinRequests: { user: userId, status: 'pending' } } },
      { new: true }
    ).populate('createdBy members joinRequests.user', 'name email');
  }

  async updateJoinRequest(groupId, userId, status) {
    return await StudyGroup.findOneAndUpdate(
      { _id: groupId, 'joinRequests.user': userId },
      {
        $set: {
          'joinRequests.$.status': status,
          'joinRequests.$.reviewedAt': new Date(),
        },
      },
      { new: true }
    ).populate('createdBy members joinRequests.user', 'name email');
  }

  async removeMember(groupId, userId) {
    return await StudyGroup.findByIdAndUpdate(
      groupId,
      {
        $pull: {
          members: userId,
          joinRequests: { user: userId },
        },
      },
      { new: true }
    ).populate('createdBy members joinRequests.user', 'name email');
  }

  async transferAdminAndRemoveMember(groupId, currentAdminId, newAdminId) {
    return await StudyGroup.findOneAndUpdate(
      {
        _id: groupId,
        createdBy: currentAdminId,
        members: { $all: [currentAdminId, newAdminId] },
      },
      {
        $set: { createdBy: newAdminId },
        $pull: {
          members: currentAdminId,
          joinRequests: { user: currentAdminId },
        },
      },
      { new: true }
    ).populate('createdBy members joinRequests.user', 'name email');
  }

  async updateNotes(groupId, notes, userId) {
    const update = { notes };
    if (userId) {
      update.$push = {
        noteHistory: {
          $each: [{ content: notes, updatedBy: userId, updatedAt: new Date() }],
          $slice: -10,
        },
      };
    }
    return await StudyGroup.findByIdAndUpdate(
      groupId,
      update,
      { new: true }
    ).populate('noteHistory.updatedBy', 'name');
  }

  async delete(groupId) {
    return await StudyGroup.findByIdAndDelete(groupId);
  }
}

module.exports = new StudyGroupRepository();
