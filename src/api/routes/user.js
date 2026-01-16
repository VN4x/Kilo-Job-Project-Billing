const express = require('express');
const userController = require('../controllers/user.controller');

const router = express.Router();

// Create user
router.post('/', userController.createUser);

// Get user by ID
router.get('/:userId', userController.getUserById);

// Get all users
router.get('/', userController.getAllUsers);

// Update user
router.put('/:userId', userController.updateUser);

// Delete user
router.delete('/:userId', userController.deleteUser);

module.exports = router;
