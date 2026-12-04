const studyGroupRepository = require('../repositories/studyGroup.repository');
const logger = require('../utils/logger');

const getId = (value) => value?._id?.toString() || value?.toString();

class StudyGroupService {
  async createGroup(groupData, creatorId) {
    const { name, subject, description } = groupData;
    const group = await studyGroupRepository.create({
      name,
      subject,
      description,
      createdBy: creatorId,
      members: [creatorId],
    });
    logger.info(`Study Group created: ${group.name} by ${creatorId}`);
    return group;
  }

  async getAllGroups(userId) {
    const groups = await studyGroupRepository.findAll();

    return groups
      .filter((group) => !group.declinedInvites?.some(
        (declinedUser) => getId(declinedUser) === getId(userId)
      ))
      .map((group) => {
        group.set('declinedInvites', undefined);
        if (getId(group.createdBy) !== getId(userId)) {
          group.joinRequests = (group.joinRequests || []).filter(
            (request) => getId(request.user) === getId(userId)
          );
        }
        return group;
      });
  }

  async getUserGroups(userId) {
    return await studyGroupRepository.findByMember(userId);
  }

  async getGroupById(groupId, userId) {
    const group = await studyGroupRepository.findById(groupId);
    if (!group) {
      const error = new Error('Study group not found');
      error.statusCode = 404;
      throw error;
    }

    if (group.declinedInvites?.some((declinedUser) => getId(declinedUser) === getId(userId))) {
      const error = new Error('You declined this group invitation');
      error.statusCode = 403;
      throw error;
    }

    const isMember = group.members.some((member) => getId(member) === getId(userId));
    const isAdmin = getId(group.createdBy) === getId(userId);
    if (userId && !isAdmin) {
      group.joinRequests = (group.joinRequests || []).filter(
        (request) => getId(request.user) === getId(userId)
      );
    }

    if (!isMember && !isAdmin) {
      const preview = group.toObject();
      delete preview.members;
      delete preview.notes;
      delete preview.noteHistory;
      delete preview.declinedInvites;
      return preview;
    }

    group.set('declinedInvites', undefined);
    return group;
  }

  async requireMember(groupId, userId) {
    const group = await studyGroupRepository.findById(groupId);
    if (!group) {
      const error = new Error('Study group not found');
      error.statusCode = 404;
      throw error;
    }

    const isDeclined = group.declinedInvites?.some((declinedUser) => getId(declinedUser) === getId(userId));
    const isMember = group.members.some((member) => getId(member) === getId(userId));
    const isAdmin = getId(group.createdBy) === getId(userId);

    if (isDeclined || (!isMember && !isAdmin)) {
      const error = new Error('You do not have access to this study group');
      error.statusCode = 403;
      throw error;
    }

    return group;
  }

  async requestToJoinGroup(groupId, userId) {
    const group = await studyGroupRepository.findById(groupId);
    if (!group) {
      const error = new Error('Study group not found');
      error.statusCode = 404;
      throw error;
    }

    if (group.declinedInvites?.some((declinedUser) => getId(declinedUser) === getId(userId))) {
      const error = new Error('You declined this group invitation');
      error.statusCode = 403;
      throw error;
    }

    const isMember = group.members.some((member) => getId(member) === getId(userId));
    if (isMember) {
      throw new Error('You are already a member of this group');
    }

    const existingRequest = (group.joinRequests || []).find(
      (request) => getId(request.user) === getId(userId)
    );
    if (existingRequest?.status === 'pending') {
      return await this.getGroupById(groupId, userId);
    }

    await studyGroupRepository.upsertJoinRequest(groupId, userId);
    logger.info(`Join request submitted by ${userId} for group: ${groupId}`);
    return await this.getGroupById(groupId, userId);
  }

  async approveJoinRequest(groupId, userId, adminId) {
    return await this.reviewJoinRequest(groupId, userId, adminId, 'approved');
  }

  async rejectJoinRequest(groupId, userId, adminId) {
    return await this.reviewJoinRequest(groupId, userId, adminId, 'rejected');
  }

  async reviewJoinRequest(groupId, userId, adminId, status) {
    if (!['approved', 'rejected'].includes(status)) {
      const error = new Error('Invalid join request status');
      error.statusCode = 400;
      throw error;
    }

    const group = await this.getGroupById(groupId, adminId);
    if (getId(group.createdBy) !== getId(adminId)) {
      const error = new Error('Only the group admin can review join requests');
      error.statusCode = 403;
      throw error;
    }

    const request = (group.joinRequests || []).find(
      (item) => getId(item.user) === getId(userId)
    );
    if (!request || request.status !== 'pending') {
      throw new Error('Pending join request not found');
    }

    const updatedGroup = await studyGroupRepository.updateJoinRequest(groupId, userId, status);
    if (status === 'approved') {
      return await studyGroupRepository.addMember(groupId, userId);
    }

    return updatedGroup;
  }

  async acceptInvite(groupId, userId) {
    const group = await studyGroupRepository.findById(groupId);
    if (!group) {
      const error = new Error('Study group not found');
      error.statusCode = 404;
      throw error;
    }

    if (group.declinedInvites?.some((declinedUser) => getId(declinedUser) === getId(userId))) {
      const error = new Error('You declined this group invitation');
      error.statusCode = 403;
      throw error;
    }

    const isMember = group.members.some((member) => getId(member) === getId(userId));
    if (isMember) {
      return group;
    }

    const updatedGroup = await studyGroupRepository.addMember(groupId, userId);
    logger.info(`User ${userId} accepted invite to study group: ${groupId}`);
    return updatedGroup;
  }

  async declineInvite(groupId, userId) {
    const group = await studyGroupRepository.findById(groupId);
    if (!group) {
      const error = new Error('Study group not found');
      error.statusCode = 404;
      throw error;
    }

    const isMember = group.members.some((member) => getId(member) === getId(userId));
    const isAdmin = getId(group.createdBy) === getId(userId);
    if (isMember || isAdmin) {
      const error = new Error('Group members cannot decline an invitation');
      error.statusCode = 400;
      throw error;
    }

    return await studyGroupRepository.declineInvite(groupId, userId);
  }

  async joinGroup(groupId, userId) {
    return await this.requestToJoinGroup(groupId, userId);
  }

  async leaveGroup(groupId, userId, options = {}) {
    const { action = 'leave', newAdminId } = options;
    const group = await this.requireMember(groupId, userId);
    const isAdmin = getId(group.createdBy) === getId(userId);

    if (action === 'delete') {
      if (!isAdmin) {
        const error = new Error('Only the group admin can delete the group');
        error.statusCode = 403;
        throw error;
      }
      await studyGroupRepository.delete(groupId);
      logger.info(`Study group deleted by admin ${userId}: ${groupId}`);
      return null;
    }

    if (isAdmin) {
      if (action !== 'transfer' || !newAdminId || getId(newAdminId) === getId(userId)) {
        const error = new Error('Choose another group member as the new admin before leaving');
        error.statusCode = 400;
        throw error;
      }

      const newAdminIsMember = group.members.some((member) => getId(member) === getId(newAdminId));
      if (!newAdminIsMember) {
        const error = new Error('The new admin must already be a member of this group');
        error.statusCode = 400;
        throw error;
      }

      const transferredGroup = await studyGroupRepository.transferAdminAndRemoveMember(
        groupId,
        userId,
        newAdminId
      );
      if (!transferredGroup) {
        throw new Error('Unable to transfer admin role');
      }
      logger.info(`Admin ${userId} transferred group ${groupId} to ${newAdminId} and left`);
      return transferredGroup;
    }

    const updatedGroup = await studyGroupRepository.removeMember(groupId, userId);
    logger.info(`User ${userId} left study group: ${groupId}`);
    return updatedGroup;
  }
}

module.exports = new StudyGroupService();
