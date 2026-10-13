const express = require('express');
const router = express.Router();
const {
  createGroup,
  getAllGroups,
  getUserGroups,
  getGroupById,
<<<<<<< HEAD
  requestToJoinGroup,
  approveJoinRequest,
  rejectJoinRequest,
  acceptInvite,
=======
  acceptInvite,
  requestToJoinGroup,
  reviewJoinRequest,
>>>>>>> 985e2a6 (fix the bug and complete full join group flow)
  joinGroup,
  leaveGroup,
} = require('../controllers/studyGroup.controller');
const { protect } = require('../middlewares/auth.middleware');

router.route('/')
  .get(protect, getAllGroups)
  .post(protect, createGroup);

router.route('/my-groups').get(protect, getUserGroups);

router.route('/:id/request-join').post(protect, requestToJoinGroup);
router.route('/:id/approve-request').post(protect, approveJoinRequest);
router.route('/:id/reject-request').post(protect, rejectJoinRequest);
router.route('/:id/accept-invite').post(protect, acceptInvite);
router.route('/:id/join').post(protect, joinGroup);
router.route('/:id/accept-invite').post(protect, acceptInvite);
router.route('/:id/join-request').post(protect, requestToJoinGroup);
router.route('/:id/join-requests/:userId/:status').post(protect, reviewJoinRequest);
router.route('/:id/leave').post(protect, leaveGroup);

router.route('/:id')
  .get(protect, getGroupById);

module.exports = router;
